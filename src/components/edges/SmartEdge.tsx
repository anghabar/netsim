import { BaseEdge, EdgeLabelRenderer, useReactFlow, useStore, EdgeProps } from 'reactflow';
import { useState, memo } from 'react';
import { useNetworkStore } from '../../store/useNetworkStore';
import { cableRoute, edgeEnds } from '../../utils/topology/cableRoute';
import { cableState } from '../../utils/deviceLook';

const sameEdges = (a: readonly number[], b: readonly number[]) => a[0] === b[0] && a[1] === b[1];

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
    // The edges of the two cards: the cable ends on them.
    const [sourceTop, sourceBottom] = useStore((state) => {
        const node = state.nodeInternals.get(source);
        const top = node?.positionAbsolute?.y ?? sourceY;
        return [top, top + (node?.height ?? 0)] as const;
    }, sameEdges);
    const [targetTop, targetBottom] = useStore((state) => {
        const node = state.nodeInternals.get(target);
        const top = node?.positionAbsolute?.y ?? targetY;
        return [top, top + (node?.height ?? 0)] as const;
    }, sameEdges);
    const [from, to] = edgeEnds(
        { x: sourceX, y: sourceY, cardTop: sourceTop, cardBottom: sourceBottom },
        { x: targetX, y: targetY, cardTop: targetTop, cardBottom: targetBottom },
    );
    const { path: edgePath, label } = cableRoute(from, to);
    // Where the name of each interface is written: just outside its card.
    // Ports side by side are half a step apart: the names of the even ones stand a line further out.
    const nameY = (end: { y: number; cardTop: number }, port: unknown) => {
        const out = /[02468]$/.test(String(port)) ? nameSize + 2 : 0;
        return end.y === end.cardTop ? end.y - 7 - out : end.y + 24 + nameSize + out;
    };
    const roomForNames = useStore((state) => state.transform[2] >= 0.6);
    // In steps, so that a cable is drawn again only when the zoom crosses one.
    const nameSize = useStore((state) => Math.min(26, Math.max(12, Math.ceil(5.5 / state.transform[2]) * 2)));
    const { x: labelX, y: labelY } = label;
    const { deleteElements } = useReactFlow();
    const removeCable = useNetworkStore(state => state.removeCable);
    const [isHovered, setIsHovered] = useState(false);
    const state = useNetworkStore((store) => cableState(
        store.devices.find((device) => device.id === source), sourceHandleId?.slice(0, -2),
        store.devices.find((device) => device.id === target), targetHandleId?.slice(0, -2),
    ));

    const onEdgeDelete = (evt: React.MouseEvent) => {
        evt.stopPropagation();
        // We call our store to handle the side effects (ports down)
        removeCable(id);
        // And also tell React Flow to remove it from selection/view
        deleteElements({ edges: [{ id }] });
    };

    const lit = selected || isHovered;
    const cableColor = lit ? 'var(--accent)' : state === 'down' ? 'var(--bad)' : state === 'blocked' ? 'var(--warn)' : 'var(--ok)';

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
                    strokeDasharray: state === 'up' ? undefined : state === 'down' ? '3 5' : '9 6',
                    stroke: cableColor,
                    cursor: 'pointer',
                }}
                interactionWidth={20}
            />

            {/* Never colour alone: a cross on a cable that is down, the reason on one that is blocked. */}
            {state === 'down' && (
                <path d={`M ${labelX - 6},${labelY - 6} l 12,12 M ${labelX + 6},${labelY - 6} l -12,12`} className="net-cable-cross" />
            )}
            {state === 'blocked' && (
                <text x={labelX} y={labelY - 8} textAnchor="middle" style={{ fontSize: nameSize }} className="net-cable-name">VLAN blocked</text>
            )}
            {(lit || roomForNames) && (
                <>
                    <text x={from.x + 5} y={nameY(from, data?.sourcePortName)} style={{ fontSize: nameSize }} className="net-cable-name">{data?.sourcePortName}</text>
                    <text x={to.x + 5} y={nameY(to, data?.targetPortName)} style={{ fontSize: nameSize }} className="net-cable-name">{data?.targetPortName}</text>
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
