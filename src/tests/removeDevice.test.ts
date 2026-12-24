import { describe, expect, it } from 'vitest';
import { createNetworkStore } from '../store/useNetworkStore';

describe('removing a device', () => {
  it('closes its console and shows the other one', () => {
    const store = createNetworkStore();
    const kept = store.getState().addDevice('PC').id;
    const gone = store.getState().addDevice('PC').id;
    store.getState().openConsole(kept);
    store.getState().openConsole(gone);
    store.getState().removeDevice(gone);
    expect(store.getState().openConsoleIds).toEqual([kept]);
    expect(store.getState().activeConsoleId).toBe(kept);
  });
});
