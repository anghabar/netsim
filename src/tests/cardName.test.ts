import { describe, expect, it } from 'vitest';
import { HOST_NAME_ROOM, NAME_FONT_SIZE, nameFontSize, nameWidthEm, zoomTier } from '../utils/cardName';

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
    expect(nameFontSize(tier, 'PC1', HOST_NAME_ROOM) * zoom).toBeGreaterThanOrEqual(12);
  });

  // 94 px is less than the narrowest header of a switch or router card leaves for the name.
  it.each(['PC1', 'SW1', 'SERVER', 'CORE-SW1', 'WWWWWWWW', 'MMMMMMMM'])('keeps %s whole at every zoom', (name) => {
    for (const tier of ['mid', 'far', 'farthest'] as const) {
      for (const room of [HOST_NAME_ROOM, 120]) {
        const size = nameFontSize(tier, name, room);
        expect(size).toBeGreaterThanOrEqual(12);
        expect(size * nameWidthEm(name)).toBeLessThanOrEqual(room);
      }
    }
  });

  it('shrinks a long name to the room it has', () => {
    expect(nameFontSize('farthest', 'CORE-SWITCH', HOST_NAME_ROOM)).toBeLessThan(NAME_FONT_SIZE.farthest);
    expect(nameFontSize('mid', 'PC1', HOST_NAME_ROOM)).toBe(NAME_FONT_SIZE.mid);
  });
});
