/**
 * DHCP relay settings on a VLAN interface, a routed port, or a subinterface.
 */

import type { NetworkDevice, Subinterface, VlanInterface } from '../../../../../types/NetworkTypes.js';
import { findSubinterface } from '../../subinterfaces.js';

export type DhcpSelectMode = 'relay' | 'global' | 'interface';

export type RelayTarget =
  | { kind: 'vlanif'; vlanif: VlanInterface }
  | { kind: 'port'; portId: string }
  | { kind: 'subif'; subif: Subinterface };

export const currentRelayIface = (device: NetworkDevice): RelayTarget | undefined => {
  const ifaceId = device.cliState.currentInterfaceId;
  if (!ifaceId) return undefined;
  if (ifaceId.startsWith('vlanif')) {
    const vlanif = (device.vlanifs ?? []).find((item) => item.id === ifaceId);
    return vlanif ? { kind: 'vlanif', vlanif } : undefined;
  }
  const subif = findSubinterface(device, ifaceId);
  if (subif) return { kind: 'subif', subif };
  if (ifaceId.startsWith('eth-trunk')) return undefined;
  const port = device.ports.find((item) => item.id === ifaceId);
  return port ? { kind: 'port', portId: port.id } : undefined;
};

export const dhcpSelectOf = (device: NetworkDevice, target: RelayTarget): DhcpSelectMode | undefined => {
  if (target.kind === 'vlanif') return target.vlanif.dhcpSelect;
  if (target.kind === 'subif') return target.subif.dhcpSelect;
  return device.ports.find((port) => port.id === target.portId)?.config.dhcpSelect;
};

export const setDhcpSelect = (device: NetworkDevice, target: RelayTarget, mode: DhcpSelectMode | undefined): void => {
  if (target.kind === 'vlanif') {
    target.vlanif.dhcpSelect = mode;
    return;
  }
  if (target.kind === 'subif') {
    target.subif.dhcpSelect = mode;
    return;
  }
  const port = device.ports.find((item) => item.id === target.portId);
  if (port) port.config.dhcpSelect = mode;
};

const pushUnique = (list: string[] | undefined, address: string): string[] => {
  const servers = list ?? [];
  return servers.includes(address) ? servers : [...servers, address];
};

export const addRelayServer = (device: NetworkDevice, target: RelayTarget, address: string): void => {
  if (target.kind === 'vlanif') {
    target.vlanif.relayServers = pushUnique(target.vlanif.relayServers, address);
    return;
  }
  if (target.kind === 'subif') {
    target.subif.relayServers = pushUnique(target.subif.relayServers, address);
    return;
  }
  const port = device.ports.find((item) => item.id === target.portId);
  if (!port) return;
  port.config.relayServers = pushUnique(port.config.relayServers, address);
};

export const clearRelayServers = (device: NetworkDevice, target: RelayTarget, address?: string): void => {
  const next = (list: string[] | undefined): string[] =>
    address === undefined ? [] : (list ?? []).filter((item) => item !== address);
  if (target.kind === 'vlanif') {
    target.vlanif.relayServers = next(target.vlanif.relayServers);
    return;
  }
  if (target.kind === 'subif') {
    target.subif.relayServers = next(target.subif.relayServers);
    return;
  }
  const port = device.ports.find((item) => item.id === target.portId);
  if (port) port.config.relayServers = next(port.config.relayServers);
};

export const addHelperAddress = (device: NetworkDevice, target: RelayTarget, address: string): void => {
  if (target.kind === 'vlanif') {
    target.vlanif.helperAddresses = pushUnique(target.vlanif.helperAddresses, address);
    return;
  }
  if (target.kind === 'subif') {
    target.subif.helperAddresses = pushUnique(target.subif.helperAddresses, address);
    return;
  }
  const port = device.ports.find((item) => item.id === target.portId);
  if (!port) return;
  port.config.helperAddresses = pushUnique(port.config.helperAddresses, address);
};

export const clearHelperAddresses = (device: NetworkDevice, target: RelayTarget, address?: string): void => {
  const next = (list: string[] | undefined): string[] =>
    address === undefined ? [] : (list ?? []).filter((item) => item !== address);
  if (target.kind === 'vlanif') {
    target.vlanif.helperAddresses = next(target.vlanif.helperAddresses);
    return;
  }
  if (target.kind === 'subif') {
    target.subif.helperAddresses = next(target.subif.helperAddresses);
    return;
  }
  const port = device.ports.find((item) => item.id === target.portId);
  if (port) port.config.helperAddresses = next(port.config.helperAddresses);
};

const serversFrom = (
  device: NetworkDevice,
  helperAddresses: string[] | undefined,
  dhcpSelect: DhcpSelectMode | undefined,
  relayServers: string[] | undefined,
): string[] => {
  if ((helperAddresses ?? []).length > 0) return [...(helperAddresses ?? [])];
  if (device.dhcpEnabled && dhcpSelect === 'relay') return [...(relayServers ?? [])];
  return [];
};

/** Servers this gateway forwards DHCP requests to, or an empty list when relay is off. */
export const relayServersOf = (
  device: NetworkDevice,
  vlanif?: VlanInterface,
  portId?: string,
  subif?: Subinterface,
): string[] => {
  if (vlanif) return serversFrom(device, vlanif.helperAddresses, vlanif.dhcpSelect, vlanif.relayServers);
  if (subif) return serversFrom(device, subif.helperAddresses, subif.dhcpSelect, subif.relayServers);
  const port = device.ports.find((item) => item.id === portId);
  if (!port) return [];
  return serversFrom(device, port.config.helperAddresses, port.config.dhcpSelect, port.config.relayServers);
};
