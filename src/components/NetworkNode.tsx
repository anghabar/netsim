import { memo } from 'react';
import { Handle, NodeToolbar, Position, useStore } from 'reactflow';
import { Trash2, Terminal } from 'lucide-react';
import { useNetworkStore } from '../store/useNetworkStore';
import { OspfBadge } from './Network/OspfBadge';
import { cn } from '../utils/cn';
import { Tooltip } from './UI/Tooltip';
import { Badge } from './UI/Badge';
import { Button } from './shadcn-ui/button';
import { cardWidth, PORTS_PER_STACK } from '../utils/cardSize';
import { HEADER_FONT_MAX, HOST_NAME_ROOM, nameFontSize, showsAlarmBadge, SMALL_BUTTON_ZOOM, zoomTier } from '../utils/cardName';
import { hasPortAlarm, portState } from '../utils/portState';

type PortBlockProps = {
  label: string;
  columns: number;
  ports: any[];
  deviceId: string;
  onPortClick: (d: string, p: string) => void;
  selectedPort: any;
  isSfp?: boolean;
};

type PortItemProps = {
  p: any;
  deviceId: string;
  onPortClick: (d: string, p: string) => void;
  isSelected: boolean;
  isSfp?: boolean;
};

/**
 * NetworkNode: Custom React Flow node representing physical network hardware.
 * Pure Tailwind implementation - No MUI dependencies.
 */
export const NetworkNode = memo(function NetworkNode({ data }: { data: any }) {
  const { onPortClick, openConsole, removeDevice, selectedPort } = useNetworkStore();

  const isRouter = data.type === 'Router';
  const isPC = data.vendor === 'PC' || data.model === 'PC';
  const is24SfpOnly = data.model === 'NS-Switch-L3-24SFP';
  const isSwitch = !isRouter && !isPC;

  const ports = data?.ports || [];
  const hasAlarm = hasPortAlarm(ports);
  const needsPoE = data?.model === 'AP-POE' || data?.model === 'PHONE-VOIP';
  const powerOk = !needsPoE || ports.some((p: any) => p?.poePowered);

  const rj45Ports = ports.filter((p: any) => p?.type === 'RJ45');
  const sfpPorts = ports.filter((p: any) => p?.type === 'SFP');

  const geBlocks = isSwitch && !is24SfpOnly
    ? Array.from({ length: Math.ceil((rj45Ports?.length || 0) / PORTS_PER_STACK) }, (_, i) => ({
      label: `GE Stack ${i * PORTS_PER_STACK + 1}-${Math.min((i + 1) * PORTS_PER_STACK, rj45Ports.length)}`,
      ports: rj45Ports.slice(i * PORTS_PER_STACK, (i + 1) * PORTS_PER_STACK)
    }))
    : [];

  const sfpBlocks = is24SfpOnly
    ? [0, 12].map((start) => ({
      label: `XGE0/0/${start + 1}-${start + 12}`,
      ports: sfpPorts.slice(start, start + 12)
    }))
    : [];

  const modelLabel = isRouter ? 'Layer 3 Router' : isPC ? 'Host Node' : 'Layer 3 Switch';
  const nodeWidth = cardWidth(data);
  // A string, so the card renders again only when a threshold is crossed.
  const tier = useStore((state) => zoomTier(state.transform[2]));
  const hideDetail = tier === 'far' || tier === 'farthest';
  // Zoomed out, the terminal button of the header would be under 24 px: one of a fixed size floats above the card.
  const smallButton = useStore((state) => state.transform[2] < SMALL_BUTTON_ZOOM);
  const name = (data?.hostname || 'anonymous').toUpperCase();
  const showAlarm = showsAlarmBadge(hasAlarm, tier, isPC);
  // Room left for the name of a switch or router, beside the badges and buttons of its header.
  const headerRoom = nodeWidth - 280 - (showAlarm ? 70 : 0) - (needsPoE ? 60 : 0) - (data.ospfEnabled ? 50 : 0);
  const headerNameStyle =
    tier === 'near'
      ? undefined
      : {
          fontSize: Math.min(HEADER_FONT_MAX, Math.max(14, nameFontSize(tier, name, headerRoom))),
          lineHeight: hideDetail ? 1 : '14px',
          maxWidth: headerRoom,
        };
  const poeBadge = needsPoE && (
    <Badge variant={powerOk ? 'success' : 'danger'} dot className="text-[9px] font-black">PoE</Badge>
  );
  const modelDetail = (
    <>
      <span className="text-[9px] font-black text-white/60 uppercase tracking-[0.2em]">{modelLabel}</span>
      <Badge variant={isRouter ? 'purple' : 'cyan'} className="text-[8px] h-4 px-1.5 font-black uppercase">
        {data.model}
      </Badge>
    </>
  );

  return (
    <div
      style={{ width: nodeWidth }}
      className={cn(
        'relative rounded-[1.5rem] overflow-hidden group',
        'glass-panel-dark border border-white/10 shadow-[0_40px_100px_rgba(0,0,0,0.8)]',
        'transition-all duration-500 ease-out',
        hideDetail && 'node-zoomed-out',
        'hover:shadow-[0_50px_120px_rgba(0,0,0,0.9),0_0_50px_rgba(41,217,255,0.05)]',
        'hover:scale-[1.01]',
        data.selected && 'ring-2 ring-netsim-cyan shadow-neon-cyan/20 scale-[1.02]'
      )}
    >
      {/* Top Accent Line */}
      <div className={cn(
        "h-1 w-full bg-gradient-to-r transition-all duration-500 group-hover:opacity-100 opacity-70",
        isRouter ? "from-netsim-purple via-netsim-pink to-netsim-purple" : "from-netsim-cyan via-blue-400 to-netsim-cyan"
      )} />

      {/* Front Panel Header */}
      <div className="drag-handle px-6 py-4 flex items-center justify-between border-b border-white/5 bg-gradient-to-b from-white/[0.08] to-transparent cursor-move">
        <div className={cn('flex items-center gap-6', !isPC && 'flex-1 mr-3')}>
          <div className="relative group/logo">
            <div className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center shadow-lg relative z-10",
              isRouter ? "bg-netsim-purple/20 border border-netsim-purple/30 text-netsim-purple" : "bg-netsim-cyan/20 border border-netsim-cyan/30 text-netsim-cyan"
            )}>
              <span className="text-[12px] font-black uppercase tracking-tighter">NS</span>
            </div>
            <div className="absolute inset-0 bg-netsim-cyan/20 blur-xl opacity-0 group-hover/logo:opacity-100 transition-opacity" />
          </div>

          {/* Cables leave a port upwards. A host has its port in the middle of the card, so the
              middle of its header stays empty; switches and routers have their first ports on
              the left, so their name sits on the right. */}
          {isPC ? (
            poeBadge
          ) : (
            <>
              <div className="h-8 w-px bg-white/5" />

              <div className={cn('flex flex-col items-end justify-center ml-auto', hideDetail && 'relative self-stretch flex-1')}>
                <h3
                  className={cn(
                    hideDetail ? 'absolute right-0 top-1/2 -translate-y-1/2' : 'relative',
                    'whitespace-nowrap text-white font-black text-sm tracking-tight leading-none group-hover:text-netsim-cyan transition-colors',
                    // Names over 8 characters are the only ones that may be cut.
                    name.length > 8 && 'overflow-x-clip'
                  )}
                  style={headerNameStyle}
                >
                  {name}
                </h3>
                <div className="node-detail flex items-center gap-2 mt-1">{modelDetail}</div>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {showAlarm && (
            <div className="flex items-center gap-1.5 px-2 py-1 bg-rose-500/10 border border-rose-500/20 rounded-full animate-pulse">
              <div className="w-1.5 h-1.5 bg-rose-500 rounded-full shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
              <span className="text-[8px] font-black text-rose-400 uppercase tracking-tighter">Alarm</span>
            </div>
          )}

          {!isPC && poeBadge}

          <div className="flex gap-1.5 ml-2">
            <Tooltip content="Open console" side="left">
              <Button
                variant="glass"
                size="icon"
                aria-label="Open console"
                className={cn('w-8 h-8 rounded-xl', smallButton && 'invisible')}
                onClick={(e) => { e.stopPropagation(); openConsole(data.id); }}
              >
                <Terminal size={14} className="group-hover:text-netsim-cyan transition-colors" />
              </Button>
            </Tooltip>
            <Tooltip content="Delete device" side="left">
              <Button
                variant="glass"
                size="icon"
                aria-label="Delete device"
                // Grey until pointed at: a red button beside every name reads as an alarm.
                className="w-8 h-8 rounded-xl text-zinc-400 hover:bg-rose-500 hover:text-white"
                onClick={(e) => { e.stopPropagation(); removeDevice(data.id); }}
              >
                <Trash2 size={14} />
              </Button>
            </Tooltip>
          </div>
          {data.ospfEnabled && <OspfBadge />}
        </div>
      </div>

      <NodeToolbar isVisible={smallButton} position={Position.Top} align="end" offset={3}>
        <button
          type="button"
          aria-label={`Open console of ${data.hostname}`}
          title="Open console"
          onClick={(e) => { e.stopPropagation(); openConsole(data.id); }}
          className="flex h-6 w-6 items-center justify-center rounded-lg border border-netsim-cyan/60 bg-[#0c1418] text-netsim-cyan hover:bg-netsim-cyan hover:text-black"
        >
          <Terminal size={16} />
        </button>
      </NodeToolbar>

      {/* Internal Chassis Area */}
      <div className={cn('p-6 flex bg-gradient-to-br from-[#0c0d10] to-[#08090b] relative', isPC ? 'gap-4' : 'gap-10')}>
        <div className="absolute inset-0 bg-[url('/grid.svg')] opacity-[0.02] pointer-events-none" />

        {/* Hardware Status LEDs */}
        <div className="flex w-5 shrink-0 flex-col gap-3 pt-3">
          {[['PWR', true], ['SYS', true], ['STAT', false], ['ALM', hasAlarm]].map(([led, active]) => (
            <div key={led as string} className="flex flex-col items-center gap-1 group/led">
              <div className={cn(
                'w-2 h-2 rounded-full transition-all duration-300',
                active
                  ? led === 'ALM'
                    ? 'bg-rose-500 shadow-[0_0_12px_rgba(239,68,68,0.8)]'
                    : 'bg-emerald-500 shadow-[0_0_12px_rgba(52,211,153,0.8)]'
                  : 'bg-zinc-900 border border-white/5'
              )} />
              <span className="node-detail text-[7px] font-black text-zinc-700 font-mono group-hover/led:text-zinc-500 transition-colors uppercase">{led}</span>
            </div>
          ))}
        </div>

        {/* The name of a host is under its port, where its cable does not pass. */}
        {isPC && (
          <div
            data-name-overlay
            className="pointer-events-none absolute inset-x-3 bottom-14 h-[79px] flex flex-col items-center justify-center"
          >
            <h3
              className={cn(
                'whitespace-nowrap font-black tracking-tight text-white leading-tight group-hover:text-netsim-cyan transition-colors',
                name.length > 8 && 'max-w-full truncate'
              )}
              style={{ fontSize: tier === 'near' ? 18 : nameFontSize(tier, name, HOST_NAME_ROOM) }}
            >
              {name}
            </h3>
            <div className={cn('flex items-center gap-2 mt-1', hideDetail && 'hidden')}>{modelDetail}</div>
          </div>
        )}

        {/* Port Matrix */}
        <div className="flex-1 relative">
          {isSwitch && !is24SfpOnly && (
            <div className="flex gap-6">
              <div className="flex-1 p-5 rounded-[1.5rem] bg-black/20 border border-white/5 relative overflow-hidden group/stack">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-white/5 to-transparent" />
                <span className="node-detail text-[10px] font-black text-zinc-600 tracking-[0.2em] block mb-5 uppercase group-hover/stack:text-netsim-cyan transition-colors">Gigabit Access Fabric</span>
                <div className="grid grid-cols-2 gap-5">
                  {geBlocks.map((block) => (
                    <PortBlock
                      key={block.label}
                      label={block.label}
                      columns={6}
                      ports={block.ports}
                      deviceId={data.id}
                      onPortClick={onPortClick}
                      selectedPort={selectedPort}
                    />
                  ))}
                </div>
              </div>

              {sfpPorts.length > 0 && (
                <div className="w-44 p-5 rounded-[1.5rem] bg-netsim-cyan/5 border border-netsim-cyan/20 relative group/uplink">
                  <span className="node-detail text-[10px] font-black text-netsim-cyan tracking-[0.2em] block mb-5 uppercase">10G Uplink</span>
                  <PortBlock
                    label="XGE Fibra"
                    columns={2}
                    ports={sfpPorts}
                    isSfp
                    deviceId={data.id}
                    onPortClick={onPortClick}
                    selectedPort={selectedPort}
                  />
                  <div className="absolute inset-0 bg-netsim-cyan/5 opacity-0 group-hover/uplink:opacity-100 transition-opacity blur-2xl" />
                </div>
              )}
            </div>
          )}

          {is24SfpOnly && (
            <div className="p-6 rounded-[2rem] bg-netsim-purple/5 border border-netsim-purple/20">
              <span className="node-detail text-[11px] font-black text-netsim-purple tracking-[0.3em] uppercase block mb-6">Core Fabric / 24x10G SFP+ Platinum</span>
              <div className="flex flex-col gap-5">
                {sfpBlocks.map(block => (
                  <PortBlock
                    key={block.label}
                    label={block.label}
                    columns={12}
                    ports={block.ports}
                    isSfp
                    deviceId={data.id}
                    onPortClick={onPortClick}
                    selectedPort={selectedPort}
                  />
                ))}
              </div>
            </div>
          )}

          {isRouter && (
            <div className="p-5 rounded-[2rem] bg-white/[0.03] border border-white/5">
              <span className="node-detail text-[9px] font-black text-zinc-500 tracking-[0.2em] block mb-3 uppercase">Interfaces</span>
              <div className="flex flex-wrap gap-4 bg-black/40 p-4 rounded-3xl border border-white/5">
                {ports.map((p: any) => (
                  <div key={p.id} className="flex flex-col items-center gap-1">
                    <PortItem p={p} deviceId={data.id} onPortClick={onPortClick} isSelected={selectedPort?.deviceId === data.id && selectedPort?.portId === p.id} isSfp={p.type === 'SFP'} />
                    <span className="node-detail text-[8px] font-mono text-zinc-400">{p.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isPC && (
            <div className="py-8 px-6 text-center rounded-[2rem] bg-white/[0.03] border border-white/5 group/pc">
              <div className="flex justify-center scale-150 mb-6">
                <PortItem p={rj45Ports[0]} deviceId={data.id} onPortClick={onPortClick} isSelected={selectedPort?.deviceId === data.id && selectedPort?.portId === rj45Ports[0]?.id} />
              </div>
              {/* Keeps the height of the name, which is drawn over this space. */}
              <div className="h-[79px]" />
            </div>
          )}
        </div>
        {/* As wide as the lights, so the port of a host is in the middle of its card, over its name. */}
        {isPC && <div className="w-5 shrink-0" aria-hidden="true" />}
      </div>

      {/* Equipment Footer Bar */}
      <div className="px-8 py-3 border-t border-white/5 flex justify-between items-center bg-black/40 relative">
        <div className="node-detail flex gap-8">
          <div className="flex flex-col">
            <span className="text-[8px] font-black text-zinc-700 uppercase tracking-widest">MAC Identity</span>
            <span className="text-[10px] font-mono text-netsim-cyan font-bold">{(data?.macAddress || '00:00:00:00:00:00').toUpperCase()}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[8px] font-black text-zinc-700 uppercase tracking-widest">Port Density</span>
            <div className="flex items-center gap-2 mt-0.5">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
              <span className="text-[10px] text-white font-black">{ports.filter((p: any) => p.status === 'up').length} <span className="text-zinc-500">ACTIVE</span></span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
});

export default NetworkNode;

/**
 * PortBlock Component
 */
const PortBlock = memo(function PortBlock({ label, columns, ports, deviceId, onPortClick, selectedPort, isSfp = false }: PortBlockProps) {
  return (
    <div className="p-2 bg-black/40 rounded-lg border border-white/[0.03]">
      <span className="node-detail text-[8px] text-zinc-500 font-bold block mb-1">{label}</span>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {ports.map((p: any) => (
          <PortItem
            key={p.id}
            p={p}
            deviceId={deviceId}
            onPortClick={onPortClick}
            isSelected={selectedPort?.deviceId === deviceId && selectedPort?.portId === p.id}
            isSfp={isSfp}
          />
        ))}
      </div>
    </div>
  );
});

/**
 * Individual Port Component
 */
const PortItem = memo(function PortItem({ p, deviceId, onPortClick, isSelected, isSfp = false }: PortItemProps) {
  const isUp = p.status === 'up';
  const state = portState(p);
  const hasModule = !!p.sfpModule;
  const pendingSfpModule = useNetworkStore(state => state.pendingSfpModule);
  const trunkTag = p.ethTrunkId ? `ET${p.ethTrunkId}` : null;
  const noPower = p.poePowered === false;

  const tooltipContent = (
    <div className="p-1">
      <p className="text-blue-400 font-bold text-xs">{p.name}</p>
      <p className="text-[10px] text-zinc-300">{isSfp ? 'SFP+ 10Gbps' : 'RJ45 1000Base-T'}</p>
      <p className={cn('text-[10px] font-bold', isUp ? 'text-green-400' : state === 'down' ? 'text-red-400' : 'text-zinc-400')}>
        {isUp ? 'LINK UP' : state === 'down' ? 'LINK DOWN' : 'NO CABLE'}
      </p>
    </div>
  );

  const bgColor = isSfp
    ? (hasModule ? (isUp ? 'bg-green-500' : 'bg-amber-500') : (pendingSfpModule ? 'bg-blue-500' : 'bg-blue-700'))
    : (isUp ? 'bg-green-500' : 'bg-zinc-800');

  return (
    <div className="relative flex items-center justify-center w-6 h-6">
      {/* Handles on TOP to capture drag events, but with onClick to still allow selection */}
      <Handle
        type="source"
        position={Position.Top}
        id={`${p.id}-s`}
        onClick={() => onPortClick(deviceId, p.id)}
        className="hover:bg-amber-400/20 transition-colors cursor-crosshair"
        style={{ width: '50%', height: '100%', background: 'transparent', border: 'none', top: 0, left: 0, position: 'absolute', zIndex: 60 }}
      />
      <Handle
        type="target"
        position={Position.Top}
        id={`${p.id}-t`}
        onClick={() => onPortClick(deviceId, p.id)}
        className="hover:bg-netsim-cyan/20 transition-colors cursor-crosshair"
        style={{ width: '50%', height: '100%', background: 'transparent', border: 'none', top: 0, right: 0, position: 'absolute', zIndex: 60 }}
      />

      <Tooltip content={tooltipContent} side="top">
        <button
          type="button"
          aria-label={p.name}
          aria-pressed={isSelected}
          className={cn(
            'nodrag w-6 h-6 rounded flex items-center justify-center relative z-10',
            'border-b-2 border-black/50',
            'transition-all duration-150',
            'hover:scale-110 hover:z-10',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-netsim-cyan',
            bgColor,
            isSfp && 'rotate-45',
            (isUp || hasModule) && 'shadow-[0_0_10px_rgba(34,197,94,0.3)]',
            isSelected && 'z-20 shadow-[0_0_15px_rgba(255,255,255,0.6)] ring-2 ring-white',
            noPower && 'bg-red-700 animate-pulse'
          )}
          onClick={(event) => {
            event.stopPropagation();
            onPortClick(deviceId, p.id);
          }}
        >
          <div className={cn(
            'w-1.5 h-1.5 rounded-full',
            isUp ? 'bg-white shadow-[0_0_4px_white]' : 'bg-black/20'
          )} />
          {trunkTag && (
            <span className={cn(
              'absolute -top-2.5 -right-2.5 text-[6px] px-1',
              'bg-blue-700 border border-blue-500 rounded',
              isSfp && '-rotate-45'
            )}>
              {trunkTag}
            </span>
          )}
        </button>
      </Tooltip>
    </div>
  );
});
