import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const map = vi.hoisted(() => ({ width: 390, zoom: 0.25 }));

vi.mock('reactflow', () => ({
  useStore: (select: (state: unknown) => unknown) => select({ width: map.width, nodeInternals: new Map() }),
  useReactFlow: () => ({ deleteElements: () => undefined }),
  BaseEdge: ({ path, style }: { path: string; style: object }) => createElement('path', { d: path, style, id: 'cable' }),
  EdgeLabelRenderer: () => null,
}));
vi.mock('../components/settledZoomStore', () => ({
  useSettledZoomStore: (select: (state: unknown) => unknown) => select({ zoom: map.zoom }),
}));

import SmartEdge from '../components/edges/SmartEdge';

const draw = () => {
  const props = { id: 'c1', source: 'a', target: 'b', sourceX: 0, sourceY: 0, targetX: 200, targetY: 200, selected: true };
  return renderToStaticMarkup(createElement('svg', null, createElement(SmartEdge as unknown as ComponentType<typeof props>, props)));
};

describe('a cable on a small map', () => {
  beforeEach(() => {
    map.width = 390;
    map.zoom = 0.25;
  });

  it('is drawn wider on a phone, with its casing, its frame and its focus mark', () => {
    const drawn = draw();
    expect(drawn).toContain('--cable-scale:4');
    expect(drawn).toMatch(/style="[^"]*stroke-width:8[;"][^>]*id="cable"/);
    expect(drawn).toMatch(/class="net-cable-casing" style="stroke-width:24"/);
    expect(drawn).toMatch(/class="net-cable-halo" style="stroke-width:40"/);
  });

  it('keeps its width on a wide canvas', () => {
    map.width = 1440;
    const drawn = draw();
    expect(drawn).toContain('--cable-scale:1');
    expect(drawn).toMatch(/class="net-cable-casing" style="stroke-width:6"/);
  });
});
