import type { NetworkDevice, NetworkPort } from '../types/NetworkTypes';

/** A port without a cable is only unused. "Down" is kept for a cable that does not work. */
export type PortState = 'up' | 'down' | 'unused';

export const portState = (port: Pick<NetworkPort, 'status' | 'connectedCableId'>): PortState =>
  port.status === 'up' ? 'up' : port.connectedCableId ? 'down' : 'unused';

/** A card raises its alarm for a loop, or for a cabled port that is down. */
export const hasPortAlarm = (ports: NetworkDevice['ports']): boolean =>
  ports.some((port) => Boolean((port as { loopDetected?: boolean })?.loopDetected) || portState(port) === 'down');
