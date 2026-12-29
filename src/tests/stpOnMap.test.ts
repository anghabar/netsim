import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CableNameTags } from '../components/edges/CableNameTags';
import { PortStpStatus } from '../components/Inspector/PortStpStatus';
import { parseGuidedLab } from '../features/guided-labs/domain/guards';
import type { GuidedLab } from '../features/guided-labs/domain/types';
import { spanningTreeView, stpPortView } from '../store/slices/cli/stpPortView';
import { edgeEnds, PORT_SIZE, type CableEnd } from '../utils/topology/cableRoute';
import { placeLabels, type CableLabel, type PlacedLabel } from '../utils/topology/cableNames';
import {
  blockedPortsOnMap,
  portAccessibleName,
  portIsStpBlocked,
  portStpOnMap,
  stpBlockText,
} from '../utils/stpMap';
import { buildLab, readLab, type Built } from './features/guided-labs/fixtures';

const device = (built: Built, hostname: string) => {
  const found = built.devices.find((item) => item.hostname === hostname);
  if (!found) throw new Error(`missing ${hostname}`);
  return found;
};

const portOf = (built: Built, hostname: string, name: string) => {
  const found = device(built, hostname).ports.find((item) => item.name === name);
  if (!found) throw new Error(`missing ${hostname} ${name}`);
  return found;
};

async function triangle(stp: boolean): Promise<Built> {
  const built = buildLab(readLab('spanning-tree-root'));
  if (!stp) return built;
  for (const item of built.devices) {
    if (item.hostname === 'SW1' || item.hostname === 'SW2' || item.hostname === 'SW3') item.stpEnabled = true;
  }
  device(built, 'SW2').stpPriority = 0;
  return built;
}

function customLab(devices: GuidedLab['setup']['devices'], links: GuidedLab['setup']['links']): Built {
  const parsed = parseGuidedLab({
    formatVersion: 1,
    id: 'stp-on-map',
    title: 'Spanning tree on the map',
    level: 'beginner',
    minutes: 10,
    summary: 'Switches in a loop.',
    objectives: ['See the port spanning tree blocks'],
    setup: { devices, links, ports: [] },
    tasks: [
      {
        id: 'stp-on',
        title: 'Turn spanning tree on',
        description: 'Enable spanning tree on the first switch.',
        hints: ['Use system view.'],
        criteria: [{ type: 'stp-enabled', device: devices[0].name, label: 'Spanning tree is on' }],
      },
    ],
  });
  if (!parsed.ok) throw new Error(`lab invalid at ${parsed.error.path}`);
  return buildLab(parsed.value);
}

function dropCable(built: Built, hostA: string, portA: string, hostB: string, portB: string): void {
  const left = portOf(built, hostA, portA);
  const right = portOf(built, hostB, portB);
  built.cables = built.cables.filter((cable) => cable.sourcePortId !== left.id && cable.targetPortId !== left.id);
  left.status = 'down';
  left.connectedCableId = null;
  right.status = 'down';
  right.connectedCableId = null;
}

function discardingOnConsole(built: Built): string[] {
  const view = spanningTreeView(built.devices, built.cables);
  const names: string[] = [];
  for (const item of built.devices) {
    for (const port of item.ports) {
      if (stpPortView(view, item, port).state === 'discarding') names.push(`${item.hostname}:${port.name}`);
    }
  }
  return names.sort();
}

/** The label a cable gives for one of its ends, as SmartEdge does. */
const end = (key: string, at: CableEnd, text: string, stpBlocked: boolean): CableLabel => {
  const up = at.y === at.cardTop;
  return { key, x: at.x, y: up ? at.y : at.y + PORT_SIZE, text, side: up ? 'up' : 'down', stpBlocked };
};

type Box = Pick<PlacedLabel, 'left' | 'top' | 'width' | 'height'>;
const apart = (a: Box, b: Box): boolean =>
  a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;

describe('spanning tree on the map', () => {
  it('marks only the blocked end, and only while spanning tree is on', async () => {
    const on = await triangle(true);
    const sw3 = device(on, 'SW3');
    const blocked = portOf(on, 'SW3', 'GE0/0/2');
    const open = portOf(on, 'SW3', 'GE0/0/1');
    expect(portIsStpBlocked(on.devices, on.cables, sw3.id, blocked.id)).toBe(true);
    expect(portIsStpBlocked(on.devices, on.cables, sw3.id, open.id)).toBe(false);
    expect(portStpOnMap(on.devices, on.cables, sw3, blocked)).toEqual({ role: 'alternate', state: 'discarding' });
    expect(portAccessibleName(on.devices, on.cables, sw3, blocked)).toBe('GE0/0/2, alternate, discarding');
    expect(stpBlockText('SW3', 'GE0/0/2')).toBe('Spanning tree blocks GE0/0/2 on SW3');
    expect(blockedPortsOnMap(on.devices, on.cables)).toEqual(discardingOnConsole(on));

    const off = await triangle(false);
    const sw3Off = device(off, 'SW3');
    const blockedOff = portOf(off, 'SW3', 'GE0/0/2');
    expect(portIsStpBlocked(off.devices, off.cables, sw3Off.id, blockedOff.id)).toBe(false);
    expect(portStpOnMap(off.devices, off.cables, sw3Off, blockedOff)).toBeNull();
    expect(portAccessibleName(off.devices, off.cables, sw3Off, blockedOff)).toBe('GE0/0/2');
  });

  it('moves the blocked port of a ring of three switches when a cable goes away', async () => {
    const ring = await triangle(true);
    expect(blockedPortsOnMap(ring.devices, ring.cables)).toEqual(['SW3:GE0/0/2']);
    expect(blockedPortsOnMap(ring.devices, ring.cables)).toEqual(discardingOnConsole(ring));

    dropCable(ring, 'SW1', 'GE0/0/2', 'SW3', 'GE0/0/2');
    expect(portIsStpBlocked(ring.devices, ring.cables, device(ring, 'SW3').id, portOf(ring, 'SW3', 'GE0/0/2').id)).toBe(false);
    expect(blockedPortsOnMap(ring.devices, ring.cables)).toEqual([]);
    expect(blockedPortsOnMap(ring.devices, ring.cables)).toEqual(discardingOnConsole(ring));

    const again = await triangle(true);
    dropCable(again, 'SW2', 'GE0/0/2', 'SW3', 'GE0/0/1');
    expect(blockedPortsOnMap(again.devices, again.cables)).not.toEqual(['SW3:GE0/0/2']);
    expect(blockedPortsOnMap(again.devices, again.cables)).toEqual(discardingOnConsole(again));
  });

  it('names a backup port the same way display stp does', () => {
    const built = customLab(
      [{ name: 'SW1', model: 'Huawei-S5700-28TP' }],
      [{ from: 'SW1:GE0/0/2', to: 'SW1:GE0/0/10' }],
    );
    device(built, 'SW1').stpEnabled = true;
    const sw1 = device(built, 'SW1');
    const backup = portOf(built, 'SW1', 'GE0/0/10');
    expect(portIsStpBlocked(built.devices, built.cables, sw1.id, backup.id)).toBe(true);
    expect(portStpOnMap(built.devices, built.cables, sw1, backup)).toEqual({ role: 'backup', state: 'discarding' });
    expect(portAccessibleName(built.devices, built.cables, sw1, backup)).toBe('GE0/0/10, backup, discarding');
    expect(blockedPortsOnMap(built.devices, built.cables)).toEqual(discardingOnConsole(built));
  });

  it('puts the circle on the cable, just outside the card, at one size on screen', () => {
    const [from, to] = edgeEnds(
      { x: 40, y: 80, cardTop: 40, cardBottom: 160 },
      { x: 220, y: 280, cardTop: 220, cardBottom: 340 },
    );
    expect(from.down).toBe(true);
    for (const zoom of [1.15, 1, 0.2]) {
      const [down] = placeLabels([end('a', from, 'GE0/0/2', true)], zoom);
      const [up] = placeLabels([end('b', to, 'GE0/0/1', true)], zoom);
      for (const [tag, x] of [[down, from.x], [up, to.x]] as const) {
        expect(tag.mark?.x).toBe(x);
        expect((tag.mark?.size ?? 0) * zoom).toBeCloseTo(11);
        expect(tag.height * zoom).toBeCloseTo(14);
      }
      // Below the bottom of the upper card, above the top of the lower one.
      expect(down.mark!.y - down.mark!.size / 2).toBeGreaterThan(160);
      expect(up.mark!.y + up.mark!.size / 2).toBeLessThan(220);
    }
  });

  // Ports 1 and 2 of a switch: their cables are drawn 3 map units apart.
  it.each([
    ['upwards', false],
    ['downwards from a column that is not the first', true],
  ])('ties the word to the blocked port and covers no name, cables leaving %s', (_, down) => {
    for (const x of [40, 232]) {
      for (const zoom of [1.15, 1, 0.6, 0.25, 0.2]) {
        const ends = [x, x + 3, x + 24, x + 27].map((at) => {
          const [from] = edgeEnds(
            { x: at, y: 100, cardTop: 40, cardBottom: 160 },
            { x: at + 300, y: 300, cardTop: down ? 240 : 40, cardBottom: down ? 360 : 160 },
          );
          expect(Boolean(from.down)).toBe(down);
          return from;
        });
        for (const blocked of [0, 1, 2, 3]) {
          const labels = ends.map((cableEnd, i) => end(`${i}:a`, cableEnd, `GE0/0/${i + 1}`, i === blocked));
          const placed = placeLabels(labels, zoom);
          const tags = placed.filter((label) => label.mark);
          expect(tags).toHaveLength(1);
          expect(tags[0].key).toBe(`${blocked}:a`);
          expect([`GE0/0/${blocked + 1} blocked`, `G0/0/${blocked + 1} blocked`]).toContain(tags[0].text);
          const mark = tags[0].mark!;
          const circle = { left: mark.x - mark.size / 2, top: mark.y - mark.size / 2, width: mark.size, height: mark.size };
          for (const label of placed) {
            expect(apart(circle, label)).toBe(true);
            if (label !== tags[0]) expect(apart(tags[0], label)).toBe(true);
          }
        }
      }
    }
  });

  it('keeps the tag between the edges of the cards, where the whole map shows it', () => {
    const [at] = edgeEnds({ x: 900, y: 80, cardTop: 40, cardBottom: 160 }, { x: 80, y: 80, cardTop: 40, cardBottom: 160 });
    const labels = [end('a', { ...at, x: at.x - 3 }, 'GE0/0/11', false), end('b', at, 'GE0/0/12', true)];
    const [free] = placeLabels(labels, 0.3);
    expect(free.left).toBeGreaterThan(at.x);
    const [kept] = placeLabels(labels, 0.3, { left: 0, right: 960 });
    expect(kept.left + kept.width).toBeLessThanOrEqual(960);
    expect(kept.text).toBe('GE0/0/12 blocked');
  });

  it('never leaves out the tag of a blocked port, and keeps two of them apart', () => {
    const [first] = edgeEnds({ x: 40, y: 80, cardTop: 40, cardBottom: 160 }, { x: 40, y: 280, cardTop: 220, cardBottom: 340 });
    const second = { ...first, x: first.x + 3 };
    const tags = placeLabels([end('a', first, 'GE0/0/1', true), end('b', second, 'GE0/0/2', true)], 0.2);
    expect(tags.map((tag) => tag.text.replace(/^GE?/, ''))).toEqual(['0/0/1 blocked', '0/0/2 blocked']);
    expect(apart(tags[0], tags[1])).toBe(true);
  });

  it('draws a shape and the word blocked, not only a colour', () => {
    const [from, to] = edgeEnds({ x: 40, y: 80, cardTop: 40, cardBottom: 160 }, { x: 220, y: 80, cardTop: 40, cardBottom: 160 });
    const placed = placeLabels([end('a', from, 'GE0/0/1', false), end('b', to, 'GE0/0/2', true)], 1);
    const html = renderToStaticMarkup(createElement(CableNameTags, { placed, zoom: 1 }));
    expect(html.match(/<circle/g)).toHaveLength(1);
    expect(html).toContain('>GE0/0/2 blocked</span>');
    expect(html).toContain('>GE0/0/1</span>');

    const open = placeLabels([end('a', from, 'GE0/0/1', false), end('b', to, 'GE0/0/2', false)], 1);
    const plain = renderToStaticMarkup(createElement(CableNameTags, { placed: open, zoom: 1 }));
    expect(plain).not.toContain('<circle');
    expect(plain).not.toContain('blocked');
  });

  it('names the blocked port for a screen reader, and only while spanning tree is on', async () => {
    const on = await triangle(true);
    const sw3 = device(on, 'SW3');
    expect(portAccessibleName(on.devices, on.cables, sw3, portOf(on, 'SW3', 'GE0/0/2'))).toBe('GE0/0/2, alternate, discarding');
    expect(portAccessibleName(on.devices, on.cables, sw3, portOf(on, 'SW3', 'GE0/0/1'))).toBe('GE0/0/1, root, forwarding');
    const card = readFileSync(join(__dirname, '../components/NetworkNode.tsx'), 'utf8');
    expect(card).toContain('aria-label={ariaName}');
    expect(card).toContain('portAccessibleName(devices, cables, device, p)');

    const off = await triangle(false);
    expect(portAccessibleName(off.devices, off.cables, device(off, 'SW3'), portOf(off, 'SW3', 'GE0/0/2'))).toBe('GE0/0/2');
  });

  it('prints the role and the state of the port', () => {
    const html = renderToStaticMarkup(createElement(PortStpStatus, { role: 'alternate', state: 'discarding' }));
    expect(html).toContain('Spanning tree role');
    expect(html).toContain('alternate');
    expect(html).toContain('Spanning tree state');
    expect(html).toContain('discarding');
  });
});
