/**
 * Enable Command - Cisco privileged mode. The simulator has no privilege levels.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';

export class EnableCommand extends Command {
  readonly name = 'enable';
  readonly description = 'Enter privileged mode';

  canHandle(context: CommandContext): boolean {
    return context.profile.id === 'cisco' && ['enable', 'en'].includes(context.normalizedCommand.toLowerCase());
  }

  execute(context: CommandContext): CommandResult {
    return this.createOutput([], context.device);
  }
}
