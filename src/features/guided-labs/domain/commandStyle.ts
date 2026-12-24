import type { SwitchModel } from '../../../types/NetworkTypes';
import { getVendorProfile, type CliVendorProfileId } from '../../../utils/cliProfiles';
import type { GuidedLab } from './types';

/** The two command styles a learner meets in the guided labs. */
export type CommandStyle = 'ios' | 'vrp';

export const COMMAND_STYLE_LABEL: Record<CommandStyle, string> = {
  ios: 'IOS commands',
  vrp: 'VRP commands',
};

const STYLE_OF_PROFILE: Partial<Record<CliVendorProfileId, CommandStyle>> = {
  cisco: 'ios',
  huawei: 'vrp',
};

/**
 * The command styles a lab uses, worked out from the device models of the lab
 * (a PC has no command style). Lab files do not declare it.
 */
export function commandStylesOf(lab: Pick<GuidedLab, 'setup'>): CommandStyle[] {
  const found = new Set<CommandStyle>();
  for (const device of lab.setup.devices) {
    if (device.model === 'PC') continue;
    const style = STYLE_OF_PROFILE[getVendorProfile(undefined, device.model as SwitchModel).id];
    if (style !== undefined) found.add(style);
  }
  return (['ios', 'vrp'] as const).filter((style) => found.has(style));
}
