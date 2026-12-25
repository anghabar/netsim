import { describe, expect, it } from 'vitest';
import { placeLabels, shortPortName, type CableLabel } from '../utils/topology/cableNames';

const label = (key: string, x: number): CableLabel => ({ key, x, y: 100, text: 'GE0/0/24', side: 'down' });

describe('the names at the ends of the cables', () => {
  it('keep one size on screen at any zoom', () => {
    for (const zoom of [0.25, 0.6, 1.5]) {
      const [placed] = placeLabels([label('a', 0)], zoom);
      expect(placed.height * zoom).toBeCloseTo(14);
    }
  });

  it('never cover one another, and the one with no room is left out', () => {
    const placed = placeLabels([label('a', 0), label('b', 1), label('c', 2), label('d', 3), label('e', 4)], 1);
    expect(placed.length).toBeLessThan(5);
    for (const a of placed) {
      for (const b of placed) {
        if (a === b) continue;
        const apart = a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;
        expect(apart).toBe(true);
      }
    }
  });

  it('shortens the kind of the port', () => {
    expect(shortPortName('GE0/0/24')).toBe('G0/0/24');
    expect(shortPortName('XGE0/0/1')).toBe('X0/0/1');
  });
});
