import { carriesVlan } from './linkState';
import type { NetworkDevice, NetworkPort } from '../types/NetworkTypes';
import { portState } from './portState';

/** Which drawing and which header colour a device card gets. */
export type DeviceKind = 'router' | 'switch' | 'pc' | 'ap' | 'phone';

export function deviceKind(device: Pick<NetworkDevice, 'type' | 'vendor' | 'model'>): DeviceKind {
  if (device.type === 'Router') return 'router';
  if (device.vendor === 'PC' || device.model === 'PC') return 'pc';
  if (device.model === 'AP-POE') return 'ap';
  if (device.model === 'PHONE-VOIP') return 'phone';
  return 'switch';
}

/** How the socket of a port is drawn. Each state has its own shape, not only its own colour. */
export type SocketState = 'up' | 'down' | 'shut' | 'nopower' | 'idle';

export function socketState(
  port: Pick<NetworkPort, 'status' | 'connectedCableId' | 'poePowered'> & { config?: { enabled?: boolean } },
): SocketState {
  if (port.poePowered === false) return 'nopower';
  if (port.config?.enabled === false) return 'shut';
  const state = portState(port);
  return state === 'unused' ? 'idle' : state;
}

/** The face of a PC: awake with a link, worried with a cable that does not work, asleep without one. */
export type PcFace = 'up' | 'down' | 'off';

export function pcFace(ports: NetworkDevice['ports']): PcFace {
  const states = ports.map(portState);
  if (states.includes('down')) return 'down';
  return states.includes('up') ? 'up' : 'off';
}

export type CableState = 'up' | 'blocked' | 'down';

/**
 * Down when either port is down. Blocked between two switches when both ends are
 * up and no VLAN passes through both of them.
 */
export function cableState(
  a: NetworkDevice | undefined,
  aPort: string | undefined,
  b: NetworkDevice | undefined,
  bPort: string | undefined,
): CableState {
  const one = a?.ports.find((port) => port.id === aPort);
  const other = b?.ports.find((port) => port.id === bPort);
  if (one?.status === 'down' || other?.status === 'down') return 'down';
  if (!a || !b || !one || !other || a.type !== 'Switch' || b.type !== 'Switch') return 'up';
  if (a.vendor === 'PC' || b.vendor === 'PC') return 'up';
  const isUp = (port: NetworkPort) => port.status === 'up';
  // Sets, so that a file with very long VLAN lists costs one pass over them and no more.
  const known = (device: NetworkDevice, port: NetworkPort) => ({
    vlans: new Set(device.vlans ?? []),
    allowed: new Set(port.config?.allowedVlans ?? []),
  });
  const ofA = known(a, one);
  const ofB = known(b, other);
  for (const vlan of new Set([1, ...ofA.vlans])) {
    if (carriesVlan(a, one, vlan, isUp, ofA) && carriesVlan(b, other, vlan, isUp, ofB)) return 'up';
  }
  return 'blocked';
}
