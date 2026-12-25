import { Suspense } from 'react';
import { listFeatureUi } from '../../features/featureRegistry';
import { useNetworkStore } from '../../store/useNetworkStore';
import { panelSide } from '../../utils/panelSide';
import { PixelIcon } from '../UI/PixelIcon';

/** Renders the feature panel selected in the Tools menu inside a shared frame. */
export function FeaturePanelHost() {
  const activeToolPanel = useNetworkStore((state) => state.activeToolPanel);
  const closeToolPanel = useNetworkStore((state) => state.closeToolPanel);
  const openConsoles = useNetworkStore((state) => state.openConsoleIds.length);
  const feature = listFeatureUi().find((entry) => entry.id === activeToolPanel);

  if (!feature) return null;
  const Panel = feature.Panel;

  return (
    <aside
      role="dialog"
      data-map-panel
      data-tool-panel
      aria-label={feature.title}
      style={{ bottom: 'var(--dock-h, 0px)' }}
      className={`fixed top-20 -mt-4 z-[5000] w-full max-w-md flex flex-col bg-panel text-fg border-line md:max-w-[380px] ${
        panelSide(openConsoles) === 'left' ? 'left-0 border-r-4' : 'right-0 border-l-4'
      } border-t-4`}
    >
      <header className="flex items-center justify-between gap-2 border-b-4 border-line px-4 py-2">
        <h2 className="title text-xl">{feature.title}</h2>
        <button type="button" onClick={closeToolPanel} aria-label={`Close ${feature.title}`} className="btn-icon">
          <PixelIcon name="close" />
        </button>
      </header>
      <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
        <Suspense fallback={<p role="status" className="text-dim">Loading…</p>}>
          <Panel onClose={closeToolPanel} />
        </Suspense>
      </div>
    </aside>
  );
}
