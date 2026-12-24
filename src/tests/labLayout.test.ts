import { describe, expect, it } from 'vitest';
import { rendersOnlyVisible, topologyGrew } from '../utils/topology/replaced';

describe('loading a lab', () => {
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
