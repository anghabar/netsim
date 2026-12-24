/**
 * Ping Command - connectivity test from any device
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { validateIpAddress, validateArgumentCount } from '../../validators/index.js';
import { buildNetworkView } from '../../../../../features/guided-labs/domain/network';

const COUNT = 4;

export class PingCommand extends Command {
  readonly name = 'ping';
  readonly description = 'Send ICMP echo requests to test connectivity';
  readonly vendor = null; // Available on every device

  canHandle(context: CommandContext): boolean {
    return context.args[0]?.toLowerCase() === 'ping';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const argCheck = validateArgumentCount(context.args, 2, 5);
    if (!argCheck.valid) {
      return argCheck;
    }

    const ipCheck = validateIpAddress(context.args[1]);
    if (!ipCheck.valid) {
      return { valid: false, error: `Invalid target IP: ${ipCheck.error}` };
    }

    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, devices, cables, args, highlightTraffic } = context;
    const targetIp = args[1];
    const output: string[] = [`  PING ${targetIp}: 56 data bytes`];

    // The same rules as the lab checks: cables, VLANs, subnets, routes and access lists.
    // Switches and routers send from the interface that faces the target.
    const hops: string[] = [];
    const replied = buildNetworkView(devices, cables).ipReachable(device, targetIp, undefined, {
      onHop: (address) => hops.push(address),
    });

    const known = devices.some(
      (d) =>
        d.ports.some((p) => p.config.ipAddress === targetIp) ||
        (d.vlanifs ?? []).some((v) => v.ipAddress === targetIp),
    );
    const failure = known ? '  Request time out (No route to host).' : '  Request time out (Host unreachable).';
    for (let i = 0; i < COUNT; i += 1) {
      output.push(replied ? `  Reply from ${targetIp}: bytes=56 time=${1 + (i % 2)} ms` : failure);
    }
    output.push('  --- ping statistics ---');
    output.push(
      replied
        ? `    ${COUNT} packet(s) transmitted, ${COUNT} packet(s) received, 0.00% packet loss`
        : `    ${COUNT} packet(s) transmitted, 0 packet(s) received, 100.00% packet loss`,
    );

    if (replied) {
      highlightTraffic([], {
        path: [],
        srcDeviceId: device.id,
        srcIp: device.ports[0]?.config.ipAddress,
        dstIp: targetIp,
      });
    }

    return this.createOutput(output, device);
  }
}
