import { describe, expect, it } from 'vitest';
import { rendersOnlyVisible, topologyGrew } from '../utils/topology/replaced';
import { buildLab, readLab } from './features/guided-labs/fixtures';

describe('loading a lab', () => {
  it('places the devices apart', () => {
    const { devices } = buildLab(readLab('vlans-and-trunks'));
    for (const a of devices) {
      const covering = devices.filter(
        (b) => Math.abs(a.position.x - b.position.x) < 880 && Math.abs(a.position.y - b.position.y) < 500,
      );
      expect(covering).toEqual([a]);
    }
  });

  it('draws every device of a small topology, so fitting the view includes it', () => {
    expect(rendersOnlyVisible(12)).toBe(false);
    expect(rendersOnlyVisible(150)).toBe(true);
  });

  it('asks for a new view when devices appear, not when one is removed', () => {
    expect(topologyGrew([''], [''])).toBe(false);
    expect(topologyGrew([''], ['a'])).toBe(true);
    expect(topologyGrew(['a'], ['a', 'b'])).toBe(true);
    expect(topologyGrew(['a', 'b'], ['a'])).toBe(false);
  });
});
