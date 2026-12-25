import type { NetworkCable, NetworkDevice, NetworkPort, VlanInterface } from '../types/NetworkTypes';
import { parseIpv4 } from './ipv4';
import { portLineUp, untaggedVlanOf } from './linkState';

export interface VrrpSeat {
  device: NetworkDevice;
  vlanif: VlanInterface;
  priority: number;
  address: string;
}

const nativeVlan = (port: NetworkPort): number => untaggedVlanOf(port);

const carriesVlan = (device: NetworkDevice, port: NetworkPort, vlan: number): boolean => {
  if (vlan !== 1 && !device.vlans.includes(vlan)) return false;
  if (port.config.mode === 'access') return nativeVlan(port) === vlan;
  if (port.config.mode === 'trunk' || port.config.mode === 'hybrid') {
    return nativeVlan(port) === vlan || (port.config.allowedVlans ?? []).includes(vlan);
  }
  return false;
};

const peerPort = (
  device: NetworkDevice,
  port: NetworkPort,
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): NetworkPort | undefined => {
  for (const cable of cables) {
    const far =
      cable.sourceDeviceId === device.id && cable.sourcePortId === port.id
        ? { deviceId: cable.targetDeviceId, portId: cable.targetPortId }
        : cable.targetDeviceId === device.id && cable.targetPortId === port.id
          ? { deviceId: cable.sourceDeviceId, portId: cable.sourcePortId }
          : undefined;
    if (!far) continue;
    return devices.find((item) => item.id === far.deviceId)?.ports.find((item) => item.id === far.portId);
  }
  return undefined;
};

/** A VLAN interface can take part only while the switch still has a live port in that VLAN. */
const vlanHasLivePort = (
  device: NetworkDevice,
  vlanId: number,
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): boolean =>
  device.ports.some(
    (port) => carriesVlan(device, port, vlanId) && portLineUp(port, peerPort(device, port, devices, cables)),
  );

const vlanifUp = (
  device: NetworkDevice,
  vlanif: VlanInterface,
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): boolean => {
  if (vlanif.enabled === false) return false;
  if (vlanif.vlanId !== 1 && !device.vlans.includes(vlanif.vlanId)) return false;
  if (typeof vlanif.ipAddress !== 'string' || typeof vlanif.subnetMask !== 'number') return false;
  return vlanHasLivePort(device, vlanif.vlanId, devices, cables);
};

/** Up VLAN interfaces that share one VRRP group and virtual address. */
export function vrrpSeats(
  devices: readonly NetworkDevice[],
  vlanId: number,
  groupId: string,
  virtualIp: string,
  cables: readonly NetworkCable[],
): VrrpSeat[] {
  const seats: VrrpSeat[] = [];
  for (const device of devices) {
    for (const vlanif of device.vlanifs ?? []) {
      if (vlanif.vlanId !== vlanId || !vlanifUp(device, vlanif, devices, cables)) continue;
      const group = (vlanif.vrrp ?? []).find((item) => item.id === groupId && item.virtualIp === virtualIp);
      if (!group || !vlanif.ipAddress) continue;
      seats.push({
        device,
        vlanif,
        priority: group.priority,
        address: vlanif.ipAddress,
      });
    }
  }
  return seats;
}

/** Highest priority wins; equal priority goes to the higher VLAN interface address. */
export function vrrpMaster(seats: readonly VrrpSeat[]): VrrpSeat | undefined {
  return [...seats].sort((a, b) => {
    if (a.priority !== b.priority) return b.priority - a.priority;
    return (parseIpv4(b.address) ?? 0) - (parseIpv4(a.address) ?? 0);
  })[0];
}

export function isVrrpGroupMaster(
  device: NetworkDevice,
  vlanif: VlanInterface,
  groupId: string,
  virtualIp: string,
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
  canReach?: (from: NetworkDevice, to: NetworkDevice, vlanId: number) => boolean,
): boolean {
  const seats = vrrpSeats(devices, vlanif.vlanId, groupId, virtualIp, cables).filter(
    (seat) =>
      seat.device.id === device.id ||
      canReach === undefined ||
      canReach(device, seat.device, vlanif.vlanId),
  );
  const master = vrrpMaster(seats);
  return master?.device.id === device.id && master.vlanif.id === vlanif.id;
}

