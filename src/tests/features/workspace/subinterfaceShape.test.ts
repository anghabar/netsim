import { describe, expect, it } from 'vitest';
import { parseTopology } from '../../../utils/topology/topologyGuards';
import { pairTopology } from './fixtures';

const withSubinterfaces = (subinterfaces: unknown) => {
  const { topology } = pairTopology();
  const data = JSON.parse(JSON.stringify(topology)) as { devices: Array<Record<string, unknown>>; cables: unknown[] };
  const router = data.devices.find((device) => device.type === 'Router') ?? data.devices[0];
  router.subinterfaces = subinterfaces;
  return { data, routerId: router.id as string };
};

const parsedSubs = (subinterfaces: unknown) => {
  const { data, routerId } = withSubinterfaces(subinterfaces);
  const parsed = parseTopology(data);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) throw new Error('parse failed');
  const device = parsed.value.devices.find((item) => item.id === routerId);
  return device?.subinterfaces ?? [];
};

const valid = {
  id: 'GE0/0/0.10',
  parentPortId: 'p1',
  unit: 10,
  vlanId: 10,
  enabled: true,
  ipAddress: '192.0.2.1',
  subnetMask: 24,
};

describe('subinterface fields in a topology file', () => {
  it('keeps a subinterface whose unit, VLAN, address and prefix are in range', () => {
    expect(parsedSubs([valid])).toEqual([expect.objectContaining({ unit: 10, vlanId: 10, subnetMask: 24 })]);
  });

  it('leaves out a unit below 1', () => {
    expect(parsedSubs([{ ...valid, unit: 0 }])).toEqual([]);
  });

  it('leaves out a unit above 4094', () => {
    expect(parsedSubs([{ ...valid, unit: 4095 }])).toEqual([]);
  });

  it('leaves out a VLAN id below 1', () => {
    expect(parsedSubs([{ ...valid, vlanId: 0 }])[0]?.vlanId).toBeUndefined();
  });

  it('leaves out a VLAN id above 4094', () => {
    expect(parsedSubs([{ ...valid, vlanId: 4095 }])[0]?.vlanId).toBeUndefined();
  });

  it('leaves out a prefix length below 0', () => {
    expect(parsedSubs([{ ...valid, subnetMask: -1 }])[0]?.subnetMask).toBeUndefined();
  });

  it('leaves out a prefix length above 32', () => {
    expect(parsedSubs([{ ...valid, subnetMask: 33 }])[0]?.subnetMask).toBeUndefined();
  });

  it('leaves out an address longer than 256 characters', () => {
    expect(parsedSubs([{ ...valid, ipAddress: '1'.repeat(257) }])[0]?.ipAddress).toBeUndefined();
  });

  it('leaves out a subinterface list longer than 256 entries', () => {
    const many = Array.from({ length: 257 }, (_, index) => ({ ...valid, id: `GE0/0/0.${index + 1}`, unit: index + 1 }));
    expect(parsedSubs(many)).toEqual([]);
  });
});
