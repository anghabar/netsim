import type {
  AclRule,
  BgpConfig,
  BgpNeighbor,
  BridgeDomain,
  DhcpPool,
  EthTrunk,
  NetworkCable,
  NetworkDevice,
  NetworkPort,
  OspfNeighbor,
  PortConfig,
  RouteEntry,
  Subinterface,
  VlanInterface,
  VrrpGroup,
  VxlanVni,
} from '../../../types/NetworkTypes';
import { isRecord } from '../../../utils/guards';
import { readIpNat } from '../../nat/domain/natModel';

/**
 * What a shared link may carry, member by member. A link is written by a
 * stranger, so nothing is taken from it that is not named here with its type
 * and a bound. Every object is rebuilt from the names in these tables, never
 * from the names in the input.
 *
 * Left out on purpose: passwords, container settings (images, commands, host
 * paths), console output, and tables the simulator fills while it runs (DHCP
 * leases, LLDP neighbours, LACP negotiation data, NAT sessions, QoS history).
 */

/** Marks a value that does not match; it is never part of a result. */
export const BAD: unique symbol = Symbol('bad');

export type Check = (value: unknown) => unknown;

/** `null` means "known field that a link never carries". */
type Fields<T> = { [K in keyof Required<T>]: Check | null };

const MAX_NUMBER = 1e15;

const text =
  (maxLength: number): Check =>
  (value) =>
    typeof value === 'string' && value.length <= maxLength ? value : BAD;

const num: Check = (value) =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_NUMBER ? value : BAD;

const int =
  (min: number, max: number): Check =>
  (value) =>
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : BAD;

const bool: Check = (value) => (typeof value === 'boolean' ? value : BAD);

/** A list in which entries that do not match are dropped. */
const list =
  (item: Check, maxItems: number): Check =>
  (value) => {
    if (!Array.isArray(value) || value.length > maxItems) return BAD;
    const items: readonly unknown[] = value;
    return items.map(item).filter((entry) => entry !== BAD);
  };

/** A list in which one entry that does not match rejects the whole list. */
const strictList =
  (item: Check, maxItems: number): Check =>
  (value) => {
    if (!Array.isArray(value) || value.length > maxItems) return BAD;
    const items: readonly unknown[] = value;
    const out = items.map(item);
    return out.includes(BAD) ? BAD : out;
  };

/** Wrong or missing optional members are dropped; a required one rejects the object. */
function object(fields: Readonly<Record<string, Check | null>>, required: readonly string[] = []): Check {
  return (value) => {
    if (!isRecord(value)) return BAD;
    const out: Record<string, unknown> = {};
    for (const name of Object.keys(fields)) {
      const check = fields[name];
      if (check === null || !Object.prototype.hasOwnProperty.call(value, name)) continue;
      const result = check(value[name]);
      if (result !== BAD) out[name] = result;
    }
    return required.every((name) => Object.prototype.hasOwnProperty.call(out, name)) ? out : BAD;
  };
}

const short = text(256);
const description = text(1024);
const vlanId = int(1, 4094);
const prefixLength = int(0, 32);

const queueFields = { name: short, weight: num, dscp: num };
const qos = object({
  limitMbps: num,
  shapePct: num,
  queues: list(object(queueFields, ['name', 'weight', 'dscp']), 64),
});

const portSecurity = object(
  { enabled: bool, maxMacs: num, sticky: bool, stickyMacs: list(short, 256), shutdownOnViolation: bool },
  ['enabled'],
);

const configFields: Fields<PortConfig> = {
  vlan: vlanId,
  nativeVlan: vlanId,
  allowedVlans: list(vlanId, 4094),
  mode: short,
  ipAddress: short,
  subnetMask: prefixLength,
  ipv6Addresses: list(short, 16),
  enabled: bool,
  description,
  qos,
  portSecurity,
  bpduGuard: bool,
  bpduFilter: bool,
  portFast: bool,
  loopGuard: bool,
  loopDetectEnabled: bool,
  bpduGuarded: bool,
  bpduFiltered: bool,
  loopDetected: bool,
  loopGuarded: bool,
  bpduGuardHits: num,
  loopGuardHits: num,
  bpduFilterHits: num,
  loopLastEvent: null,
  ethTrunkId: short,
  trunkId: short,
  helperAddresses: list(short, 32),
  dhcpSelect: short,
  relayServers: list(short, 32),
  dhcpLease: null,
  poePowered: bool,
  qinqTunnel: bool,
  loopDetectAction: short,
  qosUsage: null,
};

const sfpModule = object({ id: short, model: short, speed: num, distance: num }, ['id', 'model']);

const portFields: Fields<NetworkPort> = {
  id: short,
  name: short,
  type: short,
  status: short,
  config: object(configFields),
  sfpModule: (value) => (value === null ? null : sfpModule(value)),
  connectedCableId: null,
  speed: num,
  stpStatus: short,
  stpRole: short,
  loopDetectEnabled: bool,
  loopDetected: bool,
  bpduGuarded: bool,
  bpduGuardHits: num,
  loopGuarded: bool,
  loopGuardHits: num,
  bpduFiltered: bool,
  ethTrunkId: short,
  poePowered: bool,
  loopLastEvent: null,
};

const poolFields: Fields<DhcpPool> = {
  id: short,
  name: short,
  network: short,
  mask: prefixLength,
  gateway: short,
  dns: short,
  usedIps: list(short, 1024),
  leases: null,
  excluded: list(short, 1024),
  staticBindings: list(object({ ip: short, mac: short, macAddress: short }, ['ip']), 256),
  leaseSeconds: num,
};

const bgpAttributes = object({
  localPref: num,
  asPath: list(num, 256),
  origin: short,
  med: num,
  communities: list(short, 64),
  weight: num,
  atomicAggregate: bool,
  aggregator: object({ as: num, id: short }, ['as', 'id']),
});

const routeFields: Fields<RouteEntry> = {
  destination: short,
  mask: prefixLength,
  proto: short,
  pre: num,
  cost: num,
  nextHop: short,
  interface: short,
  bgpAttributes,
};

const ospfNeighborFields: Fields<OspfNeighbor> = {
  neighborId: short,
  interface: short,
  state: short,
  address: short,
};

const areaId: Check = (value) => (typeof value === 'number' ? num(value) : short(value));

const ospfStatement = object(
  { type: short, network: short, wildcard: short, mask: prefixLength, area: areaId, advertisedBy: short },
  ['type'],
);

const ospfTimers = object({
  hello: num,
  dead: num,
  cost: num,
  processId: areaId,
  instanceName: short,
  redistribute: short,
  interface: short,
});

const vrrpFields: Fields<VrrpGroup> = {
  id: short,
  virtualIp: short,
  priority: num,
  state: short,
  advertiseInterval: num,
  preemptMode: bool,
  preemptDelay: num,
};

const vlanifFields: Fields<VlanInterface> = {
  id: short,
  vlanId,
  enabled: bool,
  ipAddress: short,
  subnetMask: prefixLength,
  description,
  vrrp: list(object(vrrpFields, ['id', 'priority']), 64),
  dhcpSelect: short,
  relayServers: list(short, 32),
  helperAddresses: list(short, 32),
};

const subinterfaceFields: Fields<Subinterface> = {
  id: short,
  parentPortId: short,
  unit: int(1, 4094),
  vlanId,
  enabled: bool,
  ipAddress: short,
  subnetMask: prefixLength,
  description,
  dhcpSelect: short,
  relayServers: list(short, 32),
  helperAddresses: list(short, 32),
};

const ethTrunkFields: Fields<EthTrunk> = {
  id: short,
  name: short,
  mode: short,
  members: list(short, 128),
  enabled: bool,
  description,
  ipAddress: short,
  subnetMask: prefixLength,
  lacpKey: num,
  systemPriority: num,
  lacpEnabled: bool,
  // Rebuilt by the simulator; only the empty table is kept.
  ports: () => ({}),
  actorState: short,
  partnerState: short,
  partner: null,
  lastLacpPdu: null,
  actor: null,
};

const aclFields: Fields<AclRule> = {
  id: short,
  name: short,
  action: short,
  protocol: short,
  source: short,
  destination: short,
  ports: short,
  srcCidr: short,
  dstCidr: short,
  srcPort: num,
  dstPort: num,
  interfaceId: short,
  direction: short,
  hits: num,
};

const neighborFields: Fields<BgpNeighbor> = {
  ip: short,
  remoteAs: num,
  state: short,
  uptime: null,
  description,
  isClient: bool,
  nextHopSelf: bool,
  password: null,
  holdTime: num,
  keepAliveTime: num,
};

const bgpFields: Fields<BgpConfig> = {
  asNumber: num,
  routerId: short,
  clusterId: short,
  neighbors: list(object(neighborFields, ['ip', 'remoteAs', 'state']), 256),
  networks: list(short, 512),
  enabled: bool,
  evpnEnabled: bool,
  defaultLocalPreference: num,
  confederationId: num,
  confederationPeers: list(num, 256),
};

const vniFields: Fields<VxlanVni> = { vni: num, vtepIp: short, vlanId, bdId: num };
const bridgeFields: Fields<BridgeDomain> = { id: num, vni: num, vlanId, description };

const deviceFields: Fields<NetworkDevice> = {
  id: short,
  type: short,
  status: short,
  vendor: short,
  hostname: short,
  model: short,
  ports: strictList(object(portFields, ['config']), 128),
  position: object({ x: num, y: num }, ['x', 'y']),
  candidateState: null,
  containerlab: null,
  vlans: list(vlanId, 4094),
  vlanNames: list(object({ id: vlanId, name: short }, ['id', 'name']), 64),
  // Always written empty; whatever a link holds here is thrown away.
  consoleLogs: (value) => (Array.isArray(value) ? [] : BAD),
  cliState: object({ view: short }, ['view']),
  dhcpEnabled: bool,
  dhcpPools: list(object(poolFields, ['name', 'network', 'mask', 'usedIps']), 64),
  routingTable: list(
    object(routeFields, ['destination', 'mask', 'proto', 'pre', 'cost', 'nextHop', 'interface']),
    1024,
  ),
  macAddress: short,
  ospfEnabled: bool,
  ospfNeighbors: list(object(ospfNeighborFields, ['neighborId', 'interface', 'state']), 512),
  ospfLsdb: list(ospfStatement, 512),
  ospfTimers,
  ospfRole: null,
  routerId: short,
  stpPriority: num,
  defaultGateway: short,
  ipv6UnicastRouting: bool,
  ipv6Routes: list(short, 256),
  ipv6DefaultGateway: short,
  vlanifs: list(object(vlanifFields, ['id', 'vlanId']), 256),
  subinterfaces: list(object(subinterfaceFields, ['id', 'parentPortId', 'unit']), 256),
  ethTrunks: list(object(ethTrunkFields, ['id', 'name', 'members']), 128),
  lldpNeighbors: null,
  lastConfigSave: null,
  hasInternet: bool,
  aclRules: list(object(aclFields, ['id', 'action', 'protocol', 'source', 'destination']), 512),
  dnsServers: list(short, 16),
  // The NAT configuration travels; the table the traffic fills does not.
  ipNat: (value) => {
    const state = readIpNat(value);
    return state ? { ...state, translations: [] } : BAD;
  },
  qosHistory: null,
  startupConfigVersion: num,
  stpEnabled: bool,
  stpMode: short,
  bgpConfig: object(bgpFields, ['asNumber', 'neighbors', 'networks', 'enabled']),
  vxlanVnis: list(object(vniFields, ['vni', 'vtepIp']), 256),
  bridgeDomains: list(object(bridgeFields, ['id']), 256),
  securityState: null,
  netconfEnabled: bool,
  netconfConfig: object({ port: int(1, 65535), sshEnabled: bool }, ['port', 'sshEnabled']),
  restconfEnabled: bool,
  restconfConfig: object({ port: int(1, 65535), secure: bool, rootPath: short }, ['port', 'secure', 'rootPath']),
};

const cableFields: Fields<NetworkCable> = {
  id: short,
  type: short,
  sourceDeviceId: short,
  sourcePortId: short,
  targetDeviceId: short,
  targetPortId: short,
  trunkId: short,
};

/** `{ devices, cables }`, rebuilt. One bad device or cable rejects everything. */
export const shapeTopology: Check = object(
  {
    devices: strictList(object(deviceFields, ['ports', 'consoleLogs']), 500),
    cables: strictList(object(cableFields), 2000),
  },
  ['devices', 'cables'],
);
