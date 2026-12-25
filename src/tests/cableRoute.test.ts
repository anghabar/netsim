import { describe, expect, it } from 'vitest';
import { cableRoute, PORT_SIZE } from '../utils/topology/cableRoute';
import { currentInterfaceName } from '../utils/viewText';
import { buildLab, readLab, typeCommands } from './features/guided-labs/fixtures';

describe('a cable between cards side by side', () => {
  const from = { x: 100, y: 276, cardTop: 100 };
  const to = { x: 900, y: 276, cardTop: 100 };

  it('runs above the cards, never along the row of ports', () => {
    for (const route of [cableRoute(from, to), cableRoute(to, from)]) {
      const sideways = route.points.filter((p) => p.x > from.x + 20 && p.x < to.x - 20);
      expect(sideways.length).toBeGreaterThan(0);
      expect(Math.max(...sideways.map((p) => p.y))).toBeLessThan(from.cardTop);
      expect(route.label.y).toBeLessThan(from.cardTop);
    }
  });

  it('goes higher when it is longer, so two cables are not one line', () => {
    expect(cableRoute(from, to).label.y).toBeLessThan(cableRoute(from, { ...to, x: 300 }).label.y);
  });
});

describe('a cable between cards one above the other', () => {
  const upper = { x: 400, y: 276, cardTop: 100 };
  const lower = { x: 100, y: 960, cardTop: 766 };

  it('leaves the upper port from its bottom and enters the lower one from above', () => {
    for (const route of [cableRoute(upper, lower), cableRoute(lower, upper)]) {
      const ys = route.points.map((p) => p.y);
      expect(Math.min(...ys)).toBe(upper.y + PORT_SIZE);
      expect(Math.max(...ys)).toBe(lower.y);
    }
  });
});

describe('the interface the console header names', () => {
  it('is the name of the port, only while it is being configured', async () => {
    const built = buildLab(readLab('cli-routing-between-vlans'));
    const sw = () => built.devices.find((d) => d.hostname === 'SW1')!;
    await typeCommands(built, 'SW1', ['configure terminal', 'interface GigabitEthernet0/0/1']);
    expect(currentInterfaceName(sw())).toBe('GE0/0/1');
    await typeCommands(built, 'SW1', ['exit']);
    expect(currentInterfaceName(sw())).toBeUndefined();
    await typeCommands(built, 'SW1', ['vlan 10', 'exit', 'interface vlan 10']);
    expect(currentInterfaceName(sw())).toBe('Vlan10');
  });
});
