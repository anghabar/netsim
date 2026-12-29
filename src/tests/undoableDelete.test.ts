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

  it('puts back that deletion after a later move', () => {
    const [a, b] = state().devices;
    const before = snapshot();
    deleteDevice(a.id);
    state().updateDevicePosition(b.id, { x: 360, y: 40 });
    undo();
    expect(state().devices.map((device) => device.id).sort()).toEqual(before.devices.map((device) => device.id).sort());
    expect(state().cables).toHaveLength(1);
    expect(state().devices.find((device) => device.id === b.id)?.position).toEqual({ x: 360, y: 40 });
  });

  it('puts back the first deletion after a second one', () => {
    const [a, b] = state().devices;
    deleteDevice(a.id);
    const first = useUiStore.getState().toasts[0];
    deleteDevice(b.id);
    useUiStore.getState().removeToast(first.id);
    first.action!.run();
    expect(state().devices.map((device) => device.id)).toEqual([a.id]);
    expect(state().cables).toHaveLength(0);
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

  it('puts back the second device after the first notice restored the first', () => {
    const [a, b] = state().devices;
    deleteDevice(a.id);
    const first = useUiStore.getState().toasts[0];
    deleteDevice(b.id);
    const second = useUiStore.getState().toasts[0];
    useUiStore.getState().removeToast(first.id);
    first.action!.run();
    expect(state().devices.map((device) => device.id)).toEqual([a.id]);
    useUiStore.getState().removeToast(second.id);
    second.action!.run();
    expect(state().devices.map((device) => device.id).sort()).toEqual([a.id, b.id].sort());
    expect(state().cables).toHaveLength(1);
  });

  it('after a redo, the notice puts back the newest configuration of a device', () => {
    state().clearMapHistory();
    const [a] = state().devices;
    deleteDevice(a.id);
    const notice = useUiStore.getState().toasts[0];
    expect(state().undoMap()).toBe(true);
    state().updateDevice(a.id, { hostname: 'CONFIGURED' });
    expect(state().redoMap()).toBe(true);
    useUiStore.getState().removeToast(notice.id);
    notice.action!.run();
    expect(state().devices.find((device) => device.id === a.id)?.hostname).toBe('CONFIGURED');
    expect(state().mapCanUndo).toBe(false);
  });

  it('after a redo, the notice puts back the newest state of a cable', () => {
    state().clearMapHistory();
    deleteCables(['c1']);
    const notice = useUiStore.getState().toasts[0];
    expect(state().undoMap()).toBe(true);
    useNetworkStore.setState({
      cables: state().cables.map((cable) => (cable.id === 'c1' ? { ...cable, type: 'fiber' as const } : cable)),
    });
    expect(state().redoMap()).toBe(true);
    expect(state().cables).toHaveLength(0);
    useUiStore.getState().removeToast(notice.id);
    notice.action!.run();
    expect(state().cables).toEqual([expect.objectContaining({ id: 'c1', type: 'fiber' })]);
    expect(state().mapCanUndo).toBe(false);
  });
});
