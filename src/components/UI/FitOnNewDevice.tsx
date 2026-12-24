import { useCallback, useEffect, useRef } from 'react';
import { useReactFlow, useStore, useStoreApi } from 'reactflow';
import { useNetworkStore } from '../../store/useNetworkStore';
import { panelInsets, viewportInArea, type Box } from '../../utils/canvasFit';
import { FIT_REQUEST, mapMoved, resetMapMoved } from '../../utils/mapView';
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
  const panels = useNetworkStore(
    (state) =>
      `${state.openConsoleIds.length > 0}|${state.activeToolPanel ?? ''}|${state.currentLabSession?.labId ?? ''}`,
  );
  const size = useStore((state) => `${state.width}x${state.height}`);

  const fit = useCallback(() => {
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

  useEffect(() => {
    if (topologyGrew(previous.current.split(' '), ids.split(' '))) resetMapMoved();
    previous.current = ids;
  }, [ids]);

  // Removing a device leaves the map where it is.
  const count = useRef(0);
  const seen = useRef('');
  useEffect(() => {
    const devices = ids === '' ? 0 : ids.split(' ').length;
    const removed = devices < count.current && seen.current === `${panels} ${size}`;
    count.current = devices;
    seen.current = `${panels} ${size}`;
    if (removed || mapMoved()) return undefined;
    const timer = window.setTimeout(fit, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [ids, panels, size, fit]);

  useEffect(() => {
    window.addEventListener(FIT_REQUEST, fit);
    return () => window.removeEventListener(FIT_REQUEST, fit);
  }, [fit]);

  return null;
}
