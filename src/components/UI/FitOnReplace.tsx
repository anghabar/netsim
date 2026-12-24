import { useEffect, useRef } from 'react';
import { useReactFlow } from 'reactflow';
import { topologyReplaced } from '../../utils/topology/replaced';

/** Brings a freshly loaded topology into view. Must be rendered inside ReactFlow. */
export function FitOnReplace({ ids }: { ids: string }) {
  const { fitView } = useReactFlow();
  const previous = useRef('');

  useEffect(() => {
    const replaced = topologyReplaced(previous.current.split(' '), ids.split(' '));
    previous.current = ids;
    if (!replaced) return undefined;
    // The nodes are measured after they are drawn.
    const timer = window.setTimeout(() => fitView({ padding: 0.3, maxZoom: 1 }), 100);
    return () => window.clearTimeout(timer);
  }, [ids, fitView]);

  return null;
}
