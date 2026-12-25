import type { NetworkDevice } from '../types/NetworkTypes';
import { faceWidth } from './topology/faceplate';

/** Widths in pixels, at 100% zoom, of the device cards drawn on the canvas. */
export const CARD_WIDTH = { host: 150, router: 300, switch: 388 } as const;

/** Heights as rendered in the browser. A card takes its height from its content. */
export const CARD_HEIGHT = { host: 184, router: 132, switch: 132 } as const;

/** Copper ports are drawn in stacks of this size. A third stack makes the card wider. */
export const PORTS_PER_STACK = 12;

/** The one rule for card widths: the card component and the layout tests both use it. */
export function cardWidth(device: Pick<NetworkDevice, 'type' | 'vendor' | 'model' | 'ports'>): number {
  if (device.vendor === 'PC' || device.model === 'PC') return CARD_WIDTH.host;
  // As narrow as its sockets, but never narrower than its header needs.
  const least = device.type === 'Router' ? CARD_WIDTH.router : CARD_WIDTH.switch;
  return Math.max(least, faceWidth(device.ports ?? []));
}
