import { describe, expect, it } from 'vitest';
import { buildLab, typeCommands } from './features/guided-labs/fixtures';
import type { GuidedLab } from '../features/guided-labs/domain/types';

const lab = (router: string, sw: string): GuidedLab => ({
  formatVersion: 1,
  id: 'config-check',
  title: 'config check',
  level: 'beginner',
  minutes: 1,
  summary: 'config check',
  objectives: [],
  setup: {
    devices: [{ name: 'R1', model: router }, { name: 'SW1', model: sw }],
    links: [{ from: 'R1:GE0/0/0', to: 'SW1:GE0/0/1' }],
    ports: [],
  },
  tasks: [],
});

const config = async (built: ReturnType<typeof buildLab>, name: string, command: string): Promise<string> =>
  (await typeCommands(built, name, [command])).join('\n');

describe('the running configuration shows what was typed', () => {
  it('Cisco', async () => {
    const built = buildLab(lab('Cisco-ISR-4321', 'Cisco-2960'));
    await typeCommands(built, 'R1', [
      'enable',
      'configure terminal',
      'hostname R1',
      'interface GE0/0/0',
      'description uplink',
      'ip address 192.0.2.1 255.255.255.0',
      'exit',
      'ip route 198.51.100.0 255.255.255.0 192.0.2.2',
      'ospf 1 area 0 network 192.0.2.0 0.0.0.255',
      'end',
    ]);
    const router = await config(built, 'R1', 'show running-config');
    for (const line of [
      ' description uplink',
      ' ip address 192.0.2.1 255.255.255.0',
      'ip route 198.51.100.0 255.255.255.0 192.0.2.2',
      'router ospf 1',
      ' network 192.0.2.0 0.0.0.255 area 0',
    ]) expect(router).toContain(line);

    await typeCommands(built, 'SW1', [
      'configure terminal',
      'vlan 10',
      'exit',
      'interface GE0/0/1',
      'switchport mode access',
      'switchport access vlan 10',
      'exit',
      'interface GE0/0/2',
      'shutdown',
      'exit',
      'stp enable',
      'end',
    ]);
    const sw = await config(built, 'SW1', 'show running-config');
    for (const line of ['vlan 10', 'stp enable', ' switchport access vlan 10']) expect(sw).toContain(line);
    expect(sw).toMatch(/interface GE0\/0\/2\n shutdown/);
    expect(sw).toMatch(/interface GE0\/0\/3\n no shutdown/);
    for (const command of ['show vlan brief', 'show ip interface brief', 'sh ip int br', 'sh vlan brief']) {
      expect(await config(built, 'SW1', command)).not.toContain('Unrecognized');
    }
  });

  it('Huawei', async () => {
    const built = buildLab(lab('Huawei-AR617', 'Huawei-S5700-28TP'));
    await typeCommands(built, 'R1', [
      'system-view',
      'interface GE0/0/0',
      'description uplink',
      'ip address 192.0.2.1 24',
      'quit',
      'ip route-static 198.51.100.0 24 192.0.2.2 preference 70',
      'ospf 1 router-id 1.1.1.1',
      'ospf 1 area 0 network 192.0.2.0 0.0.0.255',
      'acl rule add block deny GE0/0/0 in src=203.0.113.0/24',
      'return',
    ]);
    const router = await config(built, 'R1', 'display current-configuration');
    for (const line of [
      ' description uplink',
      'ip route-static 198.51.100.0 255.255.255.0 192.0.2.2 preference 70',
      'ospf 1 router-id 1.1.1.1',
      'ospf 1 area 0 network 192.0.2.0 0.0.0.255',
      'acl rule add block deny GE0/0/0 in src=203.0.113.0/24',
    ]) expect(router).toContain(line);

    await typeCommands(built, 'SW1', [
      'system-view',
      'vlan batch 10',
      'stp enable',
      'stp root primary',
      'interface GE0/0/2',
      'portfast enable',
      'bpdu guard enable',
      'port-security enable',
      'port-security max-mac-num 3',
      'quit',
      'interface GE0/0/3',
      'eth-trunk 1',
      'return',
    ]);
    const sw = await config(built, 'SW1', 'display current-configuration');
    for (const line of ['stp enable', 'stp root primary', ' portfast enable', ' bpdu guard enable', ' port-security max-mac-num 3', ' eth-trunk 1', 'interface Eth-Trunk1']) {
      expect(sw).toContain(line);
    }
  });
});
