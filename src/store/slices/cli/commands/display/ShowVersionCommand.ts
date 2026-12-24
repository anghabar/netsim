/**
 * Version command: `display version` (Huawei style) and `show version` (Cisco style).
 * It names the simulator, never the software or copyright of a real vendor.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { version } from '../../../../../../package.json';

export class ShowVersionCommand extends Command {
  readonly name = 'show version';
  readonly description = 'Display the simulator version and the device model';

  canHandle(context: CommandContext): boolean {
    const wanted = context.profile.id === 'cisco' ? 'show version' : 'display version';
    return context.device.type !== 'PC' && context.normalizedCommand.toLowerCase() === wanted;
  }

  execute(context: CommandContext): CommandResult {
    const { device } = context;
    return this.createOutput(
      [
        `NetSim Community Edition ${version}`,
        `Device model: ${device.model}`,
        'This is a simulated device. It does not run vendor software.',
      ],
      device,
    );
  }
}
