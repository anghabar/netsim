import { memo } from 'react';
import { Handle, Position, useStore } from 'reactflow';
import { useNetworkStore } from '../store/useNetworkStore';
import { OspfBadge } from './Network/OspfBadge';
import { cn } from '../utils/cn';
import { Tooltip } from './UI/Tooltip';
import { Badge } from './UI/Badge';
import { Button } from './shadcn-ui/button';
import { UiIcon } from './UI/Icon';
import { deleteDevice } from '../store/undoableDelete';
import { cardWidth } from '../utils/cardSize';
import { showsMiniMap } from '../utils/canvasFit';
import { simpleCardAt } from '../utils/simpleCard';
import { HEADER_FONT_MAX, HOST_NAME_ROOM, nameFontSize, nameWidthEm, showsAlarmBadge, zoomTier } from '../utils/cardName';
import { NAME_PX } from '../utils/topology/cableNames';
import { useSettledZoomStore } from './settledZoomStore';
import { deviceKind, pcFace, socketState } from '../utils/deviceLook';
import { hasPortAlarm, portState } from '../utils/portState';
import { faceRows, PORT_PITCH, ROW_SHIFT } from '../utils/topology/faceplate';

const KIND_NAME = { router: 'Router', switch: 'Switch', pc: 'PC', ap: 'Access point', phone: 'Phone' } as const;
// An access point or a phone is drawn like a PC, but is not called one.
const MODEL_KIND = { 'AP-POE': 'ap', 'PHONE-VOIP': 'phone' } as const;

type PortItemProps = {
  p: any;
  deviceId: string;
  onPortClick: (d: string, p: string) => void;
  isSelected: boolean;
  isSfp?: boolean;
};

/**
 * NetworkNode: Custom React Flow node representing physical network hardware.
 * A switch or router is one faceplate: name and model over its row of sockets.
 * A host is a screen with its socket on top and its name and address below.
 * The cables end on the top or bottom edge of the card, so none runs over a socket.
 */
export const NetworkNode = memo(function NetworkNode({ data, selected }: { data: any; selected?: boolean }) {
  const { onPortClick, openConsole, selectedPort } = useNetworkStore();

  const isRouter = data.type === 'Router';
  const isPC = data.vendor === 'PC' || data.model === 'PC';
  const kind = deviceKind(data);

  const ports = data?.ports || [];
  const hasAlarm = hasPortAlarm(ports);
  const needsPoE = data?.model === 'AP-POE' || data?.model === 'PHONE-VOIP';
  const powerOk = !needsPoE || ports.some((p: any) => p?.poePowered);

  const nodeWidth = cardWidth(data);
  // A string, so the card renders again only when a threshold is crossed.
  const tier = useStore((state) => zoomTier(state.transform[2]));
  const hideDetail = tier === 'far' || tier === 'farthest';
  const zoom = useSettledZoomStore((state) => state.zoom);
  // On a phone that shows the whole map the card keeps its name and kind only, both readable.
  const simple = useStore((state) => state.width > 0 && !showsMiniMap(state.width) && simpleCardAt(state.transform[2]));
  // Sized from the zoom on screen now, so the name never drops under 11 px after a fit.
  const simpleFont = useStore((state) => Math.ceil(11.5 / state.transform[2]));
  // Lines and the console button keep a usable size on screen when the map is zoomed out.
  const hair = Math.max(1.5, 1.1 / zoom);
  const line = { ['--hair' as string]: `${hair}px` };
  const button = Math.min(40, Math.max(32, Math.ceil(24 / zoom)));
  const name = (data?.hostname || 'anonymous').toUpperCase();
  const showAlarm = showsAlarmBadge(hasAlarm, tier, isPC);
  const headerRoom = nodeWidth - 90 - (showAlarm ? 70 : 0) - (needsPoE ? 60 : 0) - (data.ospfEnabled ? 50 : 0);
  const nameSize = tier === 'near' ? 17 : Math.min(HEADER_FONT_MAX, Math.max(14, nameFontSize(tier, name, headerRoom)));
  // The model keeps one size on screen; it is left out where it would not fit beside the name.
  const model = String(data.model).replace(/^(Huawei|Cisco|MikroTik|Aruba)-/, '');
  const modelSize = NAME_PX / zoom;
  const modelRoom = nodeWidth - 48 - button - nameWidthEm(name) * nameSize
    - (showAlarm ? 70 : 0) - (needsPoE ? 60 : 0) - (data.ospfEnabled ? 50 : 0);
  const showModel = model.length * 0.6 * modelSize <= modelRoom;
  const address = ports.map((p: any) => p?.config?.ipAddress).find(Boolean);
  const poeBadge = needsPoE && (
    <Badge variant={powerOk ? 'success' : 'danger'} dot className="text-[10px] font-bold">PoE</Badge>
  );

  const port = (p: any) => (
    <PortItem
      key={p.id}
      p={p}
      deviceId={data.id}
      onPortClick={onPortClick}
      isSelected={selectedPort?.deviceId === data.id && selectedPort?.portId === p.id}
      isSfp={p.type === 'SFP'}
    />
  );

  const consoleButton = (
    <Tooltip content="Open console" side="left">
      <Button
        variant="glass"
        size="icon"
        aria-label={`Open console of ${data.hostname}`}
        className="bg-panel text-fg border border-line-strong hover:bg-hover"
        style={{ width: button, height: button }}
        onClick={(e) => { e.stopPropagation(); openConsole(data.id); }}
      >
        <UiIcon name="terminal" size={button - 14} />
      </Button>
    </Tooltip>
  );

  // Only on the card under the pointer, the focus or the selection.
  const deleteButton = (
    <Tooltip content="Delete device" side="left">
      <Button
        variant="glass"
        size="icon"
        aria-label={`Delete device ${data.hostname}`}
        className="net-trash w-8 h-8 bg-panel text-fg border border-line-strong hover:bg-red-dark hover:text-cream"
        onClick={(e) => { e.stopPropagation(); deleteDevice(data.id); }}
      >
        <UiIcon name="trash" />
      </Button>
    </Tooltip>
  );

  const simpleFace = simple && (
    <div className="net-simple drag-handle" style={{ fontSize: simpleFont, ...line }}>
      <strong>{name}</strong>
      <span>{KIND_NAME[MODEL_KIND[data.model as keyof typeof MODEL_KIND] ?? kind]}</span>
    </div>
  );

  if (isPC) {
    const face = pcFace(ports);
    return (
      <div
        style={{ width: nodeWidth, ...line }}
        data-kind={kind}
        className={cn('net-host drag-handle relative flex h-[184px] cursor-move flex-col items-center text-fg', hideDetail && 'node-zoomed-out', selected && 'net-host-selected', simple && 'net-is-simple')}
      >
        {simpleFace}
        <div className="flex h-[28px] items-start justify-center">{ports[0] && port(ports[0])}</div>
        <div className="net-screen relative flex h-[100px] w-full items-center justify-center" style={line} data-face={face}>
          {face === 'down' ? <span className="net-screen-cross" style={line} aria-hidden="true" /> : <span className="net-screen-lines" style={line} aria-hidden="true" />}
          <div className="absolute left-1 top-1">{deleteButton}</div>
          <div className="absolute bottom-1 right-1">{consoleButton}</div>
          {poeBadge && <div className="absolute bottom-2 left-2">{poeBadge}</div>}
        </div>
        <span className="net-stand" style={line} aria-hidden="true" />
        <div data-name-overlay className="flex w-full flex-col items-center">
          <h3 className="net-plate whitespace-nowrap font-bold leading-tight" style={{ fontSize: tier === 'near' ? 18 : Math.min(44, nameFontSize(tier, name, HOST_NAME_ROOM)) }}>
            {name}
          </h3>
          {address && <span className={cn('font-mono text-[14px] text-dim', hideDetail && 'hidden')}>{address}</span>}
        </div>
      </div>
    );
  }

  const rows = faceRows<any>(ports);
  const hasUplinks = !isRouter && ports.some((p: any) => p?.type === 'SFP');

  return (
    <div
      style={{ width: nodeWidth, ...line }}
      data-kind={kind}
      className={cn('net-card relative bg-panel text-fg', hideDetail && 'node-zoomed-out', selected && 'net-card-selected', simple && 'net-is-simple')}
    >
      {simpleFace}
      <div className="drag-handle flex h-[44px] cursor-move items-center gap-2 border-b border-line-strong px-3">
        <h3 className={cn('net-plate min-w-0 whitespace-nowrap font-bold leading-none', name.length > 8 && 'overflow-x-clip')} style={{ fontSize: nameSize, maxWidth: headerRoom }}>
          {name}
        </h3>
        {showAlarm && (
          <div className="flex items-center gap-1 rounded-sm bg-red-dark px-1.5 py-1 text-cream">
            <UiIcon name="warning" size={11} />
            <span className="text-[10px] font-bold uppercase">Alarm</span>
          </div>
        )}
        {poeBadge}
        {data.ospfEnabled && <OspfBadge />}
        {showModel && <span className="ml-auto whitespace-nowrap font-mono text-dim" style={{ fontSize: modelSize }}>{model}</span>}
        <div className={cn('relative flex items-center', !showModel && 'ml-auto')}>
          {/* The bin takes no room: it comes up over the model when the device is pointed at. */}
          <div className="absolute right-full mr-1">{deleteButton}</div>
          {consoleButton}
        </div>
      </div>

      {/* The sockets: odd ones above, even ones below, the lower row half a step to the side. */}
      <div className="flex h-[88px] flex-col justify-center gap-1 px-[14px]">
        {hasUplinks && <span className="sr-only">10G Uplink</span>}
        {rows.map((row, at) => (
          <div key={at} className="flex" style={{ marginLeft: at * ROW_SHIFT, width: 'max-content' }}>
            {row.map((cell) => (
              <div key={cell.port.id} className="flex flex-col items-center" style={{ width: PORT_PITCH, marginLeft: cell.gap }}>
                {port(cell.port)}
                <span className="node-detail font-mono text-[9px] leading-none text-dim">{cell.label}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
});

export default NetworkNode;

/**
 * Individual Port Component: an RJ45 outline with its state light above. Shape and colour come from `data-state` (pixel.css).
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
    <div className="relative flex h-[24px] w-[18px] items-center justify-center">
      {/* Handles on TOP to capture drag events, but with onClick to still allow selection */}
      <Handle
        type="source"
        position={Position.Top}
        id={`${p.id}-s`}
        onClick={() => onPortClick(deviceId, p.id)}
        className="hover:bg-select cursor-crosshair"
        style={{ width: '50%', height: '100%', background: 'transparent', border: 'none', top: 0, left: 0, position: 'absolute', zIndex: 60 }}
      />
      <Handle
        type="target"
        position={Position.Top}
        id={`${p.id}-t`}
        onClick={() => onPortClick(deviceId, p.id)}
        className="hover:bg-select cursor-crosshair"
        style={{ width: '50%', height: '100%', background: 'transparent', border: 'none', top: 0, right: 0, position: 'absolute', zIndex: 60 }}
      />

      <Tooltip content={tooltipContent} side="top">
        <button
          type="button"
          aria-label={p.name}
          aria-pressed={isSelected}
          data-state={socket}
          data-sfp={isSfp ? (hasModule ? 'module' : pendingSfpModule ? 'pending' : 'empty') : undefined}
          className="nodrag net-port relative z-10 block h-[24px] w-[18px]"
          onClick={(event) => {
            event.stopPropagation();
            onPortClick(deviceId, p.id);
          }}
        >
          {trunkTag && (
            <span className="absolute -top-2.5 -right-2.5 z-10 rounded-sm bg-ink px-1 text-[7px] text-cream">
              {trunkTag}
            </span>
          )}
        </button>
      </Tooltip>
    </div>
  );
});
