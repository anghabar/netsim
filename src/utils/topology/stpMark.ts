/**
 * The mark of a port that spanning tree blocks: a barred circle on the cable,
 * just outside the card. Like the port names, it keeps one size on screen. Pure.
 */

export const STP_MARK_TEXT = 'blocked';
/** Size of the circle on screen. */
export const STP_MARK_PX = 11;
/** Room on screen between the edge of the card and the circle. */
const GAP_PX = 2;

export interface StpMark {
  /** Middle of the circle. */
  x: number;
  y: number;
  size: number;
}

/** Where the circle stands for a cable that leaves the card edge at (x, edgeY). */
export function stpMarkAt(x: number, edgeY: number, side: 'up' | 'down', zoom: number): StpMark {
  const size = STP_MARK_PX / zoom;
  const away = GAP_PX / zoom + size / 2;
  return { x, y: side === 'up' ? edgeY - away : edgeY + away, size };
}
