import { buildNetworkView, type NetworkView } from '../features/guided-labs/domain/network';
import type { NetworkCable, NetworkDevice, NetworkPort } from '../types/NetworkTypes';

export interface StpPortView {
  role: string;
  state: string;
}

/** The same election the console, the lab checker and ping use. */
export function networkViewOf(
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): NetworkView {
  return buildNetworkView(devices, cables);
}

export function handlePortId(handle: string | null | undefined): string | undefined {
  if (!handle) return undefined;
  return handle.replace(/-[st]$/, '');
}

/**
 * Role and state of one port. A blocked port is alternate and discarding.
 * With spanning tree off, the port has no role.
 */
export function stpPortView(view: NetworkView, device: NetworkDevice, port: NetworkPort): StpPortView {
  if (device.stpEnabled !== true) return { role: '-', state: '-' };
  if (!view.linkUp(port)) return { role: '-', state: 'down' };
  const elected = view.stpPort(device, port);
  if (elected?.blocked) return { role: 'alternate', state: 'discarding' };
  if (elected) return { role: elected.role, state: 'forwarding' };
  return { role: 'designated', state: 'forwarding' };
}

/** True only when spanning tree is on and this port is the blocked end of its cable. */
export function portIsStpBlocked(
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
  deviceId: string,
  portId: string | undefined,
): boolean {
  if (!portId) return false;
  const device = devices.find((item) => item.id === deviceId);
  const port = device?.ports.find((item) => item.id === portId);
  if (!device || !port || device.stpEnabled !== true) return false;
  return networkViewOf(devices, cables).stpPort(device, port)?.blocked === true;
}

/** Role and state of a port while spanning tree is on; otherwise nothing to show. */
export function portStpOnMap(
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
  device: NetworkDevice,
  port: NetworkPort,
): StpPortView | null {
  if (device.stpEnabled !== true) return null;
  return stpPortView(networkViewOf(devices, cables), device, port);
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
