/**
 * Traceroute Command - list the hops to a destination
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { validateIpAddress, validateArgumentCount } from '../../validators/index.js';
import { natRecorder } from './natUpdates.js';
import { buildNetworkView } from '../../../../../features/guided-labs/domain/network';

export class TracerouteCommand extends Command {
  readonly name = 'traceroute';
  readonly description = 'Trace route to destination IP';
  readonly vendor = null; // Available on every device

  canHandle(context: CommandContext): boolean {
    const cmd = context.args[0]?.toLowerCase();
    return cmd === 'traceroute' || cmd === 'tracert';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const argCheck = validateArgumentCount(context.args, 2);
    if (!argCheck.valid) {
      return argCheck;
    }

    const ipCheck = validateIpAddress(context.args[1]);
    if (!ipCheck.valid) {
      return { valid: false, error: 'Invalid IP address' };
    }

    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, devices, cables, args } = context;
    const targetIp = args[1];
    const output: string[] = [`Traceroute to ${targetIp}, 30 hops max`];

    const hops: string[] = [];
    const nat = natRecorder(devices);
    const replied = buildNetworkView(devices, cables).ipReachable(device, targetIp, undefined, {
      onHop: (address) => hops.push(address),
      onNat: nat.onNat,
    });

    hops.forEach((address, index) => output.push(` ${index + 1}  ${address}  1 ms  1 ms`));
    if (!replied) {
      output.push(` ${hops.length + 1}  *  *  *`);
      output.push('  unreachable');
    }

    return { ...this.createOutput(output, device), deviceUpdates: nat.updates };
  }
}
