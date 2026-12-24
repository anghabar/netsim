import { describe, expect, it, vi } from 'vitest';

// The engine as it behaved when the console still used it: every call that reads
// from it or runs something in it fails.
const engine = vi.hoisted(() => {
  const fail = () => {
    throw new Error('cannot recursively acquire mutex');
  };
  return { wasmExecuteCommand: vi.fn(fail), wasmGetDevices: vi.fn(fail), wasmPing: vi.fn(fail) };
});
vi.mock('../wasm/wasmBridge', () => ({ initWasm: async () => {}, wasmSetTopology: () => {}, ...engine }));

import { evaluateLab } from '../features/guided-labs/domain/criteria';
import { createNetworkStore } from '../store/useNetworkStore';
import { buildLab, readLab, SOLUTIONS } from './features/guided-labs/fixtures';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('console without the engine', () => {
  it('keeps what was typed, finishes a lab and pings', async () => {
    const lab = readLab('static-routes');
    const store = createNetworkStore();
    expect(store.getState().replaceTopology(buildLab(lab)).ok).toBe(true);

    const type = async (hostname: string, commands: readonly string[]) => {
      const device = store.getState().devices.find((d) => d.hostname === hostname)!;
      store.getState().openConsole(device.id);
      for (const command of commands) {
        store.getState().executeCommand(command);
        await settle();
      }
      return store.getState().devices.find((d) => d.hostname === hostname)!.consoleLogs.join('\n');
    };
    for (const [hostname, commands] of SOLUTIONS['static-routes']) await type(hostname, commands);

    const verdict = evaluateLab(lab, store.getState().devices, store.getState().cables);
    expect(verdict.pass).toBe(true);
    const pc = store.getState().devices.find((d) => d.type === 'PC')!;
    const other = store.getState().devices.filter((d) => d.type === 'PC')[1]!;
    const address = other.ports.find((p) => p.config.ipAddress)!.config.ipAddress!;
    expect(await type(pc.hostname, [`ping ${address}`])).toContain(`Reply from ${address}`);
    expect(engine.wasmExecuteCommand).not.toHaveBeenCalled();
    expect(engine.wasmGetDevices).not.toHaveBeenCalled();
    expect(engine.wasmPing).not.toHaveBeenCalled();
  });
});
