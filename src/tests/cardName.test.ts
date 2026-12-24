import { describe, expect, it } from 'vitest';
import { NAME_FONT_SIZE, nameFontSize, zoomTier } from '../utils/cardName';

describe('device name size when zoomed out', () => {
  it('changes only at the thresholds', () => {
    expect([1, 0.86, 0.85, 0.5, 0.49, 0.25, 0.24].map(zoomTier)).toEqual([
      'near', 'near', 'mid', 'mid', 'far', 'far', 'farthest',
    ]);
  });

  // Zooms at which the quick topologies fit on 1920, 1440 and 390 px wide windows.
  it.each([0.8, 0.642, 0.527, 0.408, 0.286, 0.134])('is at least 12 px on screen at zoom %s', (zoom) => {
    const tier = zoomTier(zoom);
    if (tier === 'near') throw new Error('expected a zoomed tier');
    // Three letters in the narrowest room a card gives the name.
    expect(nameFontSize(tier, 3, 210) * zoom).toBeGreaterThanOrEqual(12);
  });

  it('shrinks a long name to the room it has', () => {
    expect(nameFontSize('farthest', 'CORE-SWITCH'.length, 210)).toBeLessThan(NAME_FONT_SIZE.farthest);
    expect(nameFontSize('mid', 3, 210)).toBe(NAME_FONT_SIZE.mid);
  });
});
