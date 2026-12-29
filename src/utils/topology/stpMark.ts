import type { CableEnd } from './cableRoute';

export const STP_MARK_SIZE = 10;
export const STP_MARK_TEXT = 'blocked';
const SIDE = 18;
const TEXT_GAP = 3;
const TEXT_WIDTH = STP_MARK_TEXT.length * 5.4;

export interface StpMark {
  x: number;
  y: number;
  size: number;
}

export interface StpMarkBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * A small mark beside the blocked end of the cable. It sits on the card side
 * of that end, so it does not cover the name of the port.
 */
export function stpMarkAt(end: CableEnd): StpMark {
  return { x: end.x - SIDE, y: end.y, size: STP_MARK_SIZE };
}

/** The circle, the bar and the word "blocked" together. The word sits to the left of the circle, away from the port name. */
export function stpMarkBox(mark: StpMark): StpMarkBox {
  const half = mark.size / 2;
  return {
    left: mark.x - half - TEXT_GAP - TEXT_WIDTH,
    top: mark.y - half,
    width: mark.size + TEXT_GAP + TEXT_WIDTH,
    height: mark.size,
  };
}

export function markOverlaps(
  mark: StpMark,
  label: { left: number; top: number; width: number; height: number },
): boolean {
  const box = stpMarkBox(mark);
  return box.left < label.left + label.width
    && label.left < box.left + box.width
    && box.top < label.top + label.height
    && label.top < box.top + box.height;
}
