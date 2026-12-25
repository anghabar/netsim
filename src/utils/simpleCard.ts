/** Below this zoom the names of a card are under 11 px on screen. */
export const SIMPLE_CARD_ZOOM = 0.75;

export const simpleCardAt = (zoom: number): boolean => zoom < SIMPLE_CARD_ZOOM;
