import { describe, expect, it, vi } from 'vitest';
import { createNetworkStore } from '../store/useNetworkStore';

describe('a console command and the drawn ports', () => {
  it('gives the changed port a new object, so the card draws it again', async () => {
    const store = createNetworkStore();
    const state = () => store.getState() as any;
    const { id } = state().addDevice('Huawei-AR617');
    state().openConsole(id);
    const device = () => state().devices.find((d: { id: string }) => d.id === id);
    const run = async (command: string) => {
      const before = device().consoleLogs.length;
      state().executeCommand(command);
      await vi.waitFor(() => expect(device().consoleLogs.length).toBeGreaterThan(before));
    };
    await run('system-view');
    await run('interface GE0/0/0');
    const drawn = device().ports[0];
    await run('shutdown');
    expect(device().ports[0].config.enabled).toBe(false);
    expect(device().ports[0]).not.toBe(drawn);
  });
});
