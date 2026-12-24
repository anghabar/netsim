import { NetworkDevice, NetworkCable } from '../types/NetworkTypes';
import { networkOf } from './ipv4';

/** The network address of an IPv4 address and a prefix length (0 to 32); 0.0.0.0 when the input is not valid. */
export const getNetworkAddress = (ip: string, mask: number): string => networkOf(ip, mask) ?? '0.0.0.0';

export const getNextIp = (_network: string, _mask: number, _usedIps: string[], current?: string): string | null => {
  // Simple stub
  return current || null;
};

export const findPath = (_srcId: string, _dstId: string, _cables: NetworkCable[], _devices: NetworkDevice[], _vlan?: number): string[] | null => {
  // Simple stub
  return [];
};
