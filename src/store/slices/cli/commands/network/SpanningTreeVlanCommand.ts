/**
 * Cisco spanning-tree vlan forms that set the same bridge priority as stp root.
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';

const FORM = /^spanning-tree vlan (\d+) (root (primary|secondary)|priority (\d+))$/;
const NO_FORM = /^no spanning-tree vlan (\d+) (root|priority)$/;

export class SpanningTreeVlanCommand extends Command {
  readonly name = 'spanning-tree vlan';
  readonly description = 'Set the spanning tree root or priority of a VLAN';
  readonly vendor = 'cisco';
  readonly requiredView = ['system-view'];

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd.startsWith('spanning-tree vlan') || cmd.startsWith('no spanning-tree vlan');
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) return viewCheck;
    const cmd = context.normalizedCommand.toLowerCase();
    const noMatch = NO_FORM.exec(cmd);
    const match = FORM.exec(cmd);
    if (!match && !noMatch) {
      return { valid: false, error: 'Error: usage spanning-tree vlan <n> root primary|secondary, or priority <p>' };
    }
    const vlan = Number((match ?? noMatch)?.[1]);
    if (!Number.isInteger(vlan) || vlan < 1 || vlan > 4094) {
      return { valid: false, error: 'Error: VLAN must be 1 to 4094.' };
    }
    if (match?.[4] !== undefined) {
      const priority = Number(match[4]);
      if (!Number.isInteger(priority) || priority < 0 || priority > 61440 || priority % 4096 !== 0) {
        return { valid: false, error: 'Error: priority must be a multiple of 4096 from 0 to 61440.' };
      }
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const cmd = context.normalizedCommand.toLowerCase();
    const output: string[] = [];
    const noMatch = NO_FORM.exec(cmd);
    if (noMatch) {
      context.device.stpPriority = 32768;
      output.push('Info: Spanning tree priority set to 32768.');
      return this.createOutput(output, context.device);
    }
    const match = FORM.exec(cmd);
    if (!match) {
      output.push('Error: usage spanning-tree vlan <n> root primary|secondary, or priority <p>');
      return this.createOutput(output, context.device);
    }
    if (match[3] === 'primary') {
      context.device.stpPriority = 24576;
    } else if (match[3] === 'secondary') {
      context.device.stpPriority = 28672;
    } else {
      context.device.stpPriority = Number(match[4]);
    }
    context.device.stpEnabled = true;
    output.push(`Info: Spanning tree priority set to ${context.device.stpPriority}.`);
    return this.createOutput(output, context.device);
  }
}
