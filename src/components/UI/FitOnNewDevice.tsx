import { useEffect, useRef } from 'react';
import { useReactFlow } from 'reactflow';
import { topologyGrew } from '../../utils/topology/replaced';

/** Keeps every device in view when new ones appear. Must be rendered inside ReactFlow. */
export function FitOnNewDevice({ ids }: { ids: string }) {
  const { fitView } = useReactFlow();
  const previous = useRef('');

  useEffect(() => {
    const grew = topologyGrew(previous.current.split(' '), ids.split(' '));
    previous.current = ids;
    if (!grew) return undefined;
    // The nodes are measured after they are drawn. The padding keeps them clear of the sidebar.
    const timer = window.setTimeout(() => fitView({ padding: 0.6, maxZoom: 0.8 }), 100);
    return () => window.clearTimeout(timer);
  }, [ids, fitView]);

  return null;
}
