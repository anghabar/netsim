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
  /** The cable leaves this end downwards, from the bottom of its card. */
  down?: boolean;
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
/** The radius of the corners of a cable. */
const CURVE = 6;

/** A path through `corners`, each turn rounded. The points for the layout stay square. */
function rounded(corners: Point[]): string {
  const towards = (from: Point, to: Point): Point => {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const step = length === 0 ? 0 : Math.min(CURVE, length / 2) / length;
    return { x: from.x + (to.x - from.x) * step, y: from.y + (to.y - from.y) * step };
  };
  const at = (p: Point) => `${p.x},${p.y}`;
  const turns = corners.slice(1, -1).map((corner, i) =>
    `L ${at(towards(corner, corners[i]))} Q ${at(corner)} ${at(towards(corner, corners[i + 2]))}`);
  return [`M ${at(corners[0])}`, ...turns, `L ${at(corners[corners.length - 1])}`].join(' ');
}

const line = (a: Point, b: Point): Point[] =>
  Array.from({ length: STEPS + 1 }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / STEPS,
    y: a.y + ((b.y - a.y) * i) / STEPS,
  }));

function overTheCards(from: CableEnd, to: CableEnd): CableRoute {
  // A longer cable runs higher, so that it goes around the shorter ones.
  const lane = Math.min(from.cardTop, to.cardTop) - OVER_CARDS - Math.min(32, Math.abs(to.x - from.x) / 24);
  const up = { x: from.x, y: lane };
  const down = { x: to.x, y: lane };
  const path = rounded([from, up, down, to]);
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
    path: rounded([start, a, b, end]),
    label: { x: (start.x + end.x) / 2, y: lane },
    points: [...line(start, a), ...line(a, b), ...line(b, end)],
  };
}

export const cableRoute = (from: CableEnd, to: CableEnd): CableRoute =>
  !from.down && !to.down && Math.abs(from.y - to.y) < SAME_ROW ? overTheCards(from, to) : betweenRows(from, to);

/** Room between two cards, one above the other, for a cable to turn in it. */
const ROOM_BETWEEN = 32;

/** A port and the two edges of its card. */
export interface CardPort {
  x: number;
  y: number;
  cardTop: number;
  cardBottom: number;
}

/**
 * The two ends of a cable on the edges of their cards: one card above the other,
 * from the bottom of the upper one to the top of the lower one; side by side,
 * both from the top edge. So a cable never runs over a faceplate. It is the
 * cards that decide, not the heights of the ports: rows can stand close.
 */
export function edgeEnds(from: CardPort, to: CardPort): [CableEnd, CableEnd] {
  const onTop = (p: CardPort): CableEnd => ({ x: p.x, y: p.cardTop, cardTop: p.cardTop });
  const onBottom = (p: CardPort): CableEnd => ({ x: p.x, y: p.cardBottom - PORT_SIZE, cardTop: p.cardTop, down: true });
  if (to.cardTop - from.cardBottom >= ROOM_BETWEEN) return [onBottom(from), onTop(to)];
  if (from.cardTop - to.cardBottom >= ROOM_BETWEEN) return [onTop(from), onBottom(to)];
  return [onTop(from), onTop(to)];
}
