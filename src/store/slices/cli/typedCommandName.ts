/**
 * What a person types, when the registry name is only an internal label.
 * Same map as the command reference.
 */
const TYPED_NAME: Record<string, string> = {
  'display-bgp': 'display bgp',
  'vxlan-vni': 'vxlan vni',
  route: 'route -n',
  'ospf process': 'ospf',
  'ios router ospf': 'router ospf',
  'ios ospf router-id': 'router-id',
  'ios ospf network': 'network',
  'ios no ospf network': 'no network',
  'ios vlan': 'vlan',
  'ios vlan name': 'name',
  'ios no vlan': 'no vlan',
  'ios trunk allowed vlan': 'switchport trunk allowed vlan',
  'ios access-list': 'access-list',
  'ios ip access-group': 'ip access-group',
  'ios show access-lists': 'show access-lists',
};

export const typedCommandName = (name: string): string => TYPED_NAME[name] ?? name;
