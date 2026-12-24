import { describe, expect, it } from 'vitest';
import { buildLab, readLab, typeCommands } from './fixtures';

const device = (built: ReturnType<typeof buildLab>, host: string) => {
  const found = built.devices.find((d) => d.hostname === host);
  if (!found) throw new Error(`no ${host}`);
  return found;
};

/** The output of a command, without the echoed prompt line. */
const body = (lines: string[]): string[] => lines.slice(1);

describe('configure terminal and conf t', () => {
  it('enters system view with the full and the short form', async () => {
    for (const text of ['configure terminal', 'conf t']) {
      const built = buildLab(readLab('cli-first-config'));
      await typeCommands(built, 'R1', [text]);
      expect(device(built, 'R1').cliState.view).toBe('system-view');
    }
  });
});

describe('interface and int', () => {
  it('selects a port with the full name, the short name and int', async () => {
    for (const text of ['interface GigabitEthernet0/0/1', 'interface g0/0/1', 'int g0/0/1']) {
      const built = buildLab(readLab('cli-first-config'));
      await typeCommands(built, 'R1', ['configure terminal', text]);
      const selected = device(built, 'R1').cliState.currentInterfaceId;
      expect(device(built, 'R1').ports.find((p) => p.id === selected)?.name).toBe('GE0/0/1');
    }
  });

  it('creates a VLAN interface for interface vlan and int vlan', async () => {
    for (const text of ['interface vlan 10', 'int vlan 10']) {
      const built = buildLab(readLab('cli-routing-between-vlans'));
      await typeCommands(built, 'SW1', ['configure terminal', text]);
      expect(device(built, 'SW1').cliState.currentInterfaceId).toBe('vlanif10');
      expect(device(built, 'SW1').vlanifs?.some((v) => v.id === 'vlanif10')).toBe(true);
    }
  });
});

describe('ip address with a dotted mask', () => {
  it('sets the address on the port', async () => {
    const built = buildLab(readLab('cli-first-config'));
    await typeCommands(built, 'R1', ['configure terminal', 'interface GigabitEthernet0/0/0', 'ip address 192.0.2.1 255.255.255.0']);
    expect(device(built, 'R1').ports[0].config.ipAddress).toBe('192.0.2.1');
  });
});

describe('show ip route and sh ip route', () => {
  it('lists the connected network, not the interface address', async () => {
    const built = buildLab(readLab('cli-first-config'));
    await typeCommands(built, 'R1', ['configure terminal', 'interface GigabitEthernet0/0/0', 'ip address 192.0.2.1 255.255.255.0', 'no shutdown', 'end']);
    const lines = await typeCommands(built, 'R1', ['show ip route']);
    expect(lines.some((line) => line.includes('192.0.2.0/24') && line.includes('directly connected'))).toBe(true);
    expect(lines.some((line) => line.includes('192.0.2.1/24'))).toBe(false);
  });

  it('gives the same output for the short form', async () => {
    const built = buildLab(readLab('cli-first-config'));
    await typeCommands(built, 'R1', ['configure terminal', 'interface GigabitEthernet0/0/0', 'ip address 192.0.2.1 255.255.255.0', 'no shutdown', 'end']);
    const full = body(await typeCommands(built, 'R1', ['show ip route']));
    const short = body(await typeCommands(built, 'R1', ['sh ip route']));
    expect(short).toEqual(full);
  });
});

describe('show running-config and sh run', () => {
  it('gives the same output for the short form', async () => {
    const built = buildLab(readLab('cli-first-config'));
    const full = body(await typeCommands(built, 'R1', ['show running-config']));
    const short = body(await typeCommands(built, 'R1', ['sh run']));
    expect(full.length).toBeGreaterThan(0);
    expect(short).toEqual(full);
  });
});

describe('copy running-config startup-config and copy run start', () => {
  it('saves the configuration with the full and the short form', async () => {
    for (const text of ['copy running-config startup-config', 'copy run start']) {
      const built = buildLab(readLab('cli-first-config'));
      await typeCommands(built, 'R1', [text]);
      expect(device(built, 'R1').startupConfigVersion).toBe(1);
    }
  });
});

describe('write and wr', () => {
  it('saves the configuration', async () => {
    const built = buildLab(readLab('cli-first-config'));
    const lines = await typeCommands(built, 'R1', ['wr']);
    expect(lines.some((line) => line.includes('Saving configuration'))).toBe(true);
  });
});

describe('show vlan brief and sh vlan br', () => {
  it('gives the same table for the short form', async () => {
    const built = buildLab(readLab('cli-vlans-trunk'));
    await typeCommands(built, 'SW1', ['configure terminal', 'vlan 10', 'exit', 'end']);
    const full = body(await typeCommands(built, 'SW1', ['show vlan brief']));
    const short = body(await typeCommands(built, 'SW1', ['sh vlan br']));
    expect(full[0]).toContain('VLAN Name');
    expect(short).toEqual(full);
  });
});

describe('router ospf', () => {
  it('enters router mode, where router-id and network take effect', async () => {
    const built = buildLab(readLab('cli-ospf-single-area'));
    await typeCommands(built, 'R1', ['configure terminal', 'router ospf 1']);
    expect(device(built, 'R1').cliState.view).toBe('ospf-view');
    await typeCommands(built, 'R1', ['router-id 1.1.1.1', 'network 198.51.100.0 0.0.0.3 area 0']);
    expect(device(built, 'R1').routerId).toBe('1.1.1.1');
    expect(device(built, 'R1').ospfLsdb?.some((e) => e.network === '198.51.100.0' && e.area === '0')).toBe(true);
    expect(device(built, 'R1').ospfEnabled).toBe(true);
  });

  it('returns to system view with exit and to user view with end', async () => {
    const built = buildLab(readLab('cli-ospf-single-area'));
    await typeCommands(built, 'R1', ['configure terminal', 'router ospf 1', 'exit']);
    expect(device(built, 'R1').cliState.view).toBe('system-view');
    await typeCommands(built, 'R1', ['router ospf 1', 'end']);
    expect(device(built, 'R1').cliState.view).toBe('user-view');
  });
});

describe('vlan and name', () => {
  it('creates the VLAN and enters VLAN view; exit leaves it', async () => {
    const built = buildLab(readLab('cli-vlans-trunk'));
    await typeCommands(built, 'SW1', ['configure terminal', 'vlan 10']);
    expect(device(built, 'SW1').vlans).toContain(10);
    expect(device(built, 'SW1').cliState.view).toBe('vlan-view');
    await typeCommands(built, 'SW1', ['exit']);
    expect(device(built, 'SW1').cliState.view).toBe('system-view');
  });

  it('stores the name of the VLAN being configured', async () => {
    const built = buildLab(readLab('cli-vlans-trunk'));
    const lines = await typeCommands(built, 'SW1', ['configure terminal', 'vlan 10', 'name Sales']);
    expect(lines.some((line) => line.includes('does not store VLAN names'))).toBe(false);
    expect(device(built, 'SW1').vlanNames).toEqual([{ id: 10, name: 'Sales' }]);
  });
});

describe('switchport trunk allowed vlan', () => {
  const trunkList = async (commands: string[]) => {
    const built = buildLab(readLab('cli-vlans-trunk'));
    await typeCommands(built, 'SW1', ['configure terminal', 'interface GigabitEthernet0/0/24', 'switchport mode trunk', ...commands, 'end']);
    return device(built, 'SW1').ports.find((p) => p.name === 'GE0/0/24')?.config.allowedVlans;
  };

  it('replaces the list with a comma list', async () => {
    expect(await trunkList(['switchport trunk allowed vlan 10,20'])).toEqual([10, 20]);
  });

  it('adds with add and removes with remove', async () => {
    expect(await trunkList(['switchport trunk allowed vlan 10', 'switchport trunk allowed vlan add 30'])).toEqual([10, 30]);
    expect(await trunkList(['switchport trunk allowed vlan 10,20', 'switchport trunk allowed vlan remove 20'])).toEqual([10]);
  });
});

describe('access-list, ip access-group and show access-lists', () => {
  const aclSetup = ['configure terminal', 'access-list 110 deny ip host 192.0.2.10 198.51.100.0 0.0.0.255', 'access-list 110 permit ip any any', 'end'];

  it('stores the entries and shows them', async () => {
    const built = buildLab(readLab('cli-access-list'));
    await typeCommands(built, 'R1', aclSetup);
    const lines = await typeCommands(built, 'R1', ['show access-lists']);
    expect(lines.some((line) => line.includes('Extended IP access list 110'))).toBe(true);
    expect(lines.some((line) => line.includes('deny ip host 192.0.2.10 198.51.100.0 0.0.0.255'))).toBe(true);
  });

  it('binds the list to a port and direction, and an unbind removes it', async () => {
    const built = buildLab(readLab('cli-access-list'));
    await typeCommands(built, 'R1', [...aclSetup.slice(0, -1), 'interface GigabitEthernet0/0/0', 'ip access-group 110 in', 'end']);
    const bound = (d: ReturnType<typeof device>) => d.aclRules?.filter((r) => r.interfaceId && r.name === 'acl-110') ?? [];
    expect(bound(device(built, 'R1')).length).toBe(2);
    expect(bound(device(built, 'R1')).every((r) => r.direction === 'in')).toBe(true);
    await typeCommands(built, 'R1', ['configure terminal', 'interface GigabitEthernet0/0/0', 'no ip access-group 110 in', 'end']);
    expect(bound(device(built, 'R1')).length).toBe(0);
  });

  it('refuses a second list in the same direction on one port', async () => {
    const built = buildLab(readLab('cli-access-list'));
    await typeCommands(built, 'R1', [...aclSetup.slice(0, -1), 'interface GigabitEthernet0/0/0', 'ip access-group 110 in']);
    await typeCommands(built, 'R1', ['configure terminal', 'access-list 120 permit ip any any', 'interface GigabitEthernet0/0/0']);
    const lines = await typeCommands(built, 'R1', ['ip access-group 120 in']);
    expect(lines.some((line) => line.includes('already applied'))).toBe(true);
  });

  it('does not store an entry with an unknown protocol and reports it', async () => {
    const built = buildLab(readLab('cli-access-list'));
    const lines = await typeCommands(built, 'R1', ['configure terminal', 'access-list 110 deny gre any any']);
    expect(lines.some((line) => line.includes('Invalid input'))).toBe(true);
    expect(device(built, 'R1').aclRules ?? []).toEqual([]);
  });
});

describe('Cisco prompts', () => {
  it('shows the mode in the prompt of each level', async () => {
    const built = buildLab(readLab('cli-ospf-single-area'));
    const lines = await typeCommands(built, 'R1', ['show ip route', 'configure terminal', 'interface GigabitEthernet0/0/0', 'exit', 'router ospf 1', 'show ip route']);
    const prompts = lines.filter((line) => line.startsWith('R1')).map((line) => line.split(' ')[0]);
    expect(prompts).toEqual(['R1#', 'R1#', 'R1(config)#', 'R1(config-if)#', 'R1(config)#', 'R1(config-router)#']);
  });
});

describe('spanning-tree mode', () => {
  it('maps the Cisco mode names to the simulator modes', async () => {
    const built = buildLab(readLab('cli-vlans-trunk'));
    const lines = await typeCommands(built, 'SW1', ['configure terminal', 'spanning-tree mode rapid-pvst']);
    expect(lines.some((line) => /Error|Unrecognized/.test(line))).toBe(false);
    expect(device(built, 'SW1').stpMode).toBe('rstp');
  });
});
