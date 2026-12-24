import { useEffect, useRef } from 'react';
import { useReactFlow, useStoreApi } from 'reactflow';
import { viewportAboveMiniMap, type Box } from '../../utils/canvasFit';
import { topologyGrew } from '../../utils/topology/replaced';

/** Keeps every device in view when new ones appear. Must be rendered inside ReactFlow. */
export function FitOnNewDevice({ ids, miniMap }: { ids: string; miniMap: boolean }) {
  const { fitView, getNodes, setViewport } = useReactFlow();
  const store = useStoreApi();
  const previous = useRef('');
  const hasMiniMap = useRef(miniMap);

  useEffect(() => {
    hasMiniMap.current = miniMap;
  }, [miniMap]);

  useEffect(() => {
    const grew = topologyGrew(previous.current.split(' '), ids.split(' '));
    previous.current = ids;
    if (!grew) return undefined;
    // The nodes are measured after they are drawn.
    const timer = window.setTimeout(() => {
      const nodes = getNodes();
      const measured = nodes.length > 0 && nodes.every((node) => node.width && node.height);
      if (hasMiniMap.current && measured) {
        const left = Math.min(...nodes.map((node) => node.position.x));
        const top = Math.min(...nodes.map((node) => node.position.y));
        const bounds: Box = {
          x: left,
          y: top,
          width: Math.max(...nodes.map((node) => node.position.x + (node.width ?? 0))) - left,
          height: Math.max(...nodes.map((node) => node.position.y + (node.height ?? 0))) - top,
        };
        const { width, height } = store.getState();
        const viewport = viewportAboveMiniMap(bounds, width, height);
        if (viewport) {
          setViewport(viewport);
          return;
        }
      }
      fitView({ padding: 0.3, maxZoom: 0.8 });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [ids, fitView, getNodes, setViewport, store]);

  return null;
}
