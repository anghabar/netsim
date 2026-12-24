import { create } from 'zustand';
import type { Box } from './canvasFit';

/** Where the inspector window is, so that the minimap can give way to it. */
export const useInspectorBox = create<{ box: Box | null }>(() => ({ box: null }));

export const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
