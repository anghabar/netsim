/**
 * Display Port VLAN Command - Show link type, PVID and trunk VLANs
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { untaggedVlanOf } from '../../../../../utils/linkState';

export class DisplayPortVlanCommand extends Command {
  readonly name = 'display port vlan';
  readonly description = 'Display the link type and native VLAN of each port';
  readonly aliases = ['dis port vlan'];
  readonly vendor = 'huawei';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'display port vlan' || cmd === 'dis port vlan';
  }

  validate(_context: CommandContext): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const output: string[] = ['Port                Link Type    PVID    Trunk VLAN list'];
    for (const port of context.device.ports) {
      const mode = port.config.mode ?? 'hybrid';
      const pvid = untaggedVlanOf(port);
      const allowed =
        mode === 'trunk' || mode === 'hybrid' ? (port.config.allowedVlans ?? []).join(' ') : '-';
      output.push(`${port.name.padEnd(18)} ${mode.padEnd(12)} ${String(pvid).padEnd(7)} ${allowed}`);
    }
    return this.createOutput(output, context.device);
  }
}
