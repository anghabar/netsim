import { describe, expect, it } from 'vitest';
import { panelSide } from '../utils/panelSide';

describe('tool panel placement', () => {
  it('leaves the console visible', () => {
    expect(panelSide(0)).toBe('right');
    expect(panelSide(2)).toBe('left');
  });
});
