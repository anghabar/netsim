import type { SwitchModel } from '../../../types/NetworkTypes';
import { CARD_HEIGHT, CARD_WIDTH } from '../../../utils/cardSize';
import type { QuickTopologyDefinition, QuickTopologyNode } from './types';

/**
 * Built-in starter topologies. Pure data: the builder turns a definition into
 * devices and cables. Only hosts are addressed; switch and router
 * configuration is left to the user.
 */

const ACCESS_SWITCH: SwitchModel = 'Huawei-S5700-28TP';
const EDGE_ROUTER: SwitchModel = 'Huawei-AR617';
const HOST: SwitchModel = 'PC';
const HOST_PREFIX = 24;

// Card slots, derived from the drawn card sizes so that cards never overlap.
const CARD_GAP = 120;
const ROW_GAP = 100;
/** Distance between the two hosts under one switch. */
const HOST_PITCH = CARD_WIDTH.host + 160;
const SWITCH_PITCH = Math.max(CARD_WIDTH.switch, HOST_PITCH + CARD_WIDTH.host) + CARD_GAP;

// Column centres.
// Far enough in for the two hosts under the first switch.
const LEFT = Math.max(CARD_WIDTH.switch, HOST_PITCH + CARD_WIDTH.host) / 2;
const RIGHT = LEFT + SWITCH_PITCH;
const MIDDLE = (LEFT + RIGHT) / 2;

const switchX = (centre: number): number => centre - CARD_WIDTH.switch / 2;
const routerX = (centre: number): number => centre - CARD_WIDTH.router / 2;
const hostX = (centre: number): number => centre - CARD_WIDTH.host / 2;

// Row tops.
const TOP = 80;
const SECOND = TOP + CARD_HEIGHT.switch + ROW_GAP;
const THIRD = SECOND + CARD_HEIGHT.switch + ROW_GAP;

const node = (ref: string, model: SwitchModel, x: number, y: number): QuickTopologyNode => ({
  ref,
  model,
  hostname: ref,
  position: { x, y },
});

const host = (ref: string, x: number, y: number, ip: string, gateway?: string): QuickTopologyNode => ({
  ...node(ref, HOST, x, y),
  address: gateway === undefined ? { ip, prefix: HOST_PREFIX } : { ip, prefix: HOST_PREFIX, gateway },
});

function freezeDeep<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    const members: unknown[] = Object.values(value);
    for (const member of members) freezeDeep(member);
  }
  return value;
}

export const QUICK_TOPOLOGIES: readonly QuickTopologyDefinition[] = freezeDeep([
  {
    id: 'single-switch-lan',
    title: 'Single-switch LAN',
    summary: 'One access switch and two PCs in the same subnet, ready for a first ping.',
    nodes: [
      node('SW1', ACCESS_SWITCH, switchX(LEFT), TOP),
      host('PC1', hostX(LEFT - HOST_PITCH / 2), SECOND, '192.0.2.10'),
      host('PC2', hostX(LEFT + HOST_PITCH / 2), SECOND, '192.0.2.11'),
    ],
    links: [
      { from: 'SW1', to: 'PC1' },
      { from: 'SW1', to: 'PC2' },
    ],
  },
  {
    id: 'routed-campus',
    title: 'Routed campus',
    summary:
      'One router, two access switches and four PCs in two subnets. Router interfaces are left for you to configure.',
    nodes: [
      node('R1', EDGE_ROUTER, routerX(MIDDLE), TOP),
      node('SW1', ACCESS_SWITCH, switchX(LEFT), SECOND),
      node('SW2', ACCESS_SWITCH, switchX(RIGHT), SECOND),
      host('PC1', hostX(LEFT - HOST_PITCH / 2), THIRD, '192.0.2.10', '192.0.2.1'),
      host('PC2', hostX(LEFT + HOST_PITCH / 2), THIRD, '192.0.2.11', '192.0.2.1'),
      host('PC3', hostX(RIGHT - HOST_PITCH / 2), THIRD, '198.51.100.10', '198.51.100.1'),
      host('PC4', hostX(RIGHT + HOST_PITCH / 2), THIRD, '198.51.100.11', '198.51.100.1'),
    ],
    links: [
      { from: 'R1', to: 'SW1' },
      { from: 'R1', to: 'SW2' },
      { from: 'SW1', to: 'PC1' },
      { from: 'SW1', to: 'PC2' },
      { from: 'SW2', to: 'PC3' },
      { from: 'SW2', to: 'PC4' },
    ],
  },
  {
    id: 'switch-triangle',
    title: 'Switch triangle',
    summary: 'Three switches in a loop with a PC on two of them, for spanning tree practice.',
    nodes: [
      node('SW1', ACCESS_SWITCH, switchX(MIDDLE), TOP),
      node('SW2', ACCESS_SWITCH, switchX(LEFT), SECOND),
      node('SW3', ACCESS_SWITCH, switchX(RIGHT), SECOND),
      host('PC1', hostX(LEFT), THIRD, '192.0.2.10'),
      host('PC2', hostX(RIGHT), THIRD, '192.0.2.20'),
    ],
    links: [
      { from: 'SW1', to: 'SW2' },
      { from: 'SW2', to: 'SW3' },
      { from: 'SW3', to: 'SW1' },
      { from: 'SW2', to: 'PC1' },
      { from: 'SW3', to: 'PC2' },
    ],
  },
  {
    id: 'two-sites',
    title: 'Two routed sites',
    summary:
      'Two routers back to back, each with a switch and a PC, for static routing or OSPF practice. Router interfaces are left for you to configure.',
    nodes: [
      node('R1', EDGE_ROUTER, routerX(LEFT), TOP),
      node('R2', EDGE_ROUTER, routerX(RIGHT), TOP),
      node('SW1', ACCESS_SWITCH, switchX(LEFT), SECOND),
      node('SW2', ACCESS_SWITCH, switchX(RIGHT), SECOND),
      host('PC1', hostX(LEFT), THIRD, '192.0.2.10', '192.0.2.1'),
      host('PC2', hostX(RIGHT), THIRD, '198.51.100.10', '198.51.100.1'),
    ],
    links: [
      { from: 'R1', to: 'R2' },
      { from: 'R1', to: 'SW1' },
      { from: 'R2', to: 'SW2' },
      { from: 'SW1', to: 'PC1' },
      { from: 'SW2', to: 'PC2' },
    ],
  },
]);

const MAX_ID_LENGTH = 40;

/** Looks an id up among the given definitions only; anything else is `undefined`. */
export function findQuickTopology(
  id: string,
  catalog: readonly QuickTopologyDefinition[] = QUICK_TOPOLOGIES,
): QuickTopologyDefinition | undefined {
  if (typeof id !== 'string' || id.length === 0 || id.length > MAX_ID_LENGTH) return undefined;
  return catalog.find((definition) => definition.id === id);
}
