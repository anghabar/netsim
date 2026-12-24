import { MiniMap, useStore, type MiniMapProps } from 'reactflow';
import { showsMiniMap } from '../../utils/canvasFit';
import { boxesOverlap, useInspectorBox } from '../../utils/inspectorBox';

/** Size and margin of the minimap, as styled on the canvas. */
const WIDTH = 240;
const HEIGHT = 160;
const MARGIN = 24;

/** The minimap, left out on a narrow canvas and under the inspector. Must be rendered inside ReactFlow. */
export function CanvasMiniMap(props: MiniMapProps) {
  const width = useStore((state) => state.width);
  const domNode = useStore((state) => state.domNode);
  const inspector = useInspectorBox((state) => state.box);
  if (!showsMiniMap(width)) return null;
  const canvas = domNode?.getBoundingClientRect();
  const covered =
    canvas &&
    inspector &&
    boxesOverlap(inspector, {
      x: canvas.right - MARGIN - WIDTH,
      y: canvas.bottom - MARGIN - HEIGHT,
      width: WIDTH,
      height: HEIGHT,
    });
  return covered ? null : <MiniMap {...props} />;
}
