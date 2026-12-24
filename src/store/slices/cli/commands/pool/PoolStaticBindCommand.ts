/**
 * Static binding: `static-bind ip-address <ip> mac-address <mac>` inside a pool (Huawei).
 */

import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { ipToInt } from './dhcpMath.js';
import { isPoolView, selectedPool, withPool } from './poolCommon.js';

const MAC = /^[0-9a-f]{2}([:-][0-9a-f]{2}){5}$/i;

export class PoolStaticBindCommand extends Command {
  readonly name = 'static-bind';
  readonly description = 'Always give one client the same address';
  readonly requiredView = ['pool-view'];

  canHandle(context: CommandContext): boolean {
    return isPoolView(context) && context.args[0]?.toLowerCase() === 'static-bind';
  }

  validate(context: CommandContext): { valid: boolean; error?: string } {
    const { args } = context;
    const valid = args[1]?.toLowerCase() === 'ip-address' && ipToInt(args[2] ?? '') !== null
      && args[3]?.toLowerCase() === 'mac-address' && MAC.test(args[4] ?? '');
    if (!valid) return { valid: false, error: 'Error: static-bind ip-address <ip> mac-address <mac>' };
    return { valid: true };
  }

  execute(context: CommandContext): CommandResult {
    const { device, args } = context;
    const pool = selectedPool(device);
    if (!pool) return this.createError('No pool selected.');
    const binding = { ip: args[2], mac: args[4].toLowerCase() };
    const updated = withPool(device, pool.name, (p) => ({
      ...p,
      staticBindings: [...(p.staticBindings ?? []).filter((b: { ip: string }) => b.ip !== binding.ip), binding],
      usedIps: Array.from(new Set([...(p.usedIps ?? []), binding.ip])),
    }));
    return this.createOutput([`Info: ${binding.ip} bound to ${binding.mac}.`], updated);
  }
}
