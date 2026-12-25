import { useReactFlow, useStore, useStoreApi } from 'reactflow';
import { CONTROLS_WIDTH, PHONE_MIN_ZOOM, showsMiniMap, viewportInArea } from '../../utils/canvasFit';
import { markMapMoved, requestMapFit } from '../../utils/mapView';
import { nodeBounds } from '../../utils/nodeBounds';

/**
 * A phone opens every network as the whole map. This button goes to the devices at a size
 * that can be worked with, and back to the whole map. It is not shown when the whole map
 * is already that large. Must be rendered inside ReactFlow.
 */
export function PhoneWholeMap() {
  const { getNodes, setViewport } = useReactFlow();
  const store = useStoreApi();
  const width = useStore((state) => state.width);
  // The zoom of the whole map, or 0 while there is nothing to show.
  const wholeZoom = useStore((state) => {
    const bounds = nodeBounds([...state.nodeInternals.values()]);
    if (bounds === null) return 0;
    return viewportInArea(bounds, state.width, state.height, { left: CONTROLS_WIDTH, right: 0 }, false)?.zoom ?? 0;
  });
  const whole = useStore((state) => state.transform[2] <= wholeZoom * 1.05);

  if (width === 0 || showsMiniMap(width) || wholeZoom === 0 || wholeZoom >= PHONE_MIN_ZOOM) return null;

  // The close view is centred on the device nearest the middle, so it never opens on empty floor.
  const zoomToDevices = () => {
    const nodes = getNodes();
    const bounds = nodeBounds(nodes);
    if (bounds === null) return;
    const middle = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    const centres = nodes.map((node) => ({
      x: node.position.x + (node.width ?? 0) / 2,
      y: node.position.y + (node.height ?? 0) / 2,
    }));
    const distance = (point: { x: number; y: number }) => Math.hypot(point.x - middle.x, point.y - middle.y);
    const centre = centres.reduce((best, point) => (distance(point) < distance(best) ? point : best));
    const { height } = store.getState();
    markMapMoved();
    setViewport({
      x: (width + CONTROLS_WIDTH) / 2 - centre.x * PHONE_MIN_ZOOM,
      y: height / 2 - centre.y * PHONE_MIN_ZOOM,
      zoom: PHONE_MIN_ZOOM,
    });
  };

  return (
    <button
      type="button"
      data-whole-map
      className="btn absolute right-2 top-2 z-[6]"
      onClick={whole ? zoomToDevices : requestMapFit}
    >
      {whole ? 'Zoom to devices' : 'See whole map'}
    </button>
  );
}
