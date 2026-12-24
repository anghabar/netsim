export const INSPECTOR_WIDTH = 360;
export const INSPECTOR_MARGIN = 8;
/** The window starts below the control hub, so it never covers it. */
export const INSPECTOR_MIN_TOP = 80;
/** Element next to <main> that hosts the floating windows. */
export const FLOATING_LAYER_ID = 'floating-windows';
const INSPECTOR_MIN_BOTTOM_CLEARANCE = 100;

export interface InspectorBox {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

/**
 * Clamps the floating Node Inspector inside the current viewport so it never
 * overflows horizontally on narrow screens (such as 390 px mobile viewports)
 * or drifts off-screen after a window resize. Coordinates are viewport
 * coordinates.
 */
export function inspectorBounds(
  pos: { x: number; y: number },
  viewportWidth: number,
  viewportHeight: number,
  preferredWidth = INSPECTOR_WIDTH,
  margin = INSPECTOR_MARGIN,
): InspectorBox {
  const safeViewportW = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : preferredWidth + margin * 2;
  const safeViewportH = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 800;
  const width = Math.min(preferredWidth, Math.max(0, safeViewportW - margin * 2));
  const maxLeft = Math.max(margin, safeViewportW - width - margin);
  const left = Math.min(Math.max(pos.x, margin), maxLeft);
  const maxTop = Math.max(INSPECTOR_MIN_TOP, safeViewportH - INSPECTOR_MIN_BOTTOM_CLEARANCE);
  const top = Math.min(Math.max(pos.y, INSPECTOR_MIN_TOP), maxTop);
  const maxHeight = Math.max(0, Math.min(safeViewportH * 0.85, safeViewportH - top - margin));
  return { left, top, width, maxHeight };
}
