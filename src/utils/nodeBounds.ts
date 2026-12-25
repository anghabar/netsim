import type { Box } from './canvasFit';

interface Placed {
  position: { x: number; y: number };
  width?: number | null;
  height?: number | null;
}

/** The box around every card; `null` while there is none or one is not measured yet. */
export function nodeBounds(nodes: readonly Placed[]): Box | null {
  if (nodes.length === 0 || !nodes.every((node) => node.width && node.height)) return null;
  const left = Math.min(...nodes.map((node) => node.position.x));
  const top = Math.min(...nodes.map((node) => node.position.y));
  return {
    x: left,
    y: top,
    width: Math.max(...nodes.map((node) => node.position.x + (node.width ?? 0))) - left,
    height: Math.max(...nodes.map((node) => node.position.y + (node.height ?? 0))) - top,
  };
}
