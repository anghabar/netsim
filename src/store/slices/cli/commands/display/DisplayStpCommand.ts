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

export class DisplayStpCommand extends Command {
  readonly name = 'display stp';
  readonly description = 'Display STP information';
  readonly aliases = ['dis stp', 'display stp brief', 'dis stp brief'];
  readonly vendor = 'huawei';

  canHandle(context: CommandContext): boolean {
    const cmd = context.normalizedCommand.toLowerCase();
    return cmd === 'display stp' || cmd === 'dis stp' || cmd === 'display stp brief' || cmd === 'dis stp brief';
  }

  validate(_context: CommandContext): { valid: boolean; error?: string } {
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, devices, cables } = context;
    const brief = context.normalizedCommand.toLowerCase().includes('brief');
    const view = spanningTreeView(devices, cables);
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

    output.push('Port                 Role         State        Flags                     Counters');
    device.ports.forEach((p) => {
      const seen = stpPortView(view, device, p);
      const shown = {
        role: seen.role === '-' ? '-' : huaweiRole(seen.role),
        state: seen.state === '-' || seen.state === 'down' ? seen.state : huaweiState(seen.state),
      };
      const line = stpTableLine(huaweiPortName(p.name), shown);
      const flags = formatStpFlags(p).padEnd(24);
      const counters = formatStpCounters(p);
      output.push(`${line.padEnd(48)} ${flags} ${counters}`);
    });

    return this.createOutput(output, device);
  }
}
