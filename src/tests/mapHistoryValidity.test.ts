import { beforeEach, describe, expect, it } from 'vitest';
import { restoredNetwork } from '../store/restoreDeleted';
import { saveTopology } from '../store/topologyAutosave';
import { deleteCables, deleteDevice } from '../store/undoableDelete';
import { useNetworkStore } from '../store/useNetworkStore';
import { useUiStore } from '../store/useUiStore';
import type { KeyValueStorage } from '../utils/storage/keyValueStorage';
import type { NetworkCable } from '../types/NetworkTypes';

const state = () => useNetworkStore.getState();

const storage = {
  read: () => null,
  write: () => ({ ok: true, value: undefined }),
  remove: () => ({ ok: true, value: undefined }),
} as unknown as KeyValueStorage;

const cableBetween = (id: string, a: number, aPort: number, b: number, bPort: number): NetworkCable => {
  const { devices } = state();
  return {
    id,
    sourceDeviceId: devices[a].id,
    sourcePortId: devices[a].ports[aPort].id,
    targetDeviceId: devices[b].id,
    targetPortId: devices[b].ports[bPort].id,
    type: 'copper',
  };
};

/** Everything that would make the autosave refuse the map, or draw two cables on one port. */
function problems(): string[] {
  const { devices, cables } = state();
  const found: string[] = [];
  const saved = saveTopology(storage, devices, cables);
  if (!saved.ok) found.push(saved.error);
  const used = new Map<string, string>();
  for (const cable of cables) {
    for (const [device, port] of [
      [cable.sourceDeviceId, cable.sourcePortId],
      [cable.targetDeviceId, cable.targetPortId],
    ]) {
      const key = `${device} ${port}`;
      if (used.has(key)) found.push(`two cables on one port (${used.get(key)}, ${cable.id})`);
      used.set(key, cable.id);
    }
  }
  for (const device of devices) {
    for (const port of device.ports) {
      const held = used.get(`${device.id} ${port.id}`) ?? null;
      if ((port.connectedCableId ?? null) !== held) found.push(`port ${port.name} says ${port.connectedCableId}, has ${held}`);
    }
  }
  return found;
}

const clickNotice = () => {
  const notice = useUiStore.getState().toasts.find((toast) => toast.action)!;
  useUiStore.getState().removeToast(notice.id);
  notice.action!.run();
};

beforeEach(() => {
  useNetworkStore.setState({ devices: [], cables: [] });
  useUiStore.setState({ toasts: [] });
  state().clearMapHistory();
});

describe('undo, redo and restore keep one cable on each port', () => {
  it('drops the redo of a cable whose port a notice has filled again', () => {
    state().addDevice('NS-Switch-L3-24', { x: 0, y: 0 });
    state().addDevice('NS-Switch-L3-24', { x: 300, y: 0 });
    state().addCable(cableBetween('c1', 0, 0, 1, 0));
    deleteCables(['c1']);
    state().addCable(cableBetween('c2', 0, 0, 1, 1));
    expect(state().undoMap()).toBe(true);
    clickNotice();
    expect(() => state().redoMap()).not.toThrow();
    expect(state().cables.map((cable) => cable.id)).toEqual(['c1']);
    expect(problems()).toEqual([]);
  });

  it('brings several cables back all together or not at all', () => {
    state().addDevice('NS-Switch-L3-24', { x: 0, y: 0 });
    state().addDevice('NS-Switch-L3-24', { x: 300, y: 0 });
    state().addCable(cableBetween('c1', 0, 0, 1, 0));
    state().addCable(cableBetween('c2', 0, 1, 1, 1));
    deleteCables(['c1', 'c2']);
    useNetworkStore.setState({ devices: state().devices, cables: [] });
    state().addCable(cableBetween('c3', 0, 0, 1, 2));
    clickNotice();
    expect(state().cables.map((cable) => cable.id)).toEqual(['c3']);
    expect(useUiStore.getState().toasts[0].type).toBe('error');
    expect(problems()).toEqual([]);
  });

  it('keeps a port marked as used when its cable is already back', () => {
    state().addDevice('PC', { x: 0, y: 0 });
    state().addDevice('PC', { x: 300, y: 0 });
    state().addCable(cableBetween('c1', 0, 0, 1, 0));
    const before = state().devices;
    const next = restoredNetwork(
      { cables: state().cables, before, survivors: before.map((device) => device.id) },
      state().devices,
      state().cables,
    )!;
    useNetworkStore.setState(next);
    expect(problems()).toEqual([]);
  });

  it('never restores two cables of one step onto the same port', () => {
    state().addDevice('NS-Switch-L3-24', { x: 0, y: 0 });
    state().addDevice('NS-Switch-L3-24', { x: 300, y: 0 });
    const before = state().devices;
    const next = restoredNetwork(
      {
        device: { value: before[1], index: 1 },
        cables: [cableBetween('c1', 0, 0, 1, 0), cableBetween('c2', 0, 0, 1, 1)],
        before,
        survivors: [before[0].id],
      },
      [before[0]],
      [],
    )!;
    useNetworkStore.setState(next);
    expect(state().cables.map((cable) => cable.id)).toEqual(['c1']);
    expect(problems()).toEqual([]);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('stays valid through random changes, seed %i', (seed) => {
    let value = seed * 7919;
    const random = () => {
      value = (value + 0x6d2b79f5) | 0;
      let t = Math.imul(value ^ (value >>> 15), 1 | value);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const below = (limit: number) => Math.floor(random() * limit);
    const pick = <T,>(items: readonly T[]): T => items[below(items.length)];
    let cableId = 0;

    for (let run = 0; run < 60; run += 1) {
      useNetworkStore.setState({ devices: [], cables: [] });
      useUiStore.setState({ toasts: [] });
      state().clearMapHistory();
      const notices: Array<() => void> = [];
      const log: string[] = [];

      for (let step = 0; step < 60; step += 1) {
        const { devices, cables } = state();
        const action = pick(['add', 'move', 'delete', 'uncable', 'cable', 'cable', 'undo', 'undo', 'redo', 'redo', 'notice']);
        log.push(action);
        if (action === 'add' && devices.length < 4) {
          state().addDevice(pick(['PC', 'NS-Switch-L3-24']), { x: below(500), y: below(500) });
        } else if (action === 'move' && devices.length > 0) {
          state().updateDevicePosition(pick(devices).id, { x: below(500), y: below(500) });
        } else if (action === 'delete' && devices.length > 0) {
          deleteDevice(pick(devices).id);
        } else if (action === 'uncable' && cables.length > 0) {
          deleteCables(cables.filter((_, index) => index === 0 || random() < 0.5).map((cable) => cable.id));
        } else if (action === 'cable' && devices.length > 1) {
          const free = devices.flatMap((device) =>
            device.ports.slice(0, 2).filter((port) => !port.connectedCableId).map((port) => ({ device, port })),
          );
          const from = free.length > 0 ? pick(free) : undefined;
          const others = free.filter((end) => end.device.id !== from?.device.id);
          if (from && others.length > 0) {
            const to = pick(others);
            cableId += 1;
            state().addCable({
              id: `r${cableId}`,
              sourceDeviceId: from.device.id,
              sourcePortId: from.port.id,
              targetDeviceId: to.device.id,
              targetPortId: to.port.id,
              type: 'copper',
            });
          }
        } else if (action === 'undo') {
          state().undoMap();
        } else if (action === 'redo') {
          state().redoMap();
        } else if (action === 'notice' && notices.length > 0) {
          notices.splice(below(notices.length), 1)[0]();
        }
        for (const toast of useUiStore.getState().toasts) {
          if (toast.action) notices.push(toast.action.run);
        }
        useUiStore.setState({ toasts: [] });
        const found = problems();
        if (found.length > 0) expect({ run, step, log, found }).toEqual({ run, step, log, found: [] });
        const ids = state().devices.map((device) => device.id);
        expect(new Set(ids).size).toBe(ids.length);
      }
    }
  });
});
