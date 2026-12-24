import { describe, expect, it } from 'vitest';
import { buildQuickTopology } from '../../../features/quick-topologies/domain/buildQuickTopology';
import { QUICK_TOPOLOGIES } from '../../../features/quick-topologies/domain/catalog';
import { deviceFactory } from '../../../store/slices/createTopologySlice';
import { showsMiniMap, viewportAboveMiniMap } from '../../../utils/canvasFit';
import { CARD_HEIGHT, cardWidth } from '../../../utils/cardSize';
import { INSPECTOR_MIN_TOP, inspectorBounds } from '../../../utils/inspectorLayout';
import type { NetworkDevice } from '../../../types/NetworkTypes';

const MIN_GAP = 60;

const cardHeight = (device: NetworkDevice): number =>
  device.type === 'PC' ? CARD_HEIGHT.host : device.type === 'Router' ? CARD_HEIGHT.router : CARD_HEIGHT.switch;

describe('quick topology layout', () => {
  it('leaves a clear gap between every pair of drawn cards', () => {
    for (const definition of QUICK_TOPOLOGIES) {
      let next = 0;
      const ids = () => `id-${(next += 1)}`;
      const built = buildQuickTopology(definition, {
        ids,
        createDevice: (model, position) => deviceFactory(model, position, { ids, random: () => 0.5 }),
      });
      if (!built.ok) throw new Error(built.error.detail);
      const boxes = built.value.devices.map((device) => ({
        name: device.hostname,
        x: device.position.x,
        y: device.position.y,
        width: cardWidth(device),
        height: cardHeight(device),
      }));
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
          const [a, b] = [boxes[i], boxes[j]];
          const gapX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
          const gapY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
          expect(Math.max(gapX, gapY), `${definition.id}: ${a.name} and ${b.name}`).toBeGreaterThanOrEqual(MIN_GAP);
        }
      }
    }
  });
});

describe('canvas fit', () => {
  const bounds = { x: 0, y: 80, width: 1880, height: 1400 };

  it('hides the minimap on a narrow canvas', () => {
    expect(showsMiniMap(639)).toBe(false);
    expect(showsMiniMap(640)).toBe(true);
    expect(viewportAboveMiniMap(bounds, 277, 844)).toBeNull();
  });

  it('keeps the topology between the control hub and the minimap', () => {
    const view = viewportAboveMiniMap(bounds, 1087, 900);
    if (!view) throw new Error('expected a viewport');
    expect(bounds.y * view.zoom + view.y).toBeGreaterThanOrEqual(80);
    expect((bounds.y + bounds.height) * view.zoom + view.y).toBeLessThanOrEqual(700);
    expect(bounds.x * view.zoom + view.x).toBeGreaterThanOrEqual(0);
    expect((bounds.x + bounds.width) * view.zoom + view.x).toBeLessThanOrEqual(1087);
  });
});

describe('node inspector bounds', () => {
  it('fits inside a 390 px screen from desktop-saved, left-docked and right-docked positions', () => {
    for (const savedX of [-50, 0, 24, 380, 1200]) {
      const box = inspectorBounds({ x: savedX, y: 80 }, 390, 844);
      expect(box.left).toBeGreaterThanOrEqual(8);
      expect(box.width).toBeLessThanOrEqual(390 - 16);
      expect(box.left + box.width).toBeLessThanOrEqual(390 - 8);
    }
  });

  it('shrinks width on viewports narrower than the default 360 px inspector', () => {
    const box = inspectorBounds({ x: 500, y: 80 }, 320, 640);
    expect(box.left).toBe(8);
    expect(box.width).toBe(304);
    expect(box.left + box.width).toBe(312);
  });

  it('starts below the control hub and ends inside the window', () => {
    for (const savedY of [-20, 0, 80, 500, 5000]) {
      const box = inspectorBounds({ x: 8, y: savedY }, 1440, 900);
      expect(box.top).toBeGreaterThanOrEqual(INSPECTOR_MIN_TOP);
      expect(box.top + box.maxHeight).toBeLessThanOrEqual(900 - 8);
    }
  });
});
