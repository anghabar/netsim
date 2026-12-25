/**
 * Ping Command - connectivity test from any device
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { validateIpAddress, validateArgumentCount } from '../../validators/index.js';
import { natRecorder } from './natUpdates.js';
import { buildNetworkView } from '../../../../../features/guided-labs/domain/network';
import { sameSubnet } from '../../../../../utils/ipv4';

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

    const targetIp = context.args[1];
    // An IPv6 target (it contains a colon) is checked by the IPv6 walk in execute.
    if (targetIp.includes(':')) {
      return { valid: true };
    }
    const ipCheck = validateIpAddress(targetIp);
    if (!ipCheck.valid) {
      return { valid: false, error: `Invalid target IP: ${ipCheck.error}` };
    }

    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, devices, cables, args, highlightTraffic } = context;
    const targetIp = args[1];
    if (targetIp.includes(':')) {
      const v6 = buildNetworkView(devices, cables).ipv6Ping(device, targetIp);
      if (v6.path && v6.path.length > 1) {
        highlightTraffic(v6.path, { path: v6.path, srcDeviceId: device.id, dstDeviceId: v6.path[v6.path.length - 1], dstIp: targetIp });
      }
      return this.createOutput(v6.output, device);
    }
    const output: string[] = [`  PING ${targetIp}: 56 data bytes`];

    // The same rules as the lab checks: cables, VLANs, subnets, routes and access lists.
    // Switches and routers send from the interface that faces the target.
    const hops: string[] = [];
    const nat = natRecorder(devices);
    const replied = buildNetworkView(devices, cables).ipReachable(device, targetIp, undefined, {
      onHop: (address) => hops.push(address),
      onNat: nat.onNat,
    });

    const known = devices.some(
      (d) =>
        d.ports.some((p) => p.config.ipAddress === targetIp) ||
        (d.vlanifs ?? []).some((v) => v.ipAddress === targetIp) ||
        (d.subinterfaces ?? []).some((s) => s.ipAddress === targetIp),
    );
    // Same subnet with no answer: the host sends an ARP request, nobody replies, and the ping fails at that step.
    const sameSubnetPort = device.ports.find(
      (p) =>
        p.config.ipAddress !== undefined &&
        p.config.subnetMask !== undefined &&
        sameSubnet(p.config.ipAddress, targetIp, p.config.subnetMask),
    );
    let failure = known ? '  Request time out (No route to host).' : '  Request time out (Host unreachable).';
    if (sameSubnetPort) failure = `  Reply from ${sameSubnetPort.config.ipAddress}: Destination host unreachable.`;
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

    return { ...this.createOutput(output, device), deviceUpdates: nat.updates };
  }
}
