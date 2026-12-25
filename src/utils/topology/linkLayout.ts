/**
 * Places the cards of a lab by their cables: routers in the top row, switches
 * under them and every host under the device it is cabled to. Pure: the same
 * cards and cables always give the same places.
 */
import type { NetworkCable, NetworkDevice } from '../../types/NetworkTypes';
import { CARD_HEIGHT, cardWidth } from '../cardSize';

export type CardKind = 'router' | 'switch' | 'host';

export interface LayoutCard {
  id: string;
  kind: CardKind;
  width: number;
  height: number;
}

/** A cable between two cards; `aPort` and `bPort` are the port positions in the port list of each card. */
export interface LayoutLink {
  a: string;
  aPort: number;
  b: string;
  bPort: number;
}

export interface Place {
  x: number;
  y: number;
}

export interface Rect extends Place {
  width: number;
  height: number;
}

const ORIGIN = 100;
export const HOST_GAP = 60;
export const COLUMN_GAP = 100;
/** Room between rows, also for the button that floats above a card when the map is zoomed out. */
export const ROW_GAP = 240;
/** More cabled devices than this are not reordered: the number of orders grows too fast. */
const MAX_REORDERED = 5;

/** Where a port is drawn inside its card, measured from the top left corner. */
export function portAnchor(card: Pick<LayoutCard, 'kind' | 'width'>, port: number): Place {
  if (card.kind === 'host') return { x: card.width / 2, y: 144 };
  if (card.kind === 'router') return { x: Math.min(134 + 50 * port, card.width - 40), y: 176 };
  if (port >= 24) return { x: card.width - 90, y: 194 };
  const stack = Math.floor(port / 12);
  return { x: Math.min(123 + 190 * stack + 29 * (port % 6), card.width - 40), y: port % 12 < 6 ? 194 : 224 };
}

/** The points of the curve React Flow draws between two ports that both leave their card upwards. */
export function cablePoints(from: Place, to: Place, steps = 48): Place[] {
  const offset = (distance: number): number => (distance >= 0 ? distance / 2 : 0.25 * 25 * Math.sqrt(-distance));
  const c1 = { x: from.x, y: from.y - offset(from.y - to.y) };
  const c2 = { x: to.x, y: to.y - offset(to.y - from.y) };
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return { x: a * from.x + b * c1.x + c * c2.x + d * to.x, y: a * from.y + b * c1.y + c * c2.y + d * to.y };
  });
}

const inside = (point: Place, rect: Rect): boolean =>
  point.x > rect.x && point.x < rect.x + rect.width && point.y > rect.y && point.y < rect.y + rect.height;

/** The cables that run across a card which is not one of their ends. */
export function crossedCards(
  cards: readonly LayoutCard[],
  links: readonly LayoutLink[],
  places: ReadonlyMap<string, Place>,
): { link: LayoutLink; card: string }[] {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const crossed: { link: LayoutLink; card: string }[] = [];
  for (const link of links) {
    const a = byId.get(link.a);
    const b = byId.get(link.b);
    const pa = places.get(link.a);
    const pb = places.get(link.b);
    if (!a || !b || !pa || !pb) continue;
    const start = portAnchor(a, link.aPort);
    const end = portAnchor(b, link.bPort);
    const points = cablePoints({ x: pa.x + start.x, y: pa.y + start.y }, { x: pb.x + end.x, y: pb.y + end.y });
    for (const card of cards) {
      if (card.id === link.a || card.id === link.b) continue;
      const place = places.get(card.id);
      if (!place) continue;
      const rect = { ...place, width: card.width, height: card.height };
      if (points.some((point) => inside(point, rect))) crossed.push({ link, card: card.id });
    }
  }
  return crossed;
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}

interface Column {
  devices: LayoutCard[];
  width: number;
}

interface Guest {
  card: LayoutCard;
  /** Port of the parent the host is cabled to: hosts stand in port order. */
  port: number;
}

const groupWidth = (guests: readonly Guest[]): number =>
  guests.reduce((sum, guest) => sum + guest.card.width, 0) + HOST_GAP * Math.max(0, guests.length - 1);

export function layoutByLinks(cards: readonly LayoutCard[], links: readonly LayoutLink[]): Map<string, Place> {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const backbone = cards.filter((card) => card.kind !== 'host');
  const guests = new Map<string, Guest[]>();
  const loose: LayoutCard[] = [];

  for (const card of cards) {
    if (card.kind !== 'host') continue;
    const link = links.find((l) => {
      const other = l.a === card.id ? l.b : l.b === card.id ? l.a : undefined;
      return other !== undefined && byId.get(other) !== undefined && byId.get(other)!.kind !== 'host';
    });
    if (!link) {
      loose.push(card);
      continue;
    }
    const parentIsA = link.b === card.id;
    const parent = parentIsA ? link.a : link.b;
    guests.set(parent, [...(guests.get(parent) ?? []), { card, port: parentIsA ? link.aPort : link.bPort }]);
  }
  for (const list of guests.values()) list.sort((x, y) => x.port - y.port);

  const linked = (x: string, y: string): boolean =>
    links.some((l) => (l.a === x && l.b === y) || (l.a === y && l.b === x));
  const rowHeight = (kind: CardKind): number =>
    Math.max(0, ...cards.filter((card) => card.kind === kind).map((card) => card.height));

  const routerRow = ORIGIN;
  const hasRouters = cards.some((card) => card.kind === 'router');
  const hasSwitches = cards.some((card) => card.kind === 'switch');
  const hasHosts = cards.some((card) => card.kind === 'host');
  const switchRow = hasRouters ? routerRow + rowHeight('router') + ROW_GAP : ORIGIN;
  const hostRow = hasSwitches ? switchRow + rowHeight('switch') + ROW_GAP : hasRouters ? switchRow : ORIGIN;
  // Without hosts, one switch of a loop may stand a row lower, so that no cable crosses the middle one.
  const lowerRow = switchRow + rowHeight('switch') + ROW_GAP;
  const lowerable: (string | null)[] = hasHosts
    ? [null]
    : [null, ...backbone.filter((card) => card.kind === 'switch').map((card) => card.id)];

  const place = (columns: readonly Column[], lowered: string | null): Map<string, Place> => {
    const places = new Map<string, Place>();
    let left = ORIGIN;
    for (const column of columns) {
      const centre = left + column.width / 2;
      for (const device of column.devices) {
        const y = device.kind === 'router' ? routerRow : device.id === lowered ? lowerRow : switchRow;
        places.set(device.id, { x: Math.round(centre - device.width / 2), y });
        const list = guests.get(device.id) ?? [];
        let x = centre - groupWidth(list) / 2;
        for (const guest of list) {
          places.set(guest.card.id, { x: Math.round(x), y: hostRow });
          x += guest.card.width + HOST_GAP;
        }
      }
      left += column.width + COLUMN_GAP;
    }
    for (const card of loose) {
      places.set(card.id, { x: left, y: hostRow });
      left += card.width + COLUMN_GAP;
    }
    return places;
  };

  const columnsOf = (order: readonly LayoutCard[], merges: number): Column[] | null => {
    const columns: Column[] = [];
    let bit = 0;
    for (let i = 0; i < order.length; i += 1) {
      const devices = [order[i]];
      const next = order[i + 1];
      // A router and the switch cabled to it may share a column, unless both have hosts below.
      if (next && next.kind !== order[i].kind && linked(order[i].id, next.id)) {
        const stack = (merges & (1 << bit)) !== 0;
        bit += 1;
        if (stack) {
          if ((guests.get(order[i].id)?.length ?? 0) > 0 && (guests.get(next.id)?.length ?? 0) > 0) return null;
          devices.push(next);
          i += 1;
        }
      }
      const width = Math.max(...devices.map((d) => Math.max(d.width, groupWidth(guests.get(d.id) ?? []))));
      columns.push({ devices, width });
    }
    return columns;
  };

  const orders = backbone.length > MAX_REORDERED ? [backbone] : permutations(backbone);
  let best: { score: number[]; places: Map<string, Place> } | null = null;
  const better = (a: number[], b: number[]): boolean => {
    const at = a.findIndex((value, i) => value !== b[i]);
    return at >= 0 && a[at] < b[at];
  };

  for (const order of orders) {
    for (let merges = 0; merges < 1 << Math.min(Math.max(order.length - 1, 0), 5); merges += 1) {
      const columns = columnsOf(order, merges);
      if (!columns) continue;
      for (const lowered of lowerable) {
        const places = place(columns, lowered);
        const width = Math.max(0, ...cards.map((card) => (places.get(card.id)?.x ?? 0) + card.width));
        const length = links.reduce(
          (sum, l) => sum + Math.abs((places.get(l.a)?.x ?? 0) - (places.get(l.b)?.x ?? 0)),
          0,
        );
        const score = [crossedCards(cards, links, places).length, width, lowered === null ? 0 : 1, length];
        if (!best || better(score, best.score)) best = { score, places };
      }
    }
  }
  return best?.places ?? place([], null);
}

export const cardKind = (device: Pick<NetworkDevice, 'type' | 'vendor' | 'model'>): CardKind =>
  device.vendor === 'PC' || device.model === 'PC' ? 'host' : device.type === 'Router' ? 'router' : 'switch';

export const layoutCard = (device: NetworkDevice): LayoutCard => {
  const kind = cardKind(device);
  return { id: device.id, kind, width: cardWidth(device), height: CARD_HEIGHT[kind] };
};

export function layoutLinks(devices: readonly NetworkDevice[], cables: readonly NetworkCable[]): LayoutLink[] {
  const port = (deviceId: string, portId: string): number =>
    Math.max(0, devices.find((d) => d.id === deviceId)?.ports.findIndex((p) => p.id === portId) ?? 0);
  return cables.map((c) => ({
    a: c.sourceDeviceId,
    aPort: port(c.sourceDeviceId, c.sourcePortId),
    b: c.targetDeviceId,
    bPort: port(c.targetDeviceId, c.targetPortId),
  }));
}

/** Moves the devices of a freshly built topology to their places. */
export function arrangeByLinks(devices: NetworkDevice[], cables: readonly NetworkCable[]): void {
  const places = layoutByLinks(devices.map(layoutCard), layoutLinks(devices, cables));
  for (const device of devices) device.position = places.get(device.id) ?? device.position;
}
