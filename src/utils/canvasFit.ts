/** Below this canvas width the minimap would cover too much of the topology. */
export const MINIMAP_MIN_CANVAS_WIDTH = 640;

/** Space taken by the control hub at the top of the canvas. */
const HUB_CLEARANCE = 80;
/** Space taken by the minimap at the bottom of the canvas. */
const MINIMAP_CLEARANCE = 200;
const PADDING = 0.05;
const MAX_ZOOM = 0.8;

export const showsMiniMap = (canvasWidth: number): boolean => canvasWidth >= MINIMAP_MIN_CANVAS_WIDTH;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Viewport that shows `bounds` between the control hub and the minimap.
 * `null` when there is no minimap to leave room for, so the plain fit applies.
 */
export function viewportAboveMiniMap(
  bounds: Box,
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number; zoom: number } | null {
  const room = canvasHeight - HUB_CLEARANCE - MINIMAP_CLEARANCE;
  if (!showsMiniMap(canvasWidth) || room <= 0 || !(bounds.width > 0) || !(bounds.height > 0)) return null;
  const zoom = Math.min(
    canvasWidth / (bounds.width * (1 + PADDING)),
    room / (bounds.height * (1 + PADDING)),
    MAX_ZOOM,
  );
  return {
    x: (canvasWidth - bounds.width * zoom) / 2 - bounds.x * zoom,
    y: HUB_CLEARANCE + (room - bounds.height * zoom) / 2 - bounds.y * zoom,
    zoom,
  };
}
