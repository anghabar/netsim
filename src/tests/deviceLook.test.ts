import { describe, expect, it } from 'vitest';
import { deviceKind, pcFace, socketState } from '../utils/deviceLook';
import { PORT_SIZE, cableRoute } from '../utils/topology/cableRoute';

describe('the look of a device card', () => {
  it('knows the kind of a device', () => {
    expect(deviceKind({ type: 'Router', vendor: 'Huawei', model: 'Huawei-AR617' } as never)).toBe('router');
    expect(deviceKind({ type: 'PC', vendor: 'PC', model: 'PC' } as never)).toBe('pc');
    expect(deviceKind({ type: 'Switch', vendor: 'NetSim', model: 'AP-POE' } as never)).toBe('ap');
    expect(deviceKind({ type: 'Switch', vendor: 'NetSim', model: 'PHONE-VOIP' } as never)).toBe('phone');
    expect(deviceKind({ type: 'Switch', vendor: 'NetSim', model: 'NS-Switch-L3-24' } as never)).toBe('switch');
  });

  it('gives each state of a port its own socket', () => {
    const port = (status: 'up' | 'down', connectedCableId: string | null, enabled = true, poePowered?: boolean) =>
      socketState({ status, connectedCableId, poePowered, config: { enabled } });
    expect(port('down', null)).toBe('idle');
    expect(port('up', 'c')).toBe('up');
    expect(port('down', 'c')).toBe('down');
    expect(port('down', 'c', false)).toBe('shut');
    expect(port('down', null, false)).toBe('shut');
    expect(port('down', 'c', true, false)).toBe('nopower');
  });

  it('shows on the face of a PC whether its link works', () => {
    const ports = (...list: [string, string | null][]) =>
      list.map(([status, connectedCableId]) => ({ status, connectedCableId })) as never;
    expect(pcFace(ports(['down', null]))).toBe('off');
    expect(pcFace(ports(['up', 'c']))).toBe('up');
    expect(pcFace(ports(['down', 'c']))).toBe('down');
  });
});

describe('square cables between rows', () => {
  const upper = { x: 400, y: 276, cardTop: 100 };

  it('has only upright and level pieces', () => {
    const route = cableRoute(upper, { x: 100, y: 960, cardTop: 766 });
    expect(route.path).not.toContain('C');
    route.points.slice(1).forEach((p, i) => {
      const q = route.points[i];
      expect(p.x === q.x || p.y === q.y).toBe(true);
    });
  });

  it('turns higher when it goes farther, so that cables side by side do not run on one line', () => {
    const near = cableRoute(upper, { x: 300, y: 960, cardTop: 766 });
    const far = cableRoute(upper, { x: -200, y: 960, cardTop: 766 });
    expect(far.label.y).toBeLessThan(near.label.y);
    expect(far.label.y).toBeGreaterThan(upper.y + PORT_SIZE);
  });
});
