/**
 * Pool DNS command: `dns-list <ip> [<ip>]` (Huawei) or `dns-server <ip> [<ip>]` (Cisco).
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { ipToInt } from './dhcpMath.js';
import { selectedPool, withPool } from './poolCommon.js';

export class PoolDnsCommand extends Command {
  readonly name = 'dns-list';
  readonly description = 'DNS servers handed out by the DHCP pool';
  readonly requiredView = ['pool-view'];

  canHandle(context: CommandContext): boolean {
    const first = context.args[0]?.toLowerCase();
    return context.device.cliState.view === 'pool-view' && (first === 'dns-list' || first === 'dns-server');
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const servers = context.args.slice(1);
    if (servers.length === 0) return { valid: false, error: 'Error: dns-list <ip>' };
    const bad = servers.find((ip) => ipToInt(ip) === null);
    if (bad) return { valid: false, error: `Error: Invalid DNS server address '${bad}'` };
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device } = context;
    const pool = selectedPool(device);
    if (!pool) return this.createError('No pool selected.');

    const servers = context.args.slice(1).join(' ');
    const updated = withPool(device, pool.name, (p) => ({ ...p, dns: servers }));
    return this.createOutput([`Info: DNS server set to ${servers}.`], updated);
  }
}
