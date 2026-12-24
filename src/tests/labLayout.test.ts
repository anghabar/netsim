import { describe, expect, it } from 'vitest';
import { topologyReplaced } from '../utils/topology/replaced';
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

  it('asks for a new view only when the whole topology changes', () => {
    expect(topologyReplaced([''], ['a', 'b'])).toBe(true);
    expect(topologyReplaced(['a', 'b'], ['a', 'b', 'c'])).toBe(false);
    expect(topologyReplaced(['a', 'b'], ['c', 'd'])).toBe(true);
  });
});
