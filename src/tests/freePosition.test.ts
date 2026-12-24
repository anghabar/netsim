import { describe, expect, it } from 'vitest';
import { freePosition } from '../utils/topology/freePosition';

describe('devices added by a click', () => {
  it('do not land on each other', () => {
    const placed: { x: number; y: number }[] = [];
    for (let i = 0; i < 7; i += 1) placed.push(freePosition(placed));
    for (const a of placed) {
      expect(placed.filter((b) => Math.abs(a.x - b.x) < 880 && Math.abs(a.y - b.y) < 400)).toEqual([a]);
    }
  });
});
