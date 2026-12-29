/**
 * Display STP Command - Show Spanning Tree Protocol information
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { formatStpFlags, formatStpCounters } from '../../formatters.js';
import {
  huaweiBriefLine,
  huaweiPortName,
  huaweiRole,
  huaweiState,
  spanningTreeView,
  stpPortView,
  stpTableLine,
} from '../../stpPortView.js';
import { carriesVlan } from '../../../../../utils/linkState';

const VLAN_FORM = /^(?:display|dis) stp vlan (\d+)$/;

export class DisplayStpCommand extends Command {
  readonly name = 'display stp';
  readonly description = 'Display STP information';
  readonly aliases = ['dis stp', 'display stp brief', 'dis stp brief'];
  readonly vendor = 'huawei';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'display stp' || cmd === 'dis stp' || cmd === 'display stp brief' || cmd === 'dis stp brief' || VLAN_FORM.test(cmd);
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const match = VLAN_FORM.exec(context.normalizedCommand.toLowerCase());
    if (!match) return { valid: true };
    const vlan = Number(match[1]);
    if (vlan < 1 || vlan > 4094) return { valid: false, error: 'Error: VLAN must be 1 to 4094.' };
    // VLAN 1 is always there.
    if (vlan !== 1 && !context.device.vlans.includes(vlan)) return { valid: false, error: `Error: VLAN ${vlan} does not exist.` };
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, devices, cables } = context;
    const brief = context.normalizedCommand.toLowerCase().includes('brief');
    const view = spanningTreeView(devices, cables);
    // Every VLAN is in the one spanning tree, so a VLAN shows the ports that carry it.
    const match = VLAN_FORM.exec(context.normalizedCommand.toLowerCase());
    const ports = match
      ? device.ports.filter((p) => carriesVlan(device, p, Number(match[1]), view.linkUp))
      : device.ports;
    const output: string[] = [];

    if (device.stpEnabled !== true) {
      output.push('Spanning tree is disabled.');
    }

    if (brief) {
      output.push(' MSTID   Port                        Role  STP State     Protection');
      device.ports.forEach((p) => {
        if (!view.linkUp(p) || device.stpEnabled !== true) return;
        output.push(huaweiBriefLine(p, stpPortView(view, device, p)));
      });
      return this.createOutput(output, device);
    }

    // Longer names (XGigabitEthernet0/0/10) and flags (PortFast) widen their column for every row.
    const nameWidth = Math.max(21, ...ports.map((p) => huaweiPortName(p.name).length));
    const flagsWidth = Math.max(6, ...ports.map((p) => formatStpFlags(p).length));
    output.push(`${'Port'.padEnd(nameWidth)} ${'Role'.padEnd(5)}${'State'.padEnd(11)}${'Flags'.padEnd(flagsWidth)} Counters`);
    ports.forEach((p) => {
      const seen = stpPortView(view, device, p);
      const shown = {
        role: seen.role === '-' ? '-' : huaweiRole(seen.role),
        state: seen.state === '-' || seen.state === 'down' ? seen.state : huaweiState(seen.state),
      };
      const line = stpTableLine(huaweiPortName(p.name), shown, nameWidth);
      const flags = formatStpFlags(p).padEnd(flagsWidth);
      const counters = formatStpCounters(p);
      output.push(`${line} ${flags} ${counters}`);
    });

    return this.createOutput(output, device);
  }
}
