import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReactFlowProvider } from 'reactflow';
import { describe, expect, it } from 'vitest';
import { NetworkNode } from '../components/NetworkNode';
import { createNetworkStore } from '../store/useNetworkStore';
import { PHONE_MIN_ZOOM, panelInsets, viewportInArea } from '../utils/canvasFit';
import { boxesOverlap } from '../utils/inspectorBox';
import { menuLeft } from '../utils/menuPlace';
import { hasPortAlarm, portState } from '../utils/portState';

const source = (path: string): string => readFileSync(join(__dirname, '..', path), 'utf8');

describe('the map stays visible beside the panels', () => {
  // 1440 x 900: the lab panel ends at 448, the console starts at 840, the canvas starts at 352.
  const canvas = { x: 352, y: 0, width: 1088, height: 900 };
  const labPanel = { x: 0, y: 0, width: 448, height: 900 };
  const consolePanel = { x: 840, y: 80, width: 600, height: 820 };

  it('takes the panels off the sides they lie on', () => {
    expect(panelInsets(canvas, [labPanel, consolePanel])).toEqual({ left: 96, right: 600 });
    expect(panelInsets(canvas, [{ x: 0, y: 0, width: 300, height: 900 }])).toEqual({ left: 0, right: 0 });
  });

  it('fits the whole topology between them', () => {
    const bounds = { x: 100, y: 100, width: 1300, height: 1400 };
    const view = viewportInArea(bounds, 1088, 900, { left: 96, right: 600 })!;
    expect(canvas.x + bounds.x * view.zoom + view.x).toBeGreaterThanOrEqual(448);
    expect(canvas.x + (bounds.x + bounds.width) * view.zoom + view.x).toBeLessThanOrEqual(840);
    expect(bounds.y * view.zoom + view.y).toBeGreaterThanOrEqual(80);
  });

  it('uses the whole canvas when the panels leave nothing, as on a phone', () => {
    const bounds = { x: 0, y: 0, width: 900, height: 900 };
    expect(viewportInArea(bounds, 280, 844, { left: 0, right: 280 })).toEqual(viewportInArea(bounds, 280, 844));
  });

  it('knows when the inspector lies over the minimap', () => {
    const miniMap = { x: 1176, y: 716, width: 240, height: 160 };
    expect(boxesOverlap({ x: 1060, y: 80, width: 360, height: 760 }, miniMap)).toBe(true);
    expect(boxesOverlap({ x: 468, y: 80, width: 360, height: 760 }, miniMap)).toBe(false);
  });
});

describe('no false alarms', () => {
  const card = (cabledDown: boolean): string => {
    const store = createNetworkStore();
    const { id } = (store.getState() as any).addDevice('Huawei-AR617');
    const data = store.getState().devices.find((device) => device.id === id)!;
    if (cabledDown) data.ports[0] = { ...data.ports[0], connectedCableId: 'c1', status: 'down' };
    return renderToStaticMarkup(createElement(ReactFlowProvider, null, createElement(NetworkNode, { data })));
  };

  it('calls a port without a cable unused', () => {
    expect(portState({ status: 'down', connectedCableId: null })).toBe('unused');
    expect(portState({ status: 'down', connectedCableId: 'c' })).toBe('down');
    expect(portState({ status: 'up', connectedCableId: 'c' })).toBe('up');
    expect(hasPortAlarm([])).toBe(false);
  });

  it('raises no alarm on a new device, and one when a cabled port is down', () => {
    expect(card(false)).not.toContain('>Alarm<');
    expect(card(true)).toContain('>Alarm<');
  });
});

describe('the colours of a map card', () => {
  it('shows a port that is up in green and keeps the delete button grey', () => {
    const store = createNetworkStore();
    const { id } = (store.getState() as any).addDevice('Huawei-AR617');
    const data = store.getState().devices.find((device) => device.id === id)!;
    data.ports[0] = { ...data.ports[0], connectedCableId: 'c1', status: 'up' };
    const html = renderToStaticMarkup(createElement(ReactFlowProvider, null, createElement(NetworkNode, { data })));
    // The socket takes its green from the state (styles/pixel.css), no longer from a Tailwind class.
    expect(html).toContain('data-state="up"');
    expect(source('styles/pixel.css')).toMatch(/\.net-port\[data-state='up'\] \{\s*--face: var\(--green\);/);
    expect(html).not.toMatch(/(?<!:)bg-amber-400/);
    expect(html).not.toContain('text-rose-500');
  });
});

describe('names, buttons and text', () => {
  it('writes plain words where a beginner reads them', () => {
    expect(source('components/Console.tsx')).toContain('Type a command, or ? for help');
    expect(source('components/UI/Sidebar.tsx')).toContain('Filter devices');
    for (const file of ['components/Console.tsx', 'components/UI/Sidebar.tsx']) {
      expect(source(file)).not.toMatch(/Establish command|Filter assets|TERMINAL_READY/);
    }
  });

  it('never breaks a word or a number of the console in the middle', () => {
    expect(source('components/Console.tsx')).not.toContain('break-all');
  });

  it('keeps the tools menu inside a 390 px screen', () => {
    expect(menuLeft(254, 192, 390)).toBe(190);
    expect(menuLeft(700, 192, 1440)).toBe(700);
  });
});

describe('the map fits again when a panel opens or closes', () => {
  it('counts the inspector as a panel on the right of a 1440 canvas', () => {
    const canvas = { x: 352, y: 0, width: 1088, height: 900 };
    const inspector = { x: 1060, y: 80, width: 360, height: 760 };
    expect(panelInsets(canvas, [inspector])).toEqual({ left: 0, right: 380 });
  });

  it('treats the inspector window as a map panel', () => {
    expect(source('components/Inspector.tsx')).toContain('data-map-panel');
  });

  it('fits again when the inspector opens or closes', () => {
    const fit = source('components/UI/FitOnNewDevice.tsx');
    expect(fit).toContain('useInspectorBox');
  });

  it('does not fit while the map is being dragged', () => {
    const fit = source('components/UI/FitOnNewDevice.tsx');
    expect(fit).toContain('mapDragging');
    const canvas = source('components/UI/SimulatorCanvas.tsx');
    expect(canvas).toContain('setMapDragging(true)');
    expect(canvas).toContain('setMapDragging(false)');
  });

  it('keeps the top tool bar clear of the tools side panel', () => {
    const panel = source('components/tools/FeaturePanelHost.tsx');
    expect(panel).not.toMatch(/fixed top-0/);
    expect(panel).toMatch(/top-20|top-24/);
  });
});
describe('the map on a phone', () => {
  it('opens a wide topology whole on a 390 px canvas', () => {
    const bounds = { x: 0, y: 0, width: 1880, height: 1400 };
    const view = viewportInArea(bounds, 390, 844)!;
    expect(view.zoom * bounds.width).toBeLessThanOrEqual(390);
    // The close view that "Zoom to devices" goes to stays at a readable size.
    expect(PHONE_MIN_ZOOM).toBe(1);
  });

  it('makes each terminal button at least 44 px and keeps the side bar at the bottom', () => {
    const canvas = source('components/UI/SimulatorCanvas.tsx');
    expect(canvas).toMatch(/Open console[\s\S]*44px|44px[\s\S]*Open console/);
    expect(source('App.tsx')).toContain('flex-col-reverse');
    expect(source('components/UI/Sidebar.tsx')).toContain('SIDEBAR_FRAME_PHONE');
    expect(source('components/UI/Sidebar.tsx')).toContain('foldsToBottom');
  });
});


describe('a phone browser', () => {
  it('has the console button of a switch at the left end of its header', () => {
    expect(source('components/NetworkNode.tsx')).toContain("'flex items-center max-md:order-first'");
  });

  it('gets the height it shows, so its own bar does not cover the foot', () => {
    expect(source('index.css')).toContain('--screen-h: 100dvh');
    for (const file of ['App.tsx', 'main.tsx', 'components/ErrorBoundary.tsx']) {
      expect(source(file)).not.toMatch(/(?<![\w[-])(min-)?h-screen/);
    }
    expect(source('components/Inspector.tsx')).not.toContain('100vh');
  });
});
