import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync, strToU8 } from 'fflate';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../wasm/wasmBridge', () => ({
  initWasm: async () => undefined,
  wasmSetTopology: () => undefined,
  wasmGetDevices: () => [],
  wasmExecuteCommand: () => null,
  wasmPing: () => '',
}));

import { loadActiveLab } from '../../../features/guided-labs/domain/progress';
import {
  cleanAddress,
  LAB_RUNNING_MESSAGE,
  loadPendingLink,
  openPendingLink,
} from '../../../features/share-link/domain/openLink';
import {
  buildShareLink,
  decodeTopology,
  packPayload,
  readShareHash,
  SHARE_LIMITS,
} from '../../../features/share-link/domain/shareLink';
import type { LabSession } from '../../../types/NetworkTypes';
import { createTestStore } from '../../helpers/createTestStore';
import { buildLab, readLab, readLabText } from '../guided-labs/fixtures';
import { pairTopology } from '../workspace/fixtures';
import { BASE, linkOf, open, sequentialIds } from './helpers';

const rawPair = () => JSON.parse(JSON.stringify(pairTopology().topology));
const decodeJson = (json: string) => decodeTopology(packPayload(json), sequentialIds('n'));
const decodeValue = (value: unknown) => decodeJson(JSON.stringify(value));

describe('hostile links', () => {
  it('1. refuses an oversized link before decoding it', () => {
    const huge = 'A'.repeat(SHARE_LIMITS.maxLinkLength + 1);
    expect(readShareHash(`#t=1.${huge}`)).toEqual({ kind: 'error', error: 'too-large' });
    expect(decodeTopology(huge, sequentialIds('n'))).toEqual({ ok: false, error: 'too-large' });
  });

  it('2. stops a decompression bomb at the limit', () => {
    const payload = packPayload(' '.repeat(20_000_000));
    expect(payload.length).toBeLessThan(SHARE_LIMITS.maxLinkLength);
    expect(decodeTopology(payload, sequentialIds('n'))).toEqual({ ok: false, error: 'too-large' });
  });

  it('3. bounds the number of devices, ports and cables and the nesting', () => {
    const [device] = rawPair().devices;
    expect(decodeValue({ devices: Array(501).fill(device), cables: [] }).ok).toBe(false);
    expect(decodeValue({ devices: [{ ...device, ports: Array(129).fill(device.ports[0]) }], cables: [] }).ok).toBe(false);
    expect(decodeValue({ devices: [device], cables: Array(2001).fill({}) }).ok).toBe(false);
    const deep = `{"devices":[${'['.repeat(100000)}${']'.repeat(100000)}],"cables":[]}`;
    expect(decodeJson(deep).ok).toBe(false);
  });

  it('4. never takes prototype keys', () => {
    const json = JSON.stringify(rawPair())
      .replace('"hostname":', '"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}},"hostname":')
      .replace('{"devices":', '{"__proto__":{"polluted":1},"devices":');
    const result = decodeJson(json);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const device = result.value.devices[0];
    expect(Object.prototype.hasOwnProperty.call(device, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(device, 'constructor')).toBe(false);
    expect((device as unknown as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('5. checks types member by member, also inside nested tables', () => {
    const raw = rawPair();
    const device = raw.devices[0];
    device.ports[0].stpRole = { toString: 'x' };
    device.ports[0].config.portSecurity = { enabled: 'yes', maxMacs: {} };
    device.routingTable = [{ destination: { a: 1 }, mask: 24 }];
    device.dhcpPools = [{ name: 5 }];
    device.ospfTimers = { hello: '1'.repeat(10), extra: { a: 1 } };
    device.securityState = { a: 1 };
    device.unknown = 'x';
    const result = decodeValue(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const clean = result.value.devices[0];
    expect(clean.ports[0].stpRole).toBeUndefined();
    expect(clean.ports[0].config.portSecurity).toBeUndefined();
    expect(clean.routingTable).toEqual([]);
    expect(clean.dhcpPools).toEqual([]);
    expect(clean.ospfTimers).toEqual({});
    expect(clean.securityState).toBeUndefined();
    expect('unknown' in clean).toBe(false);
    for (const bad of [{ ...device, hostname: 7 }, { ...device, hostname: 'a'.repeat(300) }, null]) {
      expect(decodeValue({ devices: [bad], cables: [] })).toEqual({ ok: false, error: 'invalid-topology' });
    }
    expect(decodeValue([1])).toEqual({ ok: false, error: 'invalid-topology' });
  });

  it('6. keeps markup as plain text and the application never injects HTML', () => {
    const raw = rawPair();
    raw.devices[0].hostname = '<img src=x onerror=alert(1)>';
    const result = decodeValue(raw);
    expect(result.ok && result.value.devices[0].hostname).toBe('<img src=x onerror=alert(1)>');
    const root = fileURLToPath(new URL('../../../', import.meta.url));
    const sources = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
      (name) => /\.tsx?$/.test(name) && !name.startsWith('tests'),
    );
    expect(sources.length).toBeGreaterThan(50);
    expect(sources.filter((name) => /dangerouslySetInnerHTML|innerHTML/.test(readFileSync(`${root}/${name}`, 'utf8')))).toEqual(
      [],
    );
  });

  it('7. takes no container settings, script or image from a link', () => {
    const raw = rawPair();
    raw.devices[0].containerlab = { kind: 'linux', image: 'example.invalid/x', binds: ['/:/host'], cmd: 'x' };
    const result = decodeValue(raw);
    expect(result.ok && result.value.devices[0].containerlab).toBeUndefined();
  });

  it('8. accepts only listed lab ids, never a path or an address', () => {
    for (const id of ['../x', 'https://example.invalid/a', '//example.invalid', 'vlans-and-trunks/../x', '', 'toString']) {
      expect(readShareHash(`#lab=${id}`)).toEqual({ kind: 'error', error: 'unknown-lab' });
    }
    expect(readShareHash('#lab=static-routes')).toEqual({ kind: 'lab', id: 'static-routes' });
  });

  it('9. changes nothing until the user accepts, and respects a running lab', async () => {
    const store = createTestStore();
    store.getState().replaceTopology(pairTopology().topology);
    const before = store.getState().devices;
    const hash = readShareHash(new URL(linkOf(buildLab(readLab('static-routes')))).hash);
    if (hash === null) throw new Error('no link');
    const pending = await loadPendingLink(hash, { state: store.getState, fetcher: vi.fn(), baseUrl: '/' });
    expect(store.getState().devices).toBe(before);
    if (!pending.ok) throw new Error(pending.error);

    const session = { labId: 'x', progress: {} } as unknown as LabSession;
    store.setState({ currentLabSession: session });
    expect(openPendingLink(pending.value, store.getState)).toEqual({ ok: false, error: LAB_RUNNING_MESSAGE });
    expect(store.getState().devices).toBe(before);

    store.setState({ currentLabSession: null });
    expect(openPendingLink(pending.value, store.getState).ok).toBe(true);
    expect(store.getState().devices).toHaveLength(pending.value.topology.devices.length);
    expect(store.getState().cables).toHaveLength(pending.value.topology.cables.length);
  });

  it('10. never carries secrets, console output or CLI state', () => {
    const raw = rawPair();
    raw.devices[1].bgpConfig = {
      asNumber: 65000,
      enabled: true,
      networks: [],
      neighbors: [{ ip: '192.0.2.2', remoteAs: 65001, state: 'Idle', password: 'example-password' }],
    };
    raw.devices[1].consoleLogs = ['password example-password'];
    const link = buildShareLink(raw, BASE);
    if (!link.ok) throw new Error(link.error);
    expect(link.value.secretsLeftOut).toBe(1);
    const result = open(link.value.url);
    if (!result.ok) throw new Error(result.error);
    expect(JSON.stringify(result.value)).not.toContain('example-password');
    expect(result.value.devices[1].bgpConfig?.neighbors).toHaveLength(1);
    // A password written into a link by hand is not taken either.
    const forged = decodeValue(raw);
    expect(JSON.stringify(forged)).not.toContain('example-password');
  });
});

describe('damaged, future and oversized links', () => {
  it('says so for a link of a newer version', () => {
    expect(readShareHash('#t=2.abc')).toEqual({ kind: 'error', error: 'newer-version' });
  });

  it('ignores addresses that are not share links', () => {
    for (const hash of ['', '#', '#section', '#top=1']) expect(readShareHash(hash)).toBeNull();
  });

  it('rejects damaged links', () => {
    const payload = linkOf(rawPair()).split('#t=1.')[1];
    const bad = [
      '',
      '!!!!',
      'A',
      payload.slice(0, payload.length / 2),
      payload.slice(0, -4),
      `${'_'.repeat(8)}${payload.slice(8)}`,
      packPayload('{"devices":'),
      btoa(String.fromCharCode(...deflateSync(new Uint8Array([0xff, 0xfe])))).replace(/=+$/, ''),
    ];
    for (const value of bad) expect(decodeTopology(value, sequentialIds('n')).ok, value).toBe(false);
    for (const hash of ['#t=', '#t=1', '#t=x.abc']) {
      expect(readShareHash(hash)).toEqual({ kind: 'error', error: 'damaged' });
    }
    expect(strToU8(payload).length).toBeGreaterThan(0);
  });

  it('refuses to write a link that is too long, and an empty one', () => {
    let seed = 1;
    const noise = (): string => {
      seed = (seed * 48271) % 2147483647;
      return seed.toString(36);
    };
    const topology = rawPair();
    const [device] = topology.devices;
    topology.cables = [];
    topology.devices = Array.from({ length: 200 }, (_, i) => ({
      ...device,
      id: `d${i}`,
      ports: device.ports.map((port: { config: object }) => ({
        ...port,
        config: { ...port.config, description: `${noise()}${noise()}` },
      })),
    }));
    expect(buildShareLink(topology, BASE)).toEqual({ ok: false, error: 'too-large' });
    expect(buildShareLink({ devices: [], cables: [] }, BASE)).toEqual({ ok: false, error: 'empty-topology' });
  });
});

describe('opening', () => {
  const fetcher = async () => ({ ok: true, text: async () => readLabText('static-routes') });

  it('starts a guided lab from its id', async () => {
    const store = createTestStore();
    const pending = await loadPendingLink(
      { kind: 'lab', id: 'static-routes' },
      { state: store.getState, fetcher, baseUrl: '/' },
    );
    if (!pending.ok) throw new Error(pending.error);
    expect(pending.value.topology.devices.length).toBeGreaterThan(0);
    expect(openPendingLink(pending.value, store.getState).ok).toBe(true);
    expect(store.getState().activeToolPanel).toBe('guided-labs');
    expect(loadActiveLab(store.getState().runtime.storage)?.id).toBe('static-routes');
  });

  it('removes the link from the address and keeps the rest', () => {
    const replaceState = vi.fn();
    cleanAddress({ state: { key: 'k' }, replaceState }, { pathname: '/', search: '?a=1' });
    expect(replaceState).toHaveBeenCalledWith({ key: 'k' }, '', '/?a=1');
  });

  it('documents only lab ids that exist', () => {
    const doc = readFileSync(fileURLToPath(new URL('../../../../docs/share-links.md', import.meta.url)), 'utf8');
    const ids = [...doc.matchAll(/#lab=([a-z0-9-]+)/g)].map((match) => match[1]);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(readShareHash(`#lab=${id}`)?.kind).toBe('lab');
  });
});
