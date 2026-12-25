import { applySelection } from './utils/selection';
import { useUiStore } from './store/useUiStore';
import { lazy, useEffect, useMemo, Suspense, useCallback, useState } from 'react';
import 'reactflow/dist/style.css';

// Stores
import { useNetworkStore } from './store/useNetworkStore';
import { useAuthStore } from './store/useAuthStore';
import { ReactFlowProvider } from 'reactflow';
import { TopBar } from './components/TopBar';

// Components
import { ErrorBoundary } from './components/ErrorBoundary';
import Sidebar from './components/UI/Sidebar';
import SimulatorCanvas from './components/UI/SimulatorCanvas';
import { Toasts } from './components/Toasts';
import { FeaturePanelHost } from './components/tools/FeaturePanelHost';
import { ShareLinkGate } from './features/share-link/ShareLinkGate';
import { HotkeysModal } from './components/HotkeysModal';

// Views
// Hooks
import { useSimulatorState } from './hooks/useSimulatorState';
import { FLOATING_LAYER_ID } from './utils/inspectorLayout';
import { useTopologyActions } from './hooks/useTopologyActions';

import { Routes, Route, Navigate } from 'react-router-dom';

const LabsPanelEnhanced = lazy(() =>
  import('./features/labs/components/LabsPanelEnhanced').then((mod) => ({ default: mod.LabsPanelEnhanced })),
);
const RackView = lazy(() =>
  import('./components/Network/Rack/RackView').then((mod) => ({ default: mod.RackView })),
);


export default function App() {
  const { initListener } = useAuthStore();

  useEffect(() => {
    initListener();
  }, [initListener]);

  return (
    <ErrorBoundary>
      <Toasts />
      <Suspense fallback={<div className="bg-page h-screen w-screen flex items-center justify-center text-dim">Loading Simulator...</div>}>
        <Routes>

          {/* Root Route - Direct Access to Simulator */}
          <Route path="/" element={
            <ReactFlowProvider>
              <SimulatorWrapper />
            </ReactFlowProvider>
          } />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

function SimulatorWrapper() {
  return <Simulator />;
}

function Simulator() {
  const { activeUser, mode } = useAuthStore();
  const activeConsoleId = useNetworkStore((state) => state.activeConsoleId);
  const viewMode = useNetworkStore((state) => state.viewMode);
  const showLabsPanel = useNetworkStore((state) => state.showLabsPanel);
  const setShowLabsPanel = useNetworkStore((state) => state.setShowLabsPanel);
  const currentLabSession = useNetworkStore((state) => state.currentLabSession);

  const uiState = useSimulatorState();
  const topologyActions = useTopologyActions();

  // A tap or click selects a device: its card then shows the button that deletes it.
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const { onNodesChange: moveNodes } = topologyActions;
  const onNodesChange = useCallback((changes: Parameters<typeof moveNodes>[0]) => {
    moveNodes(changes);
    setSelected((current) => applySelection(current, changes));
    const pick = changes.find((change) => change.type === 'select' && change.selected);
    if (pick && 'id' in pick) {
      useUiStore.setState({ picked: { id: pick.id as string } });
      // A port chosen on another device no longer holds the Inspector.
      const port = useNetworkStore.getState().selectedPort;
      if (port && port.deviceId !== pick.id) useNetworkStore.setState({ selectedPort: null });
    }
  }, [moveNodes]);

  const nodes = useMemo(() => topologyActions.devices.map(d => ({
    id: d.id,
    type: 'networkNode',
    position: d.position,
    data: d,
    selected: selected.has(d.id),
  })), [topologyActions.devices, selected]);

  const shouldRenderMiniMap = useMemo(() => {
    return uiState.showMiniMap && topologyActions.devices.length < 100;
  }, [uiState.showMiniMap, topologyActions.devices.length]);

  // The dock comes first in the page and is drawn at the bottom.
  return (
    <div className="flex flex-col-reverse h-screen w-screen overflow-hidden bg-page text-fg font-sans">

      {/* Tool dock */}
      <Sidebar
        sidebarTab={uiState.sidebarTab}
        setSidebarTab={uiState.setSidebarTab}
        search={uiState.search}
        setSearch={uiState.setSearch}
        sidebarSections={uiState.sidebarSections}
        toggleSection={uiState.toggleSection}
        handleAddDevice={topologyActions.handleAddDevice}
        mode={mode}
        activeUser={activeUser}
      />

      {/* The bar and the map */}
      <main className="flex-1 min-h-0 relative flex flex-col w-full overflow-clip">
        <TopBar onOpenKeys={uiState.hotkeysModal.open} />

        {/* Content Views */}
        {viewMode === 'physical' ? (
          <div className="flex-1 min-h-0 bg-floor relative">
            <Suspense fallback={null}>
              <RackView />
            </Suspense>
          </div>
        ) : (
          <div className="canvas-area flex-1 min-h-0 w-full relative">
            <SimulatorCanvas
              nodes={nodes}
              edges={topologyActions.edges}
              onNodesChange={onNodesChange}
              onEdgeDoubleClick={topologyActions.onEdgeDoubleClick}
              onNodeDoubleClick={(_event: unknown, node: { id: string }) => topologyActions.handleOpenDeviceConsole(node.id)}
              shouldRenderMiniMap={shouldRenderMiniMap}
              showMiniMap={uiState.showMiniMap}
              devices={topologyActions.devices}
              activeConsoleId={activeConsoleId}
              showOnboarding={false}
              completeOnboarding={() => { }}
              skipOnboarding={() => { }}
              handleAddDevice={topologyActions.handleAddDevice}
            />
          </div>
        )}
      </main>

      {/* Floating windows live outside <main>, in a layer above it and the dock, and below
          lab panels, modals and toasts. */}
      <div id={FLOATING_LAYER_ID} className="relative z-[60] h-0 w-0" />

      {(showLabsPanel || currentLabSession) && (
        <Suspense fallback={null}>
          <LabsPanelEnhanced
            isOpen={showLabsPanel}
            onClose={() => setShowLabsPanel(false)}
          />
        </Suspense>
      )}

      <FeaturePanelHost />

      <HotkeysModal isOpen={uiState.hotkeysModal.isOpen} onClose={uiState.hotkeysModal.close} />

      <ShareLinkGate />
    </div>
  );
}
