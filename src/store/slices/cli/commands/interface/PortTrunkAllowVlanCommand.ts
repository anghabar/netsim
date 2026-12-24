/**
 * Port Trunk Allow VLAN Command - Configure allowed VLANs on trunk
 * Handles: port trunk allow-pass vlan <ids...>
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';

/** "10 20", "10,20", "10 to 20", "10-20" or "all"; null when something else is in it. */
export function parseVlanList(words: string[]): number[] | null {
  const text = words.join(' ').toLowerCase().replace(/\s*(\bto\b|-)\s*/g, '-').replace(/,/g, ' ').trim();
  if (text === 'all') return Array.from({ length: 4094 }, (_, i) => i + 1);
  const ids: number[] = [];
  for (const part of text.split(/\s+/)) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!match) return null;
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (first < 1 || last > 4094 || first > last) return null;
    for (let id = first; id <= last; id += 1) ids.push(id);
  }
  return ids;
}

export class PortTrunkAllowVlanCommand extends Command {
  readonly name = 'port trunk allow-pass vlan';
  readonly description = 'Configure allowed VLANs on trunk port';
  readonly requiredView = ['interface-view'];

  canHandle(context: CommandContext): boolean {
    const { args } = context;
    return (
      args[0]?.toLowerCase() === 'port' &&
      args[1]?.toLowerCase() === 'trunk' &&
      args[2]?.toLowerCase() === 'allow-pass' &&
      args[3]?.toLowerCase() === 'vlan'
    );
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const viewCheck = super.validate(context);
    if (!viewCheck.valid) {
      return viewCheck;
    }

    if (!context.args[4] || parseVlanList(context.args.slice(4)) === null) {
      return { valid: false, error: 'Error: port trunk allow-pass vlan <ids | id to id | all>' };
    }

    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const output: string[] = [];
    const ifaceId = device.cliState.currentInterfaceId;

    if (!ifaceId) {
      return this.createError('Interface not selected.');
    }

    // This command only applies to regular ports
    if (ifaceId.startsWith('vlanif') || ifaceId.startsWith('eth-trunk')) {
      return this.createError('Command not applicable to this interface type.');
    }

    const pIdx = device.ports.findIndex(p => p.id === ifaceId);
    if (pIdx === -1) {
      return this.createError('Interface not selected.');
    }

    // A VLAN may be allowed before it is created; it carries no frames until then.
    const vlanIds = parseVlanList(args.slice(4)) ?? [];

    // Merge with existing allowed VLANs
    const existingVlans = device.ports[pIdx].config.allowedVlans || [];
    device.ports[pIdx].config.allowedVlans = [...new Set([...existingVlans, ...vlanIds])];

    output.push('Info: Done.');
    return this.createOutput(output, device);
  }
}
