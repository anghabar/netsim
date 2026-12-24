import type { NetworkDevice } from '../types/NetworkTypes';

/** Widths in pixels, at 100% zoom, of the device cards drawn on the canvas. */
export const CARD_WIDTH = { host: 280, router: 560, switch: 640, switchSfp: 820, switchWide: 880 } as const;

/** Heights as rendered in the browser. A card takes its height from its content. */
export const CARD_HEIGHT = { host: 394, router: 323, switch: 426 } as const;

/** Copper ports are drawn in stacks of this size. A third stack makes the card wider. */
export const PORTS_PER_STACK = 12;

/** The one rule for card widths: the card component and the layout tests both use it. */
export function cardWidth(device: Pick<NetworkDevice, 'type' | 'vendor' | 'model' | 'ports'>): number {
  if (device.vendor === 'PC' || device.model === 'PC') return CARD_WIDTH.host;
  if (device.type === 'Router') return CARD_WIDTH.router;
  if (device.model === 'NS-Switch-L3-24SFP') return CARD_WIDTH.switchSfp;
  const copper = (device.ports ?? []).filter((port) => port?.type === 'RJ45').length;
  return Math.ceil(copper / PORTS_PER_STACK) > 2 ? CARD_WIDTH.switchWide : CARD_WIDTH.switch;
}
