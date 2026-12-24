import { buildShareLink, decodeTopology, readShareHash } from '../../../features/share-link/domain/shareLink';
import { rebuildTopology } from '../../../features/workspace/domain/topologyRebuild';
import type { IdSource } from '../../../utils/runtime';

export const BASE = 'https://app.netsim.dev/';

export function sequentialIds(prefix: string): IdSource {
  let counter = 0;
  return () => {
    counter += 1;
    return `${prefix}-${counter}`;
  };
}

export const linkOf = (topology: unknown): string => {
  const link = buildShareLink(topology, BASE);
  if (!link.ok) throw new Error(link.error);
  return link.value.url;
};

export const open = (url: string) => {
  const hash = readShareHash(url.slice(url.indexOf('#')));
  if (hash === null || hash.kind !== 'topology') throw new Error('not a topology link');
  return decodeTopology(hash.payload, sequentialIds('new'));
};

export const opened = (topology: unknown) => {
  const result = open(linkOf(topology));
  if (!result.ok) throw new Error(result.error);
  return result.value;
};

/** Same data whatever the ids and the order of the keys. */
export function canonical(topology: unknown): unknown {
  const copy = rebuildTopology(topology, { ids: sequentialIds('n'), resetSession: true, removeSensitive: true });
  if (!copy.ok) throw new Error('invalid');
  return JSON.parse(JSON.stringify({ devices: copy.value.devices, cables: copy.value.cables }));
}
