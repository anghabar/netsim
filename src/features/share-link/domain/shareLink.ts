import { deflateSync, Inflate, strToU8 } from 'fflate';
import { err, isRecord, ok, parseJsonText, type Result } from '../../../utils/guards';
import type { IdSource } from '../../../utils/runtime';
import { LAB_LISTINGS } from '../../guided-labs/domain/catalog';
import { topologyImportProblem } from '../../workspace/domain/importProblem';
import { rebuildTopology } from '../../workspace/domain/topologyRebuild';
import type { TopologyData } from '../../workspace/domain/workspaceModel';
import { BAD, shapeTopology } from './linkShape';

/**
 * Links that carry a network in the part of the address after `#`, which
 * browsers do not send to the server:
 *
 *   #t=1.<base64url of raw DEFLATE of the JSON {devices, cables}>
 *   #lab=<id of a guided lab of this build>
 */

export const LINK_VERSION = 1;

export const SHARE_LIMITS = {
  /** Longest link that is written or read. */
  maxLinkLength: 32000,
  /** Above this some chat apps refuse to send it as one message. */
  longLinkLength: 2000,
  /** Largest JSON a link may unpack to. */
  maxJsonBytes: 2000000,
} as const;

/** Compressed bytes handed to the decompressor at a time; bounds how far it can overshoot. */
const INFLATE_STEP = 256;

export type ShareLinkError =
  | 'too-large'
  | 'damaged'
  | 'newer-version'
  | 'invalid-topology'
  | 'empty-topology'
  | 'unknown-lab'
  | 'duplicate-id'
  | 'missing-port'
  | 'unknown-model';

const MESSAGES: Record<ShareLinkError, string> = {
  'too-large': 'This network is too big for a link. Use "Export" and send the file instead.',
  damaged: 'This link is damaged, cut or incomplete. Ask for it again, or ask for the exported file. The network was not changed.',
  'newer-version': 'This link was made by a newer version of NetSim. Reload the page or update your copy. The network was not changed.',
  'invalid-topology': 'This link does not hold a valid network and was not used. The network was not changed.',
  'empty-topology': 'Add at least one device first.',
  'unknown-lab': 'This link points to a lab that this version of NetSim does not have.',
  'duplicate-id': 'Two devices, ports or cables in this link share the same id. The network was not changed.',
  'missing-port': 'A cable in this link points to a port that does not exist. The network was not changed.',
  'unknown-model': 'A device in this link uses a model that this version of NetSim does not have. The network was not changed.',
};

export const describeShareError = (error: ShareLinkError): string => MESSAGES[error];

export interface ShareLink {
  url: string;
  /** Passwords and similar values that were left out. */
  secretsLeftOut: number;
  /** Devices whose container settings were left out. */
  containerSettingsLeftOut: number;
}

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (text: string): Uint8Array | null => {
  if (!/^[A-Za-z0-9_-]+$/.test(text) || text.length % 4 === 1) return null;
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

/** Compresses a JSON text into the payload of a `#t=` link. */
export const packPayload = (json: string): string => toBase64Url(deflateSync(strToU8(json), { level: 9 }));

/** Decompresses, giving up as soon as the output passes the limit. */
function inflateBounded(data: Uint8Array, maxBytes: number): Result<Uint8Array, 'too-large' | 'damaged'> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  let finished = false;
  const inflate = new Inflate((chunk, final) => {
    total += chunk.length;
    if (total <= maxBytes) chunks.push(chunk);
    finished = final;
  });
  try {
    for (let at = 0; at < data.length && total <= maxBytes; at += INFLATE_STEP) {
      const end = Math.min(at + INFLATE_STEP, data.length);
      inflate.push(data.subarray(at, end), end === data.length);
    }
  } catch {
    return err('damaged');
  }
  if (total > maxBytes) return err('too-large');
  if (!finished) return err('damaged');
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return ok(out);
}

/**
 * Builds the link of a network. Ids are shortened, console output and CLI
 * state are cleared, and secrets are never included.
 */
export function buildShareLink(topology: unknown, baseUrl: string): Result<ShareLink, ShareLinkError> {
  let next = 0;
  const shortIds: IdSource = () => {
    next += 1;
    // "~" keeps these apart from real values such as the trunk number "1".
    return `~${next.toString(36)}`;
  };
  const rebuilt = rebuildTopology(topology, { ids: shortIds, resetSession: true, removeSensitive: true });
  if (!rebuilt.ok) return rebuilt;
  if (rebuilt.value.devices.length === 0) return err('empty-topology');
  const shaped = shapeTopology({ devices: rebuilt.value.devices, cables: rebuilt.value.cables });
  if (shaped === BAD) return err('invalid-topology');
  const json = JSON.stringify(shaped);
  if (strToU8(json).length > SHARE_LIMITS.maxJsonBytes) return err('too-large');
  const url = `${baseUrl.split('#')[0]}#t=${LINK_VERSION}.${packPayload(json)}`;
  if (url.length > SHARE_LIMITS.maxLinkLength) return err('too-large');
  return ok({
    url,
    secretsLeftOut: rebuilt.value.sensitiveCount,
    containerSettingsLeftOut: rebuilt.value.devices.filter((device) => device.containerlab !== undefined).length,
  });
}

export type ShareHash =
  | { kind: 'topology'; payload: string }
  | { kind: 'lab'; id: string }
  | { kind: 'error'; error: ShareLinkError };

const isListedLab = (id: string): boolean => LAB_LISTINGS.some((lab) => lab.id === id);

/** `null` when the address is not a share link at all. */
export function readShareHash(hash: string): ShareHash | null {
  const isTopology = hash.startsWith('#t=');
  if (!isTopology && !hash.startsWith('#lab=')) return null;
  if (hash.length > SHARE_LIMITS.maxLinkLength) return { kind: 'error', error: 'too-large' };
  if (!isTopology) {
    const id = hash.slice('#lab='.length);
    return isListedLab(id) ? { kind: 'lab', id } : { kind: 'error', error: 'unknown-lab' };
  }
  const match = /^#t=([1-9][0-9]{0,3})\.(.*)$/.exec(hash);
  if (match === null) return { kind: 'error', error: 'damaged' };
  if (Number(match[1]) !== LINK_VERSION) return { kind: 'error', error: 'newer-version' };
  return { kind: 'topology', payload: match[2] };
}

/** Reads the payload of a `#t=` link: untrusted from the first byte to the last. */
export function decodeTopology(payload: string, ids: IdSource): Result<TopologyData, ShareLinkError> {
  if (payload.length > SHARE_LIMITS.maxLinkLength) return err('too-large');
  const packed = fromBase64Url(payload);
  if (packed === null) return err('damaged');
  const unpacked = inflateBounded(packed, SHARE_LIMITS.maxJsonBytes);
  if (!unpacked.ok) return unpacked;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(unpacked.value);
  } catch {
    return err('damaged');
  }
  const json = parseJsonText(text, { maxBytes: SHARE_LIMITS.maxJsonBytes });
  if (!json.ok) return err(json.error === 'too-large' ? 'too-large' : 'damaged');
  if (!isRecord(json.value)) return err('invalid-topology');
  const shaped = shapeTopology(json.value);
  if (shaped === BAD) return err(topologyImportProblem(json.value) ?? 'invalid-topology');
  const problem = topologyImportProblem(shaped);
  if (problem !== null) return err(problem);
  const rebuilt = rebuildTopology(shaped, { ids, resetSession: true, removeSensitive: true });
  if (!rebuilt.ok) return rebuilt;
  if (rebuilt.value.devices.length === 0) return err('invalid-topology');
  return ok({ devices: rebuilt.value.devices, cables: rebuilt.value.cables });
}
