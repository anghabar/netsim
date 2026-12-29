/**
 * When the simulator has no such command, say so and name the nearest
 * command this device does have. Only names from the registry are used.
 */

import type { CommandContext } from './commands/base/Command.js';
import { globalCommandRegistry } from './commands/base/CommandRegistry.js';
import { typedCommandName } from './typedCommandName.js';

const distance = (left: string, right: string): number => {
  const rows = left.length + 1;
  const cols = right.length + 1;
  const grid: number[][] = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) grid[i][0] = i;
  for (let j = 0; j < cols; j += 1) grid[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      grid[i][j] = Math.min(grid[i - 1][j] + 1, grid[i][j - 1] + 1, grid[i - 1][j - 1] + cost);
    }
  }
  return grid[left.length][right.length];
};

const namesFor = (vendor: string): string[] => {
  const names = new Set<string>();
  for (const command of globalCommandRegistry.getCommandsForVendor(vendor)) {
    names.add(typedCommandName(command.name));
    for (const alias of command.aliases ?? []) names.add(alias);
  }
  return [...names];
};

/** The closest real command, or null when none is close enough to name. */
export const nearestCommand = (raw: string, vendor: string): string | null => {
  const typed = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!typed) return null;
  let best: { name: string; dist: number } | null = null;
  for (const name of namesFor(vendor)) {
    const candidate = name.toLowerCase();
    const words = candidate.split(' ').length;
    const prefix = typed.split(' ').slice(0, words).join(' ');
    const dist = distance(prefix, candidate);
    if (dist === 0) continue;
    if (!best || dist < best.dist || (dist === best.dist && candidate.length < best.name.length)) {
      best = { name, dist };
    }
  }
  if (!best) return null;
  const limit = Math.max(1, Math.min(3, Math.floor(best.name.length / 4)));
  return best.dist <= limit ? best.name : null;
};

const typedWords = (raw: string): string => raw.trim().toLowerCase().replace(/\s+/g, ' ');

/** True when a command of this device starts with the typed words. */
export const isIncompleteCommand = (raw: string, vendor: string): boolean => {
  const typed = typedWords(raw);
  if (!typed) return false;
  return namesFor(vendor).some((name) => {
    const candidate = name.toLowerCase();
    return candidate === typed || candidate.startsWith(`${typed} `);
  });
};

/** Lines added under the unrecognized-command error. */
export const unknownCommandHelp = (raw: string, context: CommandContext): string[] => {
  if (isIncompleteCommand(raw, context.profile.id)) {
    return ['This command is incomplete.'];
  }
  const lines = ['This simulator does not have that command.'];
  const nearest = nearestCommand(raw, context.profile.id);
  if (nearest) lines.push(`The nearest command on this device is: ${nearest}`);
  return lines;
};
