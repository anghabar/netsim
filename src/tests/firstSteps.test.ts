import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createNetworkStore } from '../store/useNetworkStore';
import { LAB_LISTINGS } from '../features/guided-labs/domain/catalog';

const source = (path: string): string => readFileSync(join(__dirname, '..', path), 'utf8');

describe('first steps on the empty canvas', () => {
  it('names one switch model and says the model does not matter for this first try', () => {
    const hint = source('components/UI/EmptyCanvasHint.tsx');
    expect(hint).toContain('Huawei S5700-28TP');
    expect(hint).toMatch(/does not matter|any other switch/i);
  });

  it('puts a button to the first lab in the hint', () => {
    const hint = source('components/UI/EmptyCanvasHint.tsx');
    expect(hint).toContain('LAB_LISTINGS');
    expect(hint).toMatch(/first lab/i);
    expect(LAB_LISTINGS[0].id.length).toBeGreaterThan(0);
    expect(hint).toContain('pointer-events-auto');
  });

  it('uses the same PC address command as the labs', () => {
    const hint = source('components/UI/EmptyCanvasHint.tsx');
    expect(hint).toContain('ip set');
    expect(hint).not.toContain('ip address');
    expect(source('../public/labs/same-subnet-hosts.json')).toContain('ip set');
  });

  it('tells the same two ways of joining ports as the Keys panel', () => {
    const hint = source('components/UI/EmptyCanvasHint.tsx');
    const keys = source('components/HotkeysModal.tsx');
    for (const text of [hint, keys]) {
      expect(text).toMatch(/[Cc]lick a port/);
      expect(text).toMatch(/[Dd]rag from/);
    }
  });

  it('does not open the console when a device is added', () => {
    expect(source('hooks/useTopologyActions.ts')).not.toContain('openConsole(newDevice.id)');
  });

  it('still joins two ports by clicking one and then the other', () => {
    const store = createNetworkStore();
    const pc = (store.getState() as any).addDevice('PC');
    const sw = (store.getState() as any).addDevice('Huawei-S5700-28TP');
    const pcPort = store.getState().devices.find((device) => device.id === pc.id)!.ports[0];
    const swPort = store.getState().devices.find((device) => device.id === sw.id)!.ports[0];
    store.getState().onPortClick(pc.id, pcPort.id);
    store.getState().onPortClick(sw.id, swPort.id);
    expect(store.getState().cables).toHaveLength(1);
  });

  it('still joins two ports by dragging from one to the other', () => {
    expect(source('components/UI/SimulatorCanvas.tsx')).toContain('addCable');
    expect(source('components/UI/SimulatorCanvas.tsx')).toContain('onConnect');
  });
});
