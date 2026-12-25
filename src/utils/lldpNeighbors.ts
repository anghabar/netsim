import type { LldpNeighbor, NetworkCable, NetworkDevice } from '../types/NetworkTypes';
import { portLineUp } from './linkState';

const capabilitiesOf = (device: NetworkDevice): string => {
  if (device.type === 'Router') return 'R';
  if (device.type === 'Switch') return 'B';
  return '-';
};

/** Neighbours a device can see on links that are up at both ends. */
export function lldpNeighborsOf(
  device: NetworkDevice,
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): LldpNeighbor[] {
  const byId = new Map(devices.map((item) => [item.id, item]));
  const neighbors: LldpNeighbor[] = [];

  for (const cable of cables) {
    let localPortId: string | undefined;
    let remoteId: string | undefined;
    let remotePortId: string | undefined;
    if (cable.sourceDeviceId === device.id) {
      localPortId = cable.sourcePortId;
      remoteId = cable.targetDeviceId;
      remotePortId = cable.targetPortId;
    } else if (cable.targetDeviceId === device.id) {
      localPortId = cable.targetPortId;
      remoteId = cable.sourceDeviceId;
      remotePortId = cable.sourcePortId;
    } else {
      continue;
    }

    const local = device.ports.find((port) => port.id === localPortId);
    const remote = remoteId ? byId.get(remoteId) : undefined;
    const remotePort = remote?.ports.find((port) => port.id === remotePortId);
    if (!local || !remote || !remotePort) continue;
    if (!portLineUp(local, remotePort) || !portLineUp(remotePort, local)) continue;

    neighbors.push({
      id: cable.id,
      localPort: local.name,
      remoteDevice: remote.hostname,
      remotePort: remotePort.name,
      capabilities: capabilitiesOf(remote),
      chassisId: remote.macAddress,
    });
  }

  return neighbors;
}
