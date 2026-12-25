import type { NetworkCable, NetworkDevice, NetworkPort } from '../../../types/NetworkTypes';

export interface FaceplatePort {
    port: NetworkPort;
    linked: boolean;
}

/**
 * The ports a faceplate draws, in device order: every cabled port, then free
 * ones while there are slots left. A port is linked only when a cable ends on
 * that exact port and neither end is shut down.
 */
export function faceplatePorts(
    device: NetworkDevice,
    cables: readonly NetworkCable[],
    slots: number,
    devices: readonly NetworkDevice[] = [],
): FaceplatePort[] {
    const shut = (deviceId: string, portId: string): boolean =>
        devices.find((d) => d.id === deviceId)?.ports.find((p) => p.id === portId)?.config?.enabled === false;
    const cabled = new Set<string>();
    const dark = new Set<string>();
    for (const c of cables) {
        if (c.sourceDeviceId === device.id) {
            cabled.add(c.sourcePortId);
            if (shut(c.targetDeviceId, c.targetPortId)) dark.add(c.sourcePortId);
        }
        if (c.targetDeviceId === device.id) {
            cabled.add(c.targetPortId);
            if (shut(c.sourceDeviceId, c.sourcePortId)) dark.add(c.targetPortId);
        }
    }
    let free = slots - device.ports.filter((p) => cabled.has(p.id)).length;
    return device.ports
        .filter((p) => cabled.has(p.id) || free-- > 0)
        .map((port) => ({ port, linked: cabled.has(port.id) && !dark.has(port.id) && port.config?.enabled !== false }));
}
