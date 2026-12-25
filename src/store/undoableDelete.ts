import { useNetworkStore } from './useNetworkStore';
import { useUiStore } from './useUiStore';
import { withLink } from '../utils/topology/topologyGuards';
import type { NetworkCable, NetworkDevice } from '../types/NetworkTypes';

interface Deleted {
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

/** Puts back what one deletion removed. False when the network changed too much for that. */
export function restoreDeleted(deleted: Deleted): boolean {
  const { devices, cables } = useNetworkStore.getState();
  const there = new Set(devices.map((d) => d.id));
  if (!deleted.survivors.every((id) => there.has(id))) return false;
  if (deleted.survivors.length === 0 && devices.length > 0) return false;

  const next = [...devices];
  if (deleted.device && !there.has(deleted.device.value.id)) {
    next.splice(deleted.device.index, 0, deleted.device.value);
  }
  const portOf = (list: NetworkDevice[], device: string, port: string) =>
    list.find((d) => d.id === device)?.ports.find((p) => p.id === port);
  // A cable comes back only when both its sockets still exist and nothing else uses them.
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
        // A port shut since the deletion comes back shut.
        const port = withLink(p, old.connectedCableId ?? null, p.config.enabled === false ? 'down' : old.status);
        return old.poePowered === undefined ? port : { ...port, poePowered: old.poePowered };
      }
      return p.connectedCableId && lost.has(p.connectedCableId)
        ? withLink(p, null, 'down')
        : p;
    }),
  }));
  useNetworkStore.setState({ devices: linked, cables: [...cables, ...back] });
  return true;
}

function offerUndo(message: string, name: string, deleted: Deleted): void {
  const { addToast } = useUiStore.getState();
  addToast(message, 'info', undefined, {
    label: 'Undo',
    run: () => {
      if (!restoreDeleted(deleted)) addToast(`${name} could not be restored: the network changed`, 'error');
    },
  });
}

/** Deletes a device and its cables, and offers to put them back. */
export function deleteDevice(id: string): void {
  const { devices, cables, removeDevice } = useNetworkStore.getState();
  const index = devices.findIndex((d) => d.id === id);
  if (index < 0) return;
  const value = devices[index];
  const gone = cables.filter((c) => c.sourceDeviceId === id || c.targetDeviceId === id);
  removeDevice(id);
  offerUndo(`${value.hostname} deleted`, value.hostname, {
    device: { value, index },
    cables: gone,
    before: devices,
    survivors: devices.filter((d) => d.id !== id).map((d) => d.id),
  });
}

/** Deletes cables, and offers to put them back. Cables that are already gone are ignored. */
export function deleteCables(ids: readonly string[]): void {
  const { devices, cables, removeCable } = useNetworkStore.getState();
  const gone = cables.filter((c) => ids.includes(c.id));
  if (gone.length === 0) return;
  gone.forEach((c) => removeCable(c.id));
  const name = gone.length === 1 ? 'Cable' : `${gone.length} cables`;
  offerUndo(`${name} deleted`, name, { cables: gone, before: devices, survivors: devices.map((d) => d.id) });
}
