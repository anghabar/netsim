import { describe, expect, it } from 'vitest';
import { lab4 as lab2 } from '../../../data/labs/lab4_static_routing';
import { runStepValidations } from '../../../features/labs/domain/labSession';
import type { NetworkCable, NetworkDevice } from '../../../types/NetworkTypes';
import { buildLabTopology } from '../../../utils/labTopologyBuilder';
import { parseTopology } from '../../../utils/topology/topologyGuards';
import { makeLab } from './fixtures';

const deps = () => {
  let counter = 0;
  return {
    ids: () => {
      counter += 1;
      return `built-${counter}`;
    },
    random: () => 0.5,
  };
};

const endpointNames = (devices: NetworkDevice[], cables: NetworkCable[]): string[][] => {
  const name = (deviceId: string, portId: string): string => {
    const device = devices.find((item) => item.id === deviceId);
    const port = device?.ports.find((item) => item.id === portId);
    return `${device?.hostname ?? '?'}:${port?.name ?? '?'}`;
  };
  return cables.map((cable) => [
    name(cable.sourceDeviceId, cable.sourcePortId),
    name(cable.targetDeviceId, cable.targetPortId),
  ]);
};

describe('buildLabTopology', () => {
  it('resolves ports by exact name so no port carries two cables', () => {
    const { devices, cables } = buildLabTopology(lab2, deps());
    const names = endpointNames(devices, cables);
    expect(names.length).toBe(lab2.topology.connections.length);
    const ports = names.flat();
    expect(new Set(ports).size).toBe(ports.length);
    expect(parseTopology({ devices, cables }).ok).toBe(true);
  });

  it('is deterministic with injected ids', () => {
    expect(buildLabTopology(lab2, deps())).toEqual(buildLabTopology(lab2, deps()));
  });

  it('accepts long port names, falls back to a free port and skips unknown devices', () => {
    const lab = makeLab(undefined, {
      topology: {
        devices: [
          { type: 'Switch', count: 1 },
          { type: 'Router', count: 1 },
        ],
        connections: [
          { from: 'Switch:GigabitEthernet 0/0/3', to: 'Router:GE0/0/0', type: 'copper' },
          { from: 'Switch:GE0/0/3', to: 'Router:missing-port', type: 'copper' },
          { from: 'Ghost:GE0/0/1', to: 'Router:GE0/0/2', type: 'copper' },
          { from: 'Switch', to: 'Router', type: 'copper' },
        ],
      },
    });
    const { devices, cables } = buildLabTopology(lab, deps());
    expect(endpointNames(devices, cables)).toEqual([
      ['Switch:GE0/0/3', 'Router:GE0/0/0'],
      ['Switch:GE0/0/1', 'Router:GE0/0/1'],
      ['Switch:GE0/0/2', 'Router:GE0/0/2'],
    ]);
    expect(parseTopology({ devices, cables }).ok).toBe(true);
  });
});

