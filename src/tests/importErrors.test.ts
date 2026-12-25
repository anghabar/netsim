import { describe, expect, it } from 'vitest';
import { loadPendingLink } from '../features/share-link/domain/openLink';
import {
  decodeTopology,
  describeShareError,
  packPayload,
  readShareHash,
} from '../features/share-link/domain/shareLink';
import { readTopologyFile, TOPOLOGY_FILE_FORMAT } from '../features/workspace/domain/topologyFile';
import { describeWorkspaceError, WORKSPACE_LIMITS } from '../features/workspace/domain/workspaceModel';
import { createTestStore } from './helpers/createTestStore';
import { pairTopology, sequentialIds } from './features/workspace/fixtures';

const fileOf = (topology: unknown, version = 1): string =>
  JSON.stringify({
    format: TOPOLOGY_FILE_FORMAT,
    version,
    name: 'Broken',
    createdAt: '2026-01-05T10:30:00.000Z',
    topology,
  });

const packed = (topology: unknown): string => packPayload(JSON.stringify(topology));

const withCanvas = () => {
  const store = createTestStore();
  store.getState().addDevice('PC');
  const before = store.getState().devices.map((device) => device.id);
  return { store, before };
};

const stillThere = (store: ReturnType<typeof createTestStore>, before: string[]): void => {
  expect(store.getState().devices.map((device) => device.id)).toEqual(before);
};

describe('broken files and links say what is wrong', () => {
  it('1. names a cut topology file and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const cut = fileOf(pairTopology().topology).slice(0, 24);
    const result = store.getState().workspaceImportText(cut);
    expect(result).toEqual({ ok: false, error: 'invalid-json' });
    expect(describeWorkspaceError('invalid-json')).toMatch(/cut|not valid JSON/i);
    stillThere(store, before);
  });

  it('2. names a cut share link and keeps the canvas', async () => {
    const { store, before } = withCanvas();
    const payload = packed(pairTopology().topology).slice(0, 12);
    const decoded = decodeTopology(payload, sequentialIds('n'));
    expect(decoded.ok).toBe(false);
    if (decoded.ok) return;
    expect(describeShareError(decoded.error)).toMatch(/damaged|incomplete|cut/i);
    const loaded = await loadPendingLink(
      { kind: 'topology', payload },
      { state: store.getState, fetcher: async () => ({ ok: false, text: async () => '' }), baseUrl: '/' },
    );
    expect(loaded.ok).toBe(false);
    stillThere(store, before);
  });

  it('3. names an unknown device model in a file and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const raw = JSON.parse(JSON.stringify(pairTopology().topology));
    raw.devices[0].model = 'Not-A-Real-Model';
    const result = readTopologyFile(fileOf(raw), { ids: sequentialIds('n') });
    expect(result).toEqual({ ok: false, error: 'unknown-model' });
    expect(describeWorkspaceError('unknown-model')).toMatch(/model/i);
    expect(store.getState().workspaceImportText(fileOf(raw)).ok).toBe(false);
    stillThere(store, before);
  });

  it('4. names an unknown device model in a link and keeps the canvas', async () => {
    const { store, before } = withCanvas();
    const raw = JSON.parse(JSON.stringify(pairTopology().topology));
    raw.devices[0].model = 'Not-A-Real-Model';
    const decoded = decodeTopology(packed(raw), sequentialIds('n'));
    expect(decoded).toEqual({ ok: false, error: 'unknown-model' });
    expect(describeShareError('unknown-model')).toMatch(/model/i);
    const loaded = await loadPendingLink(
      { kind: 'topology', payload: packed(raw) },
      { state: store.getState, fetcher: async () => ({ ok: false, text: async () => '' }), baseUrl: '/' },
    );
    expect(loaded.ok).toBe(false);
    if (!loaded.ok) expect(loaded.error).toMatch(/model/i);
    stillThere(store, before);
  });

  it('5. names a topology file of a future version and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const text = fileOf(pairTopology().topology, 99);
    expect(readTopologyFile(text, { ids: sequentialIds('n') })).toEqual({ ok: false, error: 'newer-version' });
    expect(describeWorkspaceError('newer-version')).toMatch(/newer version/i);
    expect(store.getState().workspaceImportText(text).ok).toBe(false);
    stillThere(store, before);
  });

  it('6. names a share link of a future version and keeps the canvas', async () => {
    const { store, before } = withCanvas();
    expect(readShareHash('#t=9.abc')).toEqual({ kind: 'error', error: 'newer-version' });
    expect(describeShareError('newer-version')).toMatch(/newer version/i);
    const loaded = await loadPendingLink(
      { kind: 'error', error: 'newer-version' },
      { state: store.getState, fetcher: async () => ({ ok: false, text: async () => '' }), baseUrl: '/' },
    );
    expect(loaded.ok).toBe(false);
    stillThere(store, before);
  });

  it('7. names duplicated device ids in a file and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const raw = JSON.parse(JSON.stringify(pairTopology().topology));
    raw.devices[1].id = raw.devices[0].id;
    expect(readTopologyFile(fileOf(raw), { ids: sequentialIds('n') })).toEqual({ ok: false, error: 'duplicate-id' });
    expect(describeWorkspaceError('duplicate-id')).toMatch(/same id/i);
    expect(store.getState().workspaceImportText(fileOf(raw)).ok).toBe(false);
    stillThere(store, before);
  });

  it('8. names duplicated device ids in a link and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const raw = JSON.parse(JSON.stringify(pairTopology().topology));
    raw.devices[1].id = raw.devices[0].id;
    expect(decodeTopology(packed(raw), sequentialIds('n'))).toEqual({ ok: false, error: 'duplicate-id' });
    expect(describeShareError('duplicate-id')).toMatch(/same id/i);
    stillThere(store, before);
  });

  it('9. names a cable to a port that does not exist in a file and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const raw = JSON.parse(JSON.stringify(pairTopology().topology));
    raw.cables[0].targetPortId = 'no-such-port';
    expect(readTopologyFile(fileOf(raw), { ids: sequentialIds('n') })).toEqual({ ok: false, error: 'missing-port' });
    expect(describeWorkspaceError('missing-port')).toMatch(/port that does not exist/i);
    expect(store.getState().workspaceImportText(fileOf(raw)).ok).toBe(false);
    stillThere(store, before);
  });

  it('10. names a cable to a port that does not exist in a link and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const raw = JSON.parse(JSON.stringify(pairTopology().topology));
    raw.cables[0].sourcePortId = 'no-such-port';
    expect(decodeTopology(packed(raw), sequentialIds('n'))).toEqual({ ok: false, error: 'missing-port' });
    expect(describeShareError('missing-port')).toMatch(/port that does not exist/i);
    stillThere(store, before);
  });

  it('11. refuses a 5 MB file before using it and keeps the canvas', async () => {
    const { store, before } = withCanvas();
    const fiveMb = 5 * 1024 * 1024;
    expect(fiveMb).toBeGreaterThan(WORKSPACE_LIMITS.maxFileBytes);
    const text = async () => 'x'.repeat(fiveMb);
    const result = await store.getState().workspaceImportFile({ size: fiveMb, text });
    expect(result).toEqual({ ok: false, error: 'too-large' });
    expect(describeWorkspaceError('too-large')).toMatch(/too large/i);
    stillThere(store, before);
  });

  it('12. names an empty file and keeps the canvas', () => {
    const { store, before } = withCanvas();
    expect(store.getState().workspaceImportText('')).toEqual({ ok: false, error: 'invalid-json' });
    stillThere(store, before);
  });

  it('13. names a file that is not a NetSim topology and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const text = JSON.stringify({ format: 'other', version: 1, topology: pairTopology().topology });
    expect(readTopologyFile(text, { ids: sequentialIds('n') })).toEqual({ ok: false, error: 'unsupported-format' });
    expect(store.getState().workspaceImportText(text).ok).toBe(false);
    stillThere(store, before);
  });

  it('14. names a file with no topology and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const text = JSON.stringify({ format: TOPOLOGY_FILE_FORMAT, version: 1, name: 'Broken' });
    expect(readTopologyFile(text, { ids: sequentialIds('n') })).toEqual({ ok: false, error: 'invalid-topology' });
    stillThere(store, before);
    expect(store.getState().workspaceImportText(text).ok).toBe(false);
    stillThere(store, before);
  });

  it('15. names duplicated cable ids and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const raw = JSON.parse(JSON.stringify(pairTopology().topology));
    raw.cables.push({ ...raw.cables[0] });
    expect(readTopologyFile(fileOf(raw), { ids: sequentialIds('n') })).toEqual({ ok: false, error: 'duplicate-id' });
    expect(decodeTopology(packed(raw), sequentialIds('n'))).toEqual({ ok: false, error: 'duplicate-id' });
    stillThere(store, before);
  });

  it('16. names a cable to a device that is not in the file and keeps the canvas', () => {
    const { store, before } = withCanvas();
    const { a, cable } = pairTopology();
    const text = fileOf({ devices: [a], cables: [cable] });
    expect(readTopologyFile(text, { ids: sequentialIds('n') })).toEqual({ ok: false, error: 'missing-port' });
    stillThere(store, before);
  });
});
