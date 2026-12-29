import { useMemo } from 'react';
import { EdgeLabelRenderer, useStore, type ReactFlowState } from 'reactflow';
import { useSettledZoomStore } from '../settledZoomStore';
import { placeLabels, type CableLabel } from '../../utils/topology/cableNames';
import { CableNameTags } from './CableNameTags';
import { useCableLabels } from './cableLabelStore';

const cardSpan = (state: ReactFlowState): readonly [number, number] => {
  let left = Infinity;
  let right = -Infinity;
  state.nodeInternals.forEach((node) => {
    const x = node.positionAbsolute?.x ?? node.position.x;
    left = Math.min(left, x);
    right = Math.max(right, x + (node.width ?? 0));
  });
  return [left, right];
};
const sameSpan = (a: readonly number[], b: readonly number[]) => a[0] === b[0] && a[1] === b[1];

/** The names of all the cables, placed together so that none covers another. */
export function CableNames() {
  const byCable = useCableLabels((state) => state.byCable);
  const zoom = useSettledZoomStore((state) => state.zoom);
  const [left, right] = useStore(cardSpan, sameSpan);
  const placed = useMemo(() => {
    const all: CableLabel[] = Object.values(byCable).flat();
    // The reason a cable is blocked comes first.
    all.sort((a, b) => Number(b.side === 'middle') - Number(a.side === 'middle') || a.key.localeCompare(b.key));
    return placeLabels(all, zoom, { left, right });
  }, [byCable, zoom, left, right]);

  return (
    <EdgeLabelRenderer>
      <CableNameTags placed={placed} zoom={zoom} />
    </EdgeLabelRenderer>
  );
}
