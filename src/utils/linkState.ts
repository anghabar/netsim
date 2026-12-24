import type { NetworkPort } from '../types/NetworkTypes';

/**
 * Whether a physical port carries traffic: cabled (status up), not shut down,
 * and the port at the other end of the cable not shut down either.
 */
export function portLineUp(port: NetworkPort, peer?: NetworkPort): boolean {
  return port.status === 'up' && port.config.enabled !== false && peer?.config.enabled !== false;
}
