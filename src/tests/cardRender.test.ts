import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReactFlowProvider } from 'reactflow';
import { describe, expect, it } from 'vitest';
import { NetworkNode } from '../components/NetworkNode';
import { createNetworkStore } from '../store/useNetworkStore';
import { showsAlarmBadge } from '../utils/cardName';

const card = (model: string): string => {
  const store = createNetworkStore();
  const { id } = (store.getState() as any).addDevice(model);
  const data = store.getState().devices.find((device) => device.id === id)!;
  return renderToStaticMarkup(createElement(ReactFlowProvider, null, createElement(NetworkNode, { data })));
};

describe('device card', () => {
  it('draws the name of a host under its port, and only there', () => {
    const html = card('PC');
    const header = html.slice(html.indexOf('drag-handle'), html.indexOf('data-name-overlay'));
    expect(header).not.toContain('<h3');
    expect(header).not.toContain('Host Node');
    expect(html.match(/<h3/g)).toHaveLength(1);
    expect(html.indexOf('<h3')).toBeGreaterThan(html.indexOf('data-name-overlay'));
  });

  it('draws the 10G uplink box only on a switch that has such ports', () => {
    expect(card('Huawei-S5700-28TP')).not.toContain('10G Uplink');
    expect(card('Cisco-Catalyst-9300')).toContain('10G Uplink');
  });

  it('draws the alarm badge only while its word can be read, and not on a host', () => {
    expect(showsAlarmBadge(true, 'near', false)).toBe(true);
    expect(showsAlarmBadge(true, 'mid', false)).toBe(true);
    expect(showsAlarmBadge(true, 'far', false)).toBe(false);
    expect(showsAlarmBadge(true, 'farthest', false)).toBe(false);
    expect(showsAlarmBadge(true, 'near', true)).toBe(false);
    expect(showsAlarmBadge(false, 'near', false)).toBe(false);
  });
});
