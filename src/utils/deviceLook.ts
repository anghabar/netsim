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
