import { buildNetworkView, type NetworkView } from '../../../features/guided-labs/domain/network';
import type { NetworkCable, NetworkDevice, NetworkPort } from '../../../types/NetworkTypes';

/** Role and state of one port, from the same election the lab checker and ping use. */
export interface StpPortView {
  role: string;
  state: string;
}

export function spanningTreeView(
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): NetworkView {
  return buildNetworkView(devices, cables);
}

/**
 * A port that spanning tree does not place on a switch-to-switch link is
 * designated and forwarding while the line is up. A blocked port is alternate
 * and blocking. With spanning tree off, the port has no role.
 */
export function stpPortView(view: NetworkView, device: NetworkDevice, port: NetworkPort): StpPortView {
  if (device.stpEnabled !== true) return { role: '-', state: '-' };
  if (!view.linkUp(port)) return { role: '-', state: 'down' };
  const elected = view.stpPort(device, port);
  if (elected?.blocked) return { role: 'alternate', state: 'blocking' };
  if (elected) return { role: elected.role, state: 'forwarding' };
  return { role: 'designated', state: 'forwarding' };
}

export function stpTableLine(portName: string, seen: StpPortView): string {
  return `${portName.padEnd(20)} ${seen.role.padEnd(12)} ${seen.state}`;
}
