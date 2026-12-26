import type { CableEnd } from './cableRoute';

export const STP_MARK_SIZE = 10;
const SIDE = 18;

export interface StpMark {
  x: number;
  y: number;
  size: number;
}

/**
 * A small mark beside the blocked end of the cable. It sits on the card side
 * of that end, so it does not cover the name of the port.
 */
export function stpMarkAt(end: CableEnd): StpMark {
  return { x: end.x - SIDE, y: end.y, size: STP_MARK_SIZE };
}

export function markOverlaps(
  mark: StpMark,
  label: { left: number; top: number; width: number; height: number },
): boolean {
  const half = mark.size / 2;
  const left = mark.x - half;
  const top = mark.y - half;
  return left < label.left + label.width
    && label.left < left + mark.size
    && top < label.top + label.height
    && label.top < top + mark.size;
}
