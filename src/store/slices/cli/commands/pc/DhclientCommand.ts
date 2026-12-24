/**
 * DHCP client on a PC: `dhclient` or `ip dhcp`.
 *
 * The request reaches DHCP servers on the PC's broadcast domain: the search goes through
 * switches only and stops at the first router or host. A server answers with the first pool that
 * sits on the network of one of its own interfaces and still has a free address. Leases are
 * stored on the pool, so two clients never get the same address.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import type { DhcpPool, NetworkCable, NetworkDevice } from '../../../../../types/NetworkTypes.js';
import { cidrToMask, inPoolNetwork, nextFreeAddress } from '../pool/dhcpMath.js';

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

const chooseOffer = (client: NetworkDevice, segment: SegmentServer[]): { offer?: Offer; exhausted: boolean } => {
  let exhausted = false;
  for (const { server, portId } of segment) {
    if (!server.dhcpEnabled) continue;
    const pools = server.dhcpPools ?? [];
    const facingIp = server.ports.find((p) => p.id === portId)?.config.ipAddress;
    const serverAddresses = server.ports.map((p) => p.config.ipAddress).filter((ip): ip is string => !!ip);
    for (let poolIndex = 0; poolIndex < pools.length; poolIndex += 1) {
      const pool = pools[poolIndex];
      if (!pool.network || !pool.mask) continue;
      // The pool must sit on the network of the server port that faces this client
      if (!facingIp || !inPoolNetwork(pool, facingIp)) continue;

      const binding = (pool.staticBindings ?? []).find((b: { mac?: string }) =>
        !!client.macAddress && b.mac?.toLowerCase() === client.macAddress.toLowerCase());
      if (binding) return { offer: { server, poolIndex, address: binding.ip }, exhausted };

      const existing = (pool.leases ?? []).find((l: { clientId?: string }) => l.clientId === client.id);
      if (existing) return { offer: { server, poolIndex, address: existing.ip }, exhausted };

      const address = nextFreeAddress(pool, serverAddresses);
      if (address) return { offer: { server, poolIndex, address }, exhausted };
      exhausted = true;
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
    const { offer, exhausted } = chooseOffer(device, segment);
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
