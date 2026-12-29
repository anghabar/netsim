import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useEscapeClose } from '../../hooks/useEscapeClose';
import { listFeatureUi } from '../../features/featureRegistry';
import { getActiveLab, subscribeActiveLab } from '../../features/guided-labs/domain/activeLab';
import { LabSheetBar } from '../../features/guided-labs/LabSheetBar';
import { useNetworkStore } from '../../store/useNetworkStore';
import { LAB_SHEET_MAX, LAB_SHEET_OPEN, labSheetOnPhone, zoomControlsCompact } from '../../utils/labSheet';
import { useLabSheet } from '../../utils/labSheetStore';
import { panelSide } from '../../utils/panelSide';
import { useToolPanelBox } from '../../utils/toolPanelBox';
import { UiIcon } from '../UI/Icon';

/** Renders the feature panel selected in the Tools menu inside a shared frame. */
export function FeaturePanelHost() {
  const activeToolPanel = useNetworkStore((state) => state.activeToolPanel);
  const closeToolPanel = useNetworkStore((state) => state.closeToolPanel);
  const openConsoles = useNetworkStore((state) => state.openConsoleIds.length);
  const feature = listFeatureUi().find((entry) => entry.id === activeToolPanel);
  const labOpen = useSyncExternalStore(subscribeActiveLab, () => getActiveLab() !== null, () => false);
  const folded = useLabSheet((state) => state.folded);
  const setFolded = useLabSheet((state) => state.setFolded);
  const line = useLabSheet((state) => state.line);
  const [size, setSize] = useState(() => ({
    width: typeof window === 'undefined' ? 1024 : window.innerWidth,
    height: typeof window === 'undefined' ? 768 : window.innerHeight,
  }));

  useEffect(() => {
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const sheet = feature?.id === 'guided-labs' && labSheetOnPhone(size.width, labOpen, size.height);
  const shortSide = !sheet && size.width < 768 && size.height < 480;

  useEffect(() => {
    if (!sheet) setFolded(false);
  }, [sheet, setFolded]);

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
    const measure = () => {
      useToolPanelBox.setState({ width: panel.offsetWidth });
      const lift = sheet ? panel.offsetHeight : 0;
      document.documentElement.style.setProperty('--lab-sheet-h', `${lift}px`);
      const canvas = document.querySelector('.react-flow');
      const free = canvas instanceof HTMLElement ? canvas.getBoundingClientRect().height - lift : 0;
      document.documentElement.dataset.zoomCompact = !sheet ? '' : zoomControlsCompact(free) ? '1' : '0';
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => {
      observer.disconnect();
      useToolPanelBox.setState({ width: 0 });
      document.documentElement.style.setProperty('--lab-sheet-h', '0px');
      document.documentElement.dataset.zoomCompact = '';
    };
  }, [shown, activeToolPanel, sheet, folded, size.height, size.width]);

  if (!feature) return null;
  const Panel = feature.Panel;
  const side = panelSide(openConsoles) === 'left' ? 'left-0 border-r' : 'right-0 border-l';

  return (
    <aside
      ref={frame}
      role="dialog"
      aria-label={feature.title}
      data-map-panel
      data-tool-panel
      data-lab-sheet={sheet ? (folded ? 'folded' : 'open') : undefined}
      style={
        sheet
          ? {
              bottom: 'var(--dock-h, 0px)',
              top: 'auto',
              height: folded ? 'auto' : LAB_SHEET_OPEN,
              maxHeight: folded ? undefined : LAB_SHEET_MAX,
            }
          : { bottom: 'var(--dock-h, 0px)' }
      }
      className={
        sheet
          ? 'fixed left-0 right-0 z-[5000] flex w-full flex-col border-t border-line bg-panel text-fg'
          : `fixed top-20 -mt-4 z-[5000] w-full flex flex-col bg-panel text-fg border-line ${shortSide ? 'max-w-[220px]' : 'max-w-md md:max-w-[380px]'} ${side} border-t`
      }
    >
      {sheet ? (
        <LabSheetBar
          line={folded ? line || feature.title : feature.title}
          folded={folded}
          onToggle={() => setFolded(!folded)}
          onClose={closeToolPanel}
        />
      ) : (
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 className="title text-lg">{feature.title}</h2>
          <div className="flex items-center gap-1">
            <button type="button" onClick={closeToolPanel} aria-label={`Close ${feature.title}`} className="btn-icon">
              <UiIcon name="close" />
            </button>
          </div>
        </header>
      )}
      <div className={sheet && folded ? 'hidden' : 'custom-scrollbar flex-1 overflow-y-auto p-4'}>
        <Suspense fallback={<p role="status" className="text-dim">Loading…</p>}>
          <Panel onClose={closeToolPanel} />
        </Suspense>
      </div>
    </aside>
  );
}
