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
 * and discarding. With spanning tree off, the port has no role.
 */
export function stpPortView(view: NetworkView, device: NetworkDevice, port: NetworkPort): StpPortView {
  if (device.stpEnabled !== true) return { role: '-', state: '-' };
  if (!view.linkUp(port)) return { role: '-', state: 'down' };
  const elected = view.stpPort(device, port);
  if (elected?.blocked) return { role: elected.role === 'backup' ? 'backup' : 'alternate', state: 'discarding' };
  if (elected) return { role: elected.role, state: 'forwarding' };
  return { role: 'designated', state: 'forwarding' };
}

export function huaweiPortName(name: string): string {
  if (name.startsWith('XGE')) return `XGigabitEthernet${name.slice(3)}`;
  if (name.startsWith('GE')) return `GigabitEthernet${name.slice(2)}`;
  return name;
}

export function ciscoPortName(name: string): string {
  const gigabit = /^GE(\d+)\/\d+\/(\d+)$/.exec(name);
  if (gigabit) return `Gi${gigabit[1]}/${gigabit[2]}`;
  const ten = /^XGE(\d+)\/\d+\/(\d+)$/.exec(name);
  if (ten) return `Te${ten[1]}/${ten[2]}`;
  return name;
}

export function huaweiRole(role: string): string {
  if (role === 'root') return 'ROOT';
  if (role === 'designated') return 'DESI';
  if (role === 'alternate') return 'ALTE';
  if (role === 'backup') return 'BACK';
  return role;
}

export function huaweiState(state: string): string {
  if (state === 'forwarding') return 'FORWARDING';
  if (state === 'learning') return 'LEARNING';
  if (state === 'discarding' || state === 'blocking') return 'DISCARDING';
  return state;
}

export function ciscoRole(role: string): string {
  if (role === 'root') return 'Root';
  if (role === 'designated') return 'Desg';
  if (role === 'alternate') return 'Altn';
  if (role === 'backup') return 'Back';
  return role;
}

export function ciscoState(state: string): string {
  if (state === 'forwarding') return 'FWD';
  if (state === 'learning') return 'LRN';
  if (state === 'discarding' || state === 'blocking') return 'BLK';
  return state;
}

export function ciscoMac(mac: string | undefined): string {
  const hex = (mac ?? '').replace(/[^0-9a-fA-F]/g, '').toLowerCase().padEnd(12, '0').slice(0, 12);
  return `${hex.slice(0, 4)}.${hex.slice(4, 8)}.${hex.slice(8, 12)}`;
}

export function ciscoPortCost(port: NetworkPort): number {
  const speed = port.speed ?? 1000;
  if (speed >= 10000) return 2;
  if (speed >= 1000) return 4;
  if (speed >= 100) return 19;
  return 100;
}

export function portNumber(device: NetworkDevice, port: NetworkPort): number {
  const index = device.ports.findIndex((item) => item.id === port.id);
  return index >= 0 ? index + 1 : 0;
}

export function stpTableLine(portName: string, seen: StpPortView, nameWidth = 21): string {
  // Narrow enough for one row in the console: GigabitEthernet0/0/24 has 21 letters.
  return `${portName.padEnd(nameWidth)} ${seen.role.padEnd(4)} ${seen.state.padEnd(10)}`;
}

export function huaweiBriefLine(port: NetworkPort, seen: StpPortView): string {
  const protection = port.config.bpduGuard || port.bpduGuarded ? 'BPDU' : port.config.loopGuard || port.loopGuarded ? 'LOOP' : 'NONE';
  return `    0    ${huaweiPortName(port.name).padEnd(28)} ${huaweiRole(seen.role).padEnd(5)} ${huaweiState(seen.state).padEnd(12)} ${protection}`;
}

export function ciscoTableLine(device: NetworkDevice, port: NetworkPort, seen: StpPortView): string {
  const type = port.config.portFast ? 'P2p Edge' : 'P2p';
  return `${ciscoPortName(port.name).padEnd(20)} ${ciscoRole(seen.role).padEnd(4)} ${ciscoState(seen.state).padEnd(3)} ${String(ciscoPortCost(port)).padEnd(9)} ${`128.${portNumber(device, port)}`.padEnd(8)} ${type}`;
}
