import { describe, expect, it, vi } from 'vitest';

// An engine that claims success for everything, like the WebAssembly stubs do.
vi.mock('../wasm/wasmBridge', () => ({
  initWasm: async () => {},
  wasmSetTopology: () => {},
  wasmExecuteCommand: () => ({ success: true, output: 'VLAN 10 created' }),
}));

import { createNetworkStore } from '../store/useNetworkStore';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const openSwitch = () => {
  const store = createNetworkStore();
  const device = store.getState().addDevice('Huawei-S5700-28TP');
  store.getState().openConsole(device.id);
  const type = async (command: string) => {
    store.getState().executeCommand(command);
    await settle();
  };
  const read = () => store.getState().devices[0];
  return { type, read };
};

describe('console commands', () => {
  it('change the device on the canvas', async () => {
    const { type, read } = openSwitch();
    await type('system-view');
    await type('vlan batch 10');
    expect(read().vlans).toContain(10);
  });

  it('shows the output again when the same command is repeated', async () => {
    const { type, read } = openSwitch();
    await type('display vlan');
    const once = read().consoleLogs.length;
    await type('display vlan');
    expect(read().consoleLogs.length - once).toBe(once - 1);
  });
});
