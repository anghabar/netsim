import type { StateCreator } from 'zustand';
import type {
  DeviceType,
  NetworkCable,
  NetworkDevice,
  NetworkPort,
  PortConfig,
  PortMode,
  SfpModule,
  SwitchModel,
} from '../../types/NetworkTypes';
import { defaultDeviceCatalog } from '../../data/deviceCatalog';
import { wasmSetTopology } from '../../wasm/wasmBridge';
import { err, isRecord, ok, type Result } from '../../utils/guards';
import { cryptoIdSource, mathRandomSource, type IdSource, type RandomSource } from '../../utils/runtime';
import { isModelLabel, parseTopology, withLink } from '../../utils/topology/topologyGuards';
import { isLabInProgress, loadTopology, saveTopology, type AutosaveError } from '../topologyAutosave';
import type { NetworkState } from '../useNetworkStore';
import { defaultHostname } from '../../utils/topology/defaultHostname';
import { createMapHistory, type MapStep } from '../mapHistory';
import { canAddCable, restoredNetwork, type Deleted } from '../restoreDeleted';

// Placeholders kept for the CLI layer; the routing engine recomputes these.
export const recomputeOspf = <T>(devices: T[], _cables: readonly unknown[]) => ({ devices });
export const cleanDhcpLeases = <T>(devices: T[]): T[] => devices;

export type ReplaceTopologyError = 'lab-in-progress' | 'invalid-topology';

export interface TopologySlice {
  devices: NetworkDevice[];
  cables: NetworkCable[];
  /** Model name of the SFP module waiting to be inserted, if any. */
  pendingSfpModule: string | null;
  selectedPort: { deviceId: string; portId: string } | null;

  /** Restores the locally autosaved topology, if a valid one exists. */
  initialize: (onError?: (error: AutosaveError) => void) => void;
  /** Shows a save failure to the user; set by initialize, a no-op until then. */
  reportSaveError: (error: AutosaveError) => void;
  addDevice: (model: SwitchModel, position?: { x: number; y: number }) => NetworkDevice;
  /** Removes a device together with its cables. */
  removeDevice: (id: string) => void;
  addCable: (cable: NetworkCable) => void;
  removeCable: (id: string) => void;
  updateDevicePosition: (id: string, pos: { x: number; y: number }) => void;
  /** Starts a drag: later position changes wait until the drag ends. */
  beginMapMove: (ids: readonly string[]) => void;
  /** Ends a drag and records one step for every device that moved. */
  endMapMove: () => void;
  updateDevice: (id: string, updates: Partial<NetworkDevice>) => void;
  updatePortConfig: (deviceId: string, portId: string, config: Partial<PortConfig>) => void;
  onPortClick: (deviceId: string, portId: string) => { success: boolean; message?: string };
  insertSfp: (deviceId: string, portId: string, model: string) => void;
  selectSfpModule: (model: unknown) => void;

  // Local-only placeholders kept for compatibility with existing components.
  loadSession: (user: string, isDemo: boolean, altId?: string | null) => Promise<{ ok: boolean; source: 'local' }>;
  saveRemote: () => Promise<boolean>;
  collaborationLock: { owner: string | null; busy: boolean };
  presenceEntries: readonly string[];
  workspaceSecurity: { roles: Record<string, string> };

  setTopology: (devices: NetworkDevice[], cables: NetworkCable[]) => void;
  /**
   * The only way a feature swaps the whole topology: validates the input,
   * refuses while a lab is in progress, closes a completed lab session (the user is
   * replacing the canvas on purpose, so nothing is restored and autosave resumes on the
   * new topology), closes consoles of devices that
   * disappear, clears selections and rebuilds link state from the cables.
   */
  /** True when a map change can be undone. Console configuration is not undone. */
  mapCanUndo: boolean;
  mapCanRedo: boolean;
  undoMap: () => boolean;
  redoMap: () => boolean;
  clearMapHistory: () => void;
  withMapHistoryQuiet: <T>(run: () => T) => T;
  noteRemovedDevice: (deleted: Deleted) => void;
  noteRemovedCables: (deleted: Deleted) => void;
  dropRemovedStep: (deleted: Deleted) => void;
  adoptRestoredStep: (deleted: Deleted) => void;
  mapRemovedDeviceIds: () => string[];
  replaceTopology: (next: {
    devices: NetworkDevice[];
    cables: NetworkCable[];
  }) => Result<void, ReplaceTopologyError>;
}

export const createPort = (id: string, name: string, type: 'RJ45' | 'SFP', mode: PortMode): NetworkPort => ({
  id,
  name,
  type,
  status: 'down',
  config: {
    enabled: true,
    vlan: 1,
    mode,
  },
  sfpModule: type === 'SFP' ? null : undefined,
  connectedCableId: null,
  speed: type === 'SFP' ? 10000 : 1000,
});

export interface DeviceFactoryDeps {
  ids: IdSource;
  random: RandomSource;
}

const DEFAULT_FACTORY_DEPS: DeviceFactoryDeps = { ids: cryptoIdSource, random: mathRandomSource };

const generateMac = (random: RandomSource): string => {
  const hex = '0123456789ABCDEF';
  const digit = (): string => hex[Math.min(15, Math.floor(random() * 16))];
  let mac = '50:50:00'; // Fictitious local prefix
  for (let i = 0; i < 3; i += 1) mac += `:${digit()}${digit()}`;
  return mac;
};

const generatePorts = (model: string, ids: IdSource): NetworkPort[] => {
  const ports: NetworkPort[] = [];
  const entry = defaultDeviceCatalog.find((m) => m.model === model);

  if (!entry) {
    const isSwitch = model.toLowerCase().includes('switch');
    const count = isSwitch ? 24 : 4;
    for (let i = 1; i <= count; i += 1) {
      ports.push(createPort(ids(), `GE0/0/${i}`, 'RJ45', isSwitch ? 'access' : 'routed'));
    }
    return ports;
  }

  const geCount = entry.ports.ge || 0;
  const xgeCount = entry.ports.xge || 0;
  const isRouter = entry.category === 'Router';
  const isHost = entry.category === 'Host';
  const portMode: PortMode = isRouter || isHost ? 'routed' : 'access';

  for (let i = 1; i <= geCount; i += 1) {
    const name = isRouter ? `GE0/0/${i - 1}` : isHost ? `eth${i - 1}` : `GE0/0/${i}`;
    ports.push(createPort(ids(), name, 'RJ45', portMode));
  }
  for (let i = 1; i <= xgeCount; i += 1) {
    ports.push(createPort(ids(), `XGE0/0/${i}`, 'SFP', isRouter ? 'routed' : 'trunk'));
  }
  return ports;
};

export const deviceFactory = (
  model: SwitchModel | string,
  position: { x: number; y: number },
  deps: DeviceFactoryDeps = DEFAULT_FACTORY_DEPS,
): NetworkDevice => {
  const id = deps.ids();
  const safeModel: SwitchModel = isModelLabel(model) ? model : 'NS-Switch-L3-24';
  const entry = defaultDeviceCatalog.find((m) => m.model === safeModel);
  // Routers are classified by catalog data; the name is only a fallback for models outside the catalog.
  const isRouter = entry ? entry.category === 'Router' : safeModel.includes('Router');
  const type: DeviceType = isRouter ? 'Router' : safeModel.includes('PC') ? 'PC' : 'Switch';

  return {
    id,
    type,
    status: 'on',
    vendor: entry?.vendor || 'Huawei',
    hostname: `${safeModel}-${id.slice(0, 4)}`,
    macAddress: generateMac(deps.random),
    model: safeModel,
    position: {
      x: position?.x ?? 100,
      y: position?.y ?? 100,
    },
    ports: generatePorts(safeModel, deps.ids),
    vlans: [1],
    consoleLogs: ['System ready.'],
    cliState: { view: 'user-view' },
  };
};

const releasePorts = (device: NetworkDevice, cableIds: ReadonlySet<string>): NetworkDevice => {
  const held = (port: NetworkPort): boolean =>
    typeof port.connectedCableId === 'string' && cableIds.has(port.connectedCableId);
  if (!device.ports.some(held)) return device;
  return { ...device, ports: device.ports.map((port) => (held(port) ? withLink(port, null, 'down') : port)) };
};

const isShutWhileUp = (port: NetworkPort): boolean => !port.config.enabled && port.status === 'up';
const shut = (port: NetworkPort): NetworkPort => ({ ...port, status: 'down' });

const sfpModelName = (value: unknown): string | null => {
  const name = typeof value === 'string' ? value : isRecord(value) && typeof value.model === 'string' ? value.model : '';
  return name.length > 0 && name.length <= 64 ? name : null;
};

export const createTopologySlice: StateCreator<NetworkState, [], [], TopologySlice> = (set, get) => {
  const history = createMapHistory(() => {
    set({ mapCanUndo: history.canUndo(), mapCanRedo: history.canRedo() });
  });
  let mapDrag: Map<string, { x: number; y: number }> | null = null;

  // Puts a deletion back. False, and the map stays as it is, when there is nothing it can add.
  const putBack = (deleted: Deleted): boolean => {
    const { devices, cables } = get();
    const next = restoredNetwork(deleted, devices, cables);
    if (!next || (next.devices.length === devices.length && next.cables.length === cables.length)) return false;
    set(next);
    return true;
  };

  // False means the step no longer fits the map: it changes nothing and is dropped.
  const applyStep = (step: MapStep, forward: boolean): boolean => {
    const store = get();
    if (step.kind === 'add-device') {
      const device = store.devices.find((item) => item.id === step.device.id);
      if (forward) {
        if (device) return false;
        return putBack({
          device: { value: step.device, index: store.devices.length },
          cables: step.cables,
          before: [...store.devices, step.device],
          survivors: store.devices.map((item) => item.id),
        });
      }
      if (!device) return true;
      step.device = device;
      step.cables = store.cables.filter(
        (cable) => cable.sourceDeviceId === device.id || cable.targetDeviceId === device.id,
      );
      store.removeDevice(device.id);
      return true;
    }
    if (step.kind === 'remove-device' || step.kind === 'remove-cable') {
      if (!forward) return putBack(step.deleted);
      if (step.kind === 'remove-device' && step.deleted.device) {
        const id = step.deleted.device.value.id;
        const index = store.devices.findIndex((item) => item.id === id);
        if (index < 0) return false;
        Object.assign(step.deleted, {
          device: { value: store.devices[index], index },
          cables: store.cables.filter((cable) => cable.sourceDeviceId === id || cable.targetDeviceId === id),
          before: store.devices,
          survivors: store.devices.filter((item) => item.id !== id).map((item) => item.id),
        });
        store.removeDevice(id);
        return true;
      }
      const there = step.deleted.cables
        .map((cable) => store.cables.find((item) => item.id === cable.id))
        .filter((cable): cable is NetworkCable => cable !== undefined);
      if (there.length === 0) return false;
      Object.assign(step.deleted, {
        cables: there,
        before: store.devices,
        survivors: store.devices.map((device) => device.id),
      });
      there.forEach((cable) => store.removeCable(cable.id));
      return true;
    }
    if (step.kind === 'add-cable') {
      if (forward) {
        if (!canAddCable(step.cable, store.devices, store.cables)) return false;
        store.addCable(step.cable);
      } else {
        if (!store.cables.some((cable) => cable.id === step.cable.id)) return false;
        store.removeCable(step.cable.id);
      }
      return true;
    }
    const moves = step.moves.filter((move) => store.devices.some((device) => device.id === move.id));
    for (const move of moves) {
      store.updateDevicePosition(move.id, forward ? move.to : move.from);
    }
    return moves.length > 0;
  };

  return {
  mapCanUndo: false,
  mapCanRedo: false,
  undoMap: () => history.undo(applyStep),
  redoMap: () => history.redo(applyStep),
  clearMapHistory: () => history.clear(),
  withMapHistoryQuiet: (run) => history.quiet(run),
  noteRemovedDevice: (deleted) => history.noteRemovedDevice(deleted),
  noteRemovedCables: (deleted) => history.noteRemovedCables(deleted),
  dropRemovedStep: (deleted) => history.dropRemoved(deleted),
  adoptRestoredStep: (deleted) => history.adoptRestored(deleted),
  mapRemovedDeviceIds: () => history.removedDeviceIds(),
  devices: [],
  cables: [],
  pendingSfpModule: null,
  selectedPort: null,
  collaborationLock: { owner: null, busy: false },
  presenceEntries: [],
  workspaceSecurity: { roles: {} },

  reportSaveError: () => undefined,

  initialize: (onError) => {
    if (onError) set({ reportSaveError: onError });
    const saved = loadTopology(get().runtime.storage, onError);
    if (!saved.ok) return;
    set({ devices: saved.value.devices, cables: saved.value.cables });
    history.clear();
  },

  addDevice: (model, position = { x: 100, y: 100 }) => {
    const made = deviceFactory(model, position, get().runtime);
    const newDev = { ...made, hostname: defaultHostname(made.model, made.type, get().devices.map((d) => d.hostname)) };
    set((state) => ({ devices: [...state.devices, newDev] }));
    history.noteAddedDevice(newDev);
    return newDev;
  },

  removeDevice: (id) => {
    const before = get().devices;
    const index = before.findIndex((device) => device.id === id);
    const value = index < 0 ? undefined : before[index];
    const goneCables = get().cables.filter((cable) => cable.sourceDeviceId === id || cable.targetDeviceId === id);
    get().closeConsole(id);
    set((state) => {
      const gone = new Set(
        state.cables.filter((c) => c.sourceDeviceId === id || c.targetDeviceId === id).map((c) => c.id),
      );
      return {
        cables: state.cables.filter((c) => !gone.has(c.id)),
        devices: state.devices.filter((d) => d.id !== id).map((d) => releasePorts(d, gone)),
        selectedPort: state.selectedPort?.deviceId === id ? null : state.selectedPort,
      };
    });
    if (value) {
      history.noteRemovedDevice({
        device: { value, index },
        cables: goneCables,
        before,
        survivors: before.filter((device) => device.id !== id).map((device) => device.id),
      });
    }
  },

  addCable: (cable) => {
    set((state) => ({
      cables: [...state.cables, cable],
      devices: state.devices.map((d) => {
        if (d.id !== cable.sourceDeviceId && d.id !== cable.targetDeviceId) return d;
        return {
          ...d,
          ports: d.ports.map((p) => {
            const isEnd =
              (d.id === cable.sourceDeviceId && p.id === cable.sourcePortId) ||
              (d.id === cable.targetDeviceId && p.id === cable.targetPortId);
            return isEnd ? withLink(p, cable.id, 'up') : p;
          }),
        };
      }),
    }));
    history.noteAddedCable(cable);
  },

  removeCable: (id) => {
    const before = get().devices;
    const cable = get().cables.find((item) => item.id === id);
    set((state) => {
      const gone = new Set([id]);
      return {
        cables: state.cables.filter((c) => c.id !== id),
        devices: state.devices.map((d) => releasePorts(d, gone)),
      };
    });
    if (cable) {
      history.noteRemovedCables({
        cables: [cable],
        before,
        survivors: before.map((device) => device.id),
      });
    }
  },

  beginMapMove: (ids) => {
    const from = new Map<string, { x: number; y: number }>();
    for (const id of ids) {
      const pos = get().devices.find((device) => device.id === id)?.position;
      if (pos) from.set(id, { x: pos.x, y: pos.y });
    }
    mapDrag = from;
  },

  endMapMove: () => {
    const from = mapDrag;
    mapDrag = null;
    if (!from) return;
    const moves = [];
    for (const [id, start] of from) {
      const pos = get().devices.find((device) => device.id === id)?.position;
      if (pos) moves.push({ id, from: start, to: { x: pos.x, y: pos.y } });
    }
    history.noteMoved(moves);
  },

  updateDevicePosition: (id, pos) => {
    const from = get().devices.find((device) => device.id === id)?.position;
    set((state) => ({
      devices: state.devices.map((d) => (d.id === id ? { ...d, position: pos } : d)),
    }));
    if (from && mapDrag === null) history.noteMoved([{ id, from, to: pos }]);
  },

  updateDevice: (id, updates) =>
    set((state) => ({
      devices: state.devices.map((d) => (d.id === id ? { ...d, ...updates } : d)),
    })),

  updatePortConfig: (deviceId, portId, config) =>
    set((state) => ({
      devices: state.devices.map((d) => {
        if (d.id !== deviceId) return d;
        return {
          ...d,
          ports: d.ports.map((p) => (p.id === portId ? { ...p, config: { ...p.config, ...config } } : p)),
        };
      }),
    })),

  onPortClick: (deviceId, portId) => {
    const state = get();
    const findPort = (dId: string, pId: string): NetworkPort | undefined =>
      state.devices.find((d) => d.id === dId)?.ports.find((p) => p.id === pId);

    // 1. SFP insertion
    if (state.pendingSfpModule !== null) {
      const port = findPort(deviceId, portId);
      if (port && port.type === 'SFP') {
        state.insertSfp(deviceId, portId, state.pendingSfpModule);
        set({ pendingSfpModule: null, selectedPort: null });
        return { success: true, message: 'Module inserted' };
      }
    }

    // 2. Click-to-connect
    const selected = state.selectedPort;
    if (selected && (selected.deviceId !== deviceId || selected.portId !== portId)) {
      const sourcePort = findPort(selected.deviceId, selected.portId);
      const targetPort = findPort(deviceId, portId);
      if (sourcePort && targetPort && !sourcePort.connectedCableId && !targetPort.connectedCableId) {
        state.addCable({
          id: `cable-${state.runtime.ids()}`,
          sourceDeviceId: selected.deviceId,
          sourcePortId: selected.portId,
          targetDeviceId: deviceId,
          targetPortId: portId,
          type: sourcePort.type === 'SFP' ? 'fiber' : 'copper',
        });
        set({ selectedPort: null });
        return { success: true, message: 'Connected' };
      }
    }

    // Default: select the port
    set({ selectedPort: { deviceId, portId } });
    return { success: true };
  },

  insertSfp: (deviceId, portId, model) => {
    const longReach = model === '10G-LR';
    const sfpModule: SfpModule = {
      id: get().runtime.ids(),
      model: longReach ? '10G-LR' : '10G-SR',
      speed: 10000,
      distance: longReach ? 10000 : 300,
    };
    set((state) => ({
      devices: state.devices.map((d) => {
        if (d.id !== deviceId) return d;
        return { ...d, ports: d.ports.map((p) => (p.id === portId ? { ...p, sfpModule } : p)) };
      }),
    }));
  },

  selectSfpModule: (model) => set({ pendingSfpModule: sfpModelName(model) }),

  loadSession: async () => ({ ok: true, source: 'local' }),
  saveRemote: async () => true,

  setTopology: (devices, cables) => {
    set({ devices, cables });
    try {
      wasmSetTopology(devices, cables);
    } catch {
      // The engine is not ready yet; the entry point pushes the topology once it is.
    }
  },

  replaceTopology: (next) => history.quiet(() => {
    if (isLabInProgress(get().currentLabSession)) return err('lab-in-progress');
    const closing = get().currentLabSession !== null;
    const parsed = parseTopology(next);
    if (!parsed.ok) return err('invalid-topology');
    const { devices, cables } = parsed.value;

    const kept = new Set(devices.map((d) => d.id));
    for (const consoleId of [...get().openConsoleIds]) {
      if (!kept.has(consoleId)) get().closeConsole(consoleId);
    }
    set({ selectedPort: null, pendingSfpModule: null, activeTrafficParams: [], packetTrace: null });

    const unlinked = devices.map((d) => ({ ...d, ports: d.ports.map((p) => withLink(p, null, 'down')) }));
    if (closing) {
      // The session ends in the same update that sets the new devices, so autosave resumes on them.
      set({ currentLabSession: null, devices: unlinked, cables: [] });
      try {
        wasmSetTopology(unlinked, []);
      } catch {
        // The engine is not ready yet; the entry point pushes the topology once it is.
      }
    } else {
      get().setTopology(unlinked, []);
    }
    for (const cable of cables) get().addCable(cable);

    // Administratively disabled ports stay down even when cabled.
    if (get().devices.some((d) => d.ports.some(isShutWhileUp))) {
      set((state) => ({
        devices: state.devices.map((d) =>
          d.ports.some(isShutWhileUp) ? { ...d, ports: d.ports.map((p) => (isShutWhileUp(p) ? shut(p) : p)) } : d,
        ),
      }));
    }
    if (closing) {
      // Leaving a lab is not an edit for the autosave, so save the new topology now.
      const { runtime, devices: current, cables: linked } = get();
      const saved = saveTopology(runtime.storage, current, linked);
      if (!saved.ok) get().reportSaveError(saved.error);
    }
    history.clear();
    return ok(undefined);
  }),
  };
};
