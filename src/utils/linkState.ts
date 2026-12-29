import type { NetworkCable, NetworkDevice, NetworkPort } from '../types/NetworkTypes';

/**
 * Whether a physical port carries traffic: cabled (status up), not shut down,
 * and the port at the other end of the cable not shut down either.
 */
export function portLineUp(port: NetworkPort, peer?: NetworkPort): boolean {
  return port.status === 'up' && port.config.enabled !== false && peer?.config.enabled !== false;
}

/**
 * The device as the screens and the interface lists show it: a port cabled to a
 * shut down port reads as down. The saved device is not changed, and a device
 * with no such port is returned as it is.
 */
export function withLineState(
  device: NetworkDevice,
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): NetworkDevice {
  const farPort = (portId: string): NetworkPort | undefined => {
    for (const cable of cables) {
      const near = cable.sourceDeviceId === device.id && cable.sourcePortId === portId;
      const far = cable.targetDeviceId === device.id && cable.targetPortId === portId;
      if (!near && !far) continue;
      const otherDevice = near ? cable.targetDeviceId : cable.sourceDeviceId;
      const otherPort = near ? cable.targetPortId : cable.sourcePortId;
      return devices.find((d) => d.id === otherDevice)?.ports.find((p) => p.id === otherPort);
    }
    return undefined;
  };
  let changed = false;
  const ports = device.ports.map((port): NetworkPort => {
    if (port.status !== 'up' || portLineUp(port, farPort(port.id))) return port;
    changed = true;
    return { ...port, status: 'down' };
  });
  return changed ? { ...device, ports } : device;
}

/** Native VLAN of a trunk or hybrid port. Missing means VLAN 1. A hybrid port saved before the separate field still uses its VLAN as the PVID. */
export function nativeVlanOf(port: NetworkPort): number {
  if (port.config.nativeVlan !== undefined) return port.config.nativeVlan;
  if (port.config.mode === 'hybrid') return port.config.vlan ?? 1;
  return 1;
}

/** VLAN the inspector shows for a port: the access VLAN, or the native VLAN of a trunk or hybrid port. */
export function portPvidField(port: NetworkPort): number {
  if (port.config.mode === 'trunk' || port.config.mode === 'hybrid') return nativeVlanOf(port);
  return port.config.vlan ?? 1;
}

/** Fields the inspector writes for the PVID / VLAN box. */
export function inspectorVlanPatch(
  mode: NetworkPort['config']['mode'],
  value: number | undefined,
): { vlan?: number; nativeVlan?: number } {
  if (mode === 'trunk' || mode === 'hybrid') return { nativeVlan: value ?? 1 };
  return { vlan: value };
}

/** VLAN of untagged frames on this port: the access VLAN, or the native VLAN of a trunk. */
export function untaggedVlanOf(port: NetworkPort): number {
  if (port.config.mode === 'access' || port.config.mode === 'routed') return port.config.vlan ?? 1;
  return nativeVlanOf(port);
}

/** Whether frames of this VLAN pass through the port. */
export function carriesVlan(
  device: NetworkDevice,
  port: NetworkPort,
  vlan: number,
  isUp: (p: NetworkPort) => boolean,
  // Sets of the VLANs of the device and of the trunk, for a caller that asks about many.
  known?: { vlans: ReadonlySet<number>; allowed: ReadonlySet<number> },
): boolean {
  if (!isUp(port)) return false;
  if (vlan !== 1 && !(known ? known.vlans.has(vlan) : device.vlans.includes(vlan))) return false;
  const native = untaggedVlanOf(port);
  if (port.config.mode === 'access') return native === vlan;
  if (port.config.mode === 'trunk' || port.config.mode === 'hybrid') {
    return native === vlan || (known ? known.allowed.has(vlan) : (port.config.allowedVlans ?? []).includes(vlan));
  }
  return false;
}

/** A VLAN interface is up while at least one port of its VLAN is up. */
export function vlanInterfaceUp(device: NetworkDevice, vlan: number, isUp: (p: NetworkPort) => boolean): boolean {
  return device.ports.some((port) => carriesVlan(device, port, vlan, isUp));
}

/** VLAN a frame has after it crosses from one switch port to the other. Untagged frames enter the native VLAN of the receiving trunk. */
export function vlanAfterHop(send: NetworkPort, recv: NetworkPort, vlan: number): number {
  const trunk = (port: NetworkPort): boolean => port.config.mode === 'trunk' || port.config.mode === 'hybrid';
  if (trunk(send) && trunk(recv) && vlan === nativeVlanOf(send)) return nativeVlanOf(recv);
  return vlan;
}
