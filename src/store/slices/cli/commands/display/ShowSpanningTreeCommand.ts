/**
 * Show spanning tree: the Cisco wording of the same port roles as display stp.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { spanningTreeView, stpPortView, stpTableLine } from '../../stpPortView.js';

export class ShowSpanningTreeCommand extends Command {
  readonly name = 'show spanning-tree';
  readonly description = 'Display spanning tree port roles and states';
  readonly vendor = 'cisco';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'show spanning-tree' || cmd === 'show spanning-tree brief';
  }

  validate(_context: CommandContext): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, devices, cables } = context;
    const view = spanningTreeView(devices, cables);
    const output: string[] = [];

    if (device.stpEnabled !== true) {
      output.push('Spanning tree is disabled.');
    }

    output.push('Port                 Role         State');
    device.ports.forEach((p) => {
      output.push(stpTableLine(p.name, stpPortView(view, device, p)));
    });

    return this.createOutput(output, device);
  }
}
