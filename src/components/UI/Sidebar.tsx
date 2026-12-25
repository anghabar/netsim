import { NOTICE_SLOT_ID } from '../../utils/noticeSlot';
import { useEffect, useRef, useState, type DragEvent, useSyncExternalStore } from 'react';
import { getActiveLab, subscribeActiveLab } from '../../features/guided-labs/domain/activeLab';
import { useNetworkStore } from '../../store/useNetworkStore';
import { SidebarQuickTab } from '../../features/sidebar/tabs';
import { cn } from '../../utils/cn';
import { foldsToBottom, isActivationKey, SIDEBAR_FRAME, SIDEBAR_FRAME_PHONE, startsCollapsed } from '../../utils/sidebarRules';
import { DeviceSprite, type SpriteKind } from './DeviceSprite';
import { UiIcon } from './Icon';
import { HostedLinks } from './HostedLinks';
import { FEW_COMMANDS_LABEL, hasFewCommands } from '../../utils/fewCommands';
import type { SwitchModel } from '../../types/NetworkTypes';

/** Tab ids the simulator shell may pass; the sidebar renders 'devices' and 'quick'. */
export type SidebarTabId = 'quick' | 'devices' | 'labs' | 'status' | 'storage' | 'documentation';

export interface SidebarProps {
  sidebarTab?: SidebarTabId;
  setSidebarTab?: (tab: SidebarTabId) => void;
  search?: string;
  setSearch?: (value: string) => void;
  handleAddDevice?: (model: string) => void;
  // Accepted for compatibility with the shell; not used by the sidebar.
  sidebarSections?: unknown;
  toggleSection?: unknown;
  mode?: unknown;
  activeUser?: unknown;
}

interface DeviceTemplate {
  type: string;
  label: string;
  model: string;
  sprite: SpriteKind;
  category: 'routers' | 'switches' | 'endpoints' | 'modules';
  specs: {
    ports: string;
    speed: string;
    description: string;
  };
}

export const deviceTemplates: DeviceTemplate[] = [
  // Routers
  {
    type: 'router',
    label: 'Huawei AR617',
    model: 'Huawei-AR617',
    sprite: 'router',
    category: 'routers',
    specs: { ports: '5x GE', speed: '1 Gbps', description: 'SD-WAN Access Router' }
  },
  {
    type: 'router',
    label: 'Huawei AR6121',
    model: 'Huawei-AR6121',
    sprite: 'router',
    category: 'routers',
    specs: { ports: '10x GE', speed: '1 Gbps', description: 'Enterprise Router' }
  },
  {
    type: 'router',
    label: 'Cisco ISR 4321',
    model: 'Cisco-ISR-4321',
    sprite: 'router',
    category: 'routers',
    specs: { ports: '2x GE, 1x 10G', speed: '10 Gbps', description: 'Edge Router' }
  },
  {
    type: 'router',
    label: 'MikroTik CCR2004',
    model: 'MikroTik-CCR2004',
    sprite: 'router',
    category: 'routers',
    specs: { ports: '12x 10G', speed: '25 Gbps', description: 'Core Router' }
  },
  // Switches
  {
    type: 'switch',
    label: 'Huawei S5700-28TP',
    model: 'Huawei-S5700-28TP',
    sprite: 'switch',
    category: 'switches',
    specs: { ports: '28x GE', speed: '1 Gbps', description: 'L3 Managed Switch' }
  },
  {
    type: 'switch',
    label: 'Huawei S5700-52X',
    model: 'Huawei-S5700-52X-LI',
    sprite: 'switch',
    category: 'switches',
    specs: { ports: '48x GE, 4x 10G', speed: '10 Gbps', description: 'Core/Aggregation' }
  },
  {
    type: 'switch',
    label: 'Cisco Catalyst 9300',
    model: 'Cisco-Catalyst-9300',
    sprite: 'switch',
    category: 'switches',
    specs: { ports: '24x GE, 4x 10G', speed: '10 Gbps', description: 'Enterprise L3' }
  },
  {
    type: 'switch',
    label: 'Cisco Catalyst 2960L',
    model: 'Cisco-Catalyst-2960L',
    sprite: 'switch',
    category: 'switches',
    specs: { ports: '24x GE, 4x SFP', speed: '1 Gbps', description: 'L2 Access Switch' }
  },
  {
    type: 'switch',
    label: 'MikroTik CRS326',
    model: 'MikroTik-CRS326',
    sprite: 'switch',
    category: 'switches',
    specs: { ports: '24x GE, 2x 10G', speed: '10 Gbps', description: 'Cloud Router Switch' }
  },
  {
    type: 'switch',
    label: 'Aruba CX 6300',
    model: 'Aruba-CX-6300',
    sprite: 'switch',
    category: 'switches',
    specs: { ports: '24x 10G SFP+', speed: '10 Gbps', description: 'Aggregation Switch' }
  },
  // Endpoints
  {
    type: 'pc',
    label: 'PC Client',
    model: 'PC',
    sprite: 'pc',
    category: 'endpoints',
    specs: { ports: '1x Eth', speed: '1 Gbps', description: 'Generic Desktop PC' }
  },
  {
    type: 'pc',
    label: 'Access Point',
    model: 'AP-POE',
    sprite: 'ap',
    category: 'endpoints',
    specs: { ports: '1x PoE', speed: '1 Gbps', description: 'WiFi Access Point' }
  },
  {
    type: 'pc',
    label: 'VoIP Phone',
    model: 'PHONE-VOIP',
    sprite: 'phone',
    category: 'endpoints',
    specs: { ports: '1x Eth', speed: '100 Mbps', description: 'IP Phone' }
  }
];

type CategoryId = 'routers' | 'switches' | 'endpoints' | 'modules';

const categories: Array<{ id: CategoryId; label: string }> = [
  { id: 'routers', label: 'Routers' },
  { id: 'switches', label: 'Switches' },
  { id: 'endpoints', label: 'Endpoints' },
  { id: 'modules', label: 'Modules' },
];

type SidebarView = 'devices' | 'quick';

const DOCK_KEY = 'netsim-dock';
/** What the person last did with the dock; a browser that keeps nothing only forgets it. */
const keptDock = (): string | null => {
  try {
    return window.localStorage.getItem(DOCK_KEY);
  } catch {
    return null;
  }
};
const keepDock = (value: 'open' | 'folded'): void => {
  try {
    window.localStorage.setItem(DOCK_KEY, value);
  } catch {
    // Nothing to do: the choice lasts for this visit.
  }
};

const sidebarViews: Array<{ id: SidebarView; label: string }> = [
  { id: 'devices', label: 'Devices' },
  { id: 'quick', label: 'Quick' },
];

const sfpModuleModels: readonly string[] = ['10G-SR', '10G-LR'];

const TILE = 'flex min-h-[88px] w-[104px] shrink-0 flex-col items-center justify-start gap-1 border border-transparent px-1 py-1 text-center text-[13px] leading-tight text-fg hover:border-line hover:bg-raised';

export default function Sidebar(props: SidebarProps) {
  const { sidebarTab, setSidebarTab, handleAddDevice } = props;
  const [isCollapsed, setIsCollapsed] = useState(() => startsCollapsed(window.innerWidth));
  // A lab brings its own devices: the dock folds when one opens, unless the person keeps it open.
  const guided = useSyncExternalStore(subscribeActiveLab, getActiveLab, getActiveLab);
  const scenario = useNetworkStore((state) => state.currentLabSession?.labId);
  const lab = guided?.id ?? scenario ?? null;
  const [seenLab, setSeenLab] = useState<string | null>(null);
  if (lab !== seenLab) {
    setSeenLab(lab);
    if (lab !== null && keptDock() !== 'open') setIsCollapsed(true);
  }
  const fold = (folded: boolean) => {
    setIsCollapsed(folded);
    keepDock(folded ? 'folded' : 'open');
  };
  const [phone, setPhone] = useState(() => foldsToBottom(window.innerWidth));
  useEffect(() => {
    const onResize = () => setPhone(foldsToBottom(window.innerWidth));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [search, setSearch] = useState('');
  const [localView, setLocalView] = useState<SidebarView>('devices');
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    routers: true,
    switches: true,
    endpoints: true,
    modules: true
  });

  // Windows that float over the page end above the dock.
  const dock = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = dock.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const tell = () => document.documentElement.style.setProperty('--dock-h', `${element.offsetHeight}px`);
    const observer = new ResizeObserver(tell);
    observer.observe(element);
    tell();
    return () => observer.disconnect();
  }, []);

  const selectSfpModule = useNetworkStore((state) => state.selectSfpModule);
  const pendingSfpModule = useNetworkStore((state) => state.pendingSfpModule);

  // The shell owns the active tab when it passes a setter; otherwise the sidebar keeps it locally.
  const view: SidebarView = setSidebarTab ? (sidebarTab === 'quick' ? 'quick' : 'devices') : localView;

  const selectView = (next: SidebarView) => {
    setLocalView(next);
    if (setSidebarTab) setSidebarTab(next);
  };

  const toggleCategory = (id: string) => {
    setOpenCategories(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAddStart = (e: DragEvent<HTMLDivElement>, device: DeviceTemplate) => {
    e.dataTransfer.setData('application/reactflow', device.type);
    e.dataTransfer.setData('application/model', device.model);
    e.dataTransfer.effectAllowed = 'move';
  };

  const filteredTemplates = deviceTemplates.filter(d =>
    d.label.toLowerCase().includes(search.toLowerCase()) ||
    d.model.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <aside
      ref={dock}
      aria-label="Tool dock"
      className={cn(
        `${phone ? SIDEBAR_FRAME_PHONE : SIDEBAR_FRAME} z-50 flex flex-col border-t border-line bg-panel text-fg`,
        phone && !isCollapsed && 'h-[50vh]',
      )}
    >
      {/* On a phone notices sit here, in their own room above the bar, so they cover nothing. */}
      <div id={NOTICE_SLOT_ID} className="shrink-0" />
      {isCollapsed ? (
        <div className="flex h-11 items-center gap-1 px-2 max-md:h-12 max-md:justify-center">
          {sidebarViews.map(({ id, label }) => (
            <button key={id} type="button" onClick={() => { fold(false); selectView(id); }} className="btn btn-bar">
              {label}
            </button>
          ))}
          <button type="button" aria-label="Expand sidebar" title="Show the tool dock" onClick={() => fold(false)} className="btn-icon">
            <UiIcon name="up" />
          </button>
        </div>
      ) : (
        <div className={cn('flex min-h-0', phone ? 'flex-1 flex-col' : 'items-stretch')}>
          {/* Tabs, filter and the labs button */}
          <div className={cn('flex shrink-0 gap-2 p-2', phone ? 'flex-wrap items-center' : 'w-56 flex-col justify-center border-r border-line')}>
            <div className="flex min-w-0 items-center gap-1">
            <div role="tablist" aria-label="Sidebar sections" className="flex flex-1 gap-1">
              {sidebarViews.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`sidebar-tab-${id}`}
                  aria-selected={view === id}
                  aria-controls={`sidebar-panel-${id}`}
                  onClick={() => selectView(id)}
                  className={cn(
                    'min-h-[36px] flex-1 border-b-[2px] px-3 max-md:min-h-[44px]',
                    view === id ? 'border-blue font-bold text-fg' : 'border-transparent text-dim hover:text-fg',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
              <button type="button" aria-label="Collapse sidebar" title="Hide the tool dock" onClick={() => fold(true)} className="btn-icon">
                <UiIcon name="down" />
              </button>
            </div>
            {view === 'devices' && (
              <input
                type="search"
                aria-label="Filter devices"
                placeholder="Filter devices"
                className={cn('field', phone && 'min-w-0 flex-1')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
          </div>

          {view === 'quick' ? (
            <div
              role="tabpanel"
              id="sidebar-panel-quick"
              aria-labelledby="sidebar-tab-quick"
              className="custom-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto p-3 md:max-h-[38vh]"
            >
              <SidebarQuickTab />
            </div>
          ) : (
            <div
              role="tabpanel"
              id="sidebar-panel-devices"
              aria-labelledby="sidebar-tab-devices"
              className={cn(
                'custom-scrollbar min-w-0 flex-1 p-2',
                phone ? 'min-h-0 overflow-y-auto' : 'flex items-stretch gap-3 overflow-x-auto',
              )}
            >
              {categories.map((cat) => {
                const devices = filteredTemplates.filter((d) => d.category === cat.id);
                return (
                  <div key={cat.id} className="flex shrink-0 flex-col gap-1">
                    <button
                      type="button"
                      aria-expanded={openCategories[cat.id]}
                      onClick={() => toggleCategory(cat.id)}
                      className="flex min-h-[24px] items-center gap-2 self-start px-1 text-[13px] font-bold text-dim hover:underline max-md:min-h-[44px]"
                    >
                      <UiIcon name={openCategories[cat.id] ? 'down' : 'right'} />
                      {cat.label}
                    </button>
                    {openCategories[cat.id] && (
                      <div className={cn('flex gap-1', phone && 'flex-wrap')}>
                        {cat.id === 'modules'
                          ? sfpModuleModels.map((mod) => (
                              <button
                                key={mod}
                                type="button"
                                aria-pressed={pendingSfpModule === mod}
                                onClick={() => selectSfpModule(mod)}
                                className={cn(TILE, pendingSfpModule === mod && 'border-line bg-select text-fg hover:bg-select')}
                              >
                                <DeviceSprite kind="module" />
                                <span>{mod}</span>
                              </button>
                            ))
                          : devices.map((device) => (
                              <div
                                key={device.model}
                                draggable
                                onDragStart={(e) => handleAddStart(e, device)}
                                onClick={() => handleAddDevice?.(device.model)}
                                role="button"
                                tabIndex={0}
                                aria-label={`Add ${device.label}`}
                                title={`${device.model}: ${device.specs.description}, ${device.specs.ports}`}
                                onKeyDown={(e) => {
                                  if (!isActivationKey(e.key)) return;
                                  e.preventDefault();
                                  handleAddDevice?.(device.model);
                                }}
                                className={cn(TILE, 'cursor-grab active:cursor-grabbing')}
                              >
                                <DeviceSprite kind={device.sprite} />
                                <span>{device.label}</span>
                                {hasFewCommands({ vendor: 'NetSim', model: device.model as SwitchModel }) && (
                                  <span className="text-[12px] font-bold text-warn">{FEW_COMMANDS_LABEL}</span>
                                )}
                              </div>
                            ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {/* The last line of the bar, open or shut, so it lies over nothing. */}
      <HostedLinks className="shrink-0 justify-center border-t border-line px-2 md:justify-end" />
    </aside>
  );
}
