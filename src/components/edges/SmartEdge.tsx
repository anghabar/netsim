import { deleteCables } from '../../store/undoableDelete';
import { BaseEdge, EdgeLabelRenderer, useReactFlow, useStore, EdgeProps } from 'reactflow';
import { useState, useEffect, memo } from 'react';
import { useCableLabels } from './cableLabelStore';
import { useNetworkStore } from '../../store/useNetworkStore';
import { cableRoute, edgeEnds, PORT_SIZE } from '../../utils/topology/cableRoute';
import { STP_MARK_TEXT, stpMarkAt } from '../../utils/topology/stpMark';
import { cableState } from '../../utils/deviceLook';
import { handlePortId, portIsStpBlocked, stpBlockText } from '../../utils/stpMap';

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
    const route = cableRoute(from, to);
    const { path: edgePath, label } = route;
    // Where the name of each interface is written: just outside its card.
    const { x: labelX, y: labelY } = label;
    const { deleteElements } = useReactFlow();
    const [isHovered, setIsHovered] = useState(false);
    const devices = useNetworkStore((store) => store.devices);
    const cables = useNetworkStore((store) => store.cables);
    const state = cableState(
        devices.find((device) => device.id === source), sourceHandleId?.slice(0, -2),
        devices.find((device) => device.id === target), targetHandleId?.slice(0, -2),
    );
    const sourcePortId = handlePortId(sourceHandleId);
    const targetPortId = handlePortId(targetHandleId);
    const sourceBlocked = portIsStpBlocked(devices, cables, source, sourcePortId);
    const targetBlocked = portIsStpBlocked(devices, cables, target, targetPortId);
    const sourceDevice = devices.find((device) => device.id === source);
    const targetDevice = devices.find((device) => device.id === target);
    const sourcePort = sourceDevice?.ports.find((port) => port.id === sourcePortId);
    const targetPort = targetDevice?.ports.find((port) => port.id === targetPortId);
    const marks = [
        ...(sourceBlocked && sourceDevice && sourcePort
            ? [{ key: `${id}:stp-a`, mark: stpMarkAt(from), text: stpBlockText(sourceDevice.hostname, sourcePort.name) }]
            : []),
        ...(targetBlocked && targetDevice && targetPort
            ? [{ key: `${id}:stp-b`, mark: stpMarkAt(to), text: stpBlockText(targetDevice.hostname, targetPort.name) }]
            : []),
    ];

    const showLabels = useCableLabels((store) => store.set);
    const sourceName = String(data?.sourcePortName ?? '');
    const targetName = String(data?.targetPortName ?? '');
    const fromUp = from.y === from.cardTop;
    const toUp = to.y === to.cardTop;
    const fromY = fromUp ? from.y : from.y + PORT_SIZE;
    const toY = toUp ? to.y : to.y + PORT_SIZE;
    useEffect(() => {
        showLabels(id, [
            { key: `${id}:a`, x: from.x, y: fromY, text: sourceName, side: fromUp ? 'up' : 'down' },
            { key: `${id}:b`, x: to.x, y: toY, text: targetName, side: toUp ? 'up' : 'down' },
            ...(state === 'blocked' ? [{ key: `${id}:why`, x: labelX, y: labelY, text: 'VLAN blocked', side: 'middle' as const }] : []),
        ]);
    }, [showLabels, id, from.x, fromY, fromUp, sourceName, to.x, toY, toUp, targetName, state, labelX, labelY]);
    useEffect(() => () => showLabels(id, []), [showLabels, id]);

    const onEdgeDelete = (evt: React.MouseEvent) => {
        evt.stopPropagation();
        // We call our store to handle the side effects (ports down)
        deleteCables([id]);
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

            {/* A bar across the blocked end: the shape stays when the cable keeps its own colour. */}
            {marks.map(({ key, mark, text }) => (
                <g key={key} transform={`translate(${mark.x},${mark.y})`} aria-hidden="true">
                    <circle r={mark.size / 2} fill="var(--floor)" stroke="var(--text)" strokeWidth="1.5" />
                    <path d={`M ${-mark.size / 3},0 H ${mark.size / 3}`} stroke="var(--text)" strokeWidth="1.5" />
                    <text
                        x={-mark.size / 2 - 3}
                        y={3}
                        textAnchor="end"
                        fill="var(--text)"
                        fontSize="9"
                        fontFamily="DM Mono, ui-monospace, monospace"
                    >
                        {STP_MARK_TEXT}
                    </text>
                    <title>{text}</title>
                </g>
            ))}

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

            {marks.length > 0 && (
                <EdgeLabelRenderer>
                    {marks.map(({ key, mark, text }) => (
                        <span
                            key={`${key}-text`}
                            className="sr-only"
                            style={{
                                position: 'absolute',
                                transform: `translate(${mark.x}px,${mark.y}px)`,
                            }}
                        >
                            {text}
                        </span>
                    ))}
                </EdgeLabelRenderer>
            )}
        </>
    );
});

export default SmartEdge;
