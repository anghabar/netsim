/**
 * DHCP client on a PC: `dhclient` or `ip dhcp`.
 *
 * The request first looks for a DHCP server on the PC's switched network.
 * If none answers, the gateway of the PC's VLAN may relay the request to a
 * server in another network, but only when that relay is configured and the
 * server can send the reply back to the gateway.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import type { DhcpPool, NetworkCable, NetworkDevice, NetworkPort, Subinterface, VlanInterface } from '../../../../../types/NetworkTypes.js';
import { buildNetworkView } from '../../../../../features/guided-labs/domain/network.js';
import { carriesVlan, untaggedVlanOf, vlanAfterHop } from '../../../../../utils/linkState.js';
import { cidrToMask, inPoolNetwork, nextFreeAddress } from '../pool/dhcpMath.js';
import { relayServersOf } from '../interface/dhcpRelay.js';

interface Offer {
  server: NetworkDevice;
  poolIndex: number;
  address: string;
}

/** A DHCP server reached from the PC, with the server port that faces the PC. */
export interface SegmentServer {
  server: NetworkDevice;
  portId: string;
}

/** DHCP servers reachable from the PC without crossing a router or another host. */
export const dhcpSegmentServers = (
  start: NetworkDevice,
  devices: NetworkDevice[],
  cables: NetworkCable[]
): SegmentServer[] => {
  const byId = new Map(devices.map((d) => [d.id, d]));
  const seen = new Set<string>([start.id]);
  const queue = [start.id];
  const found: SegmentServer[] = [];
  while (queue.length > 0) {
    const currentId = queue.shift() as string;
    for (const cable of cables) {
      let nextId: string | null = null;
      let nextPortId = '';
      if (cable.sourceDeviceId === currentId) {
        nextId = cable.targetDeviceId;
        nextPortId = cable.targetPortId;
      } else if (cable.targetDeviceId === currentId) {
        nextId = cable.sourceDeviceId;
        nextPortId = cable.sourcePortId;
      }
      if (!nextId || seen.has(nextId)) continue;
      seen.add(nextId);
      const next = byId.get(nextId);
      if (!next) continue;
      if (next.type === 'Switch') queue.push(nextId);
      else found.push({ server: next, portId: nextPortId });
    }
  }
  return found;
};

const addressesOf = (device: NetworkDevice): string[] => [
  ...device.ports.map((port) => port.config.ipAddress).filter((ip): ip is string => !!ip),
  ...(device.vlanifs ?? []).map((vlanif) => vlanif.ipAddress).filter((ip): ip is string => !!ip),
  ...(device.subinterfaces ?? []).map((sub) => sub.ipAddress).filter((ip): ip is string => !!ip),
];

const deviceWithAddress = (devices: NetworkDevice[], address: string): NetworkDevice | undefined =>
  devices.find((device) => addressesOf(device).includes(address));

const leaseFromPool = (
  client: NetworkDevice,
  server: NetworkDevice,
  poolIndex: number,
  reserved: string[],
): { offer?: Offer; exhausted: boolean } => {
  const pool = server.dhcpPools?.[poolIndex];
  if (!pool?.network || !pool.mask) return { exhausted: false };
  const binding = (pool.staticBindings ?? []).find((b: { mac?: string }) =>
    !!client.macAddress && b.mac?.toLowerCase() === client.macAddress.toLowerCase());
  if (binding) return { offer: { server, poolIndex, address: binding.ip }, exhausted: false };
  const existing = (pool.leases ?? []).find((l: { clientId?: string }) => l.clientId === client.id);
  if (existing) return { offer: { server, poolIndex, address: existing.ip }, exhausted: false };
  const address = nextFreeAddress(pool, reserved);
  if (address) return { offer: { server, poolIndex, address }, exhausted: false };
  return { exhausted: true };
};

const virtualAddressesOf = (device: NetworkDevice): string[] =>
  (device.vlanifs ?? []).flatMap((vlanif) =>
    (vlanif.vrrp ?? []).map((group) => group.virtualIp).filter((ip): ip is string => !!ip),
  );

const configuredAddresses = (devices: NetworkDevice[]): string[] =>
  devices.flatMap((device) => [...addressesOf(device), ...virtualAddressesOf(device)]);

const chooseOffer = (
  client: NetworkDevice,
  segment: SegmentServer[],
  devices: NetworkDevice[],
): { offer?: Offer; exhausted: boolean } => {
  let exhausted = false;
  const reserved = configuredAddresses(devices);
  for (const { server, portId } of segment) {
    if (!server.dhcpEnabled) continue;
    const pools = server.dhcpPools ?? [];
    const facingIp = server.ports.find((p) => p.id === portId)?.config.ipAddress;
    for (let poolIndex = 0; poolIndex < pools.length; poolIndex += 1) {
      const pool = pools[poolIndex];
      if (!pool.network || !pool.mask) continue;
      if (!facingIp || !inPoolNetwork(pool, facingIp)) continue;
      const chosen = leaseFromPool(client, server, poolIndex, reserved);
      if (chosen.offer) return chosen;
      if (chosen.exhausted) exhausted = true;
    }
  }
  return { exhausted };
};

const peerOfClient = (
  client: NetworkDevice,
  devices: NetworkDevice[],
  cables: NetworkCable[],
): { device: NetworkDevice; portId: string } | undefined => {
  const cable = cables.find((item) => item.sourceDeviceId === client.id || item.targetDeviceId === client.id);
  if (!cable) return undefined;
  const peerId = cable.sourceDeviceId === client.id ? cable.targetDeviceId : cable.sourceDeviceId;
  const portId = cable.sourceDeviceId === client.id ? cable.targetPortId : cable.sourcePortId;
  const device = devices.find((item) => item.id === peerId);
  return device ? { device, portId } : undefined;
};

interface RelayHop {
  gateway: NetworkDevice;
  giaddr: string;
  servers: string[];
}

const portUp = (port: NetworkPort): boolean => port.status === 'up' && port.config.enabled !== false;

const sendsUntagged = (port: NetworkPort, vlan: number): boolean => {
  if (port.config.mode === 'access' || port.config.mode === 'trunk' || port.config.mode === 'hybrid') {
    return untaggedVlanOf(port) === vlan;
  }
  return false;
};

const hopFromVlanif = (device: NetworkDevice, vlan: number): RelayHop | undefined => {
  const vlanif = (device.vlanifs ?? []).find((item: VlanInterface) => item.vlanId === vlan);
  if (!vlanif?.ipAddress || vlanif.enabled === false) return undefined;
  const servers = relayServersOf(device, vlanif);
  if (servers.length === 0) return undefined;
  return { gateway: device, giaddr: vlanif.ipAddress, servers };
};

const hopFromRouterPort = (device: NetworkDevice, port: NetworkPort, vlan: number, tagged: boolean): RelayHop | undefined => {
  if (!tagged && port.config.ipAddress) {
    const servers = relayServersOf(device, undefined, port.id);
    if (servers.length > 0) return { gateway: device, giaddr: port.config.ipAddress, servers };
  }
  if (!tagged) return undefined;
  const subif = (device.subinterfaces ?? []).find(
    (item: Subinterface) => item.parentPortId === port.id && item.vlanId === vlan && item.enabled !== false,
  );
  if (!subif?.ipAddress) return undefined;
  const servers = relayServersOf(device, undefined, undefined, subif);
  if (servers.length === 0) return undefined;
  return { gateway: device, giaddr: subif.ipAddress, servers };
};

const relayHopOf = (
  client: NetworkDevice,
  devices: NetworkDevice[],
  cables: NetworkCable[],
): RelayHop | undefined => {
  const peer = peerOfClient(client, devices, cables);
  if (!peer) return undefined;
  const byId = new Map(devices.map((item) => [item.id, item]));
  const peerOf = (device: NetworkDevice, port: NetworkPort): { device: NetworkDevice; port: NetworkPort } | undefined => {
    for (const cable of cables) {
      const near = cable.sourceDeviceId === device.id && cable.sourcePortId === port.id;
      const far = cable.targetDeviceId === device.id && cable.targetPortId === port.id;
      if (!near && !far) continue;
      const otherId = near ? cable.targetDeviceId : cable.sourceDeviceId;
      const otherPortId = near ? cable.targetPortId : cable.sourcePortId;
      const other = byId.get(otherId);
      const otherPort = other?.ports.find((item) => item.id === otherPortId);
      if (other && otherPort) return { device: other, port: otherPort };
    }
    return undefined;
  };

  if (peer.device.type !== 'Switch') {
    const port = peer.device.ports.find((item) => item.id === peer.portId);
    if (!port) return undefined;
    return hopFromRouterPort(peer.device, port, 1, false);
  }

  const startPort = peer.device.ports.find((item) => item.id === peer.portId);
  if (!startPort || !portUp(startPort)) return undefined;
  const startVlan = untaggedVlanOf(startPort);
  const seen = new Set<string>();
  const queue: { sw: NetworkDevice; vlan: number }[] = [{ sw: peer.device, vlan: startVlan }];
  seen.add(peer.device.id);
  while (queue.length > 0) {
    const { sw, vlan } = queue.shift() as { sw: NetworkDevice; vlan: number };
    const local = hopFromVlanif(sw, vlan);
    if (local) return local;
    for (const port of sw.ports) {
      if (!carriesVlan(sw, port, vlan, portUp)) continue;
      const far = peerOf(sw, port);
      if (!far || !portUp(far.port)) continue;
      if (far.device.type === 'Switch') {
        const nextVlan = vlanAfterHop(port, far.port, vlan);
        if (!seen.has(far.device.id) && carriesVlan(far.device, far.port, nextVlan, portUp)) {
          seen.add(far.device.id);
          queue.push({ sw: far.device, vlan: nextVlan });
        }
        continue;
      }
      const hop = hopFromRouterPort(far.device, far.port, vlan, !sendsUntagged(port, vlan));
      if (hop) return hop;
    }
  }
  return undefined;
};

const chooseRelayOffer = (
  client: NetworkDevice,
  devices: NetworkDevice[],
  cables: NetworkCable[],
): { offer?: Offer; exhausted: boolean } => {
  const hop = relayHopOf(client, devices, cables);
  if (!hop) return { exhausted: false };
  const view = buildNetworkView(devices, cables);
  let exhausted = false;
  for (const serverIp of hop.servers) {
    const server = deviceWithAddress(devices, serverIp);
    if (!server?.dhcpEnabled) continue;
    if (!view.ipReachable(hop.gateway, serverIp)) continue;
    if (!view.ipReachable(server, hop.giaddr)) continue;
    const reserved = [...configuredAddresses(devices), hop.giaddr, ...(server.dhcpPools ?? []).map((pool) => pool.gateway).filter(Boolean)];
    const pools = server.dhcpPools ?? [];
    for (let poolIndex = 0; poolIndex < pools.length; poolIndex += 1) {
      const pool = pools[poolIndex];
      if (!pool.network || !pool.mask || !inPoolNetwork(pool, hop.giaddr)) continue;
      const chosen = leaseFromPool(client, server, poolIndex, reserved);
      if (chosen.offer) return chosen;
      if (chosen.exhausted) exhausted = true;
    }
  }
  return { exhausted };
};

export class DhclientCommand extends Command {
  readonly name = 'dhclient';
  readonly description = 'Request an IP address from a DHCP server';
  readonly vendor = null;

  canHandle(context: CommandContext): boolean {
    const isPc = context.device.vendor === 'PC' || context.device.model === 'PC';
    const cmd = context.normalizedCommand.toLowerCase();
    return isPc && (cmd === 'dhclient' || cmd === 'ip dhcp');
  }

  execute(context: CommandContext): CommandResult {
    const { device, devices, cables } = context;
    const nic = device.ports[0];
    if (!nic) return this.createError('No network interface.');
    if (!cables.some((c) => c.sourceDeviceId === device.id || c.targetDeviceId === device.id)) {
      return this.createError('No link.');
    }

    const segment = dhcpSegmentServers(device, devices, cables);
    let { offer, exhausted } = chooseOffer(device, segment, devices);
    if (!offer) {
      const relayed = chooseRelayOffer(device, devices, cables);
      offer = relayed.offer;
      exhausted = exhausted || relayed.exhausted;
    }
    if (!offer) {
      return this.createError(exhausted ? 'DHCP pool exhausted.' : 'No DHCP server.');
    }

    const pool = offer.server.dhcpPools?.[offer.poolIndex] as DhcpPool;
    const cidr = pool.mask;
    const gateway = pool.gateway || '';
    const dnsServers = (pool.dns ?? '').split(/\s+/).filter(Boolean);

    const updatedDevice: NetworkDevice = {
      ...device,
      ports: device.ports.map((p, i) => (i === 0 ? { ...p, config: { ...p.config, ipAddress: offer.address, subnetMask: cidr } } : p)),
      defaultGateway: gateway || undefined,
      dnsServers,
    };

    const leases = (pool.leases ?? []).filter((l: { clientId?: string }) => l.clientId !== device.id);
    const updatedPool: DhcpPool = {
      ...pool,
      usedIps: Array.from(new Set([...(pool.usedIps ?? []), offer.address])),
      leases: [...leases, { ip: offer.address, clientId: device.id, hostname: device.hostname, mac: device.macAddress }],
    };
    const updatedServer: NetworkDevice = {
      ...offer.server,
      dhcpPools: (offer.server.dhcpPools ?? []).map((p, i) => (i === offer.poolIndex ? updatedPool : p)),
    };

    return {
      output: [
        `DHCP ACK: ${offer.address}/${cidr} (${cidrToMask(cidr)}) gw ${gateway || 'none'}`,
        `DNS: ${dnsServers.join(' ') || 'none'}`,
      ],
      device: updatedDevice,
      deviceUpdates: new Map<string, NetworkDevice>([[offer.server.id, updatedServer]]),
    };
  }
}
