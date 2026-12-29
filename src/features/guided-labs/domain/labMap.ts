/** Where each guided lab stands on the map of the labs. Presentation only: the lab files are not changed. */
export const LAB_TOPICS = [
  { id: 'first', title: 'First steps', ground: 'green' },
  { id: 'vlans', title: 'VLANs and trunks', ground: 'straw' },
  { id: 'loops', title: 'Spanning tree and ports', ground: 'sky' },
  { id: 'routing', title: 'Routing', ground: 'orange' },
  { id: 'services', title: 'Addresses and services', ground: 'green' },
  { id: 'access', title: 'Access lists', ground: 'straw' },
  { id: 'faults', title: 'Troubleshooting', ground: 'brick' },
  { id: 'more', title: 'More labs', ground: 'sky' },
] as const;

export type LabTopicId = (typeof LAB_TOPICS)[number]['id'];

const TOPIC_OF: ReadonlyMap<string, LabTopicId> = new Map<string, LabTopicId>([
  ['two-pcs-one-switch', 'first'],
  ['cli-first-config', 'first'],
  ['same-subnet-hosts', 'first'],
  ['switch-management-address', 'first'],
  ['vlans-and-trunks', 'vlans'],
  ['cli-vlans-trunk', 'vlans'],
  ['inter-vlan-routing', 'vlans'],
  ['cli-routing-between-vlans', 'vlans'],
  ['router-on-a-stick', 'vlans'],
  ['spanning-tree-root', 'loops'],
  ['edge-port-protection', 'loops'],
  ['link-aggregation', 'loops'],
  ['static-routes', 'routing'],
  ['cli-static-and-default', 'routing'],
  ['default-route', 'routing'],
  ['backup-static-route', 'routing'],
  ['ospf-single-area', 'routing'],
  ['cli-ospf-single-area', 'routing'],
  ['ospf-two-areas', 'routing'],
  ['vrrp-gateway', 'routing'],
  ['dhcp-basics', 'services'],
  ['dhcp-relay-between-vlans', 'services'],
  ['nat-pat-small-office', 'services'],
  ['ipv6-static-route', 'services'],
  ['access-list-block-host', 'access'],
  ['acl-allow-web-only', 'access'],
  ['cli-access-list', 'access'],
  ['fix-the-broken-network', 'faults'],
  ['troubleshoot-access-port-vlan', 'faults'],
  ['troubleshoot-missing-return-route', 'faults'],
  ['troubleshoot-wrong-prefix', 'faults'],
  ['troubleshoot-trunk-missing-vlan', 'faults'],
  ['troubleshoot-wrong-gateway', 'faults'],
  ['troubleshoot-duplicate-address', 'faults'],
  ['troubleshoot-native-vlan', 'faults'],
]);

export const topicOfLab = (id: string): LabTopicId => TOPIC_OF.get(id) ?? 'more';
