import { CableNames } from '../edges/CableNames';
import { SettleZoom } from '../canvasZoom';
import { CanvasMiniMap } from './CanvasMiniMap';
import { FitOnNewDevice } from './FitOnNewDevice';
import { PhoneWholeMap } from './PhoneWholeMap';
import { useTabSkipsCovered } from '../../hooks/useTabSkipsCovered';
import { deleteCables } from '../../store/undoableDelete';
import { useEscapeClose } from '../../hooks/useEscapeClose';
import { markMapMoved, requestMapFit, setMapDragging } from '../../utils/mapView';
import { rendersOnlyVisible } from '../../utils/topology/replaced';
import { EmptyCanvasHint } from './EmptyCanvasHint';
import { Suspense, lazy, useState, useCallback, useRef } from 'react';
import ReactFlow, { Background, BackgroundVariant, Controls, ReactFlowProvider } from 'reactflow';
import { NetworkNode } from '../NetworkNode';
import NetworkCable from '../NetworkCable';
import SmartEdge from '../edges/SmartEdge';
import MiniMapNode from './MiniMapNode';
import Hotkeys from '../Hotkeys';
import { CanvasKeys } from './CanvasKeys';
import { useNetworkStore } from '../../store/useNetworkStore';
// import { useAuthStore } from '../../store/useAuthStore';
import { cn } from '../../utils/cn';

// Lazy load heavy panels
const Console = lazy(() => import('../Console'));
const Onboarding = lazy(() => import('../Onboarding').then(mod => ({ default: mod.Onboarding })));
const Inspector = lazy(() => import('../Inspector').then(mod => ({ default: mod.Inspector })));
// Removed: Automation, Replay, Flashcards panels

const nodeTypes = { networkNode: NetworkNode };
const edgeTypes = {
    networkCable: NetworkCable,
    smart: SmartEdge
};


// Standard Loading Fallback
const LoadingFallback = () => (
    <div className="h-full flex items-center justify-center bg-screen z-[100]">
        <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border border-accent border-t-transparent animate-spin" />
            <span className="text-[13px] font-bold text-screen-fg">Loading component...</span>
        </div>
    </div>
);

interface SimulatorCanvasProps {
    nodes: any[];
    edges: any[];
    onNodesChange: (nds: any[]) => void;
    onEdgeDoubleClick: (e: any, edge: any) => void;
    shouldRenderMiniMap: boolean;
    showMiniMap: boolean;
    devices: any[];
    activeConsoleId: string | null;
    showOnboarding: boolean;
    completeOnboarding: () => void;
    skipOnboarding: () => void;
    handleAddDevice: (id: string, position?: { x: number; y: number }) => void;
    onNodeDoubleClick: (e: any, node: any) => void;
    /** A click or Enter on a device, also on one already selected. */
    onPickDevice: (id: string) => void;
}

export default function SimulatorCanvas({
    nodes, edges, onNodesChange, onEdgeDoubleClick,
    shouldRenderMiniMap, showMiniMap, devices,
    /* activeConsoleId, */
    showOnboarding, completeOnboarding, skipOnboarding,
    handleAddDevice, onNodeDoubleClick, onPickDevice
}: SimulatorCanvasProps) {
    const { openConsoleIds, activeConsoleId, closeConsole, addCable, devices: storeDevices } = useNetworkStore();
    // Removed automation/replay/flashcards state

    const hasOpenConsoles = openConsoleIds.length > 0;
    const closeActiveConsole = useCallback(() => {
        const id = activeConsoleId ?? openConsoleIds[openConsoleIds.length - 1];
        if (id) closeConsole(id);
    }, [activeConsoleId, openConsoleIds, closeConsole]);
    useEscapeClose('console', hasOpenConsoles, closeActiveConsole);
    const deviceIds = devices.map((d: { id: string }) => d.id).join(' ');
    const gestureStart = useRef<{ x: number; y: number; zoom: number } | null>(null);
    const [reactFlowInstance, setReactFlowInstance] = useState<any>(null); // Store instance for project()

    const onConnect = useCallback((params: any) => {
        const { source, sourceHandle, target, targetHandle } = params;

        if (!source || !sourceHandle || !target || !targetHandle) return;

        // Strip suffixes (-s, -t) from handles to get real port IDs
        const sPortId = sourceHandle.replace(/-[st]$/, '');
        const tPortId = targetHandle.replace(/-[st]$/, '');

        // Check if ports are already connected
        const sourceDev = storeDevices.find(d => d.id === source);
        const targetDev = storeDevices.find(d => d.id === target);
        const sourcePort = sourceDev?.ports.find(p => p.id === sPortId);
        const targetPort = targetDev?.ports.find(p => p.id === tPortId);

        if (sourcePort?.connectedCableId || targetPort?.connectedCableId) {
            return;
        }

        const cableId = `cable-${Math.random().toString(36).substring(2, 9)}`;
        addCable({
            id: cableId,
            sourceDeviceId: source,
            sourcePortId: sPortId, // Use stripped ID
            targetDeviceId: target,
            targetPortId: tPortId, // Use stripped ID
            type: sourcePort?.type === 'SFP' ? 'fiber' : 'copper'
        });
    }, [addCable, storeDevices]);

    const isValidConnection = useCallback((connection: any) => {
        return connection.source !== connection.target;
    }, []);

    const handleMouseMove = useCallback((_e: React.MouseEvent) => {
        // Removed collaboration logic
    }, []);

    const onDragOver = useCallback((event: React.DragEvent) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
    }, []);

    const onDrop = useCallback(
        (event: React.DragEvent) => {
            event.preventDefault();

            const type = event.dataTransfer.getData('application/reactflow');
            const model = event.dataTransfer.getData('application/model');

            // check if the dropped element is valid
            if (typeof type === 'undefined' || !type) {
                return;
            }

            // Get position
            const position = reactFlowInstance?.screenToFlowPosition({
                x: event.clientX,
                y: event.clientY,
            }) || { x: event.nativeEvent.offsetX, y: event.nativeEvent.offsetY };

            if (model) {
                handleAddDevice(model, position);
            }
        },
        [reactFlowInstance, handleAddDevice]
    );

    useTabSkipsCovered();

    const onEdgesDelete = useCallback((deletedEdges: any[]) => {
        deleteCables(deletedEdges.map(edge => edge.id));
    }, []);

    return (
        <div
            className="h-full w-full relative overflow-hidden bg-floor"
            onKeyDown={(e) => {
                const target = e.target as HTMLElement;
                if ((e.key === 'Enter' || e.key === ' ') && target.classList.contains('react-flow__node')) onPickDevice(target.dataset.id as string);
            }}
            // The minimap moves the map without saying who did it.
            onPointerDownCapture={(e) => { if ((e.target as Element).closest('.react-flow__minimap')) markMapMoved(); }}
            onWheelCapture={(e) => { if ((e.target as Element).closest('.react-flow__minimap')) markMapMoved(); }}
        >
            <ReactFlowProvider>
                <Hotkeys onAddSwitch={() => handleAddDevice('NS-Switch-L3-24')} />
                <CanvasKeys
                    nodes={nodes}
                    onPickDevice={onPickDevice}
                    onOpenConsole={(id) => onNodeDoubleClick(null, { id })}
                />
                <ReactFlow
                    nodes={nodes}
                    edges={edges}
                    nodeTypes={nodeTypes}
                    edgeTypes={edgeTypes}
                    onNodesChange={onNodesChange}
                    onNodeDragStart={(_event, node, dragged) => {
                        const ids = (dragged.length > 0 ? dragged : [node]).map((item) => item.id);
                        useNetworkStore.getState().beginMapMove(ids);
                    }}
                    onNodeDragStop={() => {
                        useNetworkStore.getState().endMapMove();
                    }}
                    onSelectionDragStart={(_event, dragged) => {
                        useNetworkStore.getState().beginMapMove(dragged.map((item) => item.id));
                    }}
                    onSelectionDragStop={() => {
                        useNetworkStore.getState().endMapMove();
                    }}
                    // A click on the map starts a gesture too: only one that changed the view counts.
                    onMoveStart={(_event, view) => { gestureStart.current = view; setMapDragging(true); }}
                    onMoveEnd={(event, view) => {
                        const from = gestureStart.current;
                        if (event && from && (from.x !== view.x || from.y !== view.y || from.zoom !== view.zoom)) markMapMoved();
                        setMapDragging(false);
                    }}
                    onEdgeDoubleClick={onEdgeDoubleClick}
                    onNodeClick={(_event, node) => onPickDevice(node.id)}
                    onNodeDoubleClick={onNodeDoubleClick}
                    onConnect={onConnect}
                    isValidConnection={isValidConnection}
                    onEdgesDelete={onEdgesDelete}
                    // DND Handlers
                    onInit={setReactFlowInstance}
                    onDrop={onDrop}
                    onDragOver={onDragOver}
                    fitView
                    fitViewOptions={{ padding: 0.1, maxZoom: 1.15 }}
                    snapToGrid
                    proOptions={{ hideAttribution: true }}
                    minZoom={0.05}
                    maxZoom={4}
                    defaultViewport={{ x: 0, y: 0, zoom: 0.5 }}
                    nodesDraggable={true}
                    nodesConnectable={true}
                    selectNodesOnDrag={false}
                    // Delete goes through the buttons, so a device never loses its cables on a key press.
                    deleteKeyCode={null}
                    onlyRenderVisibleElements={rendersOnlyVisible(devices.length)}
                    style={{ background: 'transparent' }}
                    onMouseMove={handleMouseMove}
                >
                    <SettleZoom />
                    <CableNames />
                    <FitOnNewDevice ids={deviceIds} />
                    <PhoneWholeMap />
                    {devices.length === 0 && <EmptyCanvasHint />}
                    <Background variant={BackgroundVariant.Dots} gap={24} size={2} />

                    {/* An empty map has nothing to zoom or to overview, and the start card needs the room. A short screen
                        has no room for the overview (the buttons are made smaller in pixel.css, so none is cut off). */}
                    {devices.length > 0 && <Controls onZoomIn={markMapMoved} onZoomOut={markMapMoved} onFitView={requestMapFit} />}

                    {shouldRenderMiniMap && devices.length > 0 && (
                        <CanvasMiniMap
                            className="minimap-custom [@media(max-height:500px)]:!hidden"
                            nodeComponent={MiniMapNode}
                            pannable
                            zoomable
                        />
                    )}

                    {showMiniMap && devices.length >= 100 && (
                        <div className="absolute bottom-6 right-6 z-10 animate-fade-in-up">
                            <div className={cn(
                                'px-4 py-2 text-[13px] font-bold bg-panel text-fg border border-line'
                            )}>
                                MiniMap disabled • High Density ({devices.length} Nodes)
                            </div>
                        </div>
                    )}
                </ReactFlow>
            </ReactFlowProvider>

            {/* ============================================ */}
            {/* CLI SIDE PANEL */}
            {/* ============================================ */}
            {hasOpenConsoles && (
                <div
                    data-map-panel
                    data-console
                    className={cn(
                        'absolute right-0 top-20 bottom-0 z-[1100] animate-fade-in-right',
                        'w-full max-w-full md:w-[600px]',
                        'glass-panel-dark',
                        'flex flex-col overflow-clip'
                    )}
                >
                    <Suspense fallback={<LoadingFallback />}>
                        <Console />
                    </Suspense>
                </div>
            )}

            {/* ============================================ */}
            {/* GLOBAL OVERLAYS */}
            {/* ============================================ */}

            <Suspense fallback={null}>
                <Inspector />
            </Suspense>

            <Suspense fallback={null}>
            </Suspense>

            {showOnboarding && (
                <Suspense fallback={null}>
                    <Onboarding onComplete={completeOnboarding} onSkip={skipOnboarding} />
                </Suspense>
            )}

            {/* Removed Replay, Flashcards buttons */}

            {/* Sizes that must win over the style sheet of React Flow */}
            <style>{`
        .minimap-custom {
          right: 24px !important;
          bottom: 24px !important;
          width: 240px !important;
          height: 160px !important;
        }
        @media (max-width: 767px) {
          .react-flow__node button[aria-label^="Open console"],
          .react-flow__node-toolbar button[aria-label^="Open console of"] {
            width: 44px !important;
            height: 44px !important;
            min-width: 44px !important;
            min-height: 44px !important;
          }
        }
      `}</style>
        </div>
    );
}
