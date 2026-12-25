/**
 * When a console line is unknown on this device, say which command of this
 * device does the same thing, if the registry makes that sure.
 */

import { getVendorProfileById, type CliVendorProfileId } from '../../../utils/cliProfiles.js';
import { normalizeCommand } from './formatters.js';
import type { CommandContext, ICommand } from './commands/base/Command.js';
import { globalCommandRegistry } from './commands/base/CommandRegistry.js';
import { typedCommandName } from './typedCommandName.js';

const HELP_VENDORS: readonly CliVendorProfileId[] = ['huawei', 'cisco', 'aruba', 'mikrotik'];

const sameThing = (name: string): string => `On this device the same thing is: ${name}`;
const NO_EQUIVALENT = 'This simulator has no command on this device that does the same.';

type Verdict =
  | { kind: 'same'; name: string }
  | { kind: 'none' }
  | { kind: 'unsure' };

const commandOnVendor = (raw: string, context: CommandContext, vendor: CliVendorProfileId): ICommand | null => {
  const profile = getVendorProfileById(vendor);
  const normalized = normalizeCommand(raw, profile).trim();
  return globalCommandRegistry.findCommand({
    ...context,
    profile,
    rawInput: raw,
    normalizedCommand: normalized,
    args: normalized.split(/\s+/).filter(Boolean),
  });
};

const equivalentOnDevice = (foreign: ICommand, localVendor: string): Verdict => {
  const local = globalCommandRegistry.getCommandsForVendor(localVendor);
  const sameName = local.filter((command) => command.name === foreign.name);
  if (sameName.length === 1) return { kind: 'same', name: typedCommandName(sameName[0].name) };
  if (sameName.length > 1) return { kind: 'unsure' };

  if (foreign.purpose) {
    const byPurpose = local.filter((command) => command.purpose === foreign.purpose);
    if (byPurpose.length === 1) return { kind: 'same', name: typedCommandName(byPurpose[0].name) };
    if (byPurpose.length === 0) return { kind: 'none' };
    return { kind: 'unsure' };
  }

  const byDescription = local.filter((command) => command.description === foreign.description);
  if (byDescription.length === 1) return { kind: 'same', name: typedCommandName(byDescription[0].name) };
  return { kind: 'unsure' };
};

/** Extra console line, or null when there is no sure match. */
export const vendorCommandHelp = (raw: string, context: CommandContext): string | null => {
  const current = context.profile.id;
  const found: ICommand[] = [];
  for (const vendor of HELP_VENDORS) {
    if (vendor === current) continue;
    const command = commandOnVendor(raw, context, vendor);
    if (command && !found.includes(command)) found.push(command);
  }
  if (found.length === 0) return null;

  const verdicts = found.map((command) => equivalentOnDevice(command, current));
  if (verdicts.some((verdict) => verdict.kind === 'unsure')) return null;
  if (verdicts.every((verdict) => verdict.kind === 'none')) return NO_EQUIVALENT;

  const names = new Set(
    verdicts.flatMap((verdict) => (verdict.kind === 'same' ? [verdict.name] : [])),
  );
  if (names.size !== 1 || verdicts.some((verdict) => verdict.kind !== 'same')) return null;
  return sameThing([...names][0]);
};
