import { load } from 'js-yaml';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../wasm/wasmBridge', () => ({
  initWasm: async () => undefined,
  wasmSetTopology: () => undefined,
  wasmGetDevices: () => [],
  wasmExecuteCommand: () => null,
  wasmPing: () => '',
}));

import { executeCliCommand } from '../../../store/slices/cli/CommandExecutor';
import type { NetworkDevice } from '../../../types/NetworkTypes';
import { generateContainerlabConfig } from '../../../utils/exporters/containerlabExporter';
import { parseTopology } from '../../../utils/topology/topologyGuards';
import { createTestStore } from '../../helpers/createTestStore';
import { pairTopology } from './fixtures';

type Json = Record<string, any>;

const containerSettings = {
  kind: 'linux',
  image: 'example/image:1',
  binds: ['/tmp/example:/data'],
  env: { EXAMPLE: 'value' },
  cmd: 'true',
};

/** Two devices with every optional part filled in, as plain data. */
function fullTopology(): { devices: Json[]; cables: Json[] } {
  const { topology } = pairTopology();
  const data = JSON.parse(JSON.stringify(topology)) as { devices: Json[]; cables: Json[] };
  const [device] = data.devices;
  const port = device.ports[0];
  Object.assign(port, { stpRole: 'DESI', stpStatus: 'forwarding', loopLastEvent: 1700000000000 });
  Object.assign(port.config, {
    description: 'uplink',
    ipAddress: '192.0.2.1',
    subnetMask: 24,
    allowedVlans: [1, 10],
    helperAddresses: ['192.0.2.2'],
    loopDetectEnabled: true,
    qos: { limitMbps: 10, shapePct: 50, queues: [{ name: 'voice', weight: 2, dscp: 46 }] },
    qosUsage: { windowStart: 1, bytes: 2 },
    portSecurity: { enabled: true, maxMacs: 2, sticky: true, stickyMacs: ['00:00:5e:00:53:01'], recoverSeconds: 30 },
  });
  const lacpIdentity = { systemId: '00:00:5e:00:53:02', systemPriority: 1, portId: 1, portPriority: 1, key: 1 };
  Object.assign(device, {
    routingTable: [
      {
        destination: '192.0.2.0',
        mask: 24,
        proto: 'BGP',
        pre: 255,
        cost: 0,
        nextHop: '192.0.2.2',
        interface: 'GE0/0/1',
        bgpAttributes: { localPref: 100, asPath: [65000], origin: 'IGP', med: 0 },
      },
    ],
    dhcpPools: [
      {
        name: 'pool',
        network: '192.0.2.0',
        mask: 24,
        gateway: '192.0.2.1',
        dns: '192.0.2.53',
        usedIps: ['192.0.2.9'],
        excluded: [],
        staticBindings: [{ ip: '192.0.2.10', mac: '00:00:5e:00:53:03' }],
        leaseSeconds: 60,
      },
    ],
    vlanifs: [
      {
        id: 'vlanif10',
        vlanId: 10,
        enabled: true,
        ipAddress: '192.0.2.1',
        subnetMask: 24,
        vrrp: [{ id: '1', virtualIp: '192.0.2.254', priority: 100, state: 'MASTER' }],
      },
    ],
    ethTrunks: [
      {
        id: '1',
        name: 'Eth-Trunk1',
        mode: 'active',
        members: [port.id],
        enabled: true,
        actorState: 'down',
        partnerState: 'down',
        ports: {
          [port.id]: {
            actor: {
              ...lacpIdentity,
              state: {
                activity: 1,
                timeout: 1,
                aggregation: 1,
                synchronization: 0,
                collecting: 0,
                distributing: 0,
                defaulted: 1,
                expired: 0,
              },
            },
            partner: { ...lacpIdentity, state: 0 },
            state: 'down',
            selected: false,
            standby: false,
          },
        },
      },
    ],
    bgpConfig: {
      asNumber: 65000,
      routerId: '192.0.2.1',
      neighbors: [{ ip: '192.0.2.2', remoteAs: 65001, state: 'Established', description: 'peer' }],
      networks: ['192.0.2.0'],
      enabled: true,
    },
    ospfEnabled: true,
    ospfNeighbors: [{ neighborId: '192.0.2.2', interface: 'GE0/0/1', state: 'Full' }],
    ospfLsdb: [{ type: 'network', network: '192.0.2.0', wildcard: '0.0.0.255', area: '0', advertisedBy: 'a' }],
    ospfTimers: { hello: 10, dead: 40, processId: 1 },
    lldpNeighbors: [{ id: '1', localPort: 'GE0/0/1', remoteDevice: 'b', remotePort: 'GE0/0/0', capabilities: 'R' }],
    natRules: [{ id: 'nat-1', type: 'static', privateIp: '192.0.2.5', publicIp: '198.51.100.5' }],
    natSessions: [{ id: 's-1', type: 'static', privateIp: '192.0.2.5', protocol: 'tcp', createdAt: 1, lastUsed: 2 }],
    aclRules: [{ id: 'acl-1', action: 'permit', protocol: 'any', source: 'any', destination: 'any', hits: 0 }],
    dnsServers: ['192.0.2.53'],
    qosHistory: [{ id: 'q-1', timestamp: 1700000000000, portName: 'GE0/0/1', note: 'limit 10Mbps' }],
    vxlanVnis: [{ vni: 5000, vtepIp: '192.0.2.1', bdId: 10 }],
    bridgeDomains: [{ id: 10, vni: 5000 }],
    netconfEnabled: true,
    netconfConfig: { port: 830, sshEnabled: true },
    restconfEnabled: true,
    restconfConfig: { port: 443, secure: true, rootPath: '/restconf' },
  });
  return data;
}

const fileText = (topology: unknown): string =>
  JSON.stringify({ format: 'netsim-topology', version: 1, name: 'Received', topology });

/** Imports a file and restores it onto the canvas, as the workspace panel does. */
function openFile(topology: unknown) {
  const store = createTestStore();
  const imported = store.getState().workspaceImportText(fileText(topology));
  if (!imported.ok) return { store, imported };
  const restored = store.getState().workspaceRestoreSnapshot(imported.value.snapshot.id);
  if (!restored.ok) throw new Error(restored.error);
  return { store, imported };
}

const DISPLAY_COMMANDS = [
  'display acl',
  'display alarms',
  'display arp',
  'display bgp peer',
  'display bgp routing-table',
  'display eth-trunk 1',
  'display interface brief',
  'display interface GE0/0/1',
  'display ip interface brief',
  'display ip routing-table',
  'display lldp neighbor',
  'display loopback-detect',
  'display mac-address',
  'display ospf lsdb',
  'display qos',
  'display stp',
  'display vlan',
  'display current-configuration',
  'display this',
  'show ip interface brief',
  'show ip route',
  'show running-config',
  'show vlan brief',
  'show version',
  'show ip nat translations',
];

async function failures(devices: NetworkDevice[]): Promise<string[]> {
  const found: string[] = [];
  for (const command of DISPLAY_COMMANDS) {
    const result = await executeCliCommand(command, devices[0], devices, [], () => undefined, () => {}, []);
    const failed = result.output.find((line) => line.includes('Command execution failed'));
    if (failed !== undefined) found.push(`${command}: ${failed}`);
  }
  return found;
}

/** Every place inside `value`, as a list of member names. */
function places(value: unknown, prefix: string[] = []): string[][] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([name, item]) => [[...prefix, name], ...places(item, [...prefix, name])]);
}

const HOSTILE: unknown[] = [{ a: 1 }, [{}], 7, 'x', true, null];

describe('a topology file from somebody else', () => {
  it('keeps every value the simulator writes, without a warning', () => {
    const data = fullTopology();
    const parsed = parseTopology(data);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.warnings.filter((warning) => warning.code === 'dropped-field')).toEqual([]);
    const { connectedCableId: _a, ...port } = parsed.value.devices[0].ports[0] as unknown as Json;
    const { connectedCableId: _b, ...wanted } = data.devices[0].ports[0];
    expect({ ...port, linked: undefined, status: wanted.status }).toEqual({ ...wanted, linked: undefined });
    expect({ ...parsed.value.devices[0], ports: [] }).toEqual({ ...data.devices[0], ports: [] });
  });

  it('keeps the staged configuration of an autosave, cabled like the running one', () => {
    const data = fullTopology();
    data.devices[0].candidateState = structuredClone(data.devices[0]);
    const parsed = parseTopology(data);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const device = parsed.value.devices[0];
    const staged = device.candidateState as NetworkDevice;
    expect(staged.ports[0].connectedCableId).toBe(device.ports[0].connectedCableId);
    expect(parsed.value.warnings.filter((warning) => warning.code === 'dropped-field')).toEqual([]);
  });

  it('leaves out a value of the wrong type and says so', () => {
    const data = fullTopology();
    data.devices[0].ports[0].stpRole = { a: 1 };
    const { store, imported } = openFile(data);
    expect(imported.ok && imported.value.ignoredFields).toBe(1);
    expect(store.getState().devices[0].ports[0].stpRole).toBeUndefined();
  });

  it('never gives the display commands a value they cannot read', async () => {
    const original = fullTopology();
    const broken = new Set<string>();
    for (const place of places(original.devices[0])) {
      for (const hostile of HOSTILE) {
        const data = structuredClone(original);
        let target: Json = data.devices[0];
        for (const name of place.slice(0, -1)) target = target[name];
        target[place[place.length - 1]] = hostile;
        const parsed = parseTopology(data);
        if (!parsed.ok) continue;
        for (const failure of await failures(parsed.value.devices)) {
          broken.add(`${place.join('.')} = ${JSON.stringify(hostile)} -> ${failure}`);
        }
      }
    }
    expect([...broken]).toEqual([]);
  }, 60000);

  it('shows spanning tree information for a new device', async () => {
    const { a } = pairTopology();
    expect(await failures([a])).toEqual([]);
  });

  it('refuses line breaks in single-line values', () => {
    const data = fullTopology();
    data.devices[0].ports[0].config.description = 'one\ntwo';
    const parsed = parseTopology(data);
    expect(parsed.ok && parsed.value.devices[0].ports[0].config.description).toBeUndefined();
  });

  it('takes no container settings from a file and reports it', () => {
    const data = fullTopology();
    data.devices[0].containerlab = containerSettings;
    data.devices[0].candidateState = structuredClone(data.devices[0]);
    const { store, imported } = openFile(data);
    expect(imported.ok && imported.value.containerSettingsLeftOut).toBe(1);
    expect(store.getState().devices[0].containerlab).toBeUndefined();
    expect(JSON.stringify(store.getState().workspaceSnapshots)).not.toContain('/tmp/example');
    const lab = generateContainerlabConfig('lab', store.getState().devices, store.getState().cables);
    expect(lab).not.toContain('example');
  });

  it('keeps what the user typed, through the autosave, into the exported lab file', () => {
    const { store } = openFile(fullTopology());
    const id = store.getState().devices[0].id;
    store.getState().updateDevice(id, { containerlab: { kind: 'linux', image: 'example/typed:1', cmd: 'true' } });
    const saved = store.getState().workspaceSaveSnapshot('mine');
    expect(saved.ok && saved.value.topology.devices[0].containerlab?.image).toBe('example/typed:1');
    const lab = load(generateContainerlabConfig('lab', store.getState().devices, [])) as Json;
    expect(Object.values(lab.topology.nodes)[0]).toEqual({ kind: 'linux', image: 'example/typed:1', cmd: 'true' });
  });

  it('writes settings as values that cannot add keys to the lab file', () => {
    const { a } = pairTopology();
    const image = 'example/image\n      privileged: true';
    a.hostname = 'name: [x]';
    a.containerlab = { kind: 'linux', image, cmd: 'true\nbinds: []', binds: ['/tmp/example:/data'], env: { A: 'b' } };
    const lab = load(generateContainerlabConfig('lab\nextra: 1', [a], [])) as Json;
    expect(Object.keys(lab)).toEqual(['name', 'topology']);
    expect(lab.topology.nodes).toEqual({ name___x_: { kind: 'linux', image, cmd: 'true\nbinds: []' } });
  });
});
