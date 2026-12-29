/**
 * Where the names at the ends of the cables stand. They keep one size on screen,
 * so their room on the map depends on the zoom; a name that would cover another
 * one is written shorter or left out. Pure.
 */

import { STP_MARK_TEXT, stpMarkAt, type StpMark } from './stpMark';

/** Size of the letters on screen, and the width of one of them in DM Mono. */
export const NAME_PX = 11;
const CHAR_PX = 6.6;
const LINE_PX = 14;
/** Room inside the frame of the tag of a blocked port, both sides together. */
const TAG_PAD_PX = 6;
/** Two cable ends closer than this, on the same edge, are neighbours. */
const NEIGHBOUR = 40;

export interface CableLabel {
  key: string;
  /** The point of the cable the label belongs to. */
  x: number;
  y: number;
  text: string;
  /** `up` and `down` stand beside an end that leaves its card that way; `middle` is centred above the point. */
  side: 'up' | 'down' | 'middle';
  /** Spanning tree blocks this end: it gets the mark, and the word after its name. */
  stpBlocked?: boolean;
}

export interface PlacedLabel {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
  text: string;
  /** The circle on the cable that goes with this tag. */
  mark?: StpMark;
}

type Box = Pick<PlacedLabel, 'left' | 'top' | 'width' | 'height'>;

/** The left and right edges of the cards on the map. */
export interface Span {
  left: number;
  right: number;
}

/** "GE0/0/24" as "G0/0/24". */
export const shortPortName = (name: string): string => name.replace(/^([A-Za-z])[A-Za-z-]*(?=\d)/, '$1');

// `gap` keeps two names side by side from reading as one.
const overlaps = (a: Box, b: Box, gap: number): boolean =>
  a.left < b.left + b.width + gap && b.left < a.left + a.width + gap && a.top < b.top + b.height && b.top < a.top + a.height;

const circleBox = (mark: StpMark): Box => ({
  left: mark.x - mark.size / 2,
  top: mark.y - mark.size / 2,
  width: mark.size,
  height: mark.size,
});

/**
 * The tags of blocked ports are placed first and are never left out: the word
 * stays with the name of its port, so it cannot be read as the next one. The
 * names that fit follow in the order given: the first ones have the first choice
 * of room. None of them covers a circle. A tag stays between the edges of the
 * cards when it can: the whole map is fitted to them, so past them it may be cut.
 */
export function placeLabels(labels: readonly CableLabel[], zoom: number, within?: Span): PlacedLabel[] {
  const unit = 1 / zoom;
  const height = LINE_PX * unit;
  const placed: PlacedLabel[] = [];
  const marks = new Map<CableLabel, StpMark>();
  for (const label of labels) {
    if (label.stpBlocked && label.side !== 'middle') marks.set(label, stpMarkAt(label.x, label.y, label.side, zoom));
  }
  const circles = [...marks.values()].map(circleBox);
  const free = (spot: Box): boolean =>
    !placed.some((other) => overlaps(spot, other, CHAR_PX * unit)) && !circles.some((circle) => overlaps(spot, circle, 0));

  const tag = (label: CableLabel, mark: StpMark): PlacedLabel => {
    const outward = label.side === 'up' ? -1 : 1;
    // The tag goes to the side that has no other cable next to this one.
    const neighbourRight = labels.some((other) =>
      other !== label && other.side === label.side && Math.abs(other.y - label.y) < 1
      && other.x > label.x && other.x - label.x < NEIGHBOUR);
    const spots = [0, 1, 2, 3].flatMap((row) =>
      [...new Set([label.text, shortPortName(label.text)])].flatMap((name) => {
        const text = `${name} ${STP_MARK_TEXT}`;
        const width = (text.length * CHAR_PX + TAG_PAD_PX) * unit;
        const at = (left: number): PlacedLabel =>
          ({ key: label.key, left, top: mark.y - height / 2 + outward * row * height, width, height, text, mark });
        const sides = [at(mark.x + mark.size / 2 + 2 * unit), at(mark.x - mark.size / 2 - 2 * unit - width)];
        return neighbourRight ? sides.reverse() : sides;
      }));
    const inside = (spot: Box): boolean => !within || (spot.left >= within.left && spot.left + spot.width <= within.right);
    return spots.find((spot) => free(spot) && inside(spot)) ?? spots.find(free) ?? spots[0];
  };

  for (const [label, mark] of marks) placed.push(tag(label, mark));

  for (const label of labels) {
    if (marks.has(label)) continue;
    const texts = [...new Set([label.text, shortPortName(label.text)])];
    const spots = texts.flatMap((text) => {
      const width = text.length * CHAR_PX * unit;
      const at = (left: number, top: number): PlacedLabel => ({ key: label.key, left, top, width, height, text });
      if (label.side === 'middle') return [at(label.x - width / 2, label.y - height - 2 * unit)];
      const near = label.side === 'up' ? label.y - height - 2 * unit : label.y + 2 * unit;
      const far = label.side === 'up' ? near - height : near + height;
      const right = label.x + 4 * unit;
      const left = label.x - 4 * unit - width;
      return [at(right, near), at(left, near), at(right, far), at(left, far)];
    });
    const spot = spots.find(free);
    if (spot) placed.push(spot);
  }
  return placed;
}
