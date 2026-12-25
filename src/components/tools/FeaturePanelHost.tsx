import { Suspense, useCallback, useEffect, useRef } from 'react';
import { useEscapeClose } from '../../hooks/useEscapeClose';
import { listFeatureUi } from '../../features/featureRegistry';
import { useNetworkStore } from '../../store/useNetworkStore';
import { panelSide } from '../../utils/panelSide';
import { useToolPanelBox } from '../../utils/toolPanelBox';
import { UiIcon } from '../UI/Icon';

/** Renders the feature panel selected in the Tools menu inside a shared frame. */
export function FeaturePanelHost() {
  const activeToolPanel = useNetworkStore((state) => state.activeToolPanel);
  const closeToolPanel = useNetworkStore((state) => state.closeToolPanel);
  const openConsoles = useNetworkStore((state) => state.openConsoleIds.length);
  const feature = listFeatureUi().find((entry) => entry.id === activeToolPanel);

  const shown = feature !== undefined;
  // Escape closes the panel and gives the focus back to what opened it.
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (shown) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [shown]);
  const close = useCallback(() => {
    closeToolPanel();
    if (opener.current?.isConnected) opener.current.focus();
  }, [closeToolPanel]);
  useEscapeClose('panel', shown, close);

  // The stylesheet decides how wide the panel is, and that changes with what it shows.
  const frame = useRef<HTMLElement>(null);
  useEffect(() => {
    const panel = frame.current;
    if (!shown || !panel) return;
    const measure = () => useToolPanelBox.setState({ width: panel.offsetWidth });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => {
      observer.disconnect();
      useToolPanelBox.setState({ width: 0 });
    };
  }, [shown, activeToolPanel]);

  if (!feature) return null;
  const Panel = feature.Panel;

  return (
    <aside
      ref={frame}
      role="dialog"
      data-map-panel
      data-tool-panel
      aria-label={feature.title}
      style={{ bottom: 'var(--dock-h, 0px)' }}
      className={`fixed top-20 -mt-4 z-[5000] w-full max-w-md flex flex-col bg-panel text-fg border-line md:max-w-[380px] ${
        panelSide(openConsoles) === 'left' ? 'left-0 border-r' : 'right-0 border-l'
      } border-t`}
    >
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
        <h2 className="title text-lg">{feature.title}</h2>
        <button type="button" onClick={closeToolPanel} aria-label={`Close ${feature.title}`} className="btn-icon">
          <UiIcon name="close" />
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
