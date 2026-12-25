import { describe, expect, it } from 'vitest';
import { faceplatePorts } from '../components/Network/Rack/faceplatePorts';
import type { NetworkCable, NetworkDevice } from '../types/NetworkTypes';

const device = (count: number): NetworkDevice =>
  ({ id: 'sw', ports: Array.from({ length: count }, (_, i) => ({ id: `id-${i + 1}`, name: `GE0/0/${i + 1}` })) }) as NetworkDevice;

const cable = (from: string, port: string, to = 'other', toPort = 'x'): NetworkCable => ({
  id: `${from}-${port}`,
  type: 'copper',
  sourceDeviceId: from,
  sourcePortId: port,
  targetDeviceId: to,
  targetPortId: toPort,
});

const linked = (ports: ReturnType<typeof faceplatePorts>): string[] => ports.filter((p) => p.linked).map((p) => p.port.id);

describe('rack faceplate ports', () => {
  it('lights only the port a cable ends on, not ids that merely contain its number', () => {
    const cables = [cable('sw', 'id-1'), cable('other', 'x', 'sw', 'id-12')];
    expect(linked(faceplatePorts(device(24), cables, 24))).toEqual(['id-1', 'id-12']);
  });

  it('ignores the cables of other devices', () => {
    expect(linked(faceplatePorts(device(24), [cable('other', 'id-1')], 24))).toEqual([]);
  });

  it('keeps a cabled port that is past the slots, within the same number of sockets', () => {
    const shown = faceplatePorts(device(28), [cable('sw', 'id-27')], 24);
    expect(shown).toHaveLength(24);
    expect(linked(shown)).toEqual(['id-27']);
  });

  it('shows every cabled port of a router with more links than slots', () => {
    const cables = [cable('sw', 'id-1'), cable('sw', 'id-3'), cable('sw', 'id-5')];
    expect(linked(faceplatePorts(device(8), cables, 2))).toEqual(['id-1', 'id-3', 'id-5']);
  });
});
