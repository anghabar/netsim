import { beforeEach, describe, expect, it } from 'vitest';
import { deleteCables, deleteDevice } from '../store/undoableDelete';
import { useNetworkStore } from '../store/useNetworkStore';
import { useUiStore } from '../store/useUiStore';

const state = () => useNetworkStore.getState();
const snapshot = () => ({ devices: state().devices, cables: state().cables });
// As the notice does: it goes away, then its button acts.
const undo = () => {
  const { toasts, removeToast } = useUiStore.getState();
  removeToast(toasts[0].id);
  toasts[0].action!.run();
};

describe('a deletion can be taken back', () => {
  beforeEach(() => {
    useNetworkStore.setState({ devices: [], cables: [] });
    useUiStore.setState({ toasts: [] });
    state().clearMapHistory();
    const a = state().addDevice('PC', { x: 1, y: 2 });
    const b = state().addDevice('PC', { x: 300, y: 2 });
    state().addCable({
      id: 'c1', sourceDeviceId: a.id, sourcePortId: a.ports[0].id,
      targetDeviceId: b.id, targetPortId: b.ports[0].id, type: 'copper',
    });
  });

  it('brings back a device with its cables and its place', () => {
    const before = snapshot();
    deleteDevice(before.devices[0].id);
    expect(state().devices).toHaveLength(1);
    expect(state().cables).toHaveLength(0);
    expect(useUiStore.getState().toasts[0].message).toBe(`${before.devices[0].hostname} deleted`);
    undo();
    expect(snapshot()).toEqual(before);
  });

  it('brings back a cable', () => {
    const before = snapshot();
    deleteCables(['c1']);
    expect(state().cables).toHaveLength(0);
    undo();
    expect(snapshot()).toEqual(before);
  });

  it('leaves another network alone', () => {
    deleteDevice(state().devices[0].id);
    useNetworkStore.setState({ devices: [], cables: [] });
    undo();
    expect(state().devices).toHaveLength(0);
    expect(useUiStore.getState().toasts[0].type).toBe('error');
  });

  it('keeps a port shut that was shut after the deletion', () => {
    const [a, b] = state().devices;
    deleteDevice(a.id);
    useNetworkStore.setState({
      devices: state().devices.map((d) => ({ ...d, ports: d.ports.map((p) => ({ ...p, config: { ...p.config, enabled: false } })) })),
    });
    undo();
    const port = state().devices.find((d) => d.id === b.id)!.ports[0];
    expect(port).toMatchObject({ connectedCableId: 'c1', status: 'down' });
  });
});
