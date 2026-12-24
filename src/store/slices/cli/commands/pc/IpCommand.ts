/**
 * IP Command - PC IP configuration
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { validateIpAddress, validateSubnetMask, validateArgumentCount } from '../../validators/index.js';
import { maskToPrefix, parseIpv4, prefixToMask } from '../../../../../utils/ipv4';
import { DhclientCommand } from './DhclientCommand';

interface Addressing {
  ip: string;
  prefix: number;
  gateway?: string;
}

const USAGE = 'Error: ip address <ip> <mask> [gateway]';

/** The words after the command, without "address", "set", "addr add" and "dev eth0". */
const addressWords = (args: string[]): string[] => {
  let words = args.slice(1);
  if (['set', 'address', 'addr'].includes(words[0]?.toLowerCase())) words = words.slice(1);
  if (words[0]?.toLowerCase() === 'add') words = words.slice(1);
  const dev = words.findIndex((w) => w.toLowerCase() === 'dev');
  return dev < 0 ? words : words.slice(0, dev);
};

/** "A M [GW]" or "A/n [GW]"; null when it is not an address. */
const parseAddressing = (words: string[]): Addressing | null => {
  const [ip, slash] = (words[0] ?? '').split('/');
  const maskText = slash ?? words[1] ?? '';
  const prefix = maskText.includes('.') ? maskToPrefix(maskText) : /^\d{1,2}$/.test(maskText) ? Number(maskText) : null;
  const gateway = words[slash === undefined ? 2 : 1];
  if (parseIpv4(ip) === null || prefix === null || prefix > 32) return null;
  if (gateway !== undefined && parseIpv4(gateway) === null) return null;
  return { ip, prefix, gateway };
};

export class IpCommand extends Command {
  readonly name = 'ip';
  readonly description = 'Configure IP address on PC';
  readonly vendor = null;

  canHandle(context: CommandContext): boolean {
    const isPc = context.device.vendor === 'PC' || context.device.model === 'PC';
    return isPc && ['ip', 'ipconfig', 'ifconfig'].includes(context.args[0]?.toLowerCase());
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const words = addressWords(context.args);
    if (/^\d/.test(words[0] ?? '') && !parseAddressing(words)) {
      return { valid: false, error: USAGE };
    }
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args, utils } = context;
    const nic = device.ports[0];
    const output: string[] = [];

    const subCmd = args[1]?.toLowerCase();
    const words = addressWords(args);

    // Set the address: "ip address A M [GW]", "ip A/n [GW]", "ipconfig A M [GW]", "ip set A n"
    const wanted = /^\d/.test(words[0] ?? '') ? parseAddressing(words) : null;
    if (wanted) {
      const { ip, prefix, gateway } = wanted;
      nic.config.ipAddress = ip;
      nic.config.subnetMask = prefix;
      if (gateway) device.defaultGateway = gateway;

      // Update routing table
      device.routingTable = (device.routingTable || []).filter(r => r.interface !== nic.name);
      device.routingTable.push({
        destination: utils.getNetworkAddress(ip, prefix),
        mask: prefix,
        proto: 'Direct',
        pre: 0,
        cost: 0,
        nextHop: '127.0.0.1',
        interface: nic.name
      });

      output.push(`IP set to ${ip}/${prefix}`);
      if (gateway) output.push(`Default gateway set to ${gateway}`);
      return this.createOutput(output, device);
    }

    // ipconfig / ifconfig / ip / ip show / ip addr / ip address show
    if (words.length === 0 || words[0].toLowerCase() === 'show') {
      const { ipAddress, subnetMask } = nic.config;
      output.push(`eth0: ${ipAddress ?? 'unassigned'}/${subnetMask ?? '-'}`);
      output.push(`Subnet mask: ${typeof subnetMask === 'number' ? prefixToMask(subnetMask) : '-'}`);
      output.push(`Default gateway: ${device.defaultGateway ?? 'none'}`);
      output.push(`VLAN: ${nic.config.vlan ?? 1}`);
      return this.createOutput(output, device);
    }

    // ip route add default via <gateway>, ip default-gateway <gateway>
    const gatewayWord =
      subCmd === 'route' && args[2] === 'add' && args[3] === 'default' && args[4] === 'via'
        ? args[5]
        : subCmd === 'default-gateway' || subCmd === 'gateway'
          ? args[2]
          : undefined;
    if (gatewayWord !== undefined && parseIpv4(gatewayWord) !== null) {
      device.defaultGateway = gatewayWord;
      output.push(`Default gateway set to ${device.defaultGateway}`);
      return this.createOutput(output, device);
    }

    // ip dhcp: same client as dhclient
    if (subCmd === 'dhcp') {
      return new DhclientCommand().execute(context);
    }

    output.push('Error: Unknown IP subcommand. Use: ip address <ip> <mask> [gateway], ip show, ip dhcp');
    return this.createOutput(output, device);
  }
}
