import { beforeEach, describe, expect, it } from 'vitest';
import { deleteCables, deleteDevice } from '../store/undoableDelete';
import { useNetworkStore } from '../store/useNetworkStore';

const state = () => useNetworkStore.getState();

describe('undo and redo of map changes', () => {
  beforeEach(() => {
    useNetworkStore.setState({ devices: [], cables: [] });
    state().clearMapHistory();
  });

  it('undoes and redoes adding a device', () => {
    const device = state().addDevice('PC', { x: 10, y: 20 });
    expect(state().devices).toHaveLength(1);
    expect(state().undoMap()).toBe(true);
    expect(state().devices).toHaveLength(0);
    expect(state().redoMap()).toBe(true);
    expect(state().devices.map((item) => item.id)).toEqual([device.id]);
  });

  it('undoes removing a device and its cable', () => {
    const a = state().addDevice('PC', { x: 1, y: 2 });
    const b = state().addDevice('PC', { x: 300, y: 2 });
    state().addCable({
      id: 'c1',
      sourceDeviceId: a.id,
      sourcePortId: a.ports[0].id,
      targetDeviceId: b.id,
      targetPortId: b.ports[0].id,
      type: 'copper',
    });
    deleteDevice(a.id);
    expect(state().devices).toHaveLength(1);
    expect(state().undoMap()).toBe(true);
    expect(state().devices).toHaveLength(2);
    expect(state().cables).toHaveLength(1);
  });

  it('undoes moving a device', () => {
    const device = state().addDevice('PC', { x: 10, y: 20 });
    state().updateDevicePosition(device.id, { x: 40, y: 50 });
    expect(state().devices[0].position).toEqual({ x: 40, y: 50 });
    state().undoMap();
    expect(state().devices[0].position).toEqual({ x: 10, y: 20 });
    state().redoMap();
    expect(state().devices[0].position).toEqual({ x: 40, y: 50 });
  });

  it('treats two separate moves as two undo steps', () => {
    const device = state().addDevice('PC', { x: 10, y: 20 });
    state().updateDevicePosition(device.id, { x: 40, y: 50 });
    state().updateDevicePosition(device.id, { x: 80, y: 90 });
    state().undoMap();
    expect(state().devices[0].position).toEqual({ x: 40, y: 50 });
    state().undoMap();
    expect(state().devices[0].position).toEqual({ x: 10, y: 20 });
  });

  it('records one drag as one undo step', () => {
    const device = state().addDevice('PC', { x: 10, y: 20 });
    state().beginMapMove([device.id]);
    state().updateDevicePosition(device.id, { x: 40, y: 50 });
    state().updateDevicePosition(device.id, { x: 80, y: 90 });
    state().endMapMove();
    expect(state().devices[0].position).toEqual({ x: 80, y: 90 });
    state().undoMap();
    expect(state().devices[0].position).toEqual({ x: 10, y: 20 });
    expect(state().devices).toHaveLength(1);
  });

  it('undoes two devices dragged together as one step', () => {
    const a = state().addDevice('PC', { x: 10, y: 20 });
    const b = state().addDevice('PC', { x: 200, y: 20 });
    state().beginMapMove([a.id, b.id]);
    state().updateDevicePosition(a.id, { x: 40, y: 50 });
    state().updateDevicePosition(b.id, { x: 230, y: 50 });
    state().updateDevicePosition(a.id, { x: 70, y: 80 });
    state().updateDevicePosition(b.id, { x: 260, y: 80 });
    state().endMapMove();
    state().undoMap();
    expect(state().devices.find((item) => item.id === a.id)?.position).toEqual({ x: 10, y: 20 });
    expect(state().devices.find((item) => item.id === b.id)?.position).toEqual({ x: 200, y: 20 });
  });

  it('clears map steps when a lab is left', () => {
    state().loadLabs();
    const lab = state().availableLabs[0];
    expect(lab).toBeDefined();
    state().startLab(lab.id);
    const device = state().devices[0];
    expect(device).toBeDefined();
    state().updateDevicePosition(device.id, { x: device.position.x + 40, y: device.position.y + 40 });
    expect(state().mapCanUndo).toBe(true);
    state().resetLab();
    expect(state().mapCanUndo).toBe(false);
    expect(state().mapCanRedo).toBe(false);
  });

  it('undoes adding a cable', () => {
    const a = state().addDevice('PC', { x: 1, y: 2 });
    const b = state().addDevice('PC', { x: 300, y: 2 });
    state().addCable({
      id: 'c1',
      sourceDeviceId: a.id,
      sourcePortId: a.ports[0].id,
      targetDeviceId: b.id,
      targetPortId: b.ports[0].id,
      type: 'copper',
    });
    expect(state().cables).toHaveLength(1);
    state().undoMap();
    expect(state().cables).toHaveLength(0);
    state().redoMap();
    expect(state().cables.map((cable) => cable.id)).toEqual(['c1']);
  });

  it('undoes removing a cable', () => {
    const a = state().addDevice('PC', { x: 1, y: 2 });
    const b = state().addDevice('PC', { x: 300, y: 2 });
    state().addCable({
      id: 'c1',
      sourceDeviceId: a.id,
      sourcePortId: a.ports[0].id,
      targetDeviceId: b.id,
      targetPortId: b.ports[0].id,
      type: 'copper',
    });
    deleteCables(['c1']);
    expect(state().cables).toHaveLength(0);
    state().undoMap();
    expect(state().cables).toHaveLength(1);
  });

  it('keeps only the last 50 map changes', () => {
    for (let step = 0; step < 51; step += 1) {
      state().addDevice('PC', { x: step, y: 0 });
    }
    expect(state().devices).toHaveLength(51);
    for (let step = 0; step < 50; step += 1) expect(state().undoMap()).toBe(true);
    expect(state().mapCanUndo).toBe(false);
    expect(state().devices).toHaveLength(1);
    expect(state().devices[0].position).toEqual({ x: 0, y: 0 });
  });

  it('clears the list when a file replaces the network', () => {
    state().addDevice('PC', { x: 4, y: 5 });
    expect(state().mapCanUndo).toBe(true);
    const loaded = state().replaceTopology({ devices: state().devices, cables: state().cables });
    expect(loaded.ok).toBe(true);
    expect(state().mapCanUndo).toBe(false);
    expect(state().mapCanRedo).toBe(false);
  });

  it('does not undo a console change', () => {
    const device = state().addDevice('PC', { x: 4, y: 5 });
    state().updateDevice(device.id, { hostname: 'PC9' });
    expect(state().devices[0].hostname).toBe('PC9');
    state().undoMap();
    expect(state().devices).toHaveLength(0);
  });

  it('still undoes the second deletion after the first notice restored the first device', async () => {
    const { deleteDevice } = await import('../store/undoableDelete');
    const { useUiStore } = await import('../store/useUiStore');
    useUiStore.setState({ toasts: [] });
    const a = state().addDevice('PC', { x: 1, y: 2 });
    const b = state().addDevice('PC', { x: 300, y: 2 });
    deleteDevice(a.id);
    const first = useUiStore.getState().toasts[0];
    deleteDevice(b.id);
    useUiStore.getState().removeToast(first.id);
    first.action!.run();
    expect(state().devices.map((device) => device.id)).toEqual([a.id]);
    expect(state().undoMap()).toBe(true);
    expect(state().devices.map((device) => device.id).sort()).toEqual([a.id, b.id].sort());
  });

  it('does not let a step that cannot apply block the ones under it', async () => {
    const { deleteDevice } = await import('../store/undoableDelete');
    const a = state().addDevice('PC', { x: 1, y: 2 });
    const b = state().addDevice('PC', { x: 300, y: 2 });
    deleteDevice(a.id);
    deleteDevice(b.id);
    const other = { ...a, id: 'kept', hostname: 'PC9' };
    useNetworkStore.setState({ devices: [other], cables: [] });
    expect(state().undoMap()).toBe(true);
    expect(state().undoMap()).toBe(true);
    expect(state().devices.some((device) => device.id === 'kept')).toBe(true);
  });

  it('brings back the configuration typed after a deletion was undone', async () => {
    const { deleteDevice } = await import('../store/undoableDelete');
    const device = state().addDevice('PC', { x: 4, y: 5 });
    deleteDevice(device.id);
    expect(state().undoMap()).toBe(true);
    state().updateDevice(device.id, { hostname: 'CONFIGURED' });
    expect(state().redoMap()).toBe(true);
    expect(state().devices).toHaveLength(0);
    expect(state().undoMap()).toBe(true);
    expect(state().devices[0]?.hostname).toBe('CONFIGURED');
  });

  it('keeps a held move as one step so an earlier deletion can still be undone', async () => {
    const { deleteDevice } = await import('../store/undoableDelete');
    const gone = state().addDevice('PC', { x: 1, y: 2 });
    const moved = state().addDevice('PC', { x: 10, y: 20 });
    deleteDevice(gone.id);
    state().beginMapMove([moved.id]);
    for (let step = 1; step <= 50; step += 1) {
      state().updateDevicePosition(moved.id, { x: 10 + step, y: 20 });
    }
    state().endMapMove();
    expect(state().undoMap()).toBe(true);
    expect(state().devices.find((device) => device.id === moved.id)?.position).toEqual({ x: 10, y: 20 });
    expect(state().undoMap()).toBe(true);
    expect(state().devices.some((device) => device.id === gone.id)).toBe(true);
  });
});
