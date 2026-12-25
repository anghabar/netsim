interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Whether the middle of a box lies under one of the panels. */
export function isCovered(box: Rect, panels: readonly Rect[]): boolean {
  const x = (box.left + box.right) / 2;
  const y = (box.top + box.bottom) / 2;
  return panels.some((panel) => x >= panel.left && x <= panel.right && y >= panel.top && y <= panel.bottom);
}
