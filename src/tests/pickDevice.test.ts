import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { useNetworkStore } from '../store/useNetworkStore';
import { useUiStore } from '../store/useUiStore';
import { pickDevice } from '../utils/pickDevice';

const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

describe('picking a device on the map', () => {
  beforeEach(() => {
    useUiStore.setState({ picked: null });
    useNetworkStore.setState({ selectedPort: null });
  });

  it('is told again when the same device is picked after the console of another', () => {
    pickDevice('a');
    const first = useUiStore.getState().picked;
    useNetworkStore.setState({ activeConsoleId: 'b' });
    pickDevice('a');
    expect(useUiStore.getState().picked).toEqual({ id: 'a' });
    expect(useUiStore.getState().picked).not.toBe(first);
  });

  it('lets go of a port of another device, not of its own', () => {
    useNetworkStore.setState({ selectedPort: { deviceId: 'b', portId: 'p' } });
    pickDevice('b');
    expect(useNetworkStore.getState().selectedPort).not.toBeNull();
    pickDevice('a');
    expect(useNetworkStore.getState().selectedPort).toBeNull();
  });

  it('happens on a click and on Enter, not only when the selection changes', () => {
    const canvas = read('components/UI/SimulatorCanvas.tsx');
    expect(canvas).toContain('onNodeClick={(_event, node) => onPickDevice(node.id)}');
    expect(canvas).toContain("classList.contains('react-flow__node')) onPickDevice(");
    expect(read('App.tsx')).toContain('onPickDevice={pickDevice}');
  });

  it('names on the delete button the device it deletes', () => {
    expect(read('components/Inspector.tsx')).toContain('Delete {dev.hostname}');
  });
});
