import { memo } from 'react';
import { Handle, NodeToolbar, Position, useStore } from 'reactflow';
import { useNetworkStore } from '../store/useNetworkStore';
import { OspfBadge } from './Network/OspfBadge';
import { cn } from '../utils/cn';
import { Tooltip } from './UI/Tooltip';
import { Badge } from './UI/Badge';
import { Button } from './shadcn-ui/button';
import { DeviceSprite } from './UI/DeviceSprite';
import { PixelIcon } from './UI/PixelIcon';
import { cardWidth, PORTS_PER_STACK } from '../utils/cardSize';
import { HEADER_FONT_MAX, HOST_NAME_ROOM, nameFontSize, showsAlarmBadge, SMALL_BUTTON_ZOOM, zoomTier } from '../utils/cardName';
import { deviceKind, pcFace, socketState, type DeviceKind } from '../utils/deviceLook';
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

/** The colour of the top band of a card: ink text is read on each of them. */
const HEADER: Record<DeviceKind, string> = {
  router: 'bg-orange',
  switch: 'bg-sky',
  pc: 'bg-straw',
  ap: 'bg-green',
  phone: 'bg-green',
};

/**
 * NetworkNode: Custom React Flow node representing physical network hardware.
 * The colours are those of the palette, the same by day and by night.
 */
export const NetworkNode = memo(function NetworkNode({ data }: { data: any }) {
  const { onPortClick, openConsole, removeDevice, selectedPort } = useNetworkStore();

  const isRouter = data.type === 'Router';
  const isPC = data.vendor === 'PC' || data.model === 'PC';
  const is24SfpOnly = data.model === 'NS-Switch-L3-24SFP';
  const isSwitch = !isRouter && !isPC;
  const kind = deviceKind(data);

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
    <Badge variant={powerOk ? 'success' : 'danger'} dot className="text-[9px] font-bold">PoE</Badge>
  );
  const modelDetail = (
    <>
      <span className="text-[9px] font-bold text-ink uppercase tracking-[0.2em]">{modelLabel}</span>
      <Badge variant="default" className="text-[8px] h-4 px-1.5 font-bold uppercase bg-cream text-ink border-ink">
        {data.model}
      </Badge>
    </>
  );

  return (
    <div
      style={{ width: nodeWidth }}
      data-kind={kind}
      className={cn(
        'net-card relative overflow-hidden border border-ink bg-cream text-ink',
        hideDetail && 'node-zoomed-out',
        data.selected && 'net-card-selected'
      )}
    >
      <div className="h-1 bg-ink" />

      {/* Front Panel Header: a band in the colour of the kind of device */}
      <div className={cn('drag-handle px-6 py-4 flex items-center justify-between border-b border-ink cursor-move', HEADER[kind])}>
        <div className={cn('flex items-center gap-6', !isPC && 'flex-1 mr-3')}>
          <div className="w-12 h-10 flex items-center justify-center bg-cream border border-ink">
            <DeviceSprite kind={kind} face={isPC ? pcFace(ports) : undefined} />
          </div>

          {/* Cables leave a port upwards. A host has its port in the middle of the card, so the
              middle of its header stays empty; switches and routers have their first ports on
              the left, so their name sits on the right. */}
          {isPC ? (
            poeBadge
          ) : (
            <div className={cn('flex flex-col items-end justify-center ml-auto', hideDetail && 'relative self-stretch flex-1')}>
              <h3
                className={cn(
                  hideDetail ? 'absolute right-0 top-1/2 -translate-y-1/2' : 'relative',
                  'net-plate whitespace-nowrap font-bold text-sm leading-none',
                  // Names over 8 characters are the only ones that may be cut.
                  name.length > 8 && 'overflow-x-clip'
                )}
                style={headerNameStyle}
              >
                {name}
              </h3>
              <div className="node-detail flex items-center gap-2 mt-1">{modelDetail}</div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          {showAlarm && (
            <div className="flex items-center gap-1 px-1.5 py-1 bg-red-dark text-cream border border-ink">
              <PixelIcon name="warning" size={7} />
              <span className="text-[8px] font-bold uppercase">Alarm</span>
            </div>
          )}

          {!isPC && poeBadge}

          <div className="flex gap-1.5 ml-2">
            <Tooltip content="Open console" side="left">
              <Button
                variant="glass"
                size="icon"
                aria-label="Open console"
                className={cn('w-8 h-8 bg-ink text-cream border-2 border-ink hover:bg-plum', smallButton && 'invisible')}
                onClick={(e) => { e.stopPropagation(); openConsole(data.id); }}
              >
                <PixelIcon name="terminal" />
              </Button>
            </Tooltip>
            <Tooltip content="Delete device" side="left">
              <Button
                variant="glass"
                size="icon"
                aria-label="Delete device"
                // Quiet until pointed at: a red button beside every name reads as an alarm.
                className="w-8 h-8 bg-cream text-ink border-2 border-ink hover:bg-red-dark hover:text-cream"
                onClick={(e) => { e.stopPropagation(); removeDevice(data.id); }}
              >
                <PixelIcon name="trash" />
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
          className="flex h-6 w-6 items-center justify-center border-2 border-cream bg-ink text-cream hover:bg-straw hover:text-ink"
        >
          <PixelIcon name="terminal" />
        </button>
      </NodeToolbar>

      {/* Internal Chassis Area */}
      <div className={cn('p-6 flex bg-cream relative', isPC ? 'gap-4' : 'gap-10')}>
        {/* Hardware Status LEDs: a lit one is filled, a dark one is hollow */}
        <div className="flex w-5 shrink-0 flex-col gap-3 pt-3">
          {[['PWR', true], ['SYS', true], ['STAT', false], ['ALM', hasAlarm]].map(([led, active]) => (
            <div key={led as string} className="flex flex-col items-center gap-1">
              <div className="net-led" data-on={active ? (led === 'ALM' ? 'alarm' : 'yes') : 'no'} />
              <span className="node-detail text-[7px] font-bold text-plum font-mono uppercase">{led}</span>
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
                'net-plate whitespace-nowrap font-bold leading-tight',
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
              <div className="flex-1 p-5 border border-ink relative">
                <span className="node-detail text-[10px] font-bold text-plum tracking-[0.2em] block mb-5 uppercase">Gigabit Access Fabric</span>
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
                <div className="w-44 p-5 bg-sky-light border border-ink relative">
                  <span className="node-detail text-[10px] font-bold text-ink tracking-[0.2em] block mb-5 uppercase">10G Uplink</span>
                  <PortBlock
                    label="XGE Fibra"
                    columns={2}
                    ports={sfpPorts}
                    isSfp
                    deviceId={data.id}
                    onPortClick={onPortClick}
                    selectedPort={selectedPort}
                  />
                </div>
              )}
            </div>
          )}

          {is24SfpOnly && (
            <div className="p-6 bg-sky-light border border-ink">
              <span className="node-detail text-[11px] font-bold text-ink tracking-[0.3em] uppercase block mb-6">Core Fabric / 24x10G SFP+ Platinum</span>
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
            <div className="p-5 border border-ink">
              <span className="node-detail text-[9px] font-bold text-plum tracking-[0.2em] block mb-3 uppercase">Interfaces</span>
              <div className="flex flex-wrap gap-4 p-4 border border-ink">
                {ports.map((p: any) => (
                  <div key={p.id} className="flex flex-col items-center gap-1">
                    <PortItem p={p} deviceId={data.id} onPortClick={onPortClick} isSelected={selectedPort?.deviceId === data.id && selectedPort?.portId === p.id} isSfp={p.type === 'SFP'} />
                    <span className="node-detail text-[8px] font-mono text-ink">{p.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isPC && (
            <div className="py-8 px-6 text-center border border-ink">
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
      <div className="px-8 py-3 border-t border-ink flex justify-between items-center bg-ink text-cream relative">
        <div className="node-detail flex gap-8">
          <div className="flex flex-col">
            <span className="text-[8px] font-bold text-straw uppercase tracking-widest">MAC Identity</span>
            <span className="text-[10px] font-mono text-sky-light font-bold">{(data?.macAddress || '00:00:00:00:00:00').toUpperCase()}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[8px] font-bold text-straw uppercase tracking-widest">Port Density</span>
            <div className="flex items-center gap-2 mt-0.5">
              <div className="w-1.5 h-1.5 bg-green" />
              <span className="text-[10px] text-cream font-bold">{ports.filter((p: any) => p.status === 'up').length} <span className="text-straw">ACTIVE</span></span>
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
    <div className="p-2 bg-cream border border-ink">
      <span className="node-detail text-[8px] text-plum font-bold block mb-1">{label}</span>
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
 * Individual Port Component: a square socket. Its shape and colour come from `data-state` (pixel.css).
 */
const PortItem = memo(function PortItem({ p, deviceId, onPortClick, isSelected, isSfp = false }: PortItemProps) {
  const isUp = p.status === 'up';
  const state = portState(p);
  const socket = socketState(p);
  const hasModule = !!p.sfpModule;
  const pendingSfpModule = useNetworkStore(state => state.pendingSfpModule);
  const trunkTag = p.ethTrunkId ? `ET${p.ethTrunkId}` : null;

  const tooltipContent = (
    <div className="p-1">
      <p className="text-link font-bold text-xs">{p.name}</p>
      <p className="text-[10px] text-fg">{isSfp ? 'SFP+ 10Gbps' : 'RJ45 1000Base-T'}</p>
      <p className={cn('text-[10px] font-bold', isUp ? 'text-ok' : state === 'down' ? 'text-bad' : 'text-dim')}>
        {isUp ? 'LINK UP' : state === 'down' ? 'LINK DOWN' : 'NO CABLE'}
      </p>
      {socket === 'shut' && <p className="text-[10px] font-bold text-warn">SHUT DOWN</p>}
    </div>
  );

  return (
    <div className="relative flex items-center justify-center w-6 h-6">
      {/* Handles on TOP to capture drag events, but with onClick to still allow selection */}
      <Handle
        type="source"
        position={Position.Top}
        id={`${p.id}-s`}
        onClick={() => onPortClick(deviceId, p.id)}
        className="hover:bg-straw/30 cursor-crosshair"
        style={{ width: '50%', height: '100%', background: 'transparent', border: 'none', top: 0, left: 0, position: 'absolute', zIndex: 60 }}
      />
      <Handle
        type="target"
        position={Position.Top}
        id={`${p.id}-t`}
        onClick={() => onPortClick(deviceId, p.id)}
        className="hover:bg-straw/30 cursor-crosshair"
        style={{ width: '50%', height: '100%', background: 'transparent', border: 'none', top: 0, right: 0, position: 'absolute', zIndex: 60 }}
      />

      <Tooltip content={tooltipContent} side="top">
        <button
          type="button"
          aria-label={p.name}
          aria-pressed={isSelected}
          data-state={socket}
          data-sfp={isSfp ? (hasModule ? 'module' : pendingSfpModule ? 'pending' : 'empty') : undefined}
          className="nodrag net-port w-6 h-6 relative z-10"
          onClick={(event) => {
            event.stopPropagation();
            onPortClick(deviceId, p.id);
          }}
        >
          {trunkTag && (
            <span className="absolute -top-2.5 -right-2.5 text-[6px] px-1 bg-ink text-cream">
              {trunkTag}
            </span>
          )}
        </button>
      </Tooltip>
    </div>
  );
});
