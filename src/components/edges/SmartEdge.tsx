import { BaseEdge, EdgeLabelRenderer, useReactFlow, useStore, EdgeProps } from 'reactflow';
import { useState, memo } from 'react';
import { useNetworkStore } from '../../store/useNetworkStore';
import { cableRoute } from '../../utils/topology/cableRoute';

const SmartEdge = memo(function SmartEdge({
    id,
    source, target,
    sourceHandleId, targetHandleId,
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
    // A cable whose port is down does not work: it is drawn dashed, with a cross.
    const cut = useNetworkStore((state) => {
        const down = (deviceId: string, handle: string | null | undefined) =>
            state.devices.find((device) => device.id === deviceId)?.ports.some(
                (port) => handle?.slice(0, -2) === port.id && port.status === 'down',
            ) ?? false;
        return down(source, sourceHandleId) || down(target, targetHandleId);
    });

    const onEdgeDelete = (evt: React.MouseEvent) => {
        evt.stopPropagation();
        // We call our store to handle the side effects (ports down)
        removeCable(id);
        // And also tell React Flow to remove it from selection/view
        deleteElements({ edges: [{ id }] });
    };

    const isFiber = data?.type === 'fiber';
    const lit = selected || isHovered;
    const cableColor = lit ? 'var(--accent)' : cut ? 'var(--bad)' : isFiber ? 'var(--warn)' : 'var(--muted)';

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
                    strokeWidth: 2,
                    strokeDasharray: cut ? '6 5' : undefined,
                    stroke: cableColor,
                    cursor: 'pointer',
                }}
                interactionWidth={20}
            />

            {cut && (
                <path d={`M ${labelX - 5},${labelY - 5} l 10,10 M ${labelX + 5},${labelY - 5} l -10,10`} className="net-cable-cross" />
            )}
            {/* The name of the interface at each end. */}
            {lit && (
                <>
                    <text x={sourceX + 6} y={sourceY - 8} className="net-cable-name">{data?.sourcePortName}</text>
                    <text x={targetX + 6} y={targetY - 8} className="net-cable-name">{data?.targetPortName}</text>
                </>
            )}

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
                        className="nodrag nopan animate-scale-in rounded border border-line-strong bg-panel px-3 py-1.5 font-mono text-[12px] text-fg"
                    >
                        {data?.sourcePortName} ↔ {data?.targetPortName}
                    </div>
                </EdgeLabelRenderer>
            )}
        </>
    );
});

export default SmartEdge;
