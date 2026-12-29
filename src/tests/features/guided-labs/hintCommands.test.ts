import { describe, expect, it } from 'vitest';
import { LAB_FILE_IDS, buildLab, readLab, typeCommands } from './fixtures';

/**
 * Every hint of every lab, typed the way a beginner would: from the prompt a
 * freshly opened lab starts in. A hint that names a command is listed with the
 * device and the commands, each of them word for word as the hint writes it.
 * A hint that names no command is listed as null. `before` is the work of
 * earlier tasks the hint builds on; it always ends at the starting prompt.
 */
interface Typed {
  on: string;
  type: string[];
  before?: string[];
}

const on = (device: string, type: string[], before?: string[]): Typed => ({ on: device, type, before });

const sys = 'system-view';
const conf = 'configure terminal';
const gi0 = 'interface GigabitEthernet0/0/0';
const gi1 = 'interface GigabitEthernet0/0/1';

const VRP_PORT = [sys, 'interface GE0/0/1'];

const HINTS: Record<string, Record<string, Array<Typed | null>>> = {
  'two-pcs-one-switch': {
    'cable-the-pcs': [null, null, null],
    'give-addresses': [null, null, on('PC1', ['ip set 192.0.2.11 24'])],
    'ping-each-other': [null, null, on('PC1', ['ping 192.0.2.12'])],
    'see-the-mac-table': [null, null, on('SW1', ['display mac-address'])],
  },
  'vlans-and-trunks': {
    'create-vlans': [null, null, on('SW1', [sys, 'vlan batch 10 20'])],
    'assign-access-ports': [null, null, on('SW1', [...VRP_PORT, 'port link-type access', 'port default vlan 10'], [sys, 'vlan batch 10 20', 'return'])],
    'configure-trunk': [null, null, on('SW1', [sys, 'interface GE0/0/24', 'port link-type trunk', 'port trunk allow-pass vlan 10 20'], [sys, 'vlan batch 10 20', 'return'])],
    'verify-isolation': [null],
  },
  'spanning-tree-root': {
    'enable-stp': [null, null, on('SW1', [sys, 'stp enable'])],
    'choose-root': [null, null, on('SW2', [sys, 'stp root primary'], [sys, 'stp enable', 'return'])],
    'find-blocked-port': [null, null],
  },
  'ospf-single-area': {
    'start-ospf': [null, null, on('R1', [sys, 'ospf 1 router-id 1.1.1.1'])],
    'advertise-networks': [
      null,
      null,
      on('R1', [sys, 'ospf 1 area 0 network 192.0.2.0 0.0.0.3', 'ospf 1 area 0 network 203.0.113.0 0.0.0.127'], [sys, 'ospf 1 router-id 1.1.1.1', 'return']),
      on('R1', [sys, 'undo ospf 1 area 1 network 203.0.113.0 0.0.0.127'], [sys, 'ospf 1 router-id 1.1.1.1', 'ospf 1 area 1 network 203.0.113.0 0.0.0.127', 'return']),
    ],
    'full-reachability': [null, null],
  },
  'static-routes': {
    'route-on-r1': [null, null, on('R1', [sys, 'ip route-static 203.0.113.0 24 192.0.2.2'])],
    'route-on-r2': [null, on('R2', [sys, 'ip route-static 198.51.100.0 24 192.0.2.1'])],
    'verify-reachability': [null],
  },
  'backup-static-route': {
    'main-route-r1': [null, null, on('R1', [sys, 'ip route-static 203.0.113.0 24 192.0.2.2'])],
    'main-route-r2': [null, on('R2', [sys, 'ip route-static 198.51.100.0 24 192.0.2.1'])],
    'backup-route-r1': [
      null,
      on('R1', [sys, 'ip route-static 203.0.113.0 24 192.0.2.6 preference 120']),
      on('R1', ['display ip routing-table']),
    ],
    'backup-route-r2': [null, on('R2', [sys, 'ip route-static 198.51.100.0 24 192.0.2.5 preference 120'])],
    'verify-reachability': [null],
  },
  'dhcp-basics': {
    'serve-addresses': [on('R1', [sys, 'dhcp enable', 'ip pool LAN1']), null, null],
    'exclude-addresses': [null, null],
  },
  'dhcp-relay-between-vlans': {
    'create-gateways': [null, null, on('SW1', [sys, 'interface vlanif10', 'ip address 192.0.2.1 24'])],
    'relay-the-requests': [null, null, on('SW1', [sys, 'dhcp enable', 'interface vlanif10', 'dhcp select relay', 'dhcp relay server-ip 198.51.100.2'])],
    'ping-the-gateway': [null, null, on('PC1', ['ping 192.0.2.1'])],
  },
  'inter-vlan-routing': {
    'create-vlans': [on('SW1', [sys, 'vlan batch 10 20'])],
    'assign-ports': [null, on('SW1', [...VRP_PORT, 'port link-type access', 'port default vlan 10'], [sys, 'vlan batch 10 20', 'return'])],
    'vlan-interfaces': [null, on('SW1', [sys, 'interface vlanif10', 'ip address 192.0.2.1 24', 'quit'], [sys, 'vlan batch 10 20', 'return'])],
    'verify-routing': [null],
  },
  'edge-port-protection': {
    'fast-start': [null, on('SW1', [...VRP_PORT, 'portfast enable'])],
    'bpdu-guard': [null, on('SW1', [...VRP_PORT, 'bpdu guard enable'])],
    'limit-macs': [null, on('SW1', [...VRP_PORT, 'port-security enable', 'port-security max-mac-num 1'])],
  },
  'access-list-block-host': {
    'block-pc1': [null, null, on('R1', [sys, 'acl rule add BLOCK-PC1 deny GE0/0/1 in src=192.0.2.11/32 dst=198.51.100.0/24'])],
    'keep-the-rest': [null, null],
  },
  'link-aggregation': {
    'create-group': [null, on('SW1', [sys, 'interface eth-trunk 1', 'lacp mode active'])],
    'add-members': [null, on('SW1', [...VRP_PORT, 'eth-trunk 1', 'quit'], [sys, 'interface eth-trunk 1', 'return'])],
    'bundle-forms': [null, null],
  },
  'ospf-two-areas': {
    'start-ospf': [null, on('R1', [sys, 'ospf 1 router-id 1.1.1.1'])],
    'backbone': [
      null,
      null,
      on('R1', [sys, 'ospf 1 area 0 network 198.51.100.0 0.0.0.3', 'ospf 1 area 0 network 192.0.2.0 0.0.0.127'], [sys, 'ospf 1 router-id 1.1.1.1', 'return']),
      on('R1', [sys, 'undo ospf 1 area 1 network 192.0.2.0 0.0.0.127'], [sys, 'ospf 1 router-id 1.1.1.1', 'ospf 1 area 1 network 192.0.2.0 0.0.0.127', 'return']),
    ],
    'second-area': [null, on('R2', [sys, 'ospf 1 area 1 network 198.51.100.4 0.0.0.3'], [sys, 'ospf 1 router-id 2.2.2.2', 'return'])],
    'routes-across-areas': [null, null],
    'end-to-end': [null],
  },
  'default-route': {
    'default-route': [null, on('R1', [sys, 'ip route-static 0.0.0.0 0 198.51.100.2'])],
    'return-route': [null, on('ISP', [sys, 'ip route-static 192.0.2.0 24 198.51.100.1'])],
    'verify': [null],
  },
  'fix-the-broken-network': {
    'fix-trunk': [null, null, on('SW1', [sys, 'interface GE0/0/24', 'port trunk allow-pass vlan 10'])],
    'fix-route': [
      null,
      null,
      on('R1', [sys, 'undo ip route-static 203.0.113.0 24 198.51.100.9', 'ip route-static 203.0.113.0 24 198.51.100.2']),
    ],
    'verify': [null],
  },
  'acl-allow-web-only': {
    'block-the-rest': [
      null,
      null,
      on('R1', [
        sys,
        'acl rule add WEB-OK permit GE0/0/1 in protocol=tcp dstport=80 src=192.0.2.0/24 dst=198.51.100.10/32',
        'acl rule add DENY-REST deny GE0/0/1 in src=192.0.2.0/24 dst=198.51.100.10/32',
      ]),
    ],
    'keep-web': [null, null],
  },
  'troubleshoot-wrong-prefix': {
    'fix-mask': [on('PC1', ['ip show']), null, on('PC1', ['ip set 192.0.2.200 24'])],
    'verify': [null],
  },
  'troubleshoot-access-port-vlan': {
    'fix-port-vlan': [null, null, on('SW1', [sys, 'interface GE0/0/2', 'port default vlan 10'])],
    'verify': [null],
  },
  'troubleshoot-missing-return-route': {
    'return-route': [null, null, on('R2', [sys, 'ip route-static 192.0.2.0 24 198.51.100.1'])],
    'verify': [null],
  },
  'troubleshoot-trunk-missing-vlan': {
    'carry-vlan-10': [null, on('SW1', [sys, 'interface GE0/0/24', 'port trunk allow-pass vlan 10'])],
    'verify': [null],
  },
  'troubleshoot-wrong-gateway': {
    'fix-gateway': [on('PC1', ['ip show']), on('PC1', ['ip gateway 192.0.2.1'])],
    'verify': [null],
  },
  'troubleshoot-duplicate-address': {
    'free-address': [on('PC1', ['ip show']), on('PC2', ['ip set 192.0.2.12 24'])],
    'verify': [null],
  },
  'same-subnet-hosts': {
    'same-network': [null, null, on('PC2', ['ip set 192.0.2.12 24'])],
    'other-network': [null, on('PC3', ['ip set 198.51.100.13 24'])],
  },
  'switch-management-address': {
    'switch-address': [null, null, on('SW1', [sys, 'interface vlanif10', 'ip address 192.0.2.2 24'])],
    'reach-switch': [null],
  },
  'ipv6-static-route': {
    'lan-addresses': [
      on('R1', [conf, 'interface GE0/0/1', 'ipv6 address 2001:db8:1::1/64']),
      on('PC1', ['ipv6 address 2001:db8:1::10/64']),
    ],
    'link-and-gateways': [on('PC1', ['ipv6 gateway 2001:db8:1::1']), null],
    'static-routes': [
      on('R1', [conf, 'ipv6 unicast-routing']),
      on('R1', [conf, 'ipv6 route 2001:db8:2::/64 2001:db8:12::2']),
    ],
    'verify': [null, null],
  },
  'nat-pat-small-office': {
    'translate-the-office': [
      null,
      null,
      on('R1', [
        conf,
        'access-list 1 permit 192.0.2.0 0.0.0.255',
        'interface GE0/0/0',
        'ip nat inside',
        'exit',
        'interface GE0/0/1',
        'ip nat outside',
        'exit',
        'ip nat inside source list 1 interface GE0/0/1 overload',
      ]),
    ],
  },
  'cli-first-config': {
    'address-first-lan': [
      on('R1', [conf, gi0]),
      on('R1', [conf, gi0, 'ip address 192.0.2.1 255.255.255.0']),
      on('R1', [conf, gi0, 'no shutdown', 'end', 'show ip interface brief']),
    ],
    'address-second-lan': [on('R1', [conf, gi1]), null],
    'ping-through-router': [on('R1', ['show ip interface brief'])],
  },
  'cli-vlans-trunk': {
    'create-vlans': [on('SW1', [conf, 'vlan 10', 'exit']), on('SW1', [conf, 'vlan 10', 'exit', 'vlan 20', 'exit'])],
    'access-ports': [
      on('SW1', [conf, gi1, 'switchport mode access']),
      on('SW1', [conf, gi1, 'switchport access vlan 10'], [conf, 'vlan 10', 'end']),
    ],
    'configure-trunk': [
      on('SW1', [conf, 'interface GigabitEthernet0/0/24', 'switchport mode trunk']),
      on('SW1', [conf, 'interface GigabitEthernet0/0/24', 'switchport trunk allowed vlan 10,20'], [conf, 'vlan 10', 'exit', 'vlan 20', 'end']),
    ],
    'verify-isolation': [null, null],
  },
  'cli-routing-between-vlans': {
    'vlans-and-ports': [
      on('SW1', [conf, 'vlan 10', 'exit']),
      on('SW1', [conf, gi1, 'switchport mode access', 'switchport access vlan 10'], [conf, 'vlan 10', 'end']),
    ],
    'vlan-interfaces': [
      on('SW1', [conf, 'interface vlan 10'], [conf, 'vlan 10', 'end']),
      on('SW1', [conf, 'interface vlan 10', 'ip address 192.0.2.1 255.255.255.0', 'no shutdown'], [conf, 'vlan 10', 'end']),
    ],
    'verify-routing': [null],
  },
  'cli-static-and-default': {
    'static-on-r1': [null, on('R1', [conf, 'ip route 203.0.113.0 255.255.255.0 198.51.100.2'])],
    'default-on-r2': [null, on('R2', [conf, 'ip route 0.0.0.0 0.0.0.0 198.51.100.1'])],
    'verify-both-ways': [null],
  },
  'cli-ospf-single-area': {
    'enable-ospf': [
      on('R1', [conf, 'router ospf 1']),
      on('R1', [conf, 'router ospf 1', 'router-id 1.1.1.1', 'exit']),
    ],
    'advertise-networks': [
      on('R1', [conf, 'router ospf 1', 'network 198.51.100.0 0.0.0.3 area 0'], [conf, 'router ospf 1', 'router-id 1.1.1.1', 'end']),
      null,
      on('R1', [conf, 'router ospf 1', 'no network 192.0.2.0 0.0.0.255 area 1'], [conf, 'router ospf 1', 'network 192.0.2.0 0.0.0.255 area 1', 'end']),
    ],
    'learn-routes': [on('R1', ['show ip route'])],
    'verify-ping': [null],
  },
  'vrrp-gateway': {
    'carry-vlans': [null, on('SW3', [sys, 'vlan batch 10 20', 'interface GE0/0/1', 'port link-type access', 'port default vlan 10'])],
    'vlan-interfaces': [null, on('SW1', [sys, 'interface vlanif10', 'ip address 192.0.2.2 24'])],
    'shared-gateway': [null, on('SW1', [sys, 'interface vlanif10', 'vrrp vrid 1 virtual-ip 192.0.2.1', 'vrrp vrid 1 priority 120'])],
    'backup-answers': [null, on('SW3', [sys, 'interface GE0/0/23', 'shutdown'])],
  },
  'cli-access-list': {
    'block-pc1': [
      on('R1', [conf, 'access-list 110 deny ip host 192.0.2.10 198.51.100.0 0.0.0.255']),
      on('R1', [conf, 'access-list 110 permit ip any any']),
      on('R1', [conf, gi0, 'ip access-group 110 in'], [conf, 'access-list 110 permit ip any any', 'end']),
    ],
    'keep-other-traffic': [null, null],
  },
  'router-on-a-stick': {
    'create-vlans': [null, on('SW1', [sys, 'vlan batch 10 20'])],
    'assign-ports': [null, on('SW1', [...VRP_PORT, 'port link-type access', 'port default vlan 10'], [sys, 'vlan batch 10 20', 'return'])],
    'trunk-to-router': [null, on('SW1', [sys, 'interface GE0/0/24', 'port link-type trunk', 'port trunk allow-pass vlan 10 20'], [sys, 'vlan batch 10 20', 'return'])],
    'subinterfaces': [null, on('R1', [sys, 'interface GE0/0/0.10', 'dot1q termination vid 10', 'ip address 192.0.2.1 24', 'quit'])],
    'verify-routing': [null],
  },
  'troubleshoot-native-vlan': {
    'match-the-native-vlan': [
      null,
      null,
      on('SW1', ['display port vlan']),
      null,
      null,
      on('SW2', [sys, 'interface GE0/0/24', 'port trunk pvid vlan 10']),
    ],
    'ping-across-the-trunk': [null, null, on('PC1', ['ping 192.0.2.12'])],
  },

};

const REFUSED = /^Error|^\s*%|Unrecognized|Unknown|Invalid|not found|does not exist|requires/i;
const report = process.env.HINT_REPORT === '1';

describe('lab hints', () => {
  it('have an entry here for every hint of every lab', () => {
    for (const id of LAB_FILE_IDS) {
      const lab = readLab(id);
      const expected = Object.fromEntries(lab.tasks.filter((t) => t.hints?.length).map((t) => [t.id, t.hints!.length]));
      expect(Object.fromEntries(Object.entries(HINTS[id] ?? {}).map(([task, hints]) => [task, hints.length])), id).toEqual(expected);
    }
  });

  it('are accepted when typed from the prompt the lab starts in', async () => {
    const failures: string[] = [];
    for (const id of LAB_FILE_IDS) {
      const lab = readLab(id);
      for (const task of lab.tasks) {
        for (const [index, typed] of (HINTS[id]?.[task.id] ?? []).entries()) {
          if (!typed) continue;
          const text = task.hints![index];
          const where = `${id} ${task.id}[${index}] on ${typed.on}`;
          const missing = typed.type.filter((command) => !text.includes(command));
          if (missing.length && !report) failures.push(`${where}: the hint does not say ${missing.join(' | ')}`);
          const built = buildLab(lab);
          if (typed.before) await typeCommands(built, typed.on, typed.before);
          const out = await typeCommands(built, typed.on, report ? typed.type.filter((c) => text.includes(c)) : typed.type);
          const refused = out.find((line) => REFUSED.test(line));
          if (refused) failures.push(`${where}: ${refused}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
