import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PortStpStatus } from '../components/Inspector/PortStpStatus';
import { edgeEnds } from '../utils/topology/cableRoute';
import { placeLabels } from '../utils/topology/cableNames';
import { markOverlaps, stpMarkAt } from '../utils/topology/stpMark';
import {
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

    const off = await triangle(false);
    const sw3Off = device(off, 'SW3');
    const blockedOff = portOf(off, 'SW3', 'GE0/0/2');
    expect(portIsStpBlocked(off.devices, off.cables, sw3Off.id, blockedOff.id)).toBe(false);
    expect(portStpOnMap(off.devices, off.cables, sw3Off, blockedOff)).toBeNull();
    expect(portAccessibleName(off.devices, off.cables, sw3Off, blockedOff)).toBe('GE0/0/2');
  });

  it('puts the mark past the name of the port on a cable', () => {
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
