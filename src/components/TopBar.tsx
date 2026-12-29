import { useState, useSyncExternalStore } from 'react';
import { useNetworkStore } from '../store/useNetworkStore';
import { getActiveLab, subscribeActiveLab } from '../features/guided-labs/domain/activeLab';
import { loadActiveLab } from '../features/guided-labs/domain/progress';
import { useLabKey } from '../features/guided-labs/useLabKey';
import { applyTheme, currentTheme, keepTheme, otherTheme, storedTheme, type Theme } from '../utils/theme';
import { cn } from '../utils/cn';
import { Logo } from './UI/Logo';
import { UiIcon, type IconName } from './UI/Icon';
import { ToolsMenu } from './tools/ToolsMenu';

/** The title of the lab whose devices are on the map; `null` outside labs. */
function useLabTitle(): string | null {
  const key = useLabKey();
  const guided = useSyncExternalStore(subscribeActiveLab, getActiveLab, getActiveLab);
  const [saved] = useState(() => loadActiveLab(useNetworkStore.getState().runtime.storage));
  const session = useNetworkStore((state) => state.currentLabSession);
  const availableLabs = useNetworkStore((state) => state.availableLabs);
  if (key === null) return null;
  const id = key.slice(0, key.lastIndexOf(' '));
  const scenario = session?.labId === id ? availableLabs.find((lab) => lab.id === id) : undefined;
  return scenario?.title ?? [guided, saved].find((lab) => lab?.id === id)?.title ?? null;
}

const browserStore = () => window.localStorage;

function ThemeButton() {
  const [chosen, setChosen] = useState<Theme | null>(() => storedTheme(browserStore));
  const toggle = () => {
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const next = otherTheme(currentTheme(chosen, systemDark));
    keepTheme(browserStore, next);
    applyTheme(document.documentElement, next);
    setChosen(next);
  };
  const systemDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const label = currentTheme(chosen, Boolean(systemDark)) === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <button type="button" onClick={toggle} aria-label={label} title={label} className="btn btn-bar">
      <UiIcon name="sun" />
    </button>
  );
}

function MapHistoryButtons() {
  const canUndo = useNetworkStore((state) => state.mapCanUndo);
  const canRedo = useNetworkStore((state) => state.mapCanRedo);
  const undoMap = useNetworkStore((state) => state.undoMap);
  const redoMap = useNetworkStore((state) => state.redoMap);
  const undoLabel = 'Undo the last map change. Console configuration is not undone.';
  const redoLabel = 'Redo the last map change. Console configuration is not undone.';
  return (
    <>
      <button type="button" onClick={() => undoMap()} disabled={!canUndo} aria-label={undoLabel} title={undoLabel} className="btn btn-bar">
        <UiIcon name="undo" />
        <span className="hidden min-[1100px]:inline">Undo</span>
      </button>
      <button type="button" onClick={() => redoMap()} disabled={!canRedo} aria-label={redoLabel} title={redoLabel} className="btn btn-bar">
        <UiIcon name="redo" />
        <span className="hidden min-[1100px]:inline">Redo</span>
      </button>
    </>
  );
}

interface TopBarProps {
  onOpenKeys: () => void;
}

export function TopBar({ onOpenKeys }: TopBarProps) {
  const viewMode = useNetworkStore((state) => state.viewMode);
  const setViewMode = useNetworkStore((state) => state.setViewMode);
  const openToolPanel = useNetworkStore((state) => state.openToolPanel);
  const title = useLabTitle();

  const view = (id: 'logical' | 'physical', label: string, icon: IconName) => (
    <button type="button" onClick={() => setViewMode(id)} aria-pressed={viewMode === id} aria-label={label} title={label} className="btn btn-bar">
      <UiIcon name={icon} />
      <span className="hidden lg:inline">{label}</span>
    </button>
  );

  return (
    <header className="relative z-[4000] flex h-14 shrink-0 items-center gap-1 border-b border-line bg-panel px-2 text-fg md:gap-3 md:px-4">
      <span className="title flex items-center gap-2 text-[22px]">
        <Logo />
        {/* A lab title needs the room of the word on a narrow screen; the mark stays. */}
        <span className={cn('font-display text-[24px]', title === null ? 'hidden sm:inline' : 'sr-only lg:not-sr-only')}>NetSim</span>
      </span>
      <h1 title={title ?? undefined} className={cn('title min-w-0 text-base leading-tight lg:text-lg', title === null ? 'sr-only' : 'hidden md:block')}>
        <span className="line-clamp-2">{title ?? 'NetSim network simulator'}</span>
      </h1>
      <span className="ml-auto" />
      <nav aria-label="App" className="flex shrink-0 items-center gap-0 md:gap-1">
        {view('logical', 'Map', 'map')}
        {view('physical', 'Rack', 'rack')}
        <button type="button" onClick={() => openToolPanel('guided-labs')} aria-label="Labs: open guided labs" title="Guided labs" className="btn btn-bar">
          <UiIcon name="cap" />
          <span className="hidden md:inline">Labs</span>
        </button>
        <ToolsMenu />
        <MapHistoryButtons />
        <button type="button" onClick={onOpenKeys} aria-label="Keyboard shortcuts" title="Keyboard shortcuts" className="btn btn-bar">
          <UiIcon name="keys" />
          <span className="hidden xl:inline">Keys</span>
        </button>
        <ThemeButton />
      </nav>
    </header>
  );
}
