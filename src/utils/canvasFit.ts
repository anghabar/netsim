/** Below this width the minimap would cover too much of the topology. */
export const MINIMAP_MIN_CANVAS_WIDTH = 640;
/** On a phone the map stays at this zoom so the cards and the 44 px terminal buttons stay usable. */
export const PHONE_MIN_ZOOM = 1;
/** With less free width than this between the panels, the map is fitted to the whole canvas. */
const MIN_FREE_WIDTH = 200;

/** Space taken by the control hub at the top of the canvas, and by the button that floats above a card. */
const HUB_CLEARANCE = 80;
const BUTTON_CLEARANCE = 32;
/** Space taken by the minimap at the bottom of the canvas. */
const MINIMAP_CLEARANCE = 200;
const EDGE = 24;
const PADDING = 0.05;
const MAX_ZOOM = 1.15;

export const showsMiniMap = (canvasWidth: number): boolean => canvasWidth >= MINIMAP_MIN_CANVAS_WIDTH;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Insets {
  left: number;
  right: number;
}

/** What the panels lying over the canvas take from its left and right side. */
export function panelInsets(canvas: Box, panels: readonly Box[]): Insets {
  const insets = { left: 0, right: 0 };
  const middle = canvas.x + canvas.width / 2;
  for (const panel of panels) {
    const from = Math.max(panel.x, canvas.x);
    const to = Math.min(panel.x + panel.width, canvas.x + canvas.width);
    if (to <= from || panel.height <= 0) continue;
    if (panel.x + panel.width / 2 < middle) insets.left = Math.max(insets.left, to - canvas.x);
    else insets.right = Math.max(insets.right, canvas.x + canvas.width - from);
  }
  return insets;
}

/**
 * Viewport that shows `bounds` in the free part of the canvas: below the control
 * hub, between the panels and above the minimap. `null` when there is nothing to show.
 */
export function viewportInArea(
  bounds: Box,
  canvasWidth: number,
  canvasHeight: number,
  insets: Insets = { left: 0, right: 0 },
  miniMap = true,
): { x: number; y: number; zoom: number } | null {
  if (!(bounds.width > 0) || !(bounds.height > 0) || !(canvasWidth > 0) || !(canvasHeight > 0)) return null;
  // Panels that leave almost nothing (a phone) are ignored: the learner closes them to see the map.
  const free = canvasWidth - insets.left - insets.right >= MIN_FREE_WIDTH ? insets : { left: 0, right: 0 };
  const width = canvasWidth - free.left - free.right;
  const bottom = miniMap && showsMiniMap(canvasWidth) && free.right === 0 ? MINIMAP_CLEARANCE : EDGE;
  const top = HUB_CLEARANCE + BUTTON_CLEARANCE;
  const height = canvasHeight - top - bottom;
  if (height <= 0) return null;
  const fitted = Math.min(
    (width - 2 * Math.min(EDGE, width / 10)) / (bounds.width * (1 + PADDING)),
    height / (bounds.height * (1 + PADDING)),
    MAX_ZOOM,
  );
  // A phone keeps the cards large; the learner pans to the rest of the topology.
  const zoom = canvasWidth < MINIMAP_MIN_CANVAS_WIDTH ? Math.max(fitted, PHONE_MIN_ZOOM) : fitted;
  return {
    x: free.left + (width - bounds.width * zoom) / 2 - bounds.x * zoom,
    y: top + (height - bounds.height * zoom) / 2 - bounds.y * zoom,
    zoom,
  };
}
