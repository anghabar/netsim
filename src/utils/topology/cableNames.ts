/**
 * Where the names at the ends of the cables stand. They keep one size on screen,
 * so their room on the map depends on the zoom; a name that would cover another
 * one is written shorter or left out. Pure.
 */

/** Size of the letters on screen, and the width of one of them in DM Mono. */
export const NAME_PX = 11;
const CHAR_PX = 6.6;
const LINE_PX = 14;

export interface CableLabel {
  key: string;
  /** The point of the cable the label belongs to. */
  x: number;
  y: number;
  text: string;
  /** `up` and `down` stand beside an end that leaves its card that way; `middle` is centred above the point. */
  side: 'up' | 'down' | 'middle';
}

export interface PlacedLabel {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
  text: string;
}

/** "GE0/0/24" as "G0/0/24". */
export const shortPortName = (name: string): string => name.replace(/^([A-Za-z])[A-Za-z-]*(?=\d)/, '$1');

// `gap` keeps two names side by side from reading as one.
const overlaps = (a: PlacedLabel, b: PlacedLabel, gap: number): boolean =>
  a.left < b.left + b.width + gap && b.left < a.left + a.width + gap && a.top < b.top + b.height && b.top < a.top + a.height;

/** The labels that fit, in the order given: the first ones have the first choice of room. */
export function placeLabels(labels: readonly CableLabel[], zoom: number): PlacedLabel[] {
  const unit = 1 / zoom;
  const height = LINE_PX * unit;
  const placed: PlacedLabel[] = [];
  for (const label of labels) {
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
    const free = spots.find((spot) => !placed.some((other) => overlaps(spot, other, CHAR_PX * unit)));
    if (free) placed.push(free);
  }
  return placed;
}
