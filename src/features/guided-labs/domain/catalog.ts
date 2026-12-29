import { err, ok, parseJsonText, type Result } from '../../../utils/guards';
import { LAB_ID_PATTERN, MAX_LAB_BYTES, parseGuidedLab } from './guards';
import type { GuidedLab, LabLevel } from './types';

/**
 * The lab list shown in the panel. Only this short index lives in the bundle;
 * each lab is a static JSON file served from `labs/<id>.json` and fetched from
 * the same origin when the learner opens it.
 */
export interface LabListing {
  id: string;
  title: string;
  level: LabLevel;
  minutes: number;
  summary: string;
}

export const LAB_LISTINGS: readonly LabListing[] = [
  {
    id: 'two-pcs-one-switch',
    title: 'Two PCs and a switch',
    level: 'beginner',
    minutes: 15,
    summary: 'Cable two PCs to a switch, give each PC an address, ping, and look at the MAC address table.',
  },
  {
    id: 'vlans-and-trunks',
    title: 'VLANs and trunking',
    level: 'beginner',
    minutes: 20,
    summary: 'Split two switches into VLANs and carry them over one trunk link.',
  },
  {
    id: 'spanning-tree-root',
    title: 'Spanning tree: root bridge and blocked port',
    level: 'beginner',
    minutes: 20,
    summary: 'Break a switching loop with spanning tree and choose which switch becomes the root.',
  },
  {
    id: 'ospf-single-area',
    title: 'Single-area OSPF with three routers',
    level: 'intermediate',
    minutes: 30,
    summary: 'Bring up OSPF neighbours and learn every network on every router.',
  },
  {
    id: 'dhcp-basics',
    title: 'Give addresses with DHCP',
    level: 'beginner',
    minutes: 20,
    summary: 'Turn on the DHCP server of a router and let two PCs take their addresses from a pool, with one range kept back.',
  },
  {
    id: 'dhcp-relay-between-vlans',
    title: 'DHCP relay between VLANs',
    level: 'intermediate',
    minutes: 25,
    summary: 'A PC in one VLAN has no DHCP pool of its own. Give each VLAN a gateway, serve the client network from a router in the other VLAN, and relay the requests through the gateway.',
  },
  {
    id: 'static-routes',
    title: 'Static routes between two routers',
    level: 'beginner',
    minutes: 20,
    summary: 'Make two LANs reach each other through a point-to-point link by writing static routes on both routers.',
  },
  {
    id: 'backup-static-route',
    title: 'Backup static route between two offices',
    level: 'intermediate',
    minutes: 30,
    summary: 'Two links join the offices. Write static routes on both routers, then add a backup route with a higher preference that takes over when the main link is shut.',
  },
  {
    id: 'inter-vlan-routing',
    title: 'Routing between VLANs',
    level: 'beginner',
    minutes: 25,
    summary: 'Let two VLANs talk to each other through VLAN interfaces on a layer 3 switch.',
  },
  {
    id: 'edge-port-protection',
    title: 'Protecting the ports that face users',
    level: 'intermediate',
    minutes: 25,
    summary: 'Harden user-facing switch ports with fast start, BPDU guard and port security, and keep the uplink untouched.',
  },
  {
    id: 'access-list-block-host',
    title: 'Access list: block one host',
    level: 'intermediate',
    minutes: 25,
    summary: 'Stop one workstation from reaching a server network while everyone else keeps working.',
  },
  {
    id: 'link-aggregation',
    title: 'Link aggregation with LACP',
    level: 'intermediate',
    minutes: 25,
    summary: 'Bundle two parallel links between two switches into one logical link using LACP.',
  },
  {
    id: 'ospf-two-areas',
    title: 'OSPF with two areas',
    level: 'advanced',
    minutes: 35,
    summary: 'Split an OSPF network into a backbone and a second area joined by a border router, then reach one LAN from the other.',
  },
  {
    id: 'default-route',
    title: 'Default route to the internet',
    level: 'beginner',
    minutes: 20,
    summary: 'Send everything that is not local to an upstream router with one default route, and give that router a way back.',
  },
  {
    id: 'fix-the-broken-network',
    title: 'Troubleshooting: fix a broken network',
    level: 'intermediate',
    minutes: 30,
    summary: 'A workstation cannot reach a server. Find the two faults (a trunk that drops a VLAN and a wrong static route) and repair them.',
  },
  {
    id: 'acl-allow-web-only',
    title: 'Access list: allow only web traffic',
    level: 'advanced',
    minutes: 30,
    summary: 'Let a workstation reach a server on one service only, by combining a permit rule and a deny rule in the right order.',
  },
  {
    id: 'troubleshoot-wrong-prefix',
    title: 'Troubleshooting: wrong subnet mask on a host',
    level: 'beginner',
    minutes: 15,
    summary: 'A workstation cannot reach its gateway. Its subnet mask is wrong. Find it and fix it.',
  },
  {
    id: 'troubleshoot-access-port-vlan',
    title: 'Troubleshooting: a port in the wrong VLAN',
    level: 'beginner',
    minutes: 15,
    summary: 'Two PCs in the same network cannot reach each other. One switch port is in the wrong VLAN. Find it and move it.',
  },
  {
    id: 'troubleshoot-missing-return-route',
    title: 'Troubleshooting: a missing return route',
    level: 'intermediate',
    minutes: 20,
    summary: 'A workstation can reach the first router but gets no answer from the server. One router has no route back. Find it and add it.',
  },
  {
    id: 'troubleshoot-trunk-missing-vlan',
    title: 'Troubleshooting: a VLAN missing on a trunk',
    level: 'beginner',
    minutes: 15,
    summary: 'Two PCs in the same VLAN sit on two switches and cannot reach each other. The trunk between the switches does not carry that VLAN. Find it and add it.',
  },
  {
    id: 'troubleshoot-wrong-gateway',
    title: 'Troubleshooting: wrong gateway on a PC',
    level: 'beginner',
    minutes: 15,
    summary: 'A workstation can reach its own network but not the server. Its default gateway is wrong. Find it and set the right one.',
  },
  {
    id: 'troubleshoot-duplicate-address',
    title: 'Troubleshooting: two devices with the same address',
    level: 'beginner',
    minutes: 15,
    summary: 'Two PCs on one switch cannot talk. Both use the same address. Find the clash and give PC2 the address 192.0.2.12.',
  },
  {
    id: 'same-subnet-hosts',
    title: 'Hosts in the same network and in another network',
    level: 'beginner',
    minutes: 20,
    summary: 'Give two PCs addresses in one network so they can talk. Give a third PC an address in another network, so it cannot reach them without a router.',
  },
  {
    id: 'switch-management-address',
    title: 'Give a switch an address on VLAN 10',
    level: 'beginner',
    minutes: 15,
    summary: 'Give a switch an address on its VLAN interface, so a PC in that VLAN can reach the switch.',
  },
  {
    id: 'ipv6-static-route',
    title: 'IPv6 static routes between two networks',
    level: 'beginner',
    minutes: 25,
    summary: 'Give two IPv6 networks an address each, turn on IPv6 routing on two routers and add a static route in each direction.',
  },
  {
    id: 'nat-pat-small-office',
    title: 'Internet access with PAT',
    level: 'intermediate',
    minutes: 25,
    summary: 'Let a small office with private addresses reach a server outside the network by translating its addresses on the router.',
  },
  {
    id: 'cli-first-config',
    title: 'First router configuration',
    level: 'beginner',
    minutes: 20,
    summary: 'Give a router two addresses with the command line and check that a ping crosses it.',
  },
  {
    id: 'cli-vlans-trunk',
    title: 'VLANs and a trunk between two switches',
    level: 'beginner',
    minutes: 25,
    summary: 'Create two VLANs on two switches, put each PC port in its VLAN and carry both VLANs over one trunk.',
  },
  {
    id: 'cli-routing-between-vlans',
    title: 'Routing between VLANs on a layer 3 switch',
    level: 'intermediate',
    minutes: 25,
    summary: 'Put two PCs in different VLANs, then give the switch a VLAN interface in each VLAN so the PCs can reach each other.',
  },
  {
    id: 'cli-static-and-default',
    title: 'Static and default routes between two routers',
    level: 'beginner',
    minutes: 20,
    summary: 'Connect two LANs through two routers. Add a static route on one router and a default route on the other, so the replies come back.',
  },
  {
    id: 'cli-ospf-single-area',
    title: 'Single-area OSPF with the router ospf command',
    level: 'intermediate',
    minutes: 30,
    summary: 'Turn on OSPF in one area on three routers, give each router an ID and advertise its networks, then check that the routes are learned.',
  },
  {
    id: 'vrrp-gateway',
    title: 'A gateway that stays up when one switch fails',
    level: 'intermediate',
    minutes: 30,
    summary: 'Give two VLANs a shared gateway on two layer 3 switches, so a host still reaches the other VLAN when the preferred switch is down.',
  },
  {
    id: 'cli-access-list',
    title: 'Extended access list on a router port',
    level: 'intermediate',
    minutes: 25,
    summary: 'Write an extended access list that blocks one PC from one network, apply it to the port where the traffic enters, and keep the rest of the traffic working.',
  },
  {
    id: 'router-on-a-stick',
    title: 'Routing between VLANs with one router link',
    level: 'intermediate',
    minutes: 30,
    summary: 'Carry two VLANs over one trunk to a router, and give each VLAN a gateway on a tagged subinterface.',
  },
  {
    id: 'troubleshoot-native-vlan',
    title: 'Troubleshooting: native VLAN mismatch on a trunk',
    level: 'beginner',
    minutes: 20,
    summary: 'Two PCs in the same VLAN cannot ping across a trunk. The two ends of the trunk use different native VLANs. Find the mismatch and set both ends to the same native VLAN.',
  },
];

export type LabLoadError = 'unknown-lab' | 'fetch-failed' | 'too-large' | 'invalid-json' | 'invalid-lab';

/** The part of `fetch` the loader needs; tests pass a stub. */
export type LabFetcher = (url: string, init: { credentials: 'same-origin' }) => Promise<{
  ok: boolean;
  text: () => Promise<string>;
}>;

export const labUrl = (id: string, baseUrl: string): string => `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}labs/${id}.json`;

/**
 * Fetches one lab: a plain same-origin GET of `labs/<id>.json` with no query
 * string. The answer is untrusted: size-checked, parsed and rebuilt field by field.
 */
export async function loadGuidedLab(
  id: string,
  fetcher: LabFetcher,
  baseUrl: string,
  listings: readonly LabListing[] = LAB_LISTINGS,
): Promise<Result<GuidedLab, LabLoadError>> {
  if (!LAB_ID_PATTERN.test(id) || !listings.some((listing) => listing.id === id)) return err('unknown-lab');
  let body: string;
  try {
    const response = await fetcher(labUrl(id, baseUrl), { credentials: 'same-origin' });
    if (!response.ok) return err('fetch-failed');
    body = await response.text();
  } catch {
    return err('fetch-failed');
  }
  const json = parseJsonText(body, { maxBytes: MAX_LAB_BYTES });
  if (!json.ok) return err(json.error === 'too-large' ? 'too-large' : 'invalid-json');
  const lab = parseGuidedLab(json.value);
  if (!lab.ok || lab.value.id !== id) return err('invalid-lab');
  return ok(lab.value);
}

export function describeLoadError(error: LabLoadError): string {
  switch (error) {
    case 'unknown-lab':
      return 'This lab is not available.';
    case 'fetch-failed':
      return 'The lab could not be downloaded. Check your connection and try again.';
    case 'too-large':
    case 'invalid-json':
    case 'invalid-lab':
      return 'The lab file is not valid and was not loaded.';
  }
}
