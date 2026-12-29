import { foldsToBottom } from './sidebarRules';

/** Below this height a bottom sheet would shrink the map past a readable size. */
export const LAB_SHEET_MIN_VIEW = 480;

/**
 * On an upright phone an open guided lab sits in a sheet, not over the whole map.
 * A short or landscape screen keeps the side panel: the sheet left the map at 0.05.
 */
export const labSheetOnPhone = (width: number, labOpen: boolean, height: number): boolean =>
  foldsToBottom(width) && labOpen && height >= LAB_SHEET_MIN_VIEW && height > width;

/** About half the screen, so the network stays in the other half. */
export const LAB_SHEET_OPEN = '50%';

/**
 * Cap the open sheet so the top bar, the dock and a strip of the map stay visible
 * on a short screen, including a phone held sideways with the dock open.
 */
export const LAB_SHEET_MAX = 'max(2.75rem, calc(100dvh - var(--dock-h, 0px) - 10rem))';

/** Top bar plus the strip of map kept above the sheet, in px. */
export const LAB_SHEET_KEEP = 160;
/** Fold and close buttons stay this tall. */
export const LAB_SHEET_MIN = 44;

/** Pixel height of the open sheet on a short screen, matching LAB_SHEET_MAX. */
export function labSheetOpenPx(viewHeight: number, dockHeight: number): number {
  if (!(viewHeight > 0)) return LAB_SHEET_MIN;
  const half = viewHeight * 0.5;
  const room = Math.max(LAB_SHEET_MIN, viewHeight - Math.max(0, dockHeight) - LAB_SHEET_KEEP);
  return Math.min(half, room);
}

export interface CoverBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A sheet lying on the bottom of the canvas, across most of its width. */
export function isBottomSheet(canvas: CoverBox, panel: CoverBox): boolean {
  if (panel.height <= 0 || canvas.height <= 0 || canvas.width <= 0) return false;
  const coversBottom = panel.y + panel.height >= canvas.y + canvas.height - 2;
  const wide = panel.width >= canvas.width * 0.8;
  const notFullHeight = panel.height < canvas.height * 0.85;
  return coversBottom && wide && notFullHeight;
}

/** How much of the bottom of the canvas a lab sheet covers. */
export function panelBottom(canvas: CoverBox, panels: readonly CoverBox[]): number {
  let bottom = 0;
  for (const panel of panels) {
    const from = Math.max(panel.x, canvas.x);
    const to = Math.min(panel.x + panel.width, canvas.x + canvas.width);
    if (to <= from || panel.height <= 0) continue;
    if (!isBottomSheet(canvas, panel)) continue;
    bottom = Math.max(bottom, canvas.y + canvas.height - Math.max(panel.y, canvas.y));
  }
  return bottom;
}

/** True when the zoom controls end above the lab sheet or the folded bar. */
export function controlsAboveSheet(controls: CoverBox, sheet: CoverBox): boolean {
  return controls.y + controls.height <= sheet.y + 1;
}

/** How far the zoom controls must rise so they sit above a sheet of this height. */
export const controlsLift = (sheetHeight: number): number => Math.max(0, sheetHeight);

/** Phone zoom buttons stay this large. */
export const ZOOM_BUTTON_PX = 44;
/** Four buttons in a column, plus the margin under them. */
export const ZOOM_COLUMN_NEED = 216;

/** True when a column of zoom buttons would not fit in the free map. */
export function zoomControlsCompact(freeMapHeight: number): boolean {
  return freeMapHeight > 0 && freeMapHeight < ZOOM_COLUMN_NEED;
}

export interface ZoomButtonBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Places the four zoom buttons in the free map, in two columns when the strip is short. */
export function zoomButtonBoxes(
  free: CoverBox,
  compact: boolean,
  margin = 15,
): ZoomButtonBox[] {
  const size = ZOOM_BUTTON_PX;
  const rows = compact ? 2 : 4;
  const height = rows * size;
  const left = free.x + margin;
  const top = free.y + free.height - margin - height;
  const boxes: ZoomButtonBox[] = [];
  for (let i = 0; i < 4; i += 1) {
    const col = compact ? i % 2 : 0;
    const row = compact ? Math.floor(i / 2) : i;
    boxes.push({ x: left + col * size, y: top + row * size, width: size, height: size });
  }
  return boxes;
}

/** True when every zoom button lies inside the free map and stays at least 44 px. */
export function zoomButtonsInside(free: CoverBox, buttons: readonly ZoomButtonBox[]): boolean {
  return buttons.every(
    (button) =>
      button.width >= ZOOM_BUTTON_PX &&
      button.height >= ZOOM_BUTTON_PX &&
      button.x >= free.x &&
      button.y >= free.y &&
      button.x + button.width <= free.x + free.width &&
      button.y + button.height <= free.y + free.height,
  );
}

/** A phone held sideways must keep the map at this zoom or larger while a lab is open. */
export const LANDSCAPE_LAB_ZOOM = 0.35;

/** Raise a short landscape fit to a readable zoom, keeping the same centre. */
export function keepLandscapeLabZoom(
  view: { x: number; y: number; zoom: number },
  bounds: CoverBox,
): { x: number; y: number; zoom: number } {
  if (view.zoom >= LANDSCAPE_LAB_ZOOM) return view;
  const zoom = LANDSCAPE_LAB_ZOOM;
  const cx = view.x + (bounds.x + bounds.width / 2) * view.zoom;
  const cy = view.y + (bounds.y + bounds.height / 2) * view.zoom;
  return {
    zoom,
    x: cx - (bounds.x + bounds.width / 2) * zoom,
    y: cy - (bounds.y + bounds.height / 2) * zoom,
  };
}
