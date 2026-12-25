import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { executeCliCommand, initializeCommandRegistry } from '../../../store/slices/cli/CommandExecutor';
import { globalCommandRegistry } from '../../../store/slices/cli/commands/base/CommandRegistry';
import { registerFeatureCommands } from '../../../features/featureRegistry';
import { buildGuidedLabTopology } from '../../../features/guided-labs/domain/setup';
import { parseGuidedLab } from '../../../features/guided-labs/domain/guards';
import type { GuidedLab } from '../../../features/guided-labs/domain/types';
import type { NetworkCable, NetworkDevice } from '../../../types/NetworkTypes';

export const LAB_FILE_IDS = [
  'two-pcs-one-switch',
  'vlans-and-trunks',
  'spanning-tree-root',
  'ospf-single-area',
  'static-routes',
  'backup-static-route',
  'dhcp-basics',
  'dhcp-relay-between-vlans',
  'inter-vlan-routing',
  'edge-port-protection',
  'access-list-block-host',
  'link-aggregation',
  'ospf-two-areas',
  'default-route',
  'fix-the-broken-network',
  'acl-allow-web-only',
  'troubleshoot-wrong-prefix',
  'troubleshoot-access-port-vlan',
  'troubleshoot-missing-return-route',
  'troubleshoot-trunk-missing-vlan',
  'troubleshoot-wrong-gateway',
  'troubleshoot-duplicate-address',
  'same-subnet-hosts',
  'switch-management-address',
  'ipv6-static-route',
  'nat-pat-small-office',
  'cli-first-config',
  'cli-vlans-trunk',
  'cli-routing-between-vlans',
  'cli-static-and-default',
  'cli-ospf-single-area',
  'cli-access-list',
  'router-on-a-stick',
  'vrrp-gateway',
  'troubleshoot-native-vlan',
] as const;

export const labFilePath = (id: string): string =>
  fileURLToPath(new URL(`../../../../public/labs/${id}.json`, import.meta.url));

export const readLabText = (id: string): string => readFileSync(labFilePath(id), 'utf8');

export function readLab(id: string): GuidedLab {
  const parsed = parseGuidedLab(JSON.parse(readLabText(id)));
  if (!parsed.ok) throw new Error(`lab ${id} is invalid at ${parsed.error.path}`);
  return parsed.value;
}

let registryReady = false;
function ensureRegistry(): void {
  if (registryReady) return;
  registryReady = true;
  globalCommandRegistry.clear();
  initializeCommandRegistry();
  registerFeatureCommands(globalCommandRegistry);
}

export interface Built {
  devices: NetworkDevice[];
  cables: NetworkCable[];
}

/** A lab topology with deterministic ids and a distinct, increasing MAC address per device. */
export function buildLab(lab: GuidedLab): Built {
  let counter = 0;
  const built = buildGuidedLabTopology(lab, {
    ids: () => {
      counter += 1;
      return `id-${counter}`;
    },
    random: () => 0.5,
  });
  if (!built.ok) throw new Error(`setup failed: ${built.error.detail}`);
  built.value.devices.forEach((device, index) => {
    device.macAddress = `50:50:00:00:00:${String(index + 16).padStart(2, '0')}`;
  });
  return built.value;
}


/** Joins two free ports the way the canvas does. */
export function cablePorts(built: Built, aHost: string, aPort: string, bHost: string, bPort: string): void {
  const a = built.devices.find((device) => device.hostname === aHost);
  const b = built.devices.find((device) => device.hostname === bHost);
  if (!a || !b) throw new Error(`missing device ${aHost} or ${bHost}`);
  const pa = a.ports.find((port) => port.name === aPort);
  const pb = b.ports.find((port) => port.name === bPort);
  if (!pa || !pb) throw new Error(`missing port ${aHost}:${aPort} or ${bHost}:${bPort}`);
  const link = {
    id: `cable-${aHost}-${bHost}`,
    type: 'copper' as const,
    sourceDeviceId: a.id,
    sourcePortId: pa.id,
    targetDeviceId: b.id,
    targetPortId: pb.id,
  };
  built.cables.push(link);
  pa.status = 'up';
  pa.connectedCableId = link.id;
  pb.status = 'up';
  pb.connectedCableId = link.id;
}

/** Cables the first lab, which starts with no links so the learner joins the ports. */
export function cableTwoPcsOneSwitch(built: Built): void {
  cablePorts(built, 'PC1', 'eth0', 'SW1', 'GE0/0/1');
  cablePorts(built, 'PC2', 'eth0', 'SW1', 'GE0/0/2');
}

/** Types commands into the console of one device, as a learner would. */
export async function typeCommands(built: Built, hostname: string, commands: readonly string[]): Promise<string[]> {
  ensureRegistry();
  const device = built.devices.find((d) => d.hostname === hostname);
  if (!device) throw new Error(`no device ${hostname}`);
  const lines: string[] = [];
  for (const command of commands) {
    const current = built.devices.find((d) => d.hostname === hostname) ?? device;
    const result = await executeCliCommand(
      command,
      current,
      built.devices,
      built.cables,
      (id) => built.devices.find((d) => d.id === id),
      () => undefined,
    );
    // Apply the results the way the console does: the device, then other devices the command changed
    const replace = (updated: NetworkDevice): void => {
      const index = built.devices.findIndex((d) => d.id === updated.id);
      if (index !== -1) built.devices[index] = updated;
    };
    if (result.device) replace(result.device);
    result.deviceUpdates?.forEach((updated) => replace(updated));
    lines.push(...result.output);
  }
  return lines;
}

export const SOLUTIONS: Record<string, Array<[string, string[]]>> = {
  'nat-pat-small-office': [
    ['R1', ['enable', 'configure terminal', 'access-list 1 permit 192.0.2.0 0.0.0.255', 'interface GE0/0/0', 'ip nat inside', 'exit', 'interface GE0/0/1', 'ip nat outside', 'exit', 'ip nat inside source list 1 interface GE0/0/1 overload', 'end']],
  ],
  'vlans-and-trunks': [
    ['SW1', ['system-view', 'vlan batch 10 20', 'interface GE0/0/1', 'port link-type access', 'port default vlan 10', 'quit', 'interface GE0/0/24', 'port link-type trunk', 'port trunk allow-pass vlan 10 20', 'quit', 'return']],
    ['SW2', ['system-view', 'vlan batch 10 20', 'interface GE0/0/1', 'port link-type access', 'port default vlan 10', 'quit', 'interface GE0/0/2', 'port link-type access', 'port default vlan 20', 'quit', 'interface GE0/0/24', 'port link-type trunk', 'port trunk allow-pass vlan 10 20', 'quit', 'return']],
  ],
  'spanning-tree-root': [
    ['SW1', ['system-view', 'stp enable', 'return']],
    ['SW2', ['system-view', 'stp enable', 'stp root primary', 'return']],
    ['SW3', ['system-view', 'stp enable', 'return']],
  ],
  'dhcp-basics': [
    ['R1', ['system-view', 'dhcp enable', 'ip pool LAN1', 'gateway-list 198.51.100.1', 'network 198.51.100.0 mask 255.255.255.0', 'dns-list 8.8.8.8', 'excluded-ip-address 198.51.100.1 198.51.100.10', 'quit', 'return']],
    ['PC1', ['dhclient']],
    ['PC2', ['dhclient']],
  ],
  'dhcp-relay-between-vlans': [
    ['SW1', ['system-view', 'interface vlanif10', 'ip address 192.0.2.1 24', 'quit', 'interface vlanif20', 'ip address 198.51.100.1 24', 'quit', 'dhcp enable', 'interface vlanif10', 'dhcp select relay', 'dhcp relay server-ip 198.51.100.2', 'return']],
    ['R1', ['system-view', 'dhcp enable', 'ip pool CLIENTS', 'network 192.0.2.0 mask 255.255.255.0', 'gateway-list 192.0.2.1', 'quit', 'return']],
    ['PC1', ['dhclient']],
  ],
  'static-routes': [
    ['R1', ['system-view', 'ip route-static 203.0.113.0 24 192.0.2.2', 'return']],
    ['R2', ['system-view', 'ip route-static 198.51.100.0 255.255.255.0 192.0.2.1', 'return']],
  ],
  'backup-static-route': [
    ['R1', ['system-view', 'ip route-static 203.0.113.0 24 192.0.2.2', 'ip route-static 203.0.113.0 24 192.0.2.6 preference 120', 'return']],
    ['R2', ['system-view', 'ip route-static 198.51.100.0 24 192.0.2.1', 'ip route-static 198.51.100.0 24 192.0.2.5 preference 120', 'return']],
  ],
  'inter-vlan-routing': [
    ['SW1', ['system-view', 'vlan batch 10 20', 'interface GE0/0/1', 'port link-type access', 'port default vlan 10', 'quit', 'interface GE0/0/2', 'port link-type access', 'port default vlan 20', 'quit', 'interface vlanif10', 'ip address 192.0.2.1 24', 'quit', 'interface vlanif20', 'ip address 198.51.100.1 24', 'quit', 'return']],
  ],
  'edge-port-protection': [
    ['SW1', ['system-view', 'interface GE0/0/1', 'portfast enable', 'bpdu guard enable', 'port-security enable', 'port-security max-mac-num 1', 'quit', 'interface GE0/0/2', 'portfast enable', 'bpdu guard enable', 'quit', 'return']],
  ],
  'access-list-block-host': [
    ['R1', ['system-view', 'acl rule add BLOCK-PC1 deny GE0/0/1 in src=192.0.2.11/32 dst=198.51.100.0/24', 'return']],
  ],
  'link-aggregation': [
    ['SW1', ['system-view', 'interface eth-trunk 1', 'lacp mode active', 'quit', 'interface GE0/0/1', 'eth-trunk 1', 'quit', 'interface GE0/0/2', 'eth-trunk 1', 'quit', 'return']],
    ['SW2', ['system-view', 'interface eth-trunk 1', 'lacp mode passive', 'quit', 'interface GE0/0/1', 'eth-trunk 1', 'quit', 'interface GE0/0/2', 'eth-trunk 1', 'quit', 'return']],
  ],
  'ospf-two-areas': [
    ['R1', ['system-view', 'ospf 1 router-id 1.1.1.1', 'ospf 1 area 0 network 198.51.100.0 0.0.0.3', 'ospf 1 area 0 network 192.0.2.0 0.0.0.127', 'return']],
    ['R2', ['system-view', 'ospf 1 router-id 2.2.2.2', 'ospf 1 area 0 network 198.51.100.0 0.0.0.3', 'ospf 1 area 1 network 198.51.100.4 0.0.0.3', 'return']],
    ['R3', ['system-view', 'ospf 1 router-id 3.3.3.3', 'ospf 1 area 1 network 198.51.100.4 0.0.0.3', 'ospf 1 area 1 network 203.0.113.0 0.0.0.127', 'return']],
  ],
  'default-route': [
    ['R1', ['system-view', 'ip route-static 0.0.0.0 0 198.51.100.2', 'return']],
    ['ISP', ['system-view', 'ip route-static 192.0.2.0 255.255.255.0 198.51.100.1', 'return']],
  ],
  'fix-the-broken-network': [
    ['SW1', ['system-view', 'interface GE0/0/24', 'port trunk allow-pass vlan 10', 'quit', 'return']],
    ['SW2', ['system-view', 'interface GE0/0/24', 'port trunk allow-pass vlan 10', 'quit', 'return']],
    ['R1', ['system-view', 'undo ip route-static 203.0.113.0 24 198.51.100.9', 'ip route-static 203.0.113.0 24 198.51.100.2', 'return']],
  ],
  'acl-allow-web-only': [
    ['R1', ['system-view', 'acl rule add WEB-OK permit GE0/0/1 in protocol=tcp dstport=80 src=192.0.2.0/24 dst=198.51.100.10/32', 'acl rule add DENY-REST deny GE0/0/1 in src=192.0.2.0/24 dst=198.51.100.10/32', 'return']],
  ],
  'ipv6-static-route': [
    ['PC1', ['ipv6 address 2001:db8:1::10/64', 'ipv6 gateway 2001:db8:1::1']],
    ['PC2', ['ipv6 address 2001:db8:2::10/64', 'ipv6 gateway 2001:db8:2::1']],
    ['R1', ['configure terminal', 'ipv6 unicast-routing', 'interface GE0/0/1', 'ipv6 address 2001:db8:1::1/64', 'exit', 'interface GE0/0/0', 'ipv6 address 2001:db8:12::1/64', 'exit', 'ipv6 route 2001:db8:2::/64 2001:db8:12::2', 'exit']],
    ['R2', ['configure terminal', 'ipv6 unicast-routing', 'interface GE0/0/1', 'ipv6 address 2001:db8:2::1/64', 'exit', 'interface GE0/0/0', 'ipv6 address 2001:db8:12::2/64', 'exit', 'ipv6 route 2001:db8:1::/64 2001:db8:12::1', 'exit']],
  ],
  'ospf-single-area': [
    ['R1', ['system-view', 'ospf 1 router-id 1.1.1.1', 'ospf 1 area 0 network 192.0.2.0 0.0.0.3', 'ospf 1 area 0 network 203.0.113.0 0.0.0.127', 'return']],
    ['R2', ['system-view', 'ospf 1 router-id 2.2.2.2', 'ospf 1 area 0 network 192.0.2.0 0.0.0.3', 'ospf 1 area 0 network 198.51.100.0 0.0.0.3', 'return']],
    ['R3', ['system-view', 'ospf 1 router-id 3.3.3.3', 'ospf 1 area 0 network 198.51.100.0 0.0.0.3', 'ospf 1 area 0 network 203.0.113.128 0.0.0.127', 'return']],
  ],
  'troubleshoot-wrong-prefix': [
    ['PC1', ['ip set 192.0.2.200 24']],
  ],
  'troubleshoot-access-port-vlan': [
    ['SW1', ['system-view', 'interface GE0/0/2', 'port default vlan 10', 'quit', 'return']],
  ],
  'troubleshoot-missing-return-route': [
    ['R2', ['system-view', 'ip route-static 192.0.2.0 24 198.51.100.1', 'return']],
  ],
  'troubleshoot-trunk-missing-vlan': [
    ['SW1', ['system-view', 'interface GE0/0/24', 'port trunk allow-pass vlan 10', 'quit', 'return']],
    ['SW2', ['system-view', 'interface GE0/0/24', 'port trunk allow-pass vlan 10', 'quit', 'return']],
  ],
  'troubleshoot-wrong-gateway': [
    ['PC1', ['ip gateway 192.0.2.1']],
  ],
  'troubleshoot-duplicate-address': [
    ['PC2', ['ip set 192.0.2.12 24']],
  ],
  'two-pcs-one-switch': [
    ['PC1', ['ip set 192.0.2.11 24']],
    ['PC2', ['ip set 192.0.2.12 24']],
  ],
  'same-subnet-hosts': [
    ['PC2', ['ip set 192.0.2.12 24']],
    ['PC3', ['ip set 198.51.100.13 24']],
  ],
  'switch-management-address': [
    ['SW1', ['system-view', 'interface vlanif10', 'ip address 192.0.2.2 24', 'quit', 'return']],
  ],
  'cli-first-config': [
    ['R1', ['configure terminal', 'interface GigabitEthernet0/0/0', 'ip address 192.0.2.1 255.255.255.0', 'no shutdown', 'exit', 'interface GigabitEthernet0/0/1', 'ip address 198.51.100.1 255.255.255.0', 'no shutdown', 'end']],
  ],
  'cli-vlans-trunk': [
    ['SW1', ['configure terminal', 'vlan 10', 'name Sales', 'exit', 'vlan 20', 'exit', 'interface GigabitEthernet0/0/1', 'switchport mode access', 'switchport access vlan 10', 'exit', 'interface GigabitEthernet0/0/24', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20', 'end']],
    ['SW2', ['configure terminal', 'vlan 10', 'exit', 'vlan 20', 'exit', 'interface GigabitEthernet0/0/1', 'switchport mode access', 'switchport access vlan 10', 'exit', 'interface GigabitEthernet0/0/2', 'switchport mode access', 'switchport access vlan 20', 'exit', 'interface GigabitEthernet0/0/24', 'switchport mode trunk', 'switchport trunk allowed vlan 10,20', 'end']],
  ],
  'cli-routing-between-vlans': [
    ['SW1', ['configure terminal', 'vlan 10', 'exit', 'vlan 20', 'exit', 'interface GigabitEthernet0/0/1', 'switchport mode access', 'switchport access vlan 10', 'exit', 'interface GigabitEthernet0/0/2', 'switchport mode access', 'switchport access vlan 20', 'exit', 'interface vlan 10', 'ip address 192.0.2.1 255.255.255.0', 'no shutdown', 'exit', 'interface vlan 20', 'ip address 198.51.100.1 255.255.255.0', 'no shutdown', 'end']],
  ],
  'cli-static-and-default': [
    ['R1', ['configure terminal', 'ip route 203.0.113.0 255.255.255.0 198.51.100.2', 'end']],
    ['R2', ['configure terminal', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1', 'end']],
  ],
  'cli-ospf-single-area': [
    ['R1', ['configure terminal', 'router ospf 1', 'router-id 1.1.1.1', 'network 198.51.100.0 0.0.0.3 area 0', 'network 192.0.2.0 0.0.0.255 area 0', 'end']],
    ['R2', ['configure terminal', 'router ospf 1', 'router-id 2.2.2.2', 'network 198.51.100.0 0.0.0.3 area 0', 'network 198.51.100.4 0.0.0.3 area 0', 'end']],
    ['R3', ['configure terminal', 'router ospf 1', 'router-id 3.3.3.3', 'network 198.51.100.4 0.0.0.3 area 0', 'network 203.0.113.0 0.0.0.255 area 0', 'end']],
  ],
  'vrrp-gateway': [
    ['SW3', ['system-view', 'vlan batch 10 20', 'interface GE0/0/1', 'port link-type access', 'port default vlan 10', 'quit', 'interface GE0/0/2', 'port link-type access', 'port default vlan 20', 'quit', 'interface GE0/0/23', 'port link-type trunk', 'port trunk allow-pass vlan 10 20', 'quit', 'interface GE0/0/24', 'port link-type trunk', 'port trunk allow-pass vlan 10 20', 'return']],
    ['SW1', ['system-view', 'vlan batch 10 20', 'interface GE0/0/1', 'port link-type trunk', 'port trunk allow-pass vlan 10 20', 'quit', 'interface vlanif10', 'ip address 192.0.2.2 24', 'vrrp vrid 1 virtual-ip 192.0.2.1', 'vrrp vrid 1 priority 120', 'quit', 'interface vlanif20', 'ip address 198.51.100.2 24', 'vrrp vrid 1 virtual-ip 198.51.100.1', 'vrrp vrid 1 priority 120', 'return']],
    ['SW2', ['system-view', 'vlan batch 10 20', 'interface GE0/0/1', 'port link-type trunk', 'port trunk allow-pass vlan 10 20', 'quit', 'interface vlanif10', 'ip address 192.0.2.3 24', 'vrrp vrid 1 virtual-ip 192.0.2.1', 'quit', 'interface vlanif20', 'ip address 198.51.100.3 24', 'vrrp vrid 1 virtual-ip 198.51.100.1', 'return']],
    ['SW3', ['system-view', 'interface GE0/0/23', 'shutdown', 'return']],
  ],
  'cli-access-list': [
    ['R1', ['configure terminal', 'access-list 110 deny ip host 192.0.2.10 198.51.100.0 0.0.0.255', 'access-list 110 permit ip any any', 'interface GigabitEthernet0/0/0', 'ip access-group 110 in', 'end']],
  ],
  'router-on-a-stick': [
    ['SW1', ['system-view', 'vlan batch 10 20', 'interface GE0/0/1', 'port link-type access', 'port default vlan 10', 'quit', 'interface GE0/0/2', 'port link-type access', 'port default vlan 20', 'quit', 'interface GE0/0/24', 'port link-type trunk', 'port trunk allow-pass vlan 10 20', 'quit', 'return']],
    ['R1', ['system-view', 'interface GE0/0/0.10', 'dot1q termination vid 10', 'ip address 192.0.2.1 24', 'quit', 'interface GE0/0/0.20', 'dot1q termination vid 20', 'ip address 198.51.100.1 24', 'quit', 'return']],
  ],
  'troubleshoot-native-vlan': [
    ['SW2', ['system-view', 'interface GE0/0/24', 'port trunk pvid vlan 10', 'return']],
  ],
};

export async function solve(built: Built, id: string): Promise<void> {
  for (const [hostname, commands] of SOLUTIONS[id]) {
    const lines = await typeCommands(built, hostname, commands);
    const bad = lines.filter((line) => /^Error|Unrecognized|requires/.test(line));
    if (bad.length > 0) throw new Error(`${hostname}: ${bad.join(' / ')}`);
  }
}
