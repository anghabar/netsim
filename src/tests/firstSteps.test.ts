import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { EmptyCanvasHint } from '../components/UI/EmptyCanvasHint';
import { hotkeyGroups } from '../components/HotkeysModal';
import { useTopologyActions } from '../hooks/useTopologyActions';
import { getActiveLab, setActiveLab, subscribeActiveLab } from '../features/guided-labs/domain/activeLab';
import { LAB_LISTINGS, type LabFetcher, type LabListing } from '../features/guided-labs/domain/catalog';
import { saveActiveLab } from '../features/guided-labs/domain/progress';
import { FIRST_GUIDED_LAB_ID, openFirstGuidedLab } from '../features/guided-labs/openFirstLab';
import { createNetworkStore, useNetworkStore } from '../store/useNetworkStore';
import { labFilePath, readLabText } from './features/guided-labs/fixtures';

const hintHtml = (): string => renderToStaticMarkup(createElement(EmptyCanvasHint));

const labFetcher: LabFetcher = async (url) => {
  const id = url.split('/').pop()?.replace(/\.json$/, '') ?? '';
  try {
    const text = readLabText(id);
    return { ok: true, text: async () => text };
  } catch {
    return { ok: false, text: async () => '' };
  }
};

const resetVisit = (): void => {
  const state = useNetworkStore.getState();
  setActiveLab(null);
  saveActiveLab(state.runtime.storage, null);
  state.closeToolPanel();
  state.replaceTopology({ devices: [], cables: [] });
};

afterEach(() => {
  resetVisit();
});

describe('first steps on the empty canvas', () => {
  it('names one switch model and says the model does not matter for this first try', () => {
    const html = hintHtml();
    expect(html).toContain('Huawei S5700-28TP');
    expect(html).toMatch(/does not matter|any other switch/i);
  });

  it('puts a button to the first lab in the hint', () => {
    const html = hintHtml();
    expect(html).toMatch(/first lab/i);
    expect(html).toContain(`data-lab="${FIRST_GUIDED_LAB_ID}"`);
    expect(html).toContain('pointer-events-auto');
    expect(LAB_LISTINGS.some((listing) => listing.id === FIRST_GUIDED_LAB_ID)).toBe(true);
  });

  it('opens the first lab by its id, not by its place in the list', async () => {
    const requested: string[] = [];
    const fetcher: LabFetcher = async (url, init) => {
      requested.push(url);
      return labFetcher(url, init);
    };
    const reordered: LabListing[] = [
      LAB_LISTINGS.find((listing) => listing.id === 'spanning-tree-root')!,
      ...LAB_LISTINGS.filter((listing) => listing.id !== 'spanning-tree-root'),
    ];
    expect(reordered[0].id).not.toBe(FIRST_GUIDED_LAB_ID);

    const opened = await openFirstGuidedLab(fetcher, '/', reordered);
    expect(opened).toBe(true);
    expect(requested.some((url) => url.endsWith(`/labs/${FIRST_GUIDED_LAB_ID}.json`))).toBe(true);
    expect(requested.some((url) => url.endsWith('/labs/spanning-tree-root.json'))).toBe(false);
    expect(getActiveLab()?.id).toBe(FIRST_GUIDED_LAB_ID);
    expect(useNetworkStore.getState().devices.length).toBeGreaterThan(0);
    expect(useNetworkStore.getState().activeToolPanel).toBe('guided-labs');
  });

  it('starts the first lab even when the labs panel is already open', async () => {
    useNetworkStore.getState().openToolPanel('guided-labs');
    let notices = 0;
    const stop = subscribeActiveLab(() => {
      notices += 1;
    });
    const opened = await openFirstGuidedLab(labFetcher, '/');
    stop();
    expect(opened).toBe(true);
    expect(useNetworkStore.getState().activeToolPanel).toBe('guided-labs');
    expect(getActiveLab()?.id).toBe(FIRST_GUIDED_LAB_ID);
    expect(notices).toBeGreaterThan(0);
  });

  it('uses the same PC address command as the labs', () => {
    const html = hintHtml();
    expect(html).toContain('ip set');
    expect(html).not.toContain('ip address');
    expect(readFileSync(labFilePath('same-subnet-hosts'), 'utf8')).toContain('ip set');
  });

  it('tells the same two ways of joining ports as the Keys panel', () => {
    const html = hintHtml();
    expect(html).toMatch(/[Cc]lick a port/);
    expect(html).toMatch(/[Dd]rag from/);
    const devices = hotkeyGroups.find((group) => group.title === 'Devices');
    const text = (devices?.shortcuts ?? []).map((shortcut) => shortcut.description).join(' ');
    expect(text).toMatch(/[Cc]lick a port/);
    expect(text).toMatch(/[Dd]rag from/);
  });

  it('does not open the console when a device is added', () => {
    const Probe = () => {
      const { handleAddDevice } = useTopologyActions();
      handleAddDevice('PC');
      return null;
    };
    renderToStaticMarkup(createElement(Probe));
    const state = useNetworkStore.getState();
    expect(state.devices).toHaveLength(1);
    expect(state.openConsoleIds).toHaveLength(0);
    expect(state.activeConsoleId).toBeNull();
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
    const store = createNetworkStore();
    const pc = (store.getState() as any).addDevice('PC');
    const sw = (store.getState() as any).addDevice('Huawei-S5700-28TP');
    const pcPort = store.getState().devices.find((device) => device.id === pc.id)!.ports[0];
    const swPort = store.getState().devices.find((device) => device.id === sw.id)!.ports[0];
    store.getState().addCable({
      id: 'cable-1',
      sourceDeviceId: pc.id,
      sourcePortId: pcPort.id,
      targetDeviceId: sw.id,
      targetPortId: swPort.id,
      type: 'copper',
    });
    expect(store.getState().cables).toHaveLength(1);
  });
});
