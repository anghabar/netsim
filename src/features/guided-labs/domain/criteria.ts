import type { NetworkCable, NetworkDevice } from '../../../types/NetworkTypes';
import { hasIpv6Route } from '../../ipv6/domain/model';
import { buildNetworkView, type NetworkView } from './network';
import type { Criterion, CriterionResult, GuidedLab, LabCheckResult, TaskResult } from './types';
import { excludedRanges, ipToInt } from '../../../store/slices/cli/commands/pool/dhcpMath';
import { nativeVlanOf } from '../../../utils/linkState';

const pass = (criterion: Criterion): CriterionResult => ({ criterion, pass: true, detail: '' });
const miss = (criterion: Criterion, detail: string): CriterionResult => ({ criterion, pass: false, detail });

/** Evaluates one criterion against the derived network state. */
export function evaluateCriterion(criterion: Criterion, view: NetworkView): CriterionResult {
  const named = (name: string): NetworkDevice | undefined => view.deviceByName(name);
  switch (criterion.type) {
    case 'vlan-exists': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      return criterion.vlan === 1 || d.vlans.includes(criterion.vlan)
        ? pass(criterion)
        : miss(criterion, `${d.hostname} has no VLAN ${criterion.vlan}.`);
    }
    case 'port-access-vlan': {
      const d = named(criterion.device);
      const p = d ? view.portByName(d, criterion.port) : undefined;
      if (!d || !p) return miss(criterion, `${criterion.device}:${criterion.port} was not found.`);
      if (p.config.mode !== 'access') return miss(criterion, `${p.name} on ${d.hostname} is not an access port.`);
      const actual = p.config.vlan ?? 1;
      return actual === criterion.vlan
        ? pass(criterion)
        : miss(criterion, `${p.name} on ${d.hostname} is in VLAN ${actual}.`);
    }
    case 'trunk-allows': {
      const d = named(criterion.device);
      const p = d ? view.portByName(d, criterion.port) : undefined;
      if (!d || !p) return miss(criterion, `${criterion.device}:${criterion.port} was not found.`);
      if (p.config.mode !== 'trunk' && p.config.mode !== 'hybrid') {
        return miss(criterion, `${p.name} on ${d.hostname} is not a trunk port.`);
      }
      const allowed = p.config.allowedVlans ?? [];
      return allowed.includes(criterion.vlan) || nativeVlanOf(p) === criterion.vlan
        ? pass(criterion)
        : miss(criterion, `${p.name} on ${d.hostname} does not carry VLAN ${criterion.vlan}.`);
    }
    case 'native-vlan': {
      const d = named(criterion.device);
      const p = d ? view.portByName(d, criterion.port) : undefined;
      if (!d || !p) return miss(criterion, `${criterion.device}:${criterion.port} was not found.`);
      if (p.config.mode !== 'trunk' && p.config.mode !== 'hybrid') {
        return miss(criterion, `${p.name} on ${d.hostname} is not a trunk port.`);
      }
      const actual = nativeVlanOf(p);
      return actual === criterion.vlan
        ? pass(criterion)
        : miss(criterion, `${p.name} on ${d.hostname} has native VLAN ${actual}.`);
    }
    case 'l2-reachable': {
      const a = named(criterion.a);
      const b = named(criterion.b);
      if (!a || !b) return miss(criterion, 'A device of this check was not found.');
      const reachable = view.l2Reachable(a, b);
      return reachable === criterion.expected
        ? pass(criterion)
        : miss(
            criterion,
            reachable
              ? `${a.hostname} and ${b.hostname} can reach each other, but should not.`
              : `${a.hostname} cannot reach ${b.hostname} at layer 2.`,
          );
    }
    case 'stp-enabled': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      return d.stpEnabled === true ? pass(criterion) : miss(criterion, `Spanning tree is off on ${d.hostname}.`);
    }
    case 'stp-root': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      if (view.stpRoots.length === 0) return miss(criterion, 'No switch has spanning tree enabled yet.');
      return view.stpRoots.length === 1 && view.stpRoots[0] === d.hostname
        ? pass(criterion)
        : miss(criterion, `The root bridge is ${view.stpRoots.join(', ')}.`);
    }
    case 'stp-blocked-ports':
      return view.blockedPorts.length === criterion.count
        ? pass(criterion)
        : miss(
            criterion,
            `${view.blockedPorts.length} port(s) are blocked by spanning tree; expected ${criterion.count}.`,
          );
    case 'ospf-enabled': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      return d.ospfEnabled === true ? pass(criterion) : miss(criterion, `OSPF is not enabled on ${d.hostname}.`);
    }
    case 'ospf-adjacency': {
      const a = named(criterion.a);
      const b = named(criterion.b);
      if (!a || !b) return miss(criterion, 'A device of this check was not found.');
      if (view.ospfAdjacent(a, b, criterion.area)) return pass(criterion);
      return miss(
        criterion,
        criterion.area === undefined
          ? `${a.hostname} and ${b.hostname} are not OSPF neighbours.`
          : `${a.hostname} and ${b.hostname} are not OSPF neighbours in area ${criterion.area}.`,
      );
    }
    case 'ospf-network': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      const area = view.ospfNetworkArea(d, criterion.prefix);
      if (area === criterion.area) return pass(criterion);
      return miss(
        criterion,
        area === undefined
          ? `${d.hostname} does not advertise ${criterion.prefix} in OSPF.`
          : `${d.hostname} advertises ${criterion.prefix} in area ${area}, not area ${criterion.area}.`,
      );
    }
    case 'ospf-route': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      return view.ospfLearned(d).has(criterion.prefix)
        ? pass(criterion)
        : miss(criterion, `${d.hostname} has not learned ${criterion.prefix} through OSPF.`);
    }
    case 'static-route': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      const [network, length] = criterion.prefix.split('/');
      const hit = (d.routingTable ?? []).some(
        (r) =>
          r.proto === 'Static' &&
          r.destination === network &&
          r.mask === Number(length) &&
          r.nextHop === criterion.nextHop,
      );
      if (!hit) return miss(criterion, `${d.hostname} has no static route to ${criterion.prefix} via ${criterion.nextHop}.`);
      const above = criterion.preferenceAbove;
      const tooLow =
        above !== undefined &&
        (d.routingTable ?? []).some(
          (r) => r.proto === 'Static' && r.destination === network && r.nextHop === criterion.nextHop && r.pre <= above,
        );
      return tooLow
        ? miss(criterion, `The route via ${criterion.nextHop} needs a preference higher than ${above} to be only a backup.`)
        : pass(criterion);
    }
    case 'ipv6-route': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      return hasIpv6Route(d, criterion.prefix, criterion.nextHop)
        ? pass(criterion)
        : miss(criterion, `${d.hostname} has no IPv6 route to ${criterion.prefix} via ${criterion.nextHop}.`);
    }
    case 'ipv6-reachable': {
      const from = named(criterion.from);
      if (!from) return miss(criterion, `${criterion.from} was not found.`);
      const result = view.ipv6Ping(from, criterion.address);
      if (result.ok === criterion.expected) return pass(criterion);
      return criterion.expected
        ? miss(criterion, `${from.hostname} cannot reach ${criterion.address}: ${result.reason.replace(/\.+$/, '')}.`)
        : miss(criterion, `${from.hostname} can reach ${criterion.address}, which should not work.`);
    }
    case 'dhcp-lease': {
      const client = named(criterion.device);
      if (!client) return miss(criterion, `${criterion.device} was not found.`);
      const server = named(criterion.server);
      if (!server) return miss(criterion, `${criterion.server} was not found.`);
      const address = client.ports[0]?.config.ipAddress;
      const leased = !!address && (server.dhcpPools ?? []).some((pool) =>
        (pool.leases ?? []).some((lease: { clientId?: string; ip?: string }) => lease.clientId === client.id && lease.ip === address));
      return leased
        ? pass(criterion)
        : miss(criterion, `${client.hostname} has no address leased by ${server.hostname}.`);
    }
    case 'dhcp-excluded': {
      const server = named(criterion.server);
      if (!server) return miss(criterion, `${criterion.server} was not found.`);
      const start = ipToInt(criterion.start);
      const end = ipToInt(criterion.end);
      const covered = start !== null && end !== null && (server.dhcpPools ?? []).some((pool) =>
        excludedRanges(pool).some((range) => range.start <= start && range.end >= end));
      return covered
        ? pass(criterion)
        : miss(criterion, `${server.hostname} does not exclude ${criterion.start} to ${criterion.end}.`);
    }
    case 'ip-reachable': {
      const d = named(criterion.from);
      if (!d) return miss(criterion, `${criterion.from} was not found.`);
      const reachable = view.ipReachable(d, criterion.address);
      return reachable === criterion.expected
        ? pass(criterion)
        : miss(
            criterion,
            reachable
              ? `${d.hostname} can reach ${criterion.address}, but should not.`
              : `${d.hostname} cannot reach ${criterion.address} (request or reply is lost).`,
          );
    }
    case 'service-reachable': {
      const d = named(criterion.from);
      if (!d) return miss(criterion, `${criterion.from} was not found.`);
      const service = { protocol: criterion.protocol, port: criterion.port };
      const reachable = view.ipReachable(d, criterion.address, service);
      const what = `${criterion.protocol.toUpperCase()} port ${criterion.port} on ${criterion.address}`;
      return reachable === criterion.expected
        ? pass(criterion)
        : miss(
            criterion,
            reachable
              ? `${d.hostname} can reach ${what}, but should not.`
              : `${d.hostname} cannot reach ${what} (request or reply is lost).`,
          );
    }
    case 'vlanif-address': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      const v = (d.vlanifs ?? []).find((item) => item.vlanId === criterion.vlan);
      if (!v) return miss(criterion, `${d.hostname} has no interface for VLAN ${criterion.vlan}.`);
      return v.ipAddress === criterion.address && v.subnetMask === criterion.prefix
        ? pass(criterion)
        : miss(criterion, `The VLAN ${criterion.vlan} interface on ${d.hostname} does not have ${criterion.address}/${criterion.prefix}.`);
    }
    case 'subif-address': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      const sub = (d.subinterfaces ?? []).find((item) => item.id === criterion.iface);
      if (!sub) return miss(criterion, `${d.hostname} has no subinterface ${criterion.iface}.`);
      return sub.vlanId === criterion.vlan && sub.ipAddress === criterion.address && sub.subnetMask === criterion.prefix
        ? pass(criterion)
        : miss(criterion, `${criterion.iface} on ${d.hostname} does not have VLAN ${criterion.vlan} and ${criterion.address}/${criterion.prefix}.`);
    }
    case 'vrrp-virtual-ip': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      const v = (d.vlanifs ?? []).find((item) => item.vlanId === criterion.vlan);
      if (!v) return miss(criterion, `${d.hostname} has no interface for VLAN ${criterion.vlan}.`);
      const group = (v.vrrp ?? []).find((item) => item.id === String(criterion.group));
      if (!group || group.virtualIp !== criterion.address) {
        return miss(criterion, `${d.hostname} has no VRRP group ${criterion.group} with ${criterion.address} on VLAN ${criterion.vlan}.`);
      }
      if (criterion.priority !== undefined && group.priority !== criterion.priority) {
        return miss(criterion, `VRRP group ${criterion.group} on ${d.hostname} VLAN ${criterion.vlan} has priority ${group.priority}.`);
      }
      return pass(criterion);
    }
    case 'eth-trunk-mode': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      const trunk = (d.ethTrunks ?? []).find((t) => t.id === criterion.trunk);
      if (!trunk) return miss(criterion, `${d.hostname} has no Eth-Trunk ${criterion.trunk}.`);
      const ok = criterion.mode === 'lacp' ? trunk.mode === 'active' || trunk.mode === 'passive' : trunk.mode === criterion.mode;
      return ok ? pass(criterion) : miss(criterion, `Eth-Trunk ${criterion.trunk} on ${d.hostname} is in ${trunk.mode} mode.`);
    }
    case 'eth-trunk-members': {
      const d = named(criterion.device);
      if (!d) return miss(criterion, `${criterion.device} was not found.`);
      const trunk = (d.ethTrunks ?? []).find((t) => t.id === criterion.trunk);
      const members = trunk?.members.length ?? 0;
      return members >= criterion.count
        ? pass(criterion)
        : miss(criterion, `Eth-Trunk ${criterion.trunk} on ${d.hostname} has ${members} member port(s); expected ${criterion.count}.`);
    }
    case 'eth-trunk-up': {
      const a = named(criterion.a);
      const b = named(criterion.b);
      if (!a || !b) return miss(criterion, 'A device of this check was not found.');
      const links = view.trunkLinks(a, criterion.trunk, b);
      return links >= criterion.count
        ? pass(criterion)
        : miss(criterion, `${links} link(s) are bundled between ${a.hostname} and ${b.hostname}; expected ${criterion.count}.`);
    }
    case 'port-feature': {
      const d = named(criterion.device);
      const p = d ? view.portByName(d, criterion.port) : undefined;
      if (!d || !p) return miss(criterion, `${criterion.device}:${criterion.port} was not found.`);
      const security = p.config.portSecurity as { enabled?: boolean; maxMacs?: number } | undefined;
      const on =
        criterion.feature === 'portfast'
          ? p.config.portFast === true
          : criterion.feature === 'bpdu-guard'
            ? p.config.bpduGuard === true
            : security?.enabled === true;
      if (on !== criterion.enabled) {
        return miss(criterion, `${criterion.feature} is ${on ? 'on' : 'off'} for ${p.name} on ${d.hostname}.`);
      }
      if (criterion.maxMacs !== undefined && security?.maxMacs !== criterion.maxMacs) {
        return miss(criterion, `Port security on ${p.name} allows ${security?.maxMacs ?? 'no'} MAC address(es), not ${criterion.maxMacs}.`);
      }
      return pass(criterion);
    }
  }
}

/** Checks every task of a lab against the current topology. */
export function evaluateLab(
  lab: GuidedLab,
  devices: readonly NetworkDevice[],
  cables: readonly NetworkCable[],
): LabCheckResult {
  const view = buildNetworkView(devices, cables);
  const tasks: TaskResult[] = lab.tasks.map((task) => {
    const results = task.criteria.map((criterion) => evaluateCriterion(criterion, view));
    return { taskId: task.id, pass: results.every((r) => r.pass), results };
  });
  return { labId: lab.id, pass: tasks.every((t) => t.pass), tasks };
}
