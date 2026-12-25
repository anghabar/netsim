/**
 * DHCP relay settings on a VLAN interface or a routed port.
 */

import type { NetworkDevice, VlanInterface } from '../../../../../types/NetworkTypes.js';

export type DhcpSelectMode = 'relay' | 'global' | 'interface';

export type RelayTarget =
  | { kind: 'vlanif'; vlanif: VlanInterface }
  | { kind: 'port'; portId: string };

export const currentRelayIface = (device: NetworkDevice): RelayTarget | undefined => {
  const ifaceId = device.cliState.currentInterfaceId;
  if (!ifaceId) return undefined;
  if (ifaceId.startsWith('vlanif')) {
    const vlanif = (device.vlanifs ?? []).find((item) => item.id === ifaceId);
    return vlanif ? { kind: 'vlanif', vlanif } : undefined;
  }
  if (ifaceId.startsWith('eth-trunk')) return undefined;
  const port = device.ports.find((item) => item.id === ifaceId);
  return port ? { kind: 'port', portId: port.id } : undefined;
};

export const dhcpSelectOf = (device: NetworkDevice, target: RelayTarget): DhcpSelectMode | undefined => {
  if (target.kind === 'vlanif') return target.vlanif.dhcpSelect;
  return device.ports.find((port) => port.id === target.portId)?.config.dhcpSelect;
};

export const setDhcpSelect = (device: NetworkDevice, target: RelayTarget, mode: DhcpSelectMode): void => {
  if (target.kind === 'vlanif') {
    target.vlanif.dhcpSelect = mode;
    return;
  }
  const port = device.ports.find((item) => item.id === target.portId);
  if (port) port.config.dhcpSelect = mode;
};

export const addRelayServer = (device: NetworkDevice, target: RelayTarget, address: string): void => {
  if (target.kind === 'vlanif') {
    const servers = target.vlanif.relayServers ?? [];
    if (!servers.includes(address)) target.vlanif.relayServers = [...servers, address];
    return;
  }
  const port = device.ports.find((item) => item.id === target.portId);
  if (!port) return;
  const servers = port.config.relayServers ?? [];
  if (!servers.includes(address)) port.config.relayServers = [...servers, address];
};

export const addHelperAddress = (device: NetworkDevice, target: RelayTarget, address: string): void => {
  if (target.kind === 'vlanif') {
    const helpers = target.vlanif.helperAddresses ?? [];
    if (!helpers.includes(address)) target.vlanif.helperAddresses = [...helpers, address];
    return;
  }
  const port = device.ports.find((item) => item.id === target.portId);
  if (!port) return;
  const helpers = port.config.helperAddresses ?? [];
  if (!helpers.includes(address)) port.config.helperAddresses = [...helpers, address];
};

/** Servers this gateway forwards DHCP requests to, or an empty list when relay is off. */
export const relayServersOf = (
  device: NetworkDevice,
  vlanif?: VlanInterface,
  portId?: string,
): string[] => {
  if (vlanif) {
    if ((vlanif.helperAddresses ?? []).length > 0) return [...(vlanif.helperAddresses ?? [])];
    if (device.dhcpEnabled && vlanif.dhcpSelect === 'relay') return [...(vlanif.relayServers ?? [])];
    return [];
  }
  const port = device.ports.find((item) => item.id === portId);
  if (!port) return [];
  if ((port.config.helperAddresses ?? []).length > 0) return [...(port.config.helperAddresses ?? [])];
  if (device.dhcpEnabled && port.config.dhcpSelect === 'relay') return [...(port.config.relayServers ?? [])];
  return [];
};
