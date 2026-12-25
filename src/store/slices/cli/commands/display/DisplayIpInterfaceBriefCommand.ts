
/**
 * Display IP Interface Brief Command - Show interface IP info (Huawei)
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { formatVrpIpInterfaceBrief } from '../../formatters.js';
import { buildNetworkView } from '../../../../../features/guided-labs/domain/network';

export class DisplayIpInterfaceBriefCommand extends Command {
    readonly name = 'display ip interface brief';
    readonly description = 'Display interface IP address and status';
    readonly purpose = 'ip-interface-brief';
    readonly aliases = ['dis ip int br', 'dis ip int b', 'display ip int brief', 'display ip int b'];
    readonly vendor = 'huawei'; // Or generic

    canHandle(context: CommandContext): boolean {
        const cmd = context.normalizedCommand.toLowerCase();
        return (
            cmd === 'display ip interface brief' ||
            cmd === 'dis ip int br' ||
            cmd === 'dis ip int b' ||
            cmd === 'display ip int brief' ||
            cmd === 'display ip int b'
        );
    }

    validate(_context: CommandContext): { valid: boolean; error?: string } {
        return { valid: true };
    }

      execute(context: CommandContext): CommandResult {
        const view = buildNetworkView(context.devices, context.cables);
        return this.createOutput(formatVrpIpInterfaceBrief(context.device, view.linkUp), context.device);
    }
}
