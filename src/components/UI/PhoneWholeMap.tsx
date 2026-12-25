import { useReactFlow, useStore, useStoreApi } from 'reactflow';
import { PHONE_CONTROLS_WIDTH, showsMiniMap, viewportInArea } from '../../utils/canvasFit';
import { markMapMoved, requestMapFit } from '../../utils/mapView';
import { nodeBounds } from '../../utils/nodeBounds';

interface PhoneWholeMapProps {
  /** The whole topology is on the screen now. */
  whole: boolean;
  onChange: (whole: boolean) => void;
}

/**
 * A phone keeps the cards large, so a wide topology does not fit. This button shows
 * all of it at once and goes back to the close view. Must be rendered inside ReactFlow.
 */
export function PhoneWholeMap({ whole, onChange }: PhoneWholeMapProps) {
  const { getNodes, setViewport } = useReactFlow();
  const store = useStoreApi();
  const width = useStore((state) => state.width);
  // True when the close view cannot hold every device.
  const wide = useStore((state) => {
    const bounds = nodeBounds([...state.nodeInternals.values()]);
    return bounds !== null && (bounds.width > state.width - PHONE_CONTROLS_WIDTH || bounds.height > state.height);
  });

  if (width === 0 || showsMiniMap(width) || !wide) return null;

  const showWhole = () => {
    const bounds = nodeBounds(getNodes());
    const { height } = store.getState();
    if (bounds === null) return;
    const view = viewportInArea(bounds, width, height, { left: PHONE_CONTROLS_WIDTH, right: 0 }, false, 0);
    if (view === null) return;
    markMapMoved();
    onChange(true);
    setViewport(view);
  };

  const showClose = () => {
    onChange(false);
    requestMapFit();
  };

  return (
    <button type="button" data-whole-map className="btn absolute right-2 top-2 z-[6]" onClick={whole ? showClose : showWhole}>
      {whole ? 'Close view' : 'See whole map'}
    </button>
  );
}
