import { coveredRight } from '../utils/panelSide';
import { useToolPanelBox } from '../utils/toolPanelBox';
import { isPlainKey } from '../utils/plainKey';
import { deleteCables, deleteDevice } from '../store/undoableDelete';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Settings2,
  ShieldCheck,
  Terminal,
  Trash2,
  Save,
  Monitor,
  Box,
  Copy
} from 'lucide-react';
import { useNetworkStore } from '../store/useNetworkStore';
import { useUiStore } from '../store/useUiStore';
import { buildNetworkView } from '../features/guided-labs/domain/network';
import { PortMode } from '../types/NetworkTypes';
import { cn } from '../utils/cn';
import { Tooltip } from './UI/Tooltip';
import { Button } from './shadcn-ui/button';
import { Input } from './UI/Input';
import { Badge } from './UI/Badge';
import { Progress } from './UI/Progress';
import { Toggle } from './UI/Toggle';
import { FLOATING_LAYER_ID, INSPECTOR_MARGIN, INSPECTOR_WIDTH, inspectorBounds } from '../utils/inspectorLayout';
import { showsMiniMap } from '../utils/canvasFit';
import { useInspectorBox } from '../utils/inspectorBox';
import { portState } from '../utils/portState';
import { useLabKey } from '../features/guided-labs/useLabKey';
import { consoleWidth } from '../utils/consoleWidth';
import { inspectorVlanPatch, nativeVlanOf, portPvidField, withLineState } from '../utils/linkState';
import { portStpOnMap } from '../utils/stpMap';
import { PortStpStatus } from './Inspector/PortStpStatus';

// Room for a piece of the map beside the window when it opens by itself.
const MAP_ROOM = 336;

/** The room the "Open Inspector" button needs. */
const OFFER_WIDTH = 200;

/**
 * Inspector Panel - Pure Tailwind implementation.
 * Draggable floating panel for device/port configuration.
 */
export function Inspector() {
  const devices = useNetworkStore(state => state.devices);
  const selectedPort = useNetworkStore(state => state.selectedPort);
  const activeConsoleId = useNetworkStore(state => state.activeConsoleId);
  const cables = useNetworkStore(state => state.cables);
  const updatePortConfig = useNetworkStore(state => state.updatePortConfig);
  const updateDevice = useNetworkStore(state => state.updateDevice);
  const addToast = useUiStore(state => state.addToast);
  const bringToFront = useUiStore(state => state.bringToFront);

  const [form, setForm] = useState({
    description: '',
    mode: 'access' as PortMode,
    vlan: '',
    allowed: '',
    ip: '',
    mask: '',
    enabled: true,
    portSecurityEnabled: false,
    maxMacs: '1',
    sticky: false,
    shutdownOnViolation: true
  });

  const [deviceForm, setDeviceForm] = useState({
    clabKind: '',
    clabImage: '',
    clabCmd: ''
  });

  // The saved window position, or the default one at the right edge of the screen.
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('netsim-inspector-pos') ?? 'null');
      if (parsed && typeof parsed.x === 'number' && typeof parsed.y === 'number') return { x: parsed.x, y: parsed.y };
    } catch {
      // A saved position that cannot be read is ignored; the default position is used.
    }
    return { x: Math.max(INSPECTOR_MARGIN, window.innerWidth - INSPECTOR_WIDTH - 20), y: 80 };
  });
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const dragOffset = useRef({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  // Closed with its X until the selection changes; in a lab it opens only when asked.
  const [closed, setClosed] = useState(false);
  const [asked, setAsked] = useState(false);
  const [quiet, setQuiet] = useState(false);
  // Opened with its button: the focus goes into the window.
  const takeFocus = useRef(false);
  const windowRef = useRef<HTMLDivElement>(null);
  const labKey = useLabKey();
  const consoleOpen = useNetworkStore(state => state.openConsoleIds.length > 0);
  const [zIndex, setZIndex] = useState<number>(() => useUiStore.getState().windowZ['inspector'] ?? 1500);
  const [lastDeviceId, setLastDeviceId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('status');

  // Remember the last console device, so the inspector keeps showing it after the console closes.
  const [seenConsoleId, setSeenConsoleId] = useState<string | null>(null);
  if (activeConsoleId && activeConsoleId !== seenConsoleId) {
    setSeenConsoleId(activeConsoleId);
    setLastDeviceId(activeConsoleId);
    setQuiet(false);
  }

  // A device selected on the map is the one shown. Selecting it does not open a closed window
  // over the map: it offers "Open Inspector".
  const picked = useUiStore(state => state.picked);
  const [pickSeen, setPickSeen] = useState(picked);
  if (picked !== pickSeen) {
    setPickSeen(picked);
    if (picked) {
      setLastDeviceId(picked.id);
      setClosed(false);
      if (useInspectorBox.getState().box === null) setQuiet(true);
    }
  }

  const info = useMemo(() => {
    if (selectedPort) {
      const dev = devices.find(d => d.id === selectedPort.deviceId);
      const port = dev?.ports.find(p => p.id === selectedPort.portId);
      return { dev, port, kind: 'port' as const };
    }
    // The console opened or the device selected last.
    const last = devices.find(d => d.id === lastDeviceId) ?? devices.find(d => d.id === activeConsoleId);
    if (last) return { dev: last, port: undefined, kind: 'device' as const };
    return null;
  }, [devices, selectedPort, activeConsoleId, lastDeviceId]);

  const { dev, port, kind } = info || { dev: null, port: null, kind: null };

  // The same table `show ip route` prints.
  const routeCount = useMemo(
    () => (dev ? buildNetworkView(devices, cables).routingTable(dev).length : 0),
    [dev, devices, cables],
  );

  const runningConfigLines = useMemo(() => {
    if (!dev) return [];
    const lines: string[] = [];
    lines.push(`hostname ${dev.hostname}`);
    dev.ports.forEach(p => {
      lines.push(`interface ${p.name}`);
      if (p.config.description) lines.push(`  description ${p.config.description}`);
      lines.push(p.config.enabled === false ? '  shutdown' : '  no shutdown');
      if (p.config.mode === 'access') {
        lines.push('  switchport mode access');
        if (p.config.vlan) lines.push(`  switchport access vlan ${p.config.vlan}`);
      } else if (p.config.mode === 'trunk') {
        lines.push('  switchport mode trunk');
        if (p.config.allowedVlans?.length) {
          lines.push(`  switchport trunk allowed vlan ${p.config.allowedVlans.join(', ')}`);
        }
      }
    });
    return lines;
  }, [dev]);

  // The ports as the status tab shows them; the forms keep the saved device.
  const portCounters = useMemo(() => {
    const onWire = dev ? withLineState(dev, devices, cables).ports : [];
    const states = onWire.map(portState);
    const count = (state: string) => states.filter(s => s === state).length;
    const rows = onWire.slice(0, 8).map((p, i) => ({ name: p.name, mode: p.config.mode, state: states[i] }));
    const byId = new Map(onWire.map((p, i) => [p.id, states[i]]));
    return { up: count('up'), down: count('down'), unused: count('unused'), total: states.length, rows, byId };
  }, [dev, devices, cables]);

  const portWire = (port && portCounters.byId.get(port.id)) ?? 'unused';

  const [labSeen, setLabSeen] = useState<string | null>(null);
  if (labKey !== labSeen) {
    setLabSeen(labKey);
    setAsked(false);
  }

  // Position & Dragging Logic
  useEffect(() => {
    localStorage.setItem('netsim-inspector-pos', JSON.stringify(pos));
  }, [pos]);

  // The form and tab follow the selection; they are reset when the selection changes.
  const selectionKey = info ? (info.port ? `port:${info.dev?.id}:${info.port.id}` : `device:${info.dev?.id}`) : '';
  const [selectionSeen, setSelectionSeen] = useState<string | null>(null);
  if (selectionKey !== selectionSeen) {
    setSelectionSeen(selectionKey);
    if (info) setClosed(false);
    if (info?.port) {
      setForm({
        description: info.port.config.description ?? '',
        mode: info.port.config.mode,
        vlan: String(portPvidField(info.port)),
        allowed: info.port.config.allowedVlans?.join(',') ?? '',
        ip: info.port.config.ipAddress ?? '',
        mask: info.port.config.subnetMask?.toString() ?? '',
        enabled: info.port.config.enabled ?? true,
        portSecurityEnabled: info.port.config.portSecurity?.enabled ?? false,
        maxMacs: info.port.config.portSecurity?.maxMacs?.toString() ?? '1',
        sticky: info.port.config.portSecurity?.sticky ?? false,
        shutdownOnViolation: info.port.config.portSecurity?.shutdownOnViolation ?? true
      });
      setActiveTab('config');
    } else {
      setActiveTab('status');
    }
  }

  const [deviceFormFor, setDeviceFormFor] = useState<string | undefined>(undefined);
  if (dev && dev.id !== deviceFormFor) {
    setDeviceFormFor(dev.id);
    setDeviceForm({
      clabKind: dev.containerlab?.kind || '',
      clabImage: dev.containerlab?.image || '',
      clabCmd: dev.containerlab?.cmd || ''
    });
  }

  const handleSaveDevice = () => {
    if (!dev) return;
    updateDevice(dev.id, {
      containerlab: {
        kind: deviceForm.clabKind,
        image: deviceForm.clabImage,
        cmd: deviceForm.clabCmd || undefined
      }
    });
    addToast('Containerlab configuration saved', 'success');
  };

  const dock = (side: 'left' | 'right') => {
    // Docked left, it sits at the left edge of the canvas, not over the sidebar.
    const canvasLeft = document.querySelector('main')?.getBoundingClientRect().left ?? 0;
    const targetX = side === 'left' ? canvasLeft + 24 : window.innerWidth - INSPECTOR_WIDTH - 20;
    const box = inspectorBounds({ x: targetX, y: 80 }, window.innerWidth, window.innerHeight);
    setPos({ x: box.left, y: box.top });
  };

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (!dragging) return;
      const box = inspectorBounds(
        { x: e.clientX - dragOffset.current.x, y: e.clientY - dragOffset.current.y },
        window.innerWidth,
        window.innerHeight,
      );
      setPos({ x: box.left, y: box.top });
    };
    const handleUp = () => setDragging(false);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [dragging]);

  const startDrag = (e: ReactMouseEvent) => {
    setZIndex(bringToFront('inspector'));
    setDragging(true);
    dragOffset.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
  };

  const focusFront = () => setZIndex(bringToFront('inspector'));

  const handleSave = () => {
    if (!dev || !port) return;
    const vlanValue = form.vlan ? Number(form.vlan) : undefined;
    updatePortConfig(dev.id, port.id, {
      description: form.description || undefined,
      mode: form.mode,
      ...inspectorVlanPatch(form.mode, vlanValue),
      allowedVlans: form.allowed ? form.allowed.split(',').map(v => Number(v.trim())) : undefined,
      ipAddress: form.ip || undefined,
      subnetMask: form.mask ? Number(form.mask) : undefined,
      enabled: form.enabled,
      portSecurity: {
        enabled: form.portSecurityEnabled,
        maxMacs: Number(form.maxMacs) || 1,
        sticky: form.sticky,
        stickyMacs: port.config.portSecurity?.stickyMacs || [],
        shutdownOnViolation: form.shutdownOnViolation
      }
    });
    addToast(`Port ${port.name} updated`, 'success');
  };

  // With a console open the window sits to its left and never over it.
  // A tool panel, such as the guided labs, lies over whatever is under its side of the screen.
  const panelWidth = useToolPanelBox(state => state.width);
  const covered = coveredRight(panelWidth, consoleOpen ? 1 : 0);
  const free = viewport.width - covered;
  const box = inspectorBounds(pos, covered && free >= OFFER_WIDTH ? free : viewport.width, viewport.height);
  const consoleSize = consoleWidth(viewport.width);
  const room = viewport.width - consoleSize - box.width - 12;
  const noRoom = consoleOpen && !selectedPort && room < INSPECTOR_MARGIN;
  // By itself it opens only outside labs, and only where it does not cover the sidebar.
  const waits = !selectedPort && !asked && (quiet || labKey !== null || (consoleOpen && room < MAP_ROOM));
  const shown = !!dev && !noRoom && !closed && !waits;
  const left = consoleOpen ? Math.max(INSPECTOR_MARGIN, Math.min(box.left, room)) : box.left;

  const close = useCallback(() => { setClosed(true); setAsked(false); }, []);
  const open = useCallback(() => { takeFocus.current = true; setClosed(false); setAsked(true); }, []);
  // The key I does what the "Open Inspector" button does, which is far down the Tab order.
  const offered = !!dev && !noRoom && !shown;
  useEffect(() => {
    if (!offered) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPlainKey(event, 'i') || document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      open();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [offered, open]);
  useEscapeClose('inspector', shown, close);

  useEffect(() => {
    useInspectorBox.setState({
      box: shown ? { x: left, y: box.top, width: box.width, height: box.maxHeight } : null,
    });
  }, [shown, left, box.top, box.width, box.maxHeight]);

  useEffect(() => {
    if (!shown || !takeFocus.current) return;
    takeFocus.current = false;
    windowRef.current?.querySelector<HTMLElement>('[aria-label="Close inspector"]')?.focus();
  }, [shown]);

  if (!dev || noRoom) return null;
  const layer = document.getElementById(FLOATING_LAYER_ID) ?? document.body;
  if (!shown) {
    // Beside the console or a panel, or above the minimap. A panel on the right hides the minimap.
    const right = consoleOpen ? consoleSize + 16 : covered + 24;
    // A panel as wide as the screen leaves no place for the button.
    if (viewport.width - right < OFFER_WIDTH) return null;
    const lift = !consoleOpen && !covered && showsMiniMap(viewport.width) ? 200 : 24;
    const bottom = `calc(${lift}px + var(--dock-h, 0px))`;
    return createPortal(
      <button
        onClick={open}
        aria-keyshortcuts="I"
        style={{ right, bottom }}
        data-map-float
        className="btn btn-go fixed z-[1000]"
      >
        <Settings2 size={16} />
        Open Inspector
      </button>,
      layer
    );
  }

  return createPortal(
    <div
      ref={windowRef}
      data-inspector
      data-map-panel
      onMouseDown={focusFront}
      style={{ left, top: box.top, width: box.width, maxHeight: `min(${box.maxHeight}px, calc(var(--screen-h) - ${box.top}px - var(--dock-h, 0px) - 8px))`, zIndex }}
      className={cn(
        'fixed w-[360px] max-w-[calc(100vw-16px)] flex flex-col overflow-hidden transition-shadow duration-500',
        'border border-line bg-panel text-fg',
        dragging && " ring-1 ring-[var(--focus)]"
      )}
    >
      {/* HEADER / DRAG HANDLE */}
      <div
        onMouseDown={startDrag}
        className={cn(
          'flex items-center justify-between p-6 [@media(max-height:500px)]:py-2 select-none bg-raised border-b border-line',
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        )}
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-raised flex items-center justify-center border border-line">
            <Settings2 size={16} className="text-link" />
          </div>
          <div className="flex flex-col">
            <span className="text-[13px] font-bold text-dim">Node Inspector</span>
            <span className="text-[14px] font-bold text-fg truncate max-w-[150px]">{dev.hostname}</span>
          </div>
        </div>
        <div className="flex gap-2">
          <Tooltip content="Dock Left">
            <button onClick={() => dock('left')} onMouseDown={e => e.stopPropagation()} className="btn-icon">
              <ChevronLeft size={16} />
            </button>
          </Tooltip>
          <Tooltip content="Dock Right">
            <button onClick={() => dock('right')} onMouseDown={e => e.stopPropagation()} className="btn-icon">
              <ChevronRight size={16} />
            </button>
          </Tooltip>
          <button onClick={(e) => { e.stopPropagation(); close(); }} aria-label="Close inspector" className="btn-icon">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Tabs Switcher */}
      <div className="px-6 pt-4">
        <div className="flex p-1 bg-raised border border-line">
          <button
            onClick={() => setActiveTab('status')}
            className={cn("flex-1 py-2 max-md:min-h-[44px] text-[13px] font-bold transition-all", activeTab === 'status' ? "bg-select text-fg shadow-[inset_0_-2px_0_var(--accent)]" : "text-dim hover:text-fg")}
          >
            Status
          </button>
          {kind === 'port' && (
            <button
              onClick={() => setActiveTab('config')}
              className={cn("flex-1 py-2 max-md:min-h-[44px] text-[13px] font-bold transition-all", activeTab === 'config' ? "bg-select text-fg shadow-[inset_0_-2px_0_var(--accent)]" : "text-dim hover:text-fg")}
            >
              Config
            </button>
          )}
          <button
            onClick={() => setActiveTab('system')}
            className={cn("flex-1 py-2 max-md:min-h-[44px] text-[13px] font-bold transition-all", activeTab === 'system' ? "bg-select text-fg shadow-[inset_0_-2px_0_var(--accent)]" : "text-dim hover:text-fg")}
          >
            Core
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-6 pt-4 space-y-6">

        {activeTab === 'status' && (
          <div className="space-y-6 animate-fade-in-up">
            <dl className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line pb-2">
              <dt className="text-[13px] font-bold text-dim">MAC address</dt>
              <dd className="select-text font-mono text-[14px] text-fg">{dev.macAddress?.toUpperCase() ?? 'None'}</dd>
            </dl>

            {kind === 'port' && port && (() => {
              const seen = portStpOnMap(devices, cables, dev, port);
              return seen ? <PortStpStatus role={seen.role} state={seen.state} /> : null;
            })()}

            {/* Health Overview */}
            <div className={cn('grid gap-3', portCounters.down > 0 ? 'grid-cols-3' : 'grid-cols-2')}>
              <div className="p-4 glass-card border-ok bg-raised text-center">
                <p className="text-3xl font-bold text-fg">{portCounters.up}</p>
                <Badge variant="success" size="sm" className="bg-transparent border-none">PORTS UP</Badge>
              </div>
              {portCounters.down > 0 && (
                <div className="p-4 glass-card border-bad bg-raised text-center">
                  <p className="text-3xl font-bold text-fg">{portCounters.down}</p>
                  <Badge variant="danger" size="sm" className="bg-transparent border-none">DOWN</Badge>
                </div>
              )}
              <div className="p-4 glass-card border-line text-center">
                <p className="text-3xl font-bold text-fg">{portCounters.unused}</p>
                <Badge variant="default" size="sm" className="bg-transparent border-none">UNUSED</Badge>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-end mb-1">
                <span className="text-[13px] font-bold text-dim  ">Ports in use</span>
                <span className="text-[14px] font-bold text-fg">{Math.round((portCounters.up / (portCounters.total || 1)) * 100)}%</span>
              </div>
              <Progress value={portCounters.up} max={portCounters.total || 1} size="md" variant="cyan" animated />
            </div>

            {/* Port Quick Monitor */}
            <div className="space-y-4">
              <span className="text-[13px] font-bold text-dim block border-b border-line pb-2">First 8 ports</span>
              <div className="space-y-1">
                {portCounters.rows.map(p => (
                  <div key={p.name} className="flex items-center justify-between p-2 hover:bg-raised transition-colors border border-transparent hover:border-line group">
                    <div className="flex items-center gap-3">
                      <div className={cn("w-2 h-2", p.state === 'up' ? "bg-green " : p.state === 'down' ? "bg-red" : "bg-mauve")} />
                      <span className="text-[13px] font-mono font-bold text-fg group-hover:text-fg transition-colors">{p.name.replace('GigabitEthernet', 'GE')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-bold text-dim  ">{p.mode}</span>
                      <Badge variant={p.state === 'up' ? 'cyan' : p.state === 'down' ? 'danger' : 'default'} size="sm" className="px-1.5 py-0 min-w-[40px] text-center">
                        {p.state.toUpperCase()}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Routing / Protocol Info */}
            <div className="space-y-3 p-4 glass-card bg-raised border-line">
              <span className="text-[13px] font-bold text-link flex items-center gap-2">
                <ShieldCheck size={12} /> Routing status
              </span>
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div className="flex flex-col">
                  <span className="text-[13px] font-bold text-dim ">OSPF</span>
                  <span className="text-sm font-bold text-fg">{dev.ospfEnabled ? 'Running' : 'Not running'}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[13px] font-bold text-dim ">Route Entries</span>
                  <span className="text-sm font-bold text-fg">{routeCount} {routeCount === 1 ? 'Route' : 'Routes'}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'config' && kind === 'port' && port && (
          <div className="space-y-6 animate-fade-in-up">
            <div className="flex justify-between items-center p-4 glass-panel bg-raised border-line">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-raised border border-line flex items-center justify-center">
                  <Monitor size={20} className="text-link" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[13px] font-bold text-dim  ">Physical Interface</span>
                  <span className="text-sm font-bold text-fg">{port.name}</span>
                </div>
              </div>
              <Badge variant={portWire === 'up' ? 'success' : portWire === 'down' ? 'danger' : 'default'} dot>{portWire.toUpperCase()}</Badge>
            </div>

            {(() => {
              const seen = portStpOnMap(devices, cables, dev, port);
              return seen ? <PortStpStatus role={seen.role} state={seen.state} /> : null;
            })()}

            <div className="space-y-4">
              <Input
                label="Description"
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                variant="cyan"
                placeholder="Interface purpose..."
              />

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[13px] font-bold text-dim ml-1">Switching Mode</label>
                  <select
                    value={form.mode}
                    onChange={e => {
                      const mode = e.target.value as PortMode;
                      const shown = mode === 'trunk' || mode === 'hybrid'
                        ? (port ? nativeVlanOf({ ...port, config: { ...port.config, mode } }) : 1)
                        : (port?.config.vlan ?? 1);
                      setForm(f => ({ ...f, mode, vlan: String(shown) }));
                    }}
                    className="w-full bg-raised border border-line px-4 py-3 text-[14px] font-bold text-fg transition-all"
                  >
                    <option value="access">Access</option>
                    <option value="trunk">Trunk</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="routed">Routed</option>
                  </select>
                </div>
                <Input
                  label="PVID / VLAN"
                  value={form.vlan}
                  onChange={e => setForm(f => ({ ...f, vlan: e.target.value }))}
                  variant="cyan"
                />
              </div>

              <div className="grid grid-cols-1 gap-4">
                <Input
                  label="IP Address (Routed)"
                  value={form.ip}
                  onChange={e => setForm(f => ({ ...f, ip: e.target.value }))}
                  variant="purple"
                  placeholder="192.168.1.1"
                />
              </div>

              <div className="flex items-center justify-between p-4 glass-card bg-raised border-line">
                <div className="flex flex-col">
                  <span className="text-[14px] font-bold text-fg">Admin Status</span>
                  <span className="text-[13px] font-bold text-dim ">Enable/Disable physical link</span>
                </div>
                <Toggle
                  checked={form.enabled}
                  onChange={checked => setForm(f => ({ ...f, enabled: checked }))}
                  variant="cyan"
                  aria-label="Admin Status"
                />
              </div>

              {/* Port Security Segment */}
              <div className="p-5 glass-card bg-raised border-line space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={16} className={form.portSecurityEnabled ? "text-ok" : "text-dim"} />
                    <span className="text-[13px] font-bold text-fg  ">Port Security</span>
                  </div>
                  <Toggle checked={form.portSecurityEnabled} onChange={c => setForm(f => ({ ...f, portSecurityEnabled: c }))} size="sm" aria-label="Port Security" />
                </div>

                {form.portSecurityEnabled && (
                  <div className="space-y-4 pt-2 animate-scale-in">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold text-dim">Apply MAC Sticky</span>
                      <Toggle checked={form.sticky} onChange={c => setForm(f => ({ ...f, sticky: c }))} size="sm" variant="purple" aria-label="Apply MAC Sticky" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Input label="Max MACs" type="number" value={form.maxMacs} onChange={(e: any) => setForm((f: any) => ({ ...f, maxMacs: parseInt(e.target.value) || 1 }))} size="sm" />
                      <div className="space-y-1.5">
                        <label className="text-[13px] font-bold text-dim ml-1">Violation</label>
                        <select value={form.shutdownOnViolation ? 'shutdown' : 'protect'} onChange={e => setForm(f => ({ ...f, shutdownOnViolation: e.target.value === 'shutdown' }))} className="w-full bg-raised border border-line px-3 py-2 text-[13px] font-bold text-fg">
                          <option value="shutdown">Shutdown</option>
                          <option value="protect">Protect</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-4 sticky bottom-0 bg-transparent">
                <Button variant="premium" onClick={handleSave} className="flex-1">
                  <Save size={16} className="mr-2" />
                  DEPLOY CONFIG
                </Button>
                {port.connectedCableId && (
                  <Button variant="destructive" aria-label={`Delete the cable of ${port.name}`} onClick={() => deleteCables([port.connectedCableId!])} className="aspect-square p-0 w-12">
                    <Trash2 size={18} />
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'system' && (
          <div className="space-y-6 animate-fade-in-up">
            {/* Node Identity Card */}
            <div className="p-5 glass-panel border-line relative overflow-hidden">
              <div className="absolute top-[-10%] right-[-10%] w-32 h-32 bg-raised blur-[50px]" />
              <div className="relative z-10 flex flex-col gap-3">
                <div className="flex justify-between items-start">
                  <Badge variant="cyan" size="lg" className="font-bold">{dev.vendor.toUpperCase()}</Badge>
                  <span className="text-[13px] font-bold text-dim">ID: {dev.id.slice(0, 8)}</span>
                </div>
                <h3 className="text-xl font-bold text-fg leading-tight">{dev.hostname}</h3>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="default" size="sm" className="bg-raised border-line">SW v2.5.0</Badge>
                  <Badge variant="default" size="sm" className="bg-raised border-line">{dev.model}</Badge>
                </div>
              </div>
            </div>

            {/* Containerlab Integration */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 px-2">
                <Box size={14} className="text-link" />
                <span className="text-[13px] font-bold text-dim  ">Containerlab Mapping</span>
              </div>
              <div className="p-5 glass-card bg-raised border-line space-y-4">
                <Input label="Clab Kind" value={deviceForm.clabKind} onChange={(e: any) => setDeviceForm((f: any) => ({ ...f, clabKind: e.target.value }))} placeholder="e.g. ceos, huawei_vrp" />
                <Input label="Registry Image" value={deviceForm.clabImage} onChange={(e: any) => setDeviceForm((f: any) => ({ ...f, clabImage: e.target.value }))} placeholder="vendor/image:tag" />
                <Button variant="outline" onClick={handleSaveDevice} className="w-full border-line hover:bg-raised">
                  Update Engine Mapping
                </Button>
              </div>
            </div>

            {/* Running Config Preview */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 px-2">
                <Terminal size={14} className="text-ok" />
                <span className="text-[13px] font-bold text-dim  ">Live Running Config</span>
              </div>
              <div className="p-4 bg-raised border border-ok max-h-56 overflow-hidden relative group">
                <div className="absolute inset-0 overflow-y-auto custom-scrollbar p-4">
                  <div className="space-y-0.5">
                    {runningConfigLines.map((line, i) => (
                      <pre key={i} className="text-[13px] font-mono text-ok opacity-80 whitespace-pre leading-relaxed">{line}</pre>
                    ))}
                  </div>
                </div>
                <div className="absolute bottom-4 right-4 opacity-0 pointer-events-none transition-opacity focus-within:pointer-events-auto focus-within:opacity-100 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100">
                  <Button variant="glass" size="sm" className="h-8 px-2" onClick={() => {
                    navigator.clipboard.writeText(runningConfigLines.join('\n'));
                    addToast('Config copied to clipboard', 'success');
                  }}>
                    <Copy size={12} className="mr-1" /> Copy
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* FOOTER */}
      <div className="p-3 bg-raised border-t border-line flex justify-end">
        <button type="button" className="btn max-md:min-h-[44px]" onClick={() => deleteDevice(dev.id)}>
          <Trash2 size={16} />
          <span className="max-w-[220px] truncate">Delete {dev.hostname}</span>
        </button>
      </div>
    </div>,
    layer
  );
}
