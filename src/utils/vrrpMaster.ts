import type { NetworkDevice, VlanInterface } from '../types/NetworkTypes';
import { parseIpv4 } from './ipv4';

export interface VrrpSeat {
  device: NetworkDevice;
  vlanif: VlanInterface;
  priority: number;
  address: string;
}

const vlanifUp = (device: NetworkDevice, vlanif: VlanInterface): boolean => {
  if (vlanif.enabled === false) return false;
  if (vlanif.vlanId !== 1 && !device.vlans.includes(vlanif.vlanId)) return false;
  return typeof vlanif.ipAddress === 'string' && typeof vlanif.subnetMask === 'number';
};

/** Up VLAN interfaces that share one VRRP group and virtual address. */
export function vrrpSeats(
  devices: readonly NetworkDevice[],
  vlanId: number,
  groupId: string,
  virtualIp: string,
): VrrpSeat[] {
  const seats: VrrpSeat[] = [];
  for (const device of devices) {
    for (const vlanif of device.vlanifs ?? []) {
      if (vlanif.vlanId !== vlanId || !vlanifUp(device, vlanif)) continue;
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

export function isVrrpMaster(device: NetworkDevice, vlanif: VlanInterface, devices: readonly NetworkDevice[]): boolean {
  for (const group of vlanif.vrrp ?? []) {
    if (!group.virtualIp) continue;
    const master = vrrpMaster(vrrpSeats(devices, vlanif.vlanId, group.id, group.virtualIp));
    if (master?.device.id === device.id && master.vlanif.id === vlanif.id) return true;
  }
  return false;
}
