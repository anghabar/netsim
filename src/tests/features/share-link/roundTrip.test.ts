import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../wasm/wasmBridge', () => ({
  initWasm: async () => undefined,
  wasmSetTopology: () => undefined,
  wasmGetDevices: () => [],
  wasmExecuteCommand: () => null,
  wasmPing: () => '',
}));

import { LAB_LISTINGS } from '../../../features/guided-labs/domain/catalog';
import { evaluateLab } from '../../../features/guided-labs/domain/criteria';
import { buildQuickTopology } from '../../../features/quick-topologies/domain/buildQuickTopology';
import { QUICK_TOPOLOGIES } from '../../../features/quick-topologies/domain/catalog';
import { SHARE_LIMITS } from '../../../features/share-link/domain/shareLink';
import { deviceFactory } from '../../../store/slices/createTopologySlice';
import type { Lab } from '../../../types/NetworkTypes';
import { buildLabTopology } from '../../../utils/labTopologyBuilder';
import { buildLab, cableTwoPcsOneSwitch, LAB_FILE_IDS, readLab, solve, typeCommands } from '../guided-labs/fixtures';
import { BASE, canonical, linkOf, opened, sequentialIds } from './helpers';

/** A link never carries DHCP leases, so they are not part of what has to survive. */
const withoutLeases = <T,>(topology: T): T =>
  JSON.parse(JSON.stringify(topology, (key, value: unknown) => (key === 'leases' ? undefined : value))) as T;

/** Every example also fits in one message of a chat app with a 2,000 character limit. */
const expectSameNetwork = (topology: unknown): void => {
  expect(canonical(opened(topology))).toEqual(canonical(withoutLeases(topology)));
  expect(linkOf(topology).startsWith(`${BASE}#t=1.`)).toBe(true);
  expect(linkOf(topology).length).toBeLessThan(SHARE_LIMITS.longLinkLength);
};

const exampleDeps = () => ({ ids: sequentialIds('x'), random: () => 0.5 });

describe('round trip of the example networks', () => {
  it('covers every lab file of the repository', () => {
    const dir = fileURLToPath(new URL('../../../../public/labs', import.meta.url));
    const files = readdirSync(dir).map((name) => name.replace(/\.json$/, ''));
    expect([...files].sort()).toEqual([...LAB_FILE_IDS].sort());
    expect(LAB_LISTINGS.map((lab) => lab.id).sort()).toEqual([...files].sort());
  });

  it.each(LAB_FILE_IDS)('guided lab %s, as built and as solved', async (id) => {
    const lab = readLab(id);
    const built = buildLab(lab);
    expectSameNetwork(built);
    if (id === 'two-pcs-one-switch') cableTwoPcsOneSwitch(built);
    await solve(built, id);
    expectSameNetwork(built);
    const after = opened(built);
    const verdict = (t: typeof built) =>
      evaluateLab(lab, t.devices, t.cables).tasks.map((task) => [task.taskId, task.results.map((r) => r.pass)]);
    // The PCs keep their addresses, but the server has no lease on record until they ask again.
    if (id === 'dhcp-basics') {
      await typeCommands(after, 'PC1', ['dhclient']);
      await typeCommands(after, 'PC2', ['dhclient']);
    } else if (id === 'dhcp-relay-between-vlans') {
      await typeCommands(after, 'PC1', ['dhclient']);
    } else {
      expect(verdict(after)).toEqual(verdict(built));
    }
    expect(evaluateLab(lab, after.devices, after.cables).pass).toBe(true);
  });

  it.each(QUICK_TOPOLOGIES.map((definition) => [definition.id, definition] as const))(
    'quick topology %s',
    (_id, definition) => {
      const deps = exampleDeps();
      const built = buildQuickTopology(definition, {
        ids: deps.ids,
        createDevice: (model, position) => deviceFactory(model, position, deps),
      });
      if (!built.ok) throw new Error(built.error.detail);
      expectSameNetwork(built.value);
    },
  );

  it('every lab of src/data/labs', () => {
    const modules: Record<string, unknown> = import.meta.glob('../../../data/labs/**/*.ts', { eager: true });
    const seen = new Set<unknown>();
    for (const module of Object.values(modules)) {
      for (const value of Object.values(module as Record<string, unknown>).flat()) {
        const lab = value as Lab | undefined;
        if (!lab?.topology?.devices || seen.has(lab)) continue;
        seen.add(lab);
        const built = buildLabTopology(lab, exampleDeps());
        if (built.devices.length === 0) continue;
        expectSameNetwork(built);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(7);
  });
});
