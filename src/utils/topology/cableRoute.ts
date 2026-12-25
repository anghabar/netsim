/**
 * The way a cable is drawn between two ports, so that a reader can tell which
 * port each end is in. Cards side by side: the cable leaves both ports upwards
 * and runs above the cards, never along a row of ports. Cards one above the
 * other: it leaves the upper port downwards and enters the lower one from above.
 * Pure: the map and the layout of the labs both use it.
 */

export interface CableEnd {
  /** Middle of the top edge of the port. */
  x: number;
  y: number;
  /** Top edge of the card that has the port. */
  cardTop: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface CableRoute {
  /** SVG path, starting at `from` and ending at `to`. */
  path: string;
  /** Where a label of the cable stands. */
  label: Point;
  /** Points along the path, for the layout of the labs. */
  points: Point[];
}

/** Ports whose heights differ by less than this belong to cards side by side. */
export const SAME_ROW = 150;
export const PORT_SIZE = 24;
/** The lowest a cable between cards side by side runs above them. */
export const OVER_CARDS = 24;
const STEPS = 48;

const line = (a: Point, b: Point): Point[] =>
  Array.from({ length: STEPS + 1 }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / STEPS,
    y: a.y + ((b.y - a.y) * i) / STEPS,
  }));

function overTheCards(from: CableEnd, to: CableEnd): CableRoute {
  // A longer cable runs higher, so that it goes around the shorter ones.
  const lane = Math.min(from.cardTop, to.cardTop) - OVER_CARDS - Math.min(32, Math.abs(to.x - from.x) / 24);
  const path = `M ${from.x},${from.y} L ${from.x},${lane} L ${to.x},${lane} L ${to.x},${to.y}`;
  const up = { x: from.x, y: lane };
  const down = { x: to.x, y: lane };
  return {
    path,
    label: { x: (from.x + to.x) / 2, y: lane },
    points: [...line(from, up), ...line(up, down), ...line(down, to)],
  };
}

/** How much higher than half way a long cable between rows turns, at most. */
const MOST_LIFT = 60;

function betweenRows(from: CableEnd, to: CableEnd): CableRoute {
  const fromIsUpper = from.y < to.y;
  const start = { x: from.x, y: from.y + (fromIsUpper ? PORT_SIZE : 0) };
  const end = { x: to.x, y: to.y + (fromIsUpper ? 0 : PORT_SIZE) };
  const [upper, lower] = fromIsUpper ? [start, end] : [end, start];
  // The level piece: a longer cable turns higher, so that two from the same card are not one line.
  const half = (lower.y - upper.y) / 2;
  const lane = upper.y + half - Math.min(MOST_LIFT, half / 2, Math.abs(to.x - from.x) / 10);
  const a = { x: start.x, y: lane };
  const b = { x: end.x, y: lane };
  return {
    path: `M ${start.x},${start.y} L ${a.x},${a.y} L ${b.x},${b.y} L ${end.x},${end.y}`,
    label: { x: (start.x + end.x) / 2, y: lane },
    points: [...line(start, a), ...line(a, b), ...line(b, end)],
  };
}

export const cableRoute = (from: CableEnd, to: CableEnd): CableRoute =>
  Math.abs(from.y - to.y) < SAME_ROW ? overTheCards(from, to) : betweenRows(from, to);
