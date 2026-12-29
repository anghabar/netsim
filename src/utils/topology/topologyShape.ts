import type {
  AclRule,
  BgpConfig,
  BgpNeighbor,
  BridgeDomain,
  ContainerlabConfig,
  DhcpPool,
  EthTrunk,
  LacpActorInfo,
  LacpActorState,
  LacpPartnerInfo,
  LacpPortState,
  LldpNeighbor,
  NetworkDevice,
  NetworkPort,
  OspfNeighbor,
  PortConfig,
  QosHistoryEntry,
  RouteEntry,
  SfpModule,
  Subinterface,
  VlanInterface,
  VrrpGroup,
  VxlanVni,
} from '../../types/NetworkTypes';
import { isRecord } from '../guards';
import { readIpNat } from '../../features/nat/domain/natModel';

/**
 * What the nested parts of a stored or imported topology may hold, member by
 * member. Every object is rebuilt from the names in these tables, never from
 * the names in the input, and a value of the wrong type is left out. Ranges
 * are not judged here: the aim is that no part of the app receives a value of
 * a type it does not expect.
 */

/** Marks a value that does not match; it is never part of a result. */
export const BAD: unique symbol = Symbol('bad');

/** Told the path of every member or list entry that is left out. */
export type Drop = (path: string) => void;

export type Check = (value: unknown, path: string, drop: Drop) => unknown;

type Fields<T> = { [K in keyof Required<T>]: Check };

const MAX_TEXT = 1024;

/** One line of text: no control characters, so it cannot add lines to anything it is copied into. */
export const text: Check = (value) => {
  if (typeof value !== 'string' || value.length > MAX_TEXT) return BAD;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) return BAD;
  }
  return value;
};

/** Console output, which may hold line breaks. */
export const output: Check = (value) => (typeof value === 'string' ? value : BAD);

export const num: Check = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : BAD);

export const bool: Check = (value) => (typeof value === 'boolean' ? value : BAD);


const int =
  (min: number, max: number): Check =>
  (value) =>
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : BAD;

const short: Check = (value, path, drop) => {
  const result = text(value, path, drop);
  return typeof result === 'string' && result.length <= 256 ? result : BAD;
};

const vlanId = int(1, 4094);
const prefixLength = int(0, 32);
const MAX_SUBINTERFACES = 256;

const textOrNum: Check = (value, path, drop) =>
  typeof value === 'number' ? num(value, path, drop) : text(value, path, drop);

/** Accepted as it is; the caller checks it afterwards. */
export const later: Check = (value) => value;

/** A list in which entries that do not match are left out. */
export const list =
  (item: Check): Check =>
  (value, path, drop) => {
    if (!Array.isArray(value)) return BAD;
    const items: readonly unknown[] = value;
    const out: unknown[] = [];
    items.forEach((entry, index) => {
      const result = item(entry, `${path}[${index}]`, drop);
      if (result === BAD) drop(`${path}[${index}]`);
      else out.push(result);
    });
    return out;
  };

/** A list in which one entry that does not match rejects the whole list. */
export const strictList =
  (item: Check): Check =>
  (value, path, drop) => {
    if (!Array.isArray(value)) return BAD;
    const items: readonly unknown[] = value;
    const out = items.map((entry, index) => item(entry, `${path}[${index}]`, drop));
    return out.includes(BAD) ? BAD : out;
  };

/** An object with free member names, all of one kind. */
export const mapOf =
  (item: Check): Check =>
  (value, path, drop) => {
    if (!isRecord(value)) return BAD;
    const out: Record<string, unknown> = {};
    for (const name of Object.keys(value)) {
      // Writing this one name would set the prototype and lose the member without a word.
      const result = name === '__proto__' ? BAD : item(value[name], `${path}.${name}`, drop);
      if (result === BAD) drop(`${path}.${name}`);
      else out[name] = result;
    }
    return out;
  };

/** Wrong or unknown optional members are left out; a missing required one rejects the object. */
export function object(fields: Readonly<Record<string, Check>>, required: readonly string[] = []): Check {
  return (value, path, drop) => {
    if (!isRecord(value)) return BAD;
    const out: Record<string, unknown> = {};
    for (const name of Object.keys(value)) {
      const item = value[name];
      // Absent and empty mean the same thing to the simulator.
      if (item === null || item === undefined) continue;
      const known = Object.prototype.hasOwnProperty.call(fields, name);
      const result = known ? fields[name](item, `${path}.${name}`, drop) : BAD;
      if (result === BAD) drop(`${path}.${name}`);
      else out[name] = result;
    }
    return required.every((name) => Object.prototype.hasOwnProperty.call(out, name)) ? out : BAD;
  };
}

const queueFields = { name: text, weight: num, dscp: num };
const qos = object({
  limitMbps: num,
  shapePct: num,
  queues: list(object(queueFields, ['name', 'weight', 'dscp'])),
});

const portSecurity = object({
  enabled: bool,
  maxMacs: num,
  sticky: bool,
  stickyMacs: list(text),
  shutdownOnViolation: bool,
  recoverSeconds: num,
});

const configFields: Omit<Fields<PortConfig>, 'dhcpLease'> = {
  vlan: num,
  nativeVlan: num,
  allowedVlans: list(num),
  mode: text,
  ipAddress: text,
  subnetMask: num,
  ipv6Addresses: list(text),
  enabled: bool,
  description: text,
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
  loopLastEvent: textOrNum,
  ethTrunkId: text,
  trunkId: text,
  helperAddresses: list(text),
  dhcpSelect: text,
  relayServers: list(text),
  poePowered: bool,
  qinqTunnel: bool,
  loopDetectAction: text,
  qosUsage: object({ windowStart: num, bytes: num }, ['windowStart', 'bytes']),
};

const sfpFields: Fields<SfpModule> = { id: text, model: text, speed: num, distance: num };

const portFields: Omit<Fields<NetworkPort>, 'connectedCableId'> = {
  id: text,
  name: text,
  type: text,
  status: text,
  config: later,
  sfpModule: object(sfpFields, ['id', 'model']),
  speed: num,
  stpStatus: text,
  stpRole: text,
  loopDetectEnabled: bool,
  loopDetected: bool,
  bpduGuarded: bool,
  bpduGuardHits: num,
  loopGuarded: bool,
  loopGuardHits: num,
  bpduFiltered: bool,
  ethTrunkId: text,
  poePowered: bool,
  loopLastEvent: textOrNum,
};

const poolFields: Fields<DhcpPool> = {
  id: text,
  name: text,
  network: text,
  mask: num,
  gateway: text,
  dns: text,
  usedIps: list(text),
  leases: list(mapOf(textOrNum)),
  excluded: list(text),
  staticBindings: list(object({ ip: text, mac: text, macAddress: text }, ['ip'])),
  leaseSeconds: num,
};

const bgpAttributes = object({
  localPref: num,
  asPath: list(num),
  origin: text,
  med: num,
  communities: list(text),
  weight: num,
  atomicAggregate: bool,
  aggregator: object({ as: num, id: text }, ['as', 'id']),
});

const routeFields: Fields<RouteEntry> = {
  destination: text,
  mask: num,
  proto: text,
  pre: num,
  cost: num,
  nextHop: text,
  interface: text,
  bgpAttributes,
};

const ospfNeighborFields: Fields<OspfNeighbor> = {
  neighborId: text,
  interface: text,
  state: text,
  address: text,
};

const ospfStatement = object({
  type: text,
  network: text,
  wildcard: text,
  mask: num,
  area: textOrNum,
  advertisedBy: text,
  neighborId: text,
  interface: text,
});

const ospfTimers = object({
  hello: num,
  dead: num,
  cost: num,
  processId: textOrNum,
  instanceName: text,
  redistribute: text,
  interface: text,
});

const vrrpFields: Fields<VrrpGroup> = {
  id: text,
  virtualIp: text,
  priority: num,
  state: text,
  advertiseInterval: num,
  preemptMode: bool,
  preemptDelay: num,
};

const vlanifFields: Fields<VlanInterface> = {
  id: text,
  vlanId: num,
  enabled: bool,
  ipAddress: text,
  subnetMask: num,
  description: text,
  vrrp: list(object(vrrpFields, ['id', 'priority'])),
  dhcpSelect: text,
  relayServers: list(text),
  helperAddresses: list(text),
};

const subinterfaceFields: Fields<Subinterface> = {
  id: short,
  parentPortId: short,
  unit: vlanId,
  vlanId,
  enabled: bool,
  ipAddress: short,
  subnetMask: prefixLength,
  description: text,
  dhcpSelect: text,
  relayServers: list(text),
  helperAddresses: list(text),
};

const lacpStateFields: Fields<LacpActorState> = {
  activity: num,
  timeout: num,
  aggregation: num,
  synchronization: num,
  collecting: num,
  distributing: num,
  defaulted: num,
  expired: num,
};
const lacpIdentity = { systemId: text, systemPriority: num, portId: num, portPriority: num, key: num };
const lacpActor: Fields<LacpActorInfo> = {
  ...lacpIdentity,
  state: object(lacpStateFields, Object.keys(lacpStateFields)),
};
const lacpPartner: Fields<LacpPartnerInfo> = { ...lacpIdentity, state: num };
const lacpPortFields: Fields<LacpPortState> = {
  actor: object(lacpActor, ['state']),
  partner: object(lacpPartner, ['state']),
  state: text,
  selected: bool,
  standby: bool,
};

const ethTrunkFields: Omit<Fields<EthTrunk>, 'partner' | 'actor'> = {
  id: text,
  name: text,
  mode: text,
  members: list(text),
  enabled: bool,
  description: text,
  ipAddress: text,
  subnetMask: num,
  lacpKey: num,
  systemPriority: num,
  lacpEnabled: bool,
  ports: mapOf(object(lacpPortFields, ['actor', 'partner'])),
  actorState: text,
  partnerState: text,
  lastLacpPdu: num,
};

const lldpFields: Fields<LldpNeighbor> = {
  id: text,
  localPort: text,
  remoteDevice: text,
  remotePort: text,
  capabilities: text,
  chassisId: text,
  portDescription: text,
};

const aclFields: Fields<AclRule> = {
  id: text,
  name: text,
  action: text,
  protocol: text,
  source: text,
  destination: text,
  ports: text,
  srcCidr: text,
  dstCidr: text,
  srcPort: num,
  dstPort: num,
  interfaceId: text,
  direction: text,
  hits: num,
};

const qosHistoryFields: Fields<QosHistoryEntry> = {
  id: text,
  timestamp: num,
  interface: text,
  bytes: num,
  packets: num,
  drops: num,
  portName: text,
  note: text,
  limit: num,
  shape: num,
  queueName: text,
  queueDscp: num,
  queueWeight: num,
};

const neighborFields: Fields<BgpNeighbor> = {
  ip: text,
  remoteAs: num,
  state: text,
  uptime: num,
  description: text,
  isClient: bool,
  nextHopSelf: bool,
  password: text,
  holdTime: num,
  keepAliveTime: num,
};

const bgpFields: Fields<BgpConfig> = {
  asNumber: num,
  routerId: text,
  clusterId: text,
  neighbors: list(object(neighborFields, ['ip', 'remoteAs', 'state'])),
  networks: list(text),
  enabled: bool,
  evpnEnabled: bool,
  defaultLocalPreference: num,
  confederationId: num,
  confederationPeers: list(num),
};

const vniFields: Fields<VxlanVni> = { vni: num, vtepIp: text, vlanId: num, bdId: num };
const bridgeFields: Fields<BridgeDomain> = { id: num, vni: num, vlanId: num, description: text };

const containerlabFields: Fields<ContainerlabConfig> = {
  kind: text,
  image: text,
  binds: list(text),
  env: mapOf(text),
  cmd: text,
};

/**
 * `ports`, `vlans`, `consoleLogs` and `candidateState` are completed by the
 * topology guard. `securityState` is left out: nothing reads it.
 */
const deviceFields: Omit<Fields<NetworkDevice>, 'securityState'> = {
  id: text,
  type: text,
  status: text,
  vendor: text,
  hostname: text,
  model: text,
  ports: later,
  position: object({ x: num, y: num }, ['x', 'y']),
  candidateState: later,
  containerlab: object(containerlabFields),
  vlans: strictList(num),
  vlanNames: list(object({ id: num, name: text }, ['id', 'name'])),
  consoleLogs: strictList(output),
  cliState: object(
    { view: text, currentInterfaceId: text, currentPoolName: text, bgpView: text, currentBdId: num },
    ['view'],
  ),
  dhcpEnabled: bool,
  dhcpPools: list(object(poolFields, ['name', 'network', 'mask', 'usedIps'])),
  routingTable: list(
    object(routeFields, ['destination', 'mask', 'proto', 'pre', 'cost', 'nextHop', 'interface']),
  ),
  macAddress: text,
  ospfEnabled: bool,
  ospfNeighbors: list(object(ospfNeighborFields, ['neighborId', 'interface', 'state'])),
  ospfLsdb: list(ospfStatement),
  ospfTimers,
  ospfRole: text,
  routerId: text,
  stpPriority: num,
  defaultGateway: text,
  ipv6UnicastRouting: bool,
  ipv6Routes: list(text),
  ipv6DefaultGateway: text,
  vlanifs: list(object(vlanifFields, ['id', 'vlanId'])),
  subinterfaces: (value, path, drop) => {
    if (!Array.isArray(value) || value.length > MAX_SUBINTERFACES) return BAD;
    return list(object(subinterfaceFields, ['id', 'parentPortId', 'unit']))(value, path, drop);
  },
  ethTrunks: list(object(ethTrunkFields, ['id', 'name', 'members'])),
  lldpNeighbors: list(object(lldpFields, ['id', 'localPort', 'remoteDevice', 'remotePort', 'capabilities'])),
  lastConfigSave: num,
  hasInternet: bool,
  aclRules: list(object(aclFields, ['id', 'action', 'protocol', 'source', 'destination'])),
  dnsServers: strictList(text),
  // Rebuilt field by field by the NAT reader; a save from before NAT has none.
  ipNat: (value) => readIpNat(value) ?? BAD,
  qosHistory: list(object(qosHistoryFields, ['timestamp'])),
  startupConfigVersion: num,
  stpEnabled: bool,
  stpMode: text,
  bgpConfig: object(bgpFields, ['asNumber', 'neighbors', 'networks', 'enabled']),
  vxlanVnis: list(object(vniFields, ['vni', 'vtepIp'])),
  bridgeDomains: list(object(bridgeFields, ['id'])),
  netconfEnabled: bool,
  netconfConfig: object({ port: num, sshEnabled: bool }, ['port', 'sshEnabled']),
  restconfEnabled: bool,
  restconfConfig: object({ port: num, secure: bool, rootPath: text }, ['port', 'secure', 'rootPath']),
};

const cableFields = {
  id: text,
  type: text,
  sourceDeviceId: text,
  sourcePortId: text,
  targetDeviceId: text,
  targetPortId: text,
  trunkId: text,
};

export const SHAPES: {
  readonly device: Readonly<Record<string, Check>>;
  readonly port: Readonly<Record<string, Check>>;
  readonly config: Readonly<Record<string, Check>>;
  readonly cable: Readonly<Record<string, Check>>;
} = { device: deviceFields, port: portFields, config: configFields, cable: cableFields };
