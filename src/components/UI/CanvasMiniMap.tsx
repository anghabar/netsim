import { MiniMap, useStore, type MiniMapProps } from 'reactflow';
import { showsMiniMap } from '../../utils/canvasFit';

/** The minimap, left out on a narrow canvas. Must be rendered inside ReactFlow. */
export function CanvasMiniMap(props: MiniMapProps) {
  const width = useStore((state) => state.width);
  return showsMiniMap(width) ? <MiniMap {...props} /> : null;
}
