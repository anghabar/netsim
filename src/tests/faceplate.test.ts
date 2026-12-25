import { describe, expect, it } from 'vitest';
import { createNetworkStore } from '../store/useNetworkStore';
import { cableState } from '../utils/deviceLook';
import { edgeEnds, PORT_SIZE, cableRoute } from '../utils/topology/cableRoute';
import { faceRows, socketPlaces } from '../utils/topology/faceplate';

const copper = (count: number) => Array.from({ length: count }, (_, i) => ({ name: `GE0/0/${i + 1}`, type: 'RJ45' }));

describe('the faceplate', () => {
  it('has the odd ports above and the even ones below, each in its own place across', () => {
    const rows = faceRows(copper(24));
    expect(rows.map((row) => row.map((cell) => cell.label).slice(0, 3))).toEqual([['1', '3', '5'], ['2', '4', '6']]);
    const xs = socketPlaces(copper(24)).map((place) => place.x);
    expect(new Set(xs).size).toBe(24);
  });

  it('keeps one row for a few ports', () => {
    expect(faceRows(copper(5))).toHaveLength(1);
  });
});

describe('the ends of a cable', () => {
  const card = (y: number, top: number) => ({ x: 0, y, cardTop: top, cardBottom: top + 132 });

  it('are on the top edges side by side', () => {
    const [a, b] = edgeEnds(card(60, 0), card(90, 0));
    expect([a.y, b.y]).toEqual([0, 0]);
  });

  it('are on the facing edges one above the other', () => {
    const [a, b] = edgeEnds(card(60, 0), card(430, 372));
    expect([a.y + PORT_SIZE, b.y]).toEqual([132, 372]);
  });
});

describe('the state of a cable', () => {
  const pair = (mode: 'access' | 'trunk', vlan: number, allowed: number[] = []) => {
    const store = createNetworkStore();
    const state = () => store.getState() as any;
    const [a, b] = ['Huawei-S5700-28TP', 'Huawei-S5700-28TP'].map((model) => state().addDevice(model).id);
    const [one, other] = [a, b].map((id) => store.getState().devices.find((d) => d.id === id)!);
    const up = (device: typeof one, config: object) => ({
      ...device,
      vlans: [1, 10, 20],
      ports: device.ports.map((p, i) => (i === 0 ? { ...p, status: 'up' as const, config: { ...p.config, ...config } } : p)),
    });
    const left = up(one, { mode: 'access', vlan: 10 });
    const right = up(other, { mode, vlan, allowedVlans: allowed });
    return cableState(left, left.ports[0].id, right, right.ports[0].id);
  };

  it('is blocked when no VLAN passes through both ports', () => {
    expect(pair('access', 20)).toBe('blocked');
    expect(pair('access', 10)).toBe('up');
    expect(pair('trunk', 1, [10, 20])).toBe('up');
    expect(pair('trunk', 1, [20])).toBe('blocked');
  });

  it('cards one above the other are joined below and above, however close the rows are', () => {
    const upper = { x: 0, y: 60, cardTop: 0, cardBottom: 132 };
    const lower = { x: 40, y: 180, cardTop: 180, cardBottom: 364 };
    const [from, to] = edgeEnds(upper, lower);
    expect(from.down).toBe(true);
    expect(from.y + PORT_SIZE).toBe(upper.cardBottom);
    expect(to.y).toBe(lower.cardTop);
    const route = cableRoute(from, to);
    expect(Math.min(...route.points.map((p) => p.y))).toBeGreaterThanOrEqual(upper.cardBottom);
    expect(Math.max(...route.points.map((p) => p.y))).toBeLessThanOrEqual(lower.cardTop);
  });
});
