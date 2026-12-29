import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PortStpStatus } from '../components/Inspector/PortStpStatus';
import { parseGuidedLab } from '../features/guided-labs/domain/guards';
import type { GuidedLab } from '../features/guided-labs/domain/types';
import { spanningTreeView, stpPortView } from '../store/slices/cli/stpPortView';
import { edgeEnds } from '../utils/topology/cableRoute';
import { placeLabels } from '../utils/topology/cableNames';
import { markOverlaps, STP_MARK_TEXT, stpMarkAt } from '../utils/topology/stpMark';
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

  it('puts the mark and the word blocked past the name of the port on a cable', () => {
    const layouts = [
      edgeEnds(
        { x: 40, y: 80, cardTop: 40, cardBottom: 160 },
        { x: 220, y: 80, cardTop: 40, cardBottom: 160 },
      ),
      edgeEnds(
        { x: 40, y: 80, cardTop: 40, cardBottom: 160 },
        { x: 80, y: 280, cardTop: 220, cardBottom: 340 },
      ),
    ] as const;
    for (const [from, to] of layouts) {
      const fromUp = from.y === from.cardTop;
      const toUp = to.y === to.cardTop;
      for (const zoom of [1, 0.5]) {
        const labels = placeLabels([
          { key: 'a', x: from.x, y: fromUp ? from.y : from.y + 24, text: 'GE0/0/2', side: fromUp ? 'up' : 'down' },
          { key: 'b', x: to.x, y: toUp ? to.y : to.y + 24, text: 'GE0/0/1', side: toUp ? 'up' : 'down' },
        ], zoom);
        const fromMark = stpMarkAt(from);
        const toMark = stpMarkAt(to);
        for (const label of labels) {
          expect(markOverlaps(fromMark, label)).toBe(false);
          expect(markOverlaps(toMark, label)).toBe(false);
        }
      }
    }
  });

  it('draws a shape and the word blocked on the cable, not only a colour', () => {
    const edge = readFileSync(join(__dirname, '../components/edges/SmartEdge.tsx'), 'utf8');
    expect(edge).toContain('STP_MARK_TEXT');
    expect(edge).toContain('<circle');
    expect(edge).toContain('stpBlockText');
    expect(STP_MARK_TEXT).toBe('blocked');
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
