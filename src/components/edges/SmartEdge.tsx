import { BaseEdge, EdgeLabelRenderer, useReactFlow, useStore, EdgeProps } from 'reactflow';
import { useState, memo } from 'react';
import { useNetworkStore } from '../../store/useNetworkStore';
import { cableRoute } from '../../utils/topology/cableRoute';

const SmartEdge = memo(function SmartEdge({
    id,
    source, target,
    sourceX, sourceY, targetX, targetY,
    style = {},
    markerEnd,
    data,
    selected,
}: EdgeProps) {
    const sourceTop = useStore((state) => state.nodeInternals.get(source)?.positionAbsolute?.y ?? sourceY);
    const targetTop = useStore((state) => state.nodeInternals.get(target)?.positionAbsolute?.y ?? targetY);
    const { path: edgePath, label } = cableRoute(
        { x: sourceX, y: sourceY, cardTop: sourceTop },
        { x: targetX, y: targetY, cardTop: targetTop },
    );
    const { x: labelX, y: labelY } = label;
    const { deleteElements } = useReactFlow();
    const removeCable = useNetworkStore(state => state.removeCable);
    const [isHovered, setIsHovered] = useState(false);

    const onEdgeDelete = (evt: React.MouseEvent) => {
        evt.stopPropagation();
        // We call our store to handle the side effects (ports down)
        removeCable(id);
        // And also tell React Flow to remove it from selection/view
        deleteElements({ edges: [{ id }] });
    };

    const isFiber = data?.type === 'fiber';
    const lit = selected || isHovered;
    const cableColor = lit ? 'var(--straw)' : (isFiber ? 'var(--orange)' : 'var(--cream)');

    return (
        <>
            {/* A selected cable has a second frame around it, so it is told apart by more than colour. */}
            {lit && <path d={edgePath} className="net-cable-halo" />}
            <path d={edgePath} className="net-cable-casing" />
            <BaseEdge
                path={edgePath}
                markerEnd={markerEnd}
                style={{
                    ...style,
                    strokeWidth: 6,
                    stroke: cableColor,
                    cursor: 'pointer',
                }}
                interactionWidth={20}
            />

            {/* Invisible Hover Area Handler */}
            <path
                d={edgePath}
                fill="none"
                strokeOpacity={0}
                strokeWidth={20}
                className="react-flow__edge-interaction cursor-pointer"
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
                onDoubleClick={onEdgeDelete}
            />

            {(isHovered || selected) && (
                <EdgeLabelRenderer>
                    <div
                        style={{
                            position: 'absolute',
                            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
                            pointerEvents: 'none',
                            zIndex: 1000,
                        }}
                        className="nodrag nopan animate-scale-in border-4 border-straw bg-ink px-3 py-1.5 font-mono text-[12px] font-bold text-straw"
                    >
                        {data?.sourcePortName} ↔ {data?.targetPortName}
                    </div>
                </EdgeLabelRenderer>
            )}
        </>
    );
});

export default SmartEdge;
