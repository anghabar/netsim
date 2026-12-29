import { deleteCables } from '../../store/undoableDelete';
import { BaseEdge, EdgeLabelRenderer, useReactFlow, useStore, EdgeProps } from 'reactflow';
import { useState, useEffect, memo, type CSSProperties } from 'react';
import { useCableLabels } from './cableLabelStore';
import { useNetworkStore } from '../../store/useNetworkStore';
import { cableRoute, edgeEnds, PORT_SIZE } from '../../utils/topology/cableRoute';
import { cableScale } from '../../utils/canvasFit';
import { cableState } from '../../utils/deviceLook';
import { useSettledZoomStore } from '../settledZoomStore';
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
    const zoom = useSettledZoomStore((settled) => settled.zoom);
    const scale = useStore((flow) => cableScale(flow.width, zoom));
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
    const showLabels = useCableLabels((store) => store.set);
    const sourceName = String(data?.sourcePortName ?? '');
    const targetName = String(data?.targetPortName ?? '');
    const fromUp = from.y === from.cardTop;
    const toUp = to.y === to.cardTop;
    const fromY = fromUp ? from.y : from.y + PORT_SIZE;
    const toY = toUp ? to.y : to.y + PORT_SIZE;
    useEffect(() => {
        showLabels(id, [
            { key: `${id}:a`, x: from.x, y: fromY, text: sourceName, side: fromUp ? 'up' : 'down', stpBlocked: sourceBlocked },
            { key: `${id}:b`, x: to.x, y: toY, text: targetName, side: toUp ? 'up' : 'down', stpBlocked: targetBlocked },
            ...(state === 'blocked' ? [{ key: `${id}:why`, x: labelX, y: labelY, text: 'VLAN blocked', side: 'middle' as const }] : []),
        ]);
    }, [showLabels, id, from.x, fromY, fromUp, sourceName, sourceBlocked, to.x, toY, toUp, targetName, targetBlocked, state, labelX, labelY]);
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
            {lit && <path d={edgePath} className="net-cable-halo" style={{ strokeWidth: 10 * scale }} />}
            <path d={edgePath} className="net-cable-casing" style={{ strokeWidth: 6 * scale }} />
            <BaseEdge
                path={edgePath}
                markerEnd={markerEnd}
                style={{
                    ...style,
                    // The focused cable is wider by a rule in pixel.css, which has to grow as this one does.
                    ...({ '--cable-scale': scale } as CSSProperties),
                    strokeWidth: 2 * scale,
                    strokeDasharray: state === 'up' ? undefined : (state === 'down' ? [3, 5] : [9, 6]).map((length) => length * scale).join(' '),
                    stroke: cableColor,
                    cursor: 'pointer',
                }}
                interactionWidth={20}
            />

            {/* Never colour alone: a cross on a cable that is down, the reason on one that is blocked. */}
            {state === 'down' && (
                <path d={`M ${labelX - 6 * scale},${labelY - 6 * scale} l ${12 * scale},${12 * scale} M ${labelX + 6 * scale},${labelY - 6 * scale} l ${-12 * scale},${12 * scale}`} className="net-cable-cross" style={{ strokeWidth: 2 * scale }} />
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

            {(sourceBlocked || targetBlocked) && (
                <EdgeLabelRenderer>
                    {sourceBlocked && sourceDevice && sourcePort && (
                        <span className="sr-only">{stpBlockText(sourceDevice.hostname, sourcePort.name)}</span>
                    )}
                    {targetBlocked && targetDevice && targetPort && (
                        <span className="sr-only">{stpBlockText(targetDevice.hostname, targetPort.name)}</span>
                    )}
                </EdgeLabelRenderer>
            )}
        </>
    );
});

export default SmartEdge;
