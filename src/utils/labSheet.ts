import { foldsToBottom } from './sidebarRules';

/** On a phone an open guided lab sits in a sheet, not over the whole map. */
export const labSheetOnPhone = (width: number, labOpen: boolean): boolean =>
  foldsToBottom(width) && labOpen;

/** About half the screen, so the network stays in the other half. */
export const LAB_SHEET_OPEN = '50%';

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
