/**
 * Show the DHCP pools and the leases they handed out.
 *   display ip pool | show ip dhcp pool
 *   display ip pool interface | show ip dhcp binding
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { cidrToMask } from './dhcpMath.js';

const POOLS = ['display ip pool', 'show ip dhcp pool'];
const BINDINGS = ['display ip pool interface', 'show ip dhcp binding'];

const pad = (text: string, width: number): string => text.padEnd(width, ' ');

export class DisplayDhcpCommand extends Command {
  readonly name = 'display ip pool';
  readonly description = 'Show DHCP pools and leases';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return POOLS.includes(cmd) || BINDINGS.includes(cmd);
  }

  validate(): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device } = context;
    const cmd = context.normalizedCommand.toLowerCase();
    const pools = device.dhcpPools ?? [];

    if (!device.dhcpEnabled && pools.length === 0) {
      return this.createOutput(['DHCP service is not enabled on this device.'], device);
    }

    if (BINDINGS.includes(cmd)) {
      const rows = pools.flatMap((pool) => [
        ...(pool.staticBindings ?? []).map((b: { ip: string; mac: string }) => ({ ip: b.ip, mac: b.mac, type: 'Static', pool: pool.name })),
        ...(pool.leases ?? []).map((l: { ip: string; mac?: string }) => ({ ip: l.ip, mac: l.mac ?? '-', type: 'Dynamic', pool: pool.name })),
      ]);
      if (rows.length === 0) return this.createOutput(['No address bindings.'], device);
      const header = `${pad('IP address', 16)}${pad('MAC address', 20)}${pad('Type', 10)}Pool`;
      const lines = rows.map((r) => `${pad(r.ip, 16)}${pad(r.mac, 20)}${pad(r.type, 10)}${r.pool}`);
      return this.createOutput([header, ...lines, `Total bindings: ${rows.length}`], device);
    }

    if (pools.length === 0) return this.createOutput(['No DHCP pools configured.'], device);
    const header = `${pad('Pool', 14)}${pad('Network', 18)}${pad('Gateway', 16)}${pad('Leased', 8)}Excluded`;
    const lines = pools.map((pool) => {
      const network = pool.network && pool.mask ? `${pool.network}/${pool.mask} (${cidrToMask(pool.mask)})` : 'not set';
      const excluded = (pool.excluded ?? []).join(', ') || '-';
      return `${pad(pool.name, 14)}${pad(network, 18)}${pad(pool.gateway || '-', 16)}${pad(String((pool.usedIps ?? []).length), 8)}${excluded}`;
    });
    return this.createOutput([header, ...lines], device);
  }
}
