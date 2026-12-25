/**
 * Show IP Interface Brief Command - Display interface IP info (Cisco)
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { formatCiscoIpInterfaceBrief } from '../../formatters.js';
import { buildNetworkView } from '../../../../../features/guided-labs/domain/network';

export class ShowIpInterfaceBriefCommand extends Command {
  readonly name = 'show ip interface brief';
  readonly description = 'Display interface IP address and status';
  readonly purpose = 'ip-interface-brief';
  readonly aliases = ['show ip int br', 'show ip int brief'];
  readonly vendor = 'cisco';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return (
      cmd === 'show ip interface brief' ||
      cmd === 'show ip int brief' ||
      cmd === 'show ip int br'
    );
  }

  validate(_context: CommandContext): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const view = buildNetworkView(context.devices, context.cables);
    return this.createOutput(formatCiscoIpInterfaceBrief(context.device, view.linkUp), context.device);
  }
}
