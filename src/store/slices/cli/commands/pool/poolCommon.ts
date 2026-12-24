/**
 * Helpers shared by the DHCP pool commands.
 */

import type { NetworkDevice, DhcpPool } from '../../../../../types/NetworkTypes.js';
import type { CommandContext } from '../base/Command.js';

export const isPoolView = (context: CommandContext): boolean =>
  context.device.cliState.view === 'pool-view';

export const isSystemView = (context: CommandContext): boolean =>
  context.device.cliState.view === 'system-view';

/** The pool selected with `ip pool <name>` or `ip dhcp pool <name>`, or undefined. */
export const selectedPool = (device: NetworkDevice): DhcpPool | undefined => {
  const name = device.cliState.currentPoolName;
  return name ? device.dhcpPools?.find((pool) => pool.name === name) : undefined;
};

/** Replaces one pool by name with an updated copy and returns the device. */
export const withPool = (device: NetworkDevice, name: string, change: (pool: DhcpPool) => DhcpPool): NetworkDevice => ({
  ...device,
  dhcpPools: (device.dhcpPools ?? []).map((pool) => (pool.name === name ? change(pool) : pool)),
});
