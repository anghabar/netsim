import { describe, expect, it } from 'vitest';

import type { NetworkCable, NetworkDevice } from '../../../types/NetworkTypes';
import { generateContainerlabConfig } from '../../../utils/exporters/containerlabExporter';
import { mapOf, text } from '../../../utils/topology/topologyShape';

const device = (id: string, hostname: string, ports: string[] = ['eth0', 'eth1']): NetworkDevice =>
  ({
    id,
    hostname,
    vendor: 'PC',
    ports: ports.map((name, index) => ({ id: `${id}-p${index}`, name })),
  }) as unknown as NetworkDevice;

const cable = (from: string, fromPort: number, to: string, toPort: number): NetworkCable =>
  ({
    id: `${from}-${to}-${fromPort}`,
    sourceDeviceId: from,
    sourcePortId: `${from}-p${fromPort}`,
    targetDeviceId: to,
    targetPortId: `${to}-p${toPort}`,
  }) as unknown as NetworkCable;

const exported = (devices: NetworkDevice[], cables: NetworkCable[]) => {
  const parsed = JSON.parse(generateContainerlabConfig('lab', devices, cables)) as {
    topology: { nodes: object; links: { endpoints: string[] }[] };
  };
  return { names: Object.keys(parsed.topology.nodes), links: parsed.topology.links.map((l) => l.endpoints) };
};

describe('containerlab export keeps every device and link', () => {
  it('keeps a device named __proto__', () => {
    const result = exported([device('d1', '__proto__'), device('d2', 'PC2')], [cable('d1', 0, 'd2', 0)]);
    expect(result.names).toEqual(['__proto__', 'PC2']);
    expect(result.links).toEqual([['__proto__:eth0', 'PC2:eth0']]);
  });

  it('gives different names to devices that differ only in replaced characters', () => {
    const devices = [device('d1', 'a/b'), device('d2', 'a?b'), device('d3', 'a_b_2')];
    const result = exported(devices, [cable('d2', 0, 'd3', 0), cable('d1', 0, 'd2', 1)]);
    expect(result.names).toEqual(['a_b', 'a_b_2', 'a_b_2_2']);
    expect(result.links).toEqual([
      ['a_b_2:eth0', 'a_b_2_2:eth0'],
      ['a_b:eth0', 'a_b_2:eth1'],
    ]);
  });

  it('gives different names to two ports of a device that would read the same', () => {
    const devices = [device('d1', 'R1', ['GE0/0/1', 'GE0-0-1']), device('d2', 'R2')];
    const result = exported(devices, [cable('d1', 0, 'd2', 0), cable('d1', 1, 'd2', 1)]);
    expect(result.links.map((l) => l[0])).toEqual(['R1:GE0-0-1', 'R1:GE0-0-1_2']);
  });
});

describe('a map with free member names in an imported file', () => {
  it('reports a __proto__ member instead of losing it without a word', () => {
    const dropped: string[] = [];
    const input: unknown = JSON.parse('{"__proto__":"x","ip":"192.0.2.1"}');
    const out = mapOf(text)(input, 'leases', (path) => dropped.push(path));
    expect(out).toEqual({ ip: '192.0.2.1' });
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(dropped).toEqual(['leases.__proto__']);
  });
});

