import {
  spanningTreeView,
  stpPortView,
  type StpPortView,
} from '../store/slices/cli/stpPortView';
import type { NetworkView } from '../features/guided-labs/domain/network';
import type { NetworkCable, NetworkDevice, NetworkPort } from '../types/NetworkTypes';

export type { StpPortView };

let last: { devices: readonly NetworkDevice[]; cables: readonly NetworkCable[]; view: NetworkView } | null = null;

/**
 * One view for the whole map. Building it walks the whole network, and every
 * port and cable end asks for it on each drawing; the store gives new arrays
 * when anything changes.
 */
function viewFor(devices: readonly NetworkDevice[], cables: readonly NetworkCable[]): NetworkView {
  if (last?.devices !== devices || last.cables !== cables) {
    last = { devices, cables, view: spanningTreeView(devices, cables) };
  }
  return last.view;
}

export function handlePortId(handle: string | null | undefined): string | undefined {
  if (!handle) return undefined;
  return handle.replace(/-[st]$/, '');
}

function portOn(
  devices: readonly NetworkDevice[],
  deviceId: string,
  portId: string | undefined,
): { device: NetworkDevice; port: NetworkPort } | null {
  if (!portId) return null;
  const device = devices.find((item) => item.id === deviceId);
  const port = device?.ports.find((item) => item.id === portId);
  if (!device || !port) return null;
  return { device, port };
}

/** True only when display stp would print this port as discarding. */
export function portIsStpBlocked(
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
  deviceId: string,
  portId: string | undefined,
): boolean {
  const found = portOn(devices, deviceId, portId);
  if (found?.device.stpEnabled !== true) return false;
  return stpPortView(viewFor(devices, cables), found.device, found.port).state === 'discarding';
}

/** Role and state of a port while spanning tree is on; otherwise nothing to show. */
export function portStpOnMap(
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
  device: NetworkDevice,
  port: NetworkPort,
): StpPortView | null {
  if (device.stpEnabled !== true) return null;
  return stpPortView(viewFor(devices, cables), device, port);
}

/** The port name, and its spanning-tree role and state when the port is in the tree. */
export function portAccessibleName(
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
  device: NetworkDevice | undefined,
  port: NetworkPort,
): string {
  if (!device) return port.name;
  const seen = portStpOnMap(devices, cables, device, port);
  if (!seen || seen.role === '-') return port.name;
  return `${port.name}, ${seen.role}, ${seen.state}`;
}

export function stpBlockText(hostname: string, portName: string): string {
  return `Spanning tree blocks ${portName} on ${hostname}`;
}

/** Every port the map marks, named as host:port, in hostname then port order. */
export function blockedPortsOnMap(
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): string[] {
  const names: string[] = [];
  for (const device of devices) {
    for (const port of device.ports) {
      if (portIsStpBlocked(devices, cables, device.id, port.id)) {
        names.push(`${device.hostname}:${port.name}`);
      }
    }
  }
  return names.sort();
}
