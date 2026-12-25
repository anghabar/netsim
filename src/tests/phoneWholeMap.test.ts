import { describe, expect, it } from 'vitest';
import { PHONE_CONTROLS_WIDTH, viewportInArea } from '../utils/canvasFit';
import { nodeBounds } from '../utils/nodeBounds';

describe('the whole map on a phone', () => {
  const nodes = [
    { position: { x: 0, y: 0 }, width: 200, height: 100 },
    { position: { x: 900, y: 300 }, width: 200, height: 100 },
  ];

  it('holds every device to the right of the zoom buttons', () => {
    const bounds = nodeBounds(nodes)!;
    const view = viewportInArea(bounds, 390, 700, { left: PHONE_CONTROLS_WIDTH, right: 0 }, false, 0)!;
    expect(bounds.x * view.zoom + view.x).toBeGreaterThanOrEqual(PHONE_CONTROLS_WIDTH);
    expect((bounds.x + bounds.width) * view.zoom + view.x).toBeLessThanOrEqual(390);
    expect(view.zoom).toBeLessThan(1);
  });

  it('waits until every card is measured', () => {
    expect(nodeBounds([{ position: { x: 0, y: 0 } }])).toBeNull();
    expect(nodeBounds([])).toBeNull();
  });
});
