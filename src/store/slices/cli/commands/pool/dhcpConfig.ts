/**
 * DHCP lines of the running configuration, in the vendor syntax of the device.
 */

import type { DhcpPool, NetworkDevice } from '../../../../../types/NetworkTypes.js';
import { cidrToMask, parseRange } from './dhcpMath.js';

const ciscoStyle = (device: NetworkDevice): boolean => device.vendor === 'Cisco';

const excludedLines = (pools: DhcpPool[], cisco: boolean): string[] => {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const pool of pools) {
    for (const spec of pool.excluded ?? []) {
      const range = parseRange(spec.split(/[\s-]+/));
      if (!range) continue;
      const text = spec.trim().split(/[\s-]+/).join(' ');
      if (seen.has(text)) continue;
      seen.add(text);
      lines.push(cisco ? `ip dhcp excluded-address ${text}` : ` excluded-ip-address ${text}`);
    }
  }
  return lines;
};

/** Lines to append to a device's running configuration. Empty when DHCP is not used. */
export const dhcpConfigLines = (device: NetworkDevice): string[] => {
  const pools = device.dhcpPools ?? [];
  if (!device.dhcpEnabled && pools.length === 0) return [];
  const cisco = ciscoStyle(device);
  const lines: string[] = [];
  if (cisco) {
    lines.push(...excludedLines(pools, true));
  }
  for (const pool of pools) {
    lines.push(cisco ? `ip dhcp pool ${pool.name}` : `ip pool ${pool.name}`);
    if (pool.network && pool.mask) {
      lines.push(cisco ? ` network ${pool.network} ${cidrToMask(pool.mask)}` : ` network ${pool.network} mask ${cidrToMask(pool.mask)}`);
    }
    if (pool.gateway) lines.push(cisco ? ` default-router ${pool.gateway}` : ` gateway-list ${pool.gateway}`);
    if (pool.dns) lines.push(cisco ? ` dns-server ${pool.dns}` : ` dns-list ${pool.dns}`);
    if (!cisco) lines.push(...excludedLines([pool], false));
    if (pool.leaseSeconds && pool.leaseSeconds !== 86400) {
      const days = Math.round(pool.leaseSeconds / 86400);
      lines.push(cisco ? ` lease ${days}` : ` lease day ${days}`);
    }
  }
  if (device.dhcpEnabled) lines.unshift(cisco ? 'service dhcp' : 'dhcp enable');
  return lines;
};
