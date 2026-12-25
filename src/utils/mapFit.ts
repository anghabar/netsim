import { CONTROLS_WIDTH, viewportInArea, type Box, type Insets } from './canvasFit';

/** A button that floats over the map carries this attribute. */
export const MAP_FLOAT = '[data-map-float]';

type View = { x: number; y: number; zoom: number };

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

/**
 * The view that shows every card clear of the zoom buttons and of the floating buttons.
 * `floats` and `cards` use canvas and map coordinates.
 */
export function clearView(
  bounds: Box,
  width: number,
  height: number,
  insets: Insets,
  floats: readonly Box[],
  cards: readonly Box[],
): View | null {
  // Panels that leave almost nothing are ignored, but the zoom buttons stay where they are.
  const wide = width - insets.left - insets.right >= 200;
  const free = wide
    ? { left: Math.max(insets.left, CONTROLS_WIDTH), right: insets.right }
    : { left: CONTROLS_WIDTH, right: 0 };
  const view = viewportInArea(bounds, width, height, free);
  if (!view) return null;
  const onScreen = cards.map((card) => ({
    x: card.x * view.zoom + view.x,
    y: card.y * view.zoom + view.y,
    width: card.width * view.zoom,
    height: card.height * view.zoom,
  }));
  const covered = floats.filter((float) => onScreen.some((card) => overlaps(card, float)));
  if (covered.length === 0) return view;
  const clearance = height - Math.min(...covered.map((float) => float.y)) + 8;
  return viewportInArea(bounds, width, height, free, true, clearance) ?? view;
}
