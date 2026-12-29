/**
 * STP Command - Configure Spanning Tree Protocol
 * Handles: stp enable, stp mode {stp|rstp|mstp}, stp root {primary|secondary}, stp priority
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';

const DEFAULT_PRIORITY = 32768;

const validPriority = (value: string | undefined): boolean => {
    const priority = Number(value);
    return Number.isInteger(priority) && priority >= 0 && priority <= 61440 && priority % 4096 === 0;
};

export class StpCommand extends Command {
    readonly name = 'stp';
    readonly description = 'Configure Spanning Tree Protocol';
    readonly requiredView = ['system-view'];

    canHandle(context: CommandContext): boolean {
        const cmd = context.normalizedCommand.toLowerCase();
        return cmd.startsWith('stp') || cmd.startsWith('undo stp');
    }

    validate(context: CommandContext): { valid: boolean; error?: string } {
        const viewCheck = super.validate(context);
        if (!viewCheck.valid) {
            return viewCheck;
        }

        const { args } = context;
        const undo = args[0]?.toLowerCase() === 'undo';
        const sub = (undo ? args[2] : args[1])?.toLowerCase();
        if (!sub) {
            return { valid: false, error: 'Error: Incomplete command. Usage: stp [mode|enable|disable|root|priority]' };
        }

        if (undo) {
            if (!['enable', 'priority', 'root'].includes(sub)) {
                return { valid: false, error: 'Error: usage undo stp {enable|priority|root}' };
            }
            return { valid: true };
        }

        if (sub === 'mode') {
            const mode = args[2]?.toLowerCase();
            if (!mode || !['stp', 'rstp', 'mstp'].includes(mode)) {
                return { valid: false, error: 'Error: usage stp mode {stp|rstp|mstp}' };
            }
        }
        if (sub === 'priority' && !validPriority(args[2])) {
            return { valid: false, error: 'Error: priority must be a multiple of 4096 from 0 to 61440.' };
        }

        return { valid: true };
    }

    execute(context: CommandContext): CommandResult {
        const { device, args } = context;
        const output: string[] = [];
        const undo = args[0]?.toLowerCase() === 'undo';
        const sub = (undo ? args[2] : args[1])?.toLowerCase();

        if (undo && sub === 'enable') {
            device.stpEnabled = false;
            output.push('Info: Global STP disabled.');
        } else if (undo && (sub === 'priority' || sub === 'root')) {
            device.stpPriority = DEFAULT_PRIORITY;
            output.push(`Info: Spanning tree priority set to ${DEFAULT_PRIORITY}.`);
        } else if (sub === 'enable') {
            device.stpEnabled = true;
            output.push('Info: Global STP enabled.');
        } else if (sub === 'disable') {
            device.stpEnabled = false;
            output.push('Info: Global STP disabled.');
        } else if (sub === 'mode') {
            const mode = args[2]?.toLowerCase() as 'stp' | 'rstp' | 'mstp';
            device.stpMode = mode;
            output.push(`Info: STP mode set to ${mode.toUpperCase()}.`);
        } else if (sub === 'priority') {
            device.stpPriority = Number(args[2]);
            device.stpEnabled = true;
            output.push(`Info: Spanning tree priority set to ${device.stpPriority}.`);
        } else if (sub === 'root') {
            const role = args[2]?.toLowerCase();
            if (role === 'primary') {
                device.stpPriority = 0;
                output.push('Info: Device set as Root Primary (Priority 0).');
            } else if (role === 'secondary') {
                device.stpPriority = 4096;
                output.push('Info: Device set as Root Secondary (Priority 4096).');
            } else {
                output.push('Error: stp root {primary|secondary}');
            }
        } else {
            output.push('Error: Unknown STP command.');
        }

        return this.createOutput(output, device);
    }
}
