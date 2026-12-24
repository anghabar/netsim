import type { ICommand } from '../../store/slices/cli/commands/base/Command';
import { natCommands } from './cli/NatCommands';

export const featureCommands: readonly ICommand[] = [...natCommands];
