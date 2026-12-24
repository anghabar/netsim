/**
 * Size of the device name on a card. When the canvas zooms out, the name grows in
 * canvas pixels so that it stays readable on screen. The card itself does not change.
 */
export type ZoomTier = 'near' | 'mid' | 'far' | 'farthest';

/** Below this zoom the normal 14 px name is under 12 px on screen. */
export const MID_ZOOM = 0.86;
export const FAR_ZOOM = 0.5;
export const FARTHEST_ZOOM = 0.25;

export const NAME_FONT_SIZE: Record<Exclude<ZoomTier, 'near'>, number> = {
  mid: 24,
  far: 48,
  farthest: 90,
};

/** Average width of an upper case letter in the card font, as a fraction of the font size. */
const LETTER_WIDTH = 0.72;

export function zoomTier(zoom: number): ZoomTier {
  if (zoom < FARTHEST_ZOOM) return 'farthest';
  if (zoom < FAR_ZOOM) return 'far';
  if (zoom < MID_ZOOM) return 'mid';
  return 'near';
}

/** The tier's size, made smaller when a long name would not fit in the room it has. */
export function nameFontSize(tier: Exclude<ZoomTier, 'near'>, length: number, room: number): number {
  return Math.min(NAME_FONT_SIZE[tier], Math.floor(room / (Math.max(length, 1) * LETTER_WIDTH)));
}
