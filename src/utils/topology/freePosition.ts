/** A place for a device added without a drop point, so it does not cover another one. */
export function freePosition(taken: readonly { x: number; y: number }[]): { x: number; y: number } {
  // Wider and taller than the largest device node.
  const width = 920;
  const height = 520;
  const columns = 3;
  for (let slot = 0; ; slot += 1) {
    const x = 100 + (slot % columns) * width;
    const y = 100 + Math.floor(slot / columns) * height;
    if (!taken.some((p) => Math.abs(p.x - x) < width && Math.abs(p.y - y) < height)) return { x, y };
  }
}
