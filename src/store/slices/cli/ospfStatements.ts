/** The OSPF network statements of a device, stored as `network` entries of `ospfLsdb`. */

import type { NetworkDevice } from '../../../types/NetworkTypes.js';
import { parseIpv4 } from '../../../utils/ipv4';

/**
 * Removes the statements that cover the same addresses as `network` and `wildcard`, only
 * those of `area` when it is given. Returns false when the device has no such statement.
 */
export const removeOspfNetwork = (
  device: NetworkDevice,
  network: string,
  wildcard: string,
  area?: string,
): boolean => {
  const wanted = parseIpv4(network);
  const wild = parseIpv4(wildcard);
  if (wanted === null || wild === null) return false;
  const before = device.ospfLsdb ?? [];
  const after = before.filter((entry) => {
    if (entry?.type !== 'network') return true;
    const address = parseIpv4(String(entry.network));
    const mask = parseIpv4(String(entry.wildcard));
    if (address === null || mask !== wild || (((address ^ wanted) & ~wild) >>> 0) !== 0) return true;
    return area !== undefined && Number(entry.area) !== Number(area);
  });
  if (after.length === before.length) return false;
  device.ospfLsdb = after;
  return true;
};
