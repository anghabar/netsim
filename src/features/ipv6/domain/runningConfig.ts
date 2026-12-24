/**
 * IPv6 lines of `show running-config`. The core formatter calls these two
 * helpers, one per interface and one for the device.
 */

import type { NetworkDevice, NetworkPort } from '../../../types/NetworkTypes';
import { ipv6Of, ipv6PortOf } from './model';

/** Lines inside an interface block (after the port's own lines). */
export function ipv6InterfaceLines(port: NetworkPort): string[] {
  return (ipv6PortOf(port).ipv6Addresses ?? []).map((entry) =>
    entry === 'enable' ? ' ipv6 enable' : ` ipv6 address ${entry}`,
  );
}

/** Device-level lines: forwarding switch and static routes. */
export function ipv6GlobalLines(device: NetworkDevice): string[] {
  const lines: string[] = [];
  if (ipv6Of(device).ipv6UnicastRouting) lines.push('ipv6 unicast-routing');
  for (const route of ipv6Of(device).ipv6Routes ?? []) lines.push(`ipv6 route ${route}`);
  return lines;
}
