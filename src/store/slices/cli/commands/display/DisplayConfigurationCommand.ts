/**
 * Display Current-Configuration - what is configured on the device
 * Handles: display current-configuration, dis cu (and show running-config through the Cisco aliases)
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { formatCiscoRunningConfig } from '../../formatters.js';
import { prefixToMask } from '../../../../../utils/ipv4';
import type { NetworkDevice } from '../../../../../types/NetworkTypes';

const address = (ip: string, prefix?: number): string => ` ip address ${ip} ${prefixToMask(prefix ?? 24)}`;

const lines = (device: NetworkDevice): string[] => {
  const out = ['#', `sysname ${device.hostname}`];
  const vlans = device.vlans.filter((v) => v !== 1);
  if (vlans.length) out.push('#', `vlan batch ${vlans.join(' ')}`);
  for (const vlanif of device.vlanifs ?? []) {
    out.push('#', `interface ${vlanif.id}`);
    if (vlanif.ipAddress) out.push(address(vlanif.ipAddress, vlanif.subnetMask));
  }
  for (const port of device.ports) {
    const { mode, vlan, allowedVlans, ipAddress, subnetMask, enabled } = port.config;
    const body: string[] = [];
    if (mode === 'trunk' || mode === 'hybrid') {
      body.push(` port link-type ${mode}`);
      if (allowedVlans?.length) body.push(` port trunk allow-pass vlan ${allowedVlans.join(' ')}`);
    } else if (mode === 'access' && (vlan ?? 1) !== 1) {
      body.push(' port link-type access', ` port default vlan ${vlan}`);
    }
    if (ipAddress) body.push(address(ipAddress, subnetMask));
    if (enabled === false) body.push(' shutdown');
    if (body.length) out.push('#', `interface ${port.name}`, ...body);
  }
  const statics = (device.routingTable ?? []).filter((r) => r.proto === 'Static');
  if (statics.length) out.push('#');
  for (const r of statics) out.push(`ip route-static ${r.destination} ${prefixToMask(r.mask)} ${r.nextHop}`);
  out.push('#', 'return');
  return out;
};

export class DisplayConfigurationCommand extends Command {
  readonly name = 'display current-configuration';
  readonly description = 'Display the current configuration';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'display current-configuration' || cmd === 'show run';
  }

  execute(context: CommandContext): CommandResult {
    const { device, profile } = context;
    const output = profile.id === 'cisco' ? formatCiscoRunningConfig(device) : lines(device);
    return this.createOutput(output, device);
  }
}
