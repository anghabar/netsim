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
  const back = deleted.cables.filter(
    (cable) =>
      !cables.some((c) => c.id === cable.id) &&
      endsOf(cable).every(([device, port]) => {
        const now = portOf(next, device, port);
        return now !== undefined && (!now.connectedCableId || now.connectedCableId === cable.id);
      }),
  );
  const restored = new Set(back.map((c) => c.id));
  const lost = new Set(deleted.cables.filter((c) => !restored.has(c.id)).map((c) => c.id));
  const linked = next.map((d) => ({
    ...d,
    ports: d.ports.map((p) => {
      const cable = back.find((c) => endsOf(c).some(([device, port]) => device === d.id && port === p.id));
      const old = cable && portOf(deleted.before, d.id, p.id);
      if (old) {
        const port = withLink(p, old.connectedCableId ?? null, p.config.enabled === false ? 'down' : old.status);
        return old.poePowered === undefined ? port : { ...port, poePowered: old.poePowered };
      }
      return p.connectedCableId && lost.has(p.connectedCableId)
        ? withLink(p, null, 'down')
        : p;
    }),
  }));
  return { devices: linked, cables: [...cables, ...back] };
}
