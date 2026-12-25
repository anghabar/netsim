/**
 * Show IP Route Command - Display routing table (Cisco)
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { formatCiscoIpRoute } from '../../formatters.js';
import { buildNetworkView } from '../../../../../features/guided-labs/domain/network';

export class ShowIpRouteCommand extends Command {
  readonly name = 'show ip route';
  readonly description = 'Display IP routing table';
  readonly purpose = 'ip-routing-table';
  readonly vendor = 'cisco';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'show ip route';
  }

  validate(_context: CommandContext): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, devices, cables } = context;
    const inUse = { ...device, routingTable: buildNetworkView(devices, cables).routingTable(device) };
    const output = formatCiscoIpRoute(inUse);
    return this.createOutput(output, device);
  }
}
