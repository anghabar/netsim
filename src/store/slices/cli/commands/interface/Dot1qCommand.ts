/**
 * 802.1Q tag of a router subinterface.
 * Handles: dot1q termination vid <vlan>, encapsulation dot1Q <vlan>
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { findSubinterface } from '../../subinterfaces';

export class Dot1qCommand extends Command {
  readonly name = 'dot1q';
  readonly description = 'Set the 802.1Q VLAN of a subinterface';
  readonly requiredView = ['interface-view'];
  readonly vendor = null;

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd.startsWith('dot1q termination vid') || cmd.startsWith('encapsulation dot1q');
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    if (this.vlanOf(context) === undefined) {
      return { valid: false, error: 'Error: dot1q termination vid <1-4094>' };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const sub = findSubinterface(context.device, context.device.cliState.currentInterfaceId);
    if (sub === undefined) {
      return this.createError('This command is only available on a subinterface.');
    }
    const vlan = this.vlanOf(context);
    if (vlan === undefined) {
      return this.createError('dot1q termination vid <1-4094>');
    }
    sub.vlanId = vlan;
    return this.createOutput([], context.device);
  }

  private vlanOf(context: CommandContext): number | undefined {
    const args = context.args.map((arg) => arg.toLowerCase());
    let raw: string | undefined;
    if (args[0] === 'dot1q' && args[1] === 'termination' && args[2] === 'vid') raw = context.args[3];
    if (args[0] === 'encapsulation' && args[1] === 'dot1q') raw = context.args[2];
    if (raw === undefined || !/^\d+$/.test(raw)) return undefined;
    const vlan = Number(raw);
    return vlan >= 1 && vlan <= 4094 ? vlan : undefined;
  }
}
