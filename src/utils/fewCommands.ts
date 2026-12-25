import type { NetworkDevice } from '../types/NetworkTypes';
import { getVendorProfile } from './cliProfiles';

/** The label of a device whose console knows only a small part of the commands. */
export const FEW_COMMANDS_LABEL = 'Few commands';

/**
 * MikroTik and Aruba consoles accept next to none of the basic commands (show
 * interfaces, set an address or a name, show routes, create a VLAN).
 */
export function hasFewCommands(device: Pick<NetworkDevice, 'vendor' | 'model'>): boolean {
  const { id } = getVendorProfile(device.vendor, device.model);
  return id === 'mikrotik' || id === 'aruba';
}
