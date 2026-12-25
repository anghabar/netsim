/**
 * Help Command - Show available commands
 * Handles: ?, help
 */

import { viewName } from '../../../../../utils/viewText';
import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { formatHelpLines } from '../../formatters.js';

const PC_HELP = [
    'Commands on this PC:',
    '  ip address <ip> <mask> [gateway]',
    '  ip route add default via <gateway>',
    '  ipconfig',
    '  ping <ip>',
    '  traceroute <ip>',
];

export class HelpCommand extends Command {
    readonly name = '?';
    readonly description = 'Show available commands';
    readonly aliases = ['help'];

    canHandle(context: CommandContext): boolean {
        const cmd = context.normalizedCommand.toLowerCase();
        return cmd === '?' || cmd === 'help' || cmd === 'display ?' || cmd === 'display help';
    }

    execute(context: CommandContext): CommandResult {
        const { device, profile } = context;
        const output: string[] = [];

        // Use established help formatter
        const helpLines =
            device.type === 'PC' || device.model === 'PC' ? PC_HELP : formatHelpLines(profile, device.cliState.view, viewName(device, device.cliState.view));
        output.push(...helpLines);

        return this.createOutput(output, device);
    }
}
