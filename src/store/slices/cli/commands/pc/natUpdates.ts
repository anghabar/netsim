import type { NetworkDevice } from '../../../../../types/NetworkTypes';
import type { Probe } from '../../../../../features/guided-labs/domain/l3';

/**
 * Collects the NAT tables a console packet filled, as device updates, so that
 * `show ip nat translations` on the router lists what the traffic created.
 */
export function natRecorder(devices: readonly NetworkDevice[]): {
  onNat: NonNullable<Probe['onNat']>;
  updates: Map<string, NetworkDevice>;
} {
  const updates = new Map<string, NetworkDevice>();
  return {
    updates,
    onNat: (deviceId, ipNat) => {
      const device = devices.find((d) => d.id === deviceId);
      if (device) updates.set(deviceId, { ...device, ipNat });
    },
  };
}
