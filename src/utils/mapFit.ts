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
  bottomClearance = 0,
): View | null {
  // Panels that leave almost nothing are ignored, but the zoom buttons stay where they are.
  const wide = width - insets.left - insets.right >= 200;
  const free = wide
    ? { left: Math.max(insets.left, CONTROLS_WIDTH), right: insets.right }
    : { left: CONTROLS_WIDTH, right: 0 };
  const view = viewportInArea(bounds, width, height, free, true, bottomClearance);
  if (!view) return null;
  const onScreen = cards.map((card) => ({
    x: card.x * view.zoom + view.x,
    y: card.y * view.zoom + view.y,
    width: card.width * view.zoom,
    height: card.height * view.zoom,
  }));
  const covered = floats.filter((float) => onScreen.some((card) => overlaps(card, float)));
  if (covered.length === 0) return view;
  const clearance = Math.max(bottomClearance, height - Math.min(...covered.map((float) => float.y)) + 8);
  return viewportInArea(bounds, width, height, free, true, clearance) ?? view;
}

/** The height of the name row of a card, in map units. */
export const HEADER_HEIGHT = 44;

/** Moves the view down until no name row lies under the floating button. */
export function clearHeaders(view: View, cards: readonly Box[], button: Box): View {
  let moved = view;
  for (let turn = 0; turn <= cards.length; turn += 1) {
    const covered = cards
      .map((card) => ({
        x: card.x * moved.zoom + moved.x,
        y: card.y * moved.zoom + moved.y,
        width: card.width * moved.zoom,
        height: HEADER_HEIGHT * moved.zoom,
      }))
      .find((header) => overlaps(header, button));
    if (!covered) break;
    moved = { ...moved, y: moved.y + button.y + button.height + 8 - covered.y };
  }
  return moved;
}
