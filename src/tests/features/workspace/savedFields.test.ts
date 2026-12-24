import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../wasm/wasmBridge', () => ({
  initWasm: async () => undefined,
  wasmSetTopology: () => undefined,
  wasmGetDevices: () => [],
  wasmExecuteCommand: () => null,
  wasmPing: () => '',
}));

import { loadTopology, saveTopology } from '../../../store/topologyAutosave';
import type { NetworkDevice } from '../../../types/NetworkTypes';
import { createMemoryStorage } from '../../../utils/storage/keyValueStorage';
import { buildLab, readLab, solve, typeCommands } from '../guided-labs/fixtures';
import { canonical, opened } from '../share-link/helpers';

/** Every setting added by NAT, IPv6, route preference and DHCP, filled by typing commands. */
async function configured() {
  const built = buildLab(readLab('nat-pat-small-office'));
  await solve(built, 'nat-pat-small-office');
  await typeCommands(built, 'R1', [
    'enable',
    'configure terminal',
    'ip nat pool OUT 198.51.100.10 198.51.100.20 netmask 255.255.255.0',
    'ip nat inside source static 192.0.2.50 198.51.100.50',
    'ip route 198.51.100.0 255.255.255.0 203.0.113.10 5',
    'ipv6 unicast-routing',
    'ipv6 route 2001:db8:2::/64 2001:db8:1::2',
    'service dhcp',
    'ip dhcp excluded-address 192.0.2.1 192.0.2.20',
    'ip dhcp pool LAN',
    'network 192.0.2.0 255.255.255.0',
    'default-router 192.0.2.1',
    'dns-server 198.51.100.53',
    'exit',
    'interface GE0/0/0',
    'ipv6 address 2001:db8:1::1/64',
    'end',
  ]);
  await typeCommands(built, 'PC1', ['dhclient', 'ipv6 address 2001:db8:1::10/64', 'ipv6 gateway 2001:db8:1::1']);
  await typeCommands(built, 'PC1', ['ping 203.0.113.10']);
  return built;
}

/** The settings under test, by device name. */
function settings(devices: readonly NetworkDevice[]) {
  return Object.fromEntries(
    devices.map((device) => [
      device.hostname,
      {
        ipNat: device.ipNat,
        ipv6UnicastRouting: device.ipv6UnicastRouting,
        ipv6Routes: device.ipv6Routes,
        ipv6DefaultGateway: device.ipv6DefaultGateway,
        ipv6Addresses: device.ports.map((port) => port.config.ipv6Addresses ?? []),
        preferences: (device.routingTable ?? []).filter((route) => route.proto === 'Static').map((route) => route.pre),
        dhcpEnabled: device.dhcpEnabled,
        dhcpPools: device.dhcpPools,
      },
    ]),
  );
}

describe('saving a network with every setting of this release', () => {
  it('keeps them all through save and load', async () => {
    const built = await configured();
    const before = settings(built.devices);
    // The test is only worth something if every field really is filled.
    expect(before.R1.ipNat?.pools).not.toHaveLength(0);
    expect(before.R1.ipNat?.statics).not.toHaveLength(0);
    expect(before.R1.ipNat?.dynamics).not.toHaveLength(0);
    expect(before.R1.ipNat?.acl).not.toHaveLength(0);
    expect(before.R1.ipNat?.translations).not.toHaveLength(0);
    expect(before.R1.ipv6UnicastRouting).toBe(true);
    expect(before.R1.ipv6Routes).toHaveLength(1);
    expect(before.R1.ipv6Addresses.flat()).toHaveLength(1);
    expect(before.R1.preferences).toContain(5);
    expect(before.R1.dhcpEnabled).toBe(true);
    expect(before.R1.dhcpPools?.[0]?.leases).not.toHaveLength(0);
    expect(before.PC1.ipv6DefaultGateway).toBe('2001:db8:1::1');

    const storage = createMemoryStorage();
    expect(saveTopology(storage, built.devices, built.cables).ok).toBe(true);
    const loaded = loadTopology(storage);
    if (!loaded.ok) throw new Error(loaded.error);
    expect(settings(loaded.value.devices)).toEqual(before);
  });

  it('keeps the configuration in a share link, without translations or leases', async () => {
    const built = await configured();
    const before = settings((canonical(built) as typeof built).devices);
    const after = settings((canonical(opened(built)) as typeof built).devices);
    const withoutRuntime = JSON.parse(
      JSON.stringify(before, (key, value: unknown) => (key === 'translations' ? [] : key === 'leases' ? undefined : value)),
    );
    expect(JSON.parse(JSON.stringify(after))).toEqual(withoutRuntime);
  });
});
