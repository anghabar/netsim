/**
 * VLAN names are stored on the device as a list of { id, name }, so that they are saved with the topology.
 * Cisco sets them with `name <text>` in VLAN view; Huawei with `description <text>` in VLAN view.
 */

import type { NetworkDevice } from '../../../types/NetworkTypes.js';

export const setVlanName = (device: NetworkDevice, vlan: number, name: string): void => {
  device.vlanNames = [...(device.vlanNames ?? []).filter((entry) => entry.id !== vlan), { id: vlan, name }];
};

/** The name shown for a VLAN: the stored name, or the default VLAN<id>. */
export const vlanNameOf = (device: NetworkDevice, vlan: number): string =>
  device.vlanNames?.find((entry) => entry.id === vlan)?.name ?? `VLAN${vlan}`;
