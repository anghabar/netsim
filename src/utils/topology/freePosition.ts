// Wider and taller than the largest device node.
const WIDTH = 940;
const HEIGHT = 520;
const COLUMNS = 3;

/** The n-th cell of a grid on which no two device nodes cover each other. */
export function gridPosition(index: number): { x: number; y: number } {
  return { x: 100 + (index % COLUMNS) * WIDTH, y: 100 + Math.floor(index / COLUMNS) * HEIGHT };
}

/** A place for a device added without a drop point, so it does not cover another one. */
export function freePosition(taken: readonly { x: number; y: number }[]): { x: number; y: number } {
  for (let slot = 0; ; slot += 1) {
    const { x, y } = gridPosition(slot);
    if (!taken.some((p) => Math.abs(p.x - x) < WIDTH && Math.abs(p.y - y) < HEIGHT)) return { x, y };
  }
}
