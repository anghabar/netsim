import type { NetworkCable, NetworkDevice, NetworkPort } from '../../../types/NetworkTypes';

export interface FaceplatePort {
    port: NetworkPort;
    linked: boolean;
}

/**
 * The ports a faceplate draws, in device order: every cabled port, then free
 * ones while there are slots left. A port is linked only when a cable ends on
 * that exact port.
 */
export function faceplatePorts(device: NetworkDevice, cables: readonly NetworkCable[], slots: number): FaceplatePort[] {
    const cabled = new Set<string>();
    for (const c of cables) {
        if (c.sourceDeviceId === device.id) cabled.add(c.sourcePortId);
        if (c.targetDeviceId === device.id) cabled.add(c.targetPortId);
    }
    let free = slots - device.ports.filter((p) => cabled.has(p.id)).length;
    return device.ports
        .filter((p) => cabled.has(p.id) || free-- > 0)
        .map((port) => ({ port, linked: cabled.has(port.id) }));
}
