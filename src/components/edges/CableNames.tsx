import { useMemo } from 'react';
import { EdgeLabelRenderer } from 'reactflow';
import { useSettledZoomStore } from '../settledZoomStore';
import { NAME_PX, placeLabels, type CableLabel } from '../../utils/topology/cableNames';
import { useCableLabels } from './cableLabelStore';

/** The names of all the cables, placed together so that none covers another. */
export function CableNames() {
  const byCable = useCableLabels((state) => state.byCable);
  const zoom = useSettledZoomStore((state) => state.zoom);
  const placed = useMemo(() => {
    const all: CableLabel[] = Object.values(byCable).flat();
    // The reason a cable is blocked comes first.
    all.sort((a, b) => Number(b.side === 'middle') - Number(a.side === 'middle') || a.key.localeCompare(b.key));
    return placeLabels(all, zoom);
  }, [byCable, zoom]);

  return (
    <EdgeLabelRenderer>
      {placed.map((label) => (
        <span
          key={label.key}
          className="net-cable-name"
          style={{
            transform: `translate(${label.left}px, ${label.top}px)`,
            fontSize: NAME_PX / zoom,
            width: label.width,
            height: label.height,
          }}
        >
          {label.text}
        </span>
      ))}
    </EdgeLabelRenderer>
  );
}
