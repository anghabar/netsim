import { describe, expect, it } from 'vitest';
import { cableScale, CONTROLS_WIDTH } from '../utils/canvasFit';
import { clearView } from '../utils/mapFit';
import { nodeBounds } from '../utils/nodeBounds';
import { simpleCardAt } from '../utils/simpleCard';

const nodes = [
  { position: { x: 0, y: 0 }, width: 200, height: 100 },
  { position: { x: 900, y: 1200 }, width: 200, height: 100 },
];
const cards = nodes.map((node) => ({ ...node.position, width: node.width, height: node.height }));

describe('the width of a cable', () => {
  it('is the same on the screen of a phone at any zoom, and follows the map on a wide canvas', () => {
    for (const zoom of [0.1, 0.35, 0.8, 1]) expect(2 * cableScale(390, zoom) * zoom).toBeCloseTo(2);
    expect(cableScale(390, 1.5)).toBe(1);
    expect(cableScale(1440, 0.35)).toBe(1);
    expect(cableScale(0, 0.35)).toBe(1);
  });
});

describe('the opening view of the map', () => {
  it('holds every device to the right of the zoom buttons on a phone', () => {
    const bounds = nodeBounds(nodes)!;
    const view = clearView(bounds, 390, 700, { left: 0, right: 0 }, [], cards)!;
    expect(bounds.x * view.zoom + view.x).toBeGreaterThanOrEqual(CONTROLS_WIDTH);
    expect((bounds.x + bounds.width) * view.zoom + view.x).toBeLessThanOrEqual(390);
    expect(view.zoom).toBeLessThan(1);
    expect(simpleCardAt(view.zoom)).toBe(true);
  });

  it('keeps a floating button off the devices', () => {
    const bounds = nodeBounds(nodes)!;
    const float = { x: 1000, y: 600, width: 180, height: 44 };
    const view = clearView(bounds, 1440, 800, { left: 0, right: 0 }, [float], cards)!;
    for (const card of cards) {
      const right = (card.x + card.width) * view.zoom + view.x;
      const bottom = (card.y + card.height) * view.zoom + view.y;
      const covered = right > float.x && card.x * view.zoom + view.x < float.x + float.width
        && bottom > float.y && card.y * view.zoom + view.y < float.y + float.height;
      expect(covered).toBe(false);
    }
  });

  it('waits until every card is measured', () => {
    expect(nodeBounds([{ position: { x: 0, y: 0 } }])).toBeNull();
    expect(nodeBounds([])).toBeNull();
  });
});
