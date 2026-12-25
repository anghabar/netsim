import { useCallback, useEffect, useRef } from 'react';
import { useReactFlow, useStore, useStoreApi } from 'reactflow';
import { useNetworkStore } from '../../store/useNetworkStore';
import { panelInsets, viewportInArea, type Box } from '../../utils/canvasFit';
import { useInspectorBox } from '../../utils/inspectorBox';
import { FIT_REQUEST, MAP_DRAG_END, mapDragging, mapMoved, resetMapMoved } from '../../utils/mapView';
import { topologyGrew } from '../../utils/topology/replaced';

/** Panels carry this attribute while they lie over the map. */
export const MAP_PANEL = '[data-map-panel]';
/** A panel has slid into its place and the new cards are measured after this long. */
const SETTLE_MS = 450;

/**
 * Keeps the topology in the free part of the canvas: when devices appear, and
 * when a panel opens or closes unless the map was moved by hand since.
 * Must be rendered inside ReactFlow.
 */
export function FitOnNewDevice({ ids }: { ids: string }) {
  const { getNodes, setViewport } = useReactFlow();
  const store = useStoreApi();
  const previous = useRef('');
  const timer = useRef<number | undefined>(undefined);
  const pendingFit = useRef(false);
  const panels = useNetworkStore(
    (state) =>
      `${state.openConsoleIds.length > 0}|${state.activeToolPanel ?? ''}|${state.currentLabSession?.labId ?? ''}`,
  );
  const inspectorOpen = useInspectorBox((state) => (state.box ? '1' : '0'));
  const size = useStore((state) => `${state.width}x${state.height}`);

  const fit = useCallback(() => {
    if (mapDragging()) {
      pendingFit.current = true;
      return;
    }
    const nodes = getNodes();
    const { width, height, domNode } = store.getState();
    if (!domNode || nodes.length === 0 || !nodes.every((node) => node.width && node.height)) return;
    const left = Math.min(...nodes.map((node) => node.position.x));
    const top = Math.min(...nodes.map((node) => node.position.y));
    const bounds: Box = {
      x: left,
      y: top,
      width: Math.max(...nodes.map((node) => node.position.x + (node.width ?? 0))) - left,
      height: Math.max(...nodes.map((node) => node.position.y + (node.height ?? 0))) - top,
    };
    const covering = [...document.querySelectorAll(MAP_PANEL)].map((panel) => panel.getBoundingClientRect());
    const viewport = viewportInArea(bounds, width, height, panelInsets(domNode.getBoundingClientRect(), covering));
    if (viewport) setViewport(viewport);
  }, [getNodes, setViewport, store]);

  // New devices are always shown; removing one leaves the map where it is.
  useEffect(() => {
    const changed = previous.current !== ids;
    const grew = topologyGrew(previous.current.split(' '), ids.split(' '));
    previous.current = ids;
    if (grew) resetMapMoved();
    else if (changed) return;
    if (mapMoved()) return;
    if (mapDragging()) {
      pendingFit.current = true;
      return;
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(fit, SETTLE_MS);
  }, [ids, panels, inspectorOpen, size, fit]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    const onDragEnd = () => {
      if (!pendingFit.current) return;
      pendingFit.current = false;
      if (mapMoved()) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(fit, SETTLE_MS);
    };
    window.addEventListener(MAP_DRAG_END, onDragEnd);
    return () => window.removeEventListener(MAP_DRAG_END, onDragEnd);
  }, [fit]);

  useEffect(() => {
    window.addEventListener(FIT_REQUEST, fit);
    return () => window.removeEventListener(FIT_REQUEST, fit);
  }, [fit]);

  return null;
}
