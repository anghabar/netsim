import { withLink } from '../utils/topology/topologyGuards';
import type { NetworkCable, NetworkDevice } from '../types/NetworkTypes';

export interface Deleted {
  /** The device that went, with its place in the list; absent when only cables went. */
  device?: { value: NetworkDevice; index: number };
  cables: NetworkCable[];
  /** The devices as they were, for the link state of their ports. */
  before: NetworkDevice[];
  /** The devices left after the deletion: without them the network is another one. */
  survivors: string[];
}

const endsOf = (cable: NetworkCable) => [
  [cable.sourceDeviceId, cable.sourcePortId],
  [cable.targetDeviceId, cable.targetPortId],
] as const;

const portKey = (device: string, port: string): string => `${device}\n${port}`;

/** True when the cable joins two different ports that exist and have no cable. */
function fits(cable: NetworkCable, devices: NetworkDevice[], used: ReadonlySet<string>): boolean {
  const [source, target] = endsOf(cable).map(([device, port]) => portKey(device, port));
  return source !== target && endsOf(cable).every(([device, port]) =>
    !used.has(portKey(device, port)) && devices.some((d) => d.id === device && d.ports.some((p) => p.id === port)));
}

/** True when a cable can be added: a new id on two free ports. */
export function canAddCable(cable: NetworkCable, devices: NetworkDevice[], cables: NetworkCable[]): boolean {
  const used = new Set(cables.flatMap((c) => endsOf(c).map(([device, port]) => portKey(device, port))));
  return !cables.some((c) => c.id === cable.id) && fits(cable, devices, used);
}

/** Next devices and cables after putting a deletion back, or null when the network changed too much. */
export function restoredNetwork(
  deleted: Deleted,
  devices: NetworkDevice[],
  cables: NetworkCable[],
  allowMissingSurvivors = false,
): { devices: NetworkDevice[]; cables: NetworkCable[] } | null {
  const there = new Set(devices.map((d) => d.id));
  if (!allowMissingSurvivors && !deleted.survivors.every((id) => there.has(id))) return null;
  if (allowMissingSurvivors) {
    const known = new Set(deleted.survivors);
    if (deleted.device) known.add(deleted.device.value.id);
    if (!devices.every((device) => known.has(device.id))) return null;
  }
  if (deleted.survivors.length === 0 && devices.length > 0) return null;

  const next = [...devices];
  if (deleted.device && !there.has(deleted.device.value.id)) {
    next.splice(deleted.device.index, 0, deleted.device.value);
  }
  const portOf = (list: NetworkDevice[], device: string, port: string) =>
    list.find((d) => d.id === device)?.ports.find((p) => p.id === port);
  const present = new Set(cables.map((cable) => cable.id));
  const used = new Set(cables.flatMap((cable) => endsOf(cable).map(([device, port]) => portKey(device, port))));
  const back: NetworkCable[] = [];
  for (const cable of deleted.cables) {
    if (present.has(cable.id) || !fits(cable, next, used)) continue;
    back.push(cable);
    present.add(cable.id);
    for (const [device, port] of endsOf(cable)) used.add(portKey(device, port));
  }
  // Cables that went on their own come back all together or not at all.
  if (!deleted.device && deleted.cables.some((cable) => !present.has(cable.id))) return null;
  const linked = next.map((d) => ({
    ...d,
    ports: d.ports.map((p) => {
      const cable = back.find((c) => endsOf(c).some(([device, port]) => device === d.id && port === p.id));
      if (cable) {
        const before = portOf(deleted.before, d.id, p.id);
        const old = before?.connectedCableId === cable.id ? before : undefined;
        const port = withLink(p, cable.id, p.config.enabled === false ? 'down' : (old?.status ?? 'up'));
        return old?.poePowered === undefined ? port : { ...port, poePowered: old.poePowered };
      }
      return p.connectedCableId && !present.has(p.connectedCableId) ? withLink(p, null, 'down') : p;
    }),
  }));
  return { devices: linked, cables: [...cables, ...back] };
}
