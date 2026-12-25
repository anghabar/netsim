/**
 * Help Command - Show available commands
 * Handles: ?, help
 */

import { isIosStyle, viewName } from '../../../../../utils/viewText';
import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { formatHelpLines } from '../../formatters.js';
import type { NetworkDevice } from '../../../../../types/NetworkTypes';

const PC_HELP = [
    'Commands on this PC:',
    '  ip address <ip> <mask> [gateway]',
    '  ip route add default via <gateway>',
    '  ipconfig',
    '  ping <ip>',
    '  traceroute <ip>',
];

/** The next step from the view the console is in, so ? walks through configuration. */
function viewWalkthrough(device: NetworkDevice, profileId: string): string | null {
    if (profileId === 'mikrotik') return null;
    const ios = isIosStyle(device);
    if (device.cliState.view === 'user-view') {
        return ios
            ? 'Type configure terminal, then interface <name>, to configure a port.'
            : 'Type system-view, then interface <name>, to configure a port.';
    }
    if (device.cliState.view === 'system-view') {
        return 'Type interface <name> to configure a port.';
    }
    return null;
}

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

        if (device.type !== 'PC' && device.model !== 'PC') {
            const walk = viewWalkthrough(device, profile.id);
            if (walk) output.push(walk);
        }

        // Use established help formatter
        const helpLines =
            device.type === 'PC' || device.model === 'PC' ? PC_HELP : formatHelpLines(profile, device.cliState.view, viewName(device, device.cliState.view));
        output.push(...helpLines);

        return this.createOutput(output, device);
    }
}
