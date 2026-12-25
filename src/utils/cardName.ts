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

/** The tallest name the header of a switch or router holds with room above and below. */
export const HEADER_FONT_MAX = 34;

/** Below this zoom the 32 px terminal button of a card is under 24 px on screen. */
export const SMALL_BUTTON_ZOOM = 0.75;

/** Room for the name in the body of a host card, in canvas pixels. */
export const HOST_NAME_ROOM = 232;

/**
 * Width of an upper case name as a multiple of the font size. It assumes a wide heavy font,
 * so that the name is still whole where the preferred font is not installed.
 */
export function nameWidthEm(name: string): number {
  let em = 0;
  for (const letter of name) {
    if (letter === 'W') em += 1.12;
    else if (letter === 'M') em += 1.02;
    else if (/[0-9]/.test(letter)) em += 0.72;
    else if (/[IJ .,:_-]/.test(letter)) em += 0.5;
    else em += 0.86;
  }
  return em;
}

export function zoomTier(zoom: number): ZoomTier {
  if (zoom < FARTHEST_ZOOM) return 'farthest';
  if (zoom < FAR_ZOOM) return 'far';
  if (zoom < MID_ZOOM) return 'mid';
  return 'near';
}

/** The tier's size, made smaller when a long name would not fit in the room it has. */
export function nameFontSize(tier: Exclude<ZoomTier, 'near'>, name: string, room: number): number {
  return Math.min(NAME_FONT_SIZE[tier], Math.floor(room / Math.max(nameWidthEm(name), 1)));
}

/**
 * The alarm badge of a card header is a dot and the word "Alarm". It is drawn only
 * while the word can be read; zoomed out, the ALM light of the card shows the alarm.
 * A host card has no room for it beside its cable.
 */
export function showsAlarmBadge(hasAlarm: boolean, tier: ZoomTier, isHost: boolean): boolean {
  return hasAlarm && !isHost && (tier === 'near' || tier === 'mid');
}
