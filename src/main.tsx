import ReactDOM from 'react-dom/client';
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import 'reactflow/dist/style.css';

import type { NetworkCable, NetworkDevice } from './types/NetworkTypes';
import { useAuthStore } from './store/useAuthStore';
import { useNetworkStore } from './store/useNetworkStore';
import { attachTopologyAutosave, type AutosaveError } from './store/topologyAutosave';
import { useUiStore } from './store/useUiStore';
import { notifyAutosaveError } from './store/autosaveNotice';
import { initWasm, wasmSetTopology } from './wasm/wasmBridge';
import { applyTheme, storedTheme } from './utils/theme';

applyTheme(document.documentElement, storedTheme(() => window.localStorage));

// Lazy load route components for code splitting
const App = lazy(() => import('./App.tsx'));

const PageLoader = () => (
  <div className="flex items-center justify-center h-[var(--screen-h)] w-screen bg-page">
    <div className="flex flex-col items-center gap-4">
      <div className="w-10 h-10 border border-line border-t-transparent animate-spin" />
      <span className="text-dim text-sm">Loading...</span>
    </div>
  </div>
);

const pushTopology = (devices: NetworkDevice[], cables: NetworkCable[]): void => {
  try {
    wasmSetTopology(devices, cables);
  } catch {
    // A topology the engine cannot read must not break the store update that triggered the sync.
  }
};

const RootHandlers = () => {
  const { initListener } = useAuthStore();

  useEffect(() => {
    initListener();

    // Start-up side effects live here, not in the store module.
    const notify = (error: AutosaveError): void => notifyAutosaveError(error, useUiStore.getState().addToast);
    useNetworkStore.getState().initialize(notify);
    const detachAutosave = attachTopologyAutosave(useNetworkStore, { onError: notify });

    let cancelled = false;
    let detachEngineSync: (() => void) | null = null;
    initWasm()
      .then(() => {
        if (cancelled) return;
        const initial = useNetworkStore.getState();
        pushTopology(initial.devices, initial.cables);
        detachEngineSync = useNetworkStore.subscribe((state, previous) => {
          if (state.devices !== previous.devices || state.cables !== previous.cables) {
            pushTopology(state.devices, state.cables);
          }
        });
      })
      .catch((error: unknown) => {
        // The TypeScript CLI layer keeps working without the engine; one line says that it is missing.
        // eslint-disable-next-line no-console
        console.error('The WASM engine did not load:', error);
      });

    return () => {
      cancelled = true;
      detachAutosave();
      if (detachEngineSync) detachEngineSync();
    };
  }, [initListener]);

  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/*" element={<App />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(<RootHandlers />);
}
