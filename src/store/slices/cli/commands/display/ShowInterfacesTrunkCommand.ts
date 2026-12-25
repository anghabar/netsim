/**
 * Show Interfaces Trunk Command - Show Cisco trunk ports and their native VLAN
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { nativeVlanOf } from '../../../../../utils/linkState';

export class ShowInterfacesTrunkCommand extends Command {
  readonly name = 'show interfaces trunk';
  readonly description = 'Display trunk ports and their native VLAN';
  readonly aliases = ['show int trunk'];
  readonly vendor = 'cisco';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'show interfaces trunk' || cmd === 'show int trunk';
  }

  validate(_context: CommandContext): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const trunks = context.device.ports.filter((port) => port.config.mode === 'trunk');
    const output: string[] = ['Port                Mode    Native vlan    Allowed VLANs'];
    for (const port of trunks) {
      const native = nativeVlanOf(port);
      const allowed = (port.config.allowedVlans ?? []).join(',') || '-';
      output.push(`${port.name.padEnd(18)} ${'trunk'.padEnd(7)} ${String(native).padEnd(14)} ${allowed}`);
    }
    return this.createOutput(output, context.device);
  }
}
