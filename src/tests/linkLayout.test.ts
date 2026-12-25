import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildQuickTopology } from '../features/quick-topologies/domain/buildQuickTopology';
import { QUICK_TOPOLOGIES } from '../features/quick-topologies/domain/catalog';
import { ALL_LABS } from '../data/labs';
import { deviceFactory } from '../store/slices/createTopologySlice';
import { buildLabTopology } from '../utils/labTopologyBuilder';
import { cardKind, crossedCards, layoutByLinks, layoutCard, layoutLinks } from '../utils/topology/linkLayout';
import type { NetworkCable, NetworkDevice } from '../types/NetworkTypes';
import { buildLab, readLab } from './features/guided-labs/fixtures';

const LAB_IDS = readdirSync(join(__dirname, '../../public/labs'))
  .filter((name) => name.endsWith('.json'))
  .map((name) => name.slice(0, -'.json'.length));

interface Topology {
  devices: NetworkDevice[];
  cables: NetworkCable[];
}

/** What a learner would find wrong on the map of one lab. */
function faults({ devices, cables }: Topology): string[] {
  const found: string[] = [];
  const cards = devices.map(layoutCard);
  const places = new Map(devices.map((d) => [d.id, d.position]));
  const name = (id: string) => devices.find((d) => d.id === id)!.hostname;
  cards.forEach((a, i) => {
    cards.slice(i + 1).forEach((b) => {
      const [pa, pb] = [places.get(a.id)!, places.get(b.id)!];
      if (pa.x < pb.x + b.width && pb.x < pa.x + a.width && pa.y < pb.y + b.height && pb.y < pa.y + a.height) {
        found.push(`${name(a.id)} covers ${name(b.id)}`);
      }
    });
  });
  for (const { link, card } of crossedCards(cards, layoutLinks(devices, cables), places)) {
    found.push(`cable ${name(link.a)}-${name(link.b)} crosses ${name(card)}`);
  }
  const centre = (device: NetworkDevice) => device.position.x + layoutCard(device).width / 2;
  for (const host of devices.filter((d) => cardKind(d) === 'host')) {
    const cable = cables.find((c) => c.sourceDeviceId === host.id || c.targetDeviceId === host.id);
    if (!cable) continue;
    const parentId = cable.sourceDeviceId === host.id ? cable.targetDeviceId : cable.sourceDeviceId;
    const parent = devices.find((d) => d.id === parentId)!;
    if (cardKind(parent) === 'host') continue;
    const own = Math.abs(centre(host) - centre(parent));
    for (const other of devices.filter((d) => cardKind(d) !== 'host' && d.id !== parentId)) {
      if (Math.abs(centre(host) - centre(other)) < own) found.push(`${host.hostname} is nearer ${other.hostname}`);
    }
    if (host.position.y <= parent.position.y && devices.some((d) => cardKind(d) === 'switch')) {
      found.push(`${host.hostname} is not below ${parent.hostname}`);
    }
  }
  const lowestRouter = Math.max(...devices.filter((d) => cardKind(d) === 'router').map((d) => d.position.y));
  for (const device of devices.filter((d) => cardKind(d) === 'switch')) {
    if (device.position.y <= lowestRouter) found.push(`${device.hostname} is not below the routers`);
  }
  return found;
}

describe('the map of a lab follows its cables', () => {
  it('reads all 33 guided labs', () => {
    expect(LAB_IDS).toHaveLength(33);
  });

  it.each(LAB_IDS)('%s', (id) => {
    expect(faults(buildLab(readLab(id)))).toEqual([]);
  });

  it.each(ALL_LABS.map((lab) => [lab.id, lab] as const))('scenario lab %s', (_id, lab) => {
    let next = 0;
    const built = buildLabTopology(lab, { ids: () => `id-${(next += 1)}`, random: () => 0.5 });
    expect(faults(built)).toEqual([]);
  });

  it('puts PC1 under SW1 and the other two under SW2 in the VLAN lab', () => {
    const { devices } = buildLab(readLab('vlans-and-trunks'));
    const x = (name: string) => devices.find((d) => d.hostname === name)!.position.x;
    expect(x('SW1')).toBeLessThan(x('SW2'));
    expect(x('PC1')).toBeLessThan(x('PC2'));
    expect(x('PC2')).toBeLessThan(x('PC3'));
  });

  it('sees a cable that crosses a card', () => {
    const card = (id: string) => ({ id, kind: 'switch' as const, width: 640, height: 426 });
    const places = new Map([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 800, y: 0 }],
      ['c', { x: 1600, y: 0 }],
    ]);
    const links = [{ a: 'a', aPort: 0, b: 'c', bPort: 0 }];
    expect(crossedCards(['a', 'b', 'c'].map(card), links, places).map((x) => x.card)).toEqual(['b']);
  });

  it('gives the same places every time', () => {
    const cards = [
      { id: 'r', kind: 'router' as const, width: 560, height: 323 },
      { id: 'h', kind: 'host' as const, width: 280, height: 374 },
    ];
    const links = [{ a: 'r', aPort: 0, b: 'h', bPort: 0 }];
    expect(layoutByLinks(cards, links)).toEqual(layoutByLinks(cards, links));
  });

  it('leaves the places of a quick topology as they are written', () => {
    let next = 0;
    const ids = () => `id-${(next += 1)}`;
    const definition = QUICK_TOPOLOGIES[0];
    const built = buildQuickTopology(definition, {
      ids,
      createDevice: (model, position) => deviceFactory(model, position, { ids, random: () => 0.5 }),
    });
    if (!built.ok) throw new Error(built.error.detail);
    expect(built.value.devices.map((d) => d.position)).toEqual(definition.nodes.map((n) => n.position));
  });
});
