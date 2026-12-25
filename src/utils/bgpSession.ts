import { buildNetworkView } from '../features/guided-labs/domain/network';
import type { BgpNeighbor, NetworkCable, NetworkDevice } from '../types/NetworkTypes';
import { portLineUp } from './linkState';

const addressesOf = (device: NetworkDevice, cables: readonly NetworkCable[], devices: readonly NetworkDevice[]): string[] => {
  const peerPort = (portId: string) => {
    const cable = cables.find(
      (item) =>
        (item.sourceDeviceId === device.id && item.sourcePortId === portId) ||
        (item.targetDeviceId === device.id && item.targetPortId === portId),
    );
    if (!cable) return undefined;
    const remoteId = cable.sourceDeviceId === device.id ? cable.targetDeviceId : cable.sourceDeviceId;
    const remotePortId = cable.sourceDeviceId === device.id ? cable.targetPortId : cable.sourcePortId;
    return devices.find((item) => item.id === remoteId)?.ports.find((port) => port.id === remotePortId);
  };

  const addresses: string[] = [];
  for (const port of device.ports) {
    if (!port.config.ipAddress || port.config.enabled === false) continue;
    if (!portLineUp(port, peerPort(port.id))) continue;
    addresses.push(port.config.ipAddress);
  }
  for (const vlanif of device.vlanifs ?? []) {
    if (!vlanif.ipAddress || vlanif.enabled === false) continue;
    if (vlanif.vlanId !== 1 && !device.vlans.includes(vlanif.vlanId)) continue;
    addresses.push(vlanif.ipAddress);
  }
  return addresses;
};

const ownerOf = (
  address: string,
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): NetworkDevice | undefined =>
  devices.find((device) => addressesOf(device, cables, devices).includes(address));

/** Session state that follows from BGP configuration and IP reachability. */
export function bgpPeerState(
  device: NetworkDevice,
  neighbor: BgpNeighbor,
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): BgpNeighbor['state'] {
  if (!device.bgpConfig?.enabled) return 'Idle';

  const remote = ownerOf(neighbor.ip, devices, cables);
  if (!remote || remote.id === device.id) return 'Idle';

  const view = buildNetworkView(devices, cables);
  if (!view.ipReachable(device, neighbor.ip)) return 'Connect';

  if (!remote.bgpConfig?.enabled) return 'Active';

  const localAddresses = addressesOf(device, cables, devices);
  const remotePeer = remote.bgpConfig.neighbors.find((peer) => localAddresses.includes(peer.ip));
  if (!remotePeer) return 'Active';
  if (!view.ipReachable(remote, remotePeer.ip)) return 'Connect';
  if (remotePeer.remoteAs !== device.bgpConfig.asNumber) return 'Idle';
  if (neighbor.remoteAs !== remote.bgpConfig.asNumber) return 'Idle';
  return 'Established';
}
