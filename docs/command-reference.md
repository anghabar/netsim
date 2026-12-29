# Command reference

This page lists every command the console accepts, grouped by the view it needs.
Each line is one command, with the guided labs whose hints name it.

The page is generated from the command registry. A test fails when this file is out of date.
Regenerate it with `bash scripts/generate-command-reference.sh`.

A command that the console accepts without changing the device or the network says so on its line.
MikroTik and Aruba consoles accept only a few of these commands.

## user-view

- `/ip route add` — Add static route (MikroTik RouterOS) Vendor: mikrotik.
- `/ip route remove` — Remove static route (MikroTik RouterOS) Vendor: mikrotik.
- `/routing ospf instance add` — Create OSPF instance (MikroTik RouterOS) Vendor: mikrotik.
- `/routing ospf interface add` — Configure OSPF interface (MikroTik RouterOS) Vendor: mikrotik.
- `/routing ospf network add` — Add network to OSPF (MikroTik RouterOS) Vendor: mikrotik.
- `display bgp` — Prints BGP peers and the BGP routing table. Sessions stay Idle, and no BGP route is learned.

## system-view

- `/ip route add` — Add static route (MikroTik RouterOS) Vendor: mikrotik.
- `/ip route remove` — Remove static route (MikroTik RouterOS) Vendor: mikrotik.
- `/routing ospf instance add` — Create OSPF instance (MikroTik RouterOS) Vendor: mikrotik.
- `/routing ospf interface add` — Configure OSPF interface (MikroTik RouterOS) Vendor: mikrotik.
- `/routing ospf network add` — Add network to OSPF (MikroTik RouterOS) Vendor: mikrotik.
- `access-list` — Standard access list used by NAT (numbers 1 to 99) Vendor: cisco. Labs: nat-pat-small-office.
- `access-list` — Add an extended access list entry Vendor: cisco. Labs: cli-access-list.
- `bgp` — Configure BGP protocol
- `bridge-domain` — Create and enter Bridge Domain view
- `dhcp enable` — Enable the DHCP server on the device Labs: dhcp-basics, dhcp-relay-between-vlans.
- `display bgp` — Prints BGP peers and the BGP routing table. Sessions stay Idle, and no BGP route is learned.
- `interface` — Enter interface configuration view Also: int. Labs: cli-access-list, cli-first-config, cli-routing-between-vlans, cli-vlans-trunk, dhcp-relay-between-vlans, edge-port-protection, fix-the-broken-network, inter-vlan-routing, ipv6-static-route, link-aggregation, nat-pat-small-office, router-on-a-stick, switch-management-address, troubleshoot-access-port-vlan, troubleshoot-native-vlan, troubleshoot-trunk-missing-vlan, vlans-and-trunks, vrrp-gateway.
- `ip nat inside source` — Translate inside addresses: static, pool, or interface overload Vendor: cisco. Labs: nat-pat-small-office.
- `ip nat pool` — Define an address pool for NAT Vendor: cisco.
- `ip pool` — Create or enter a DHCP pool Labs: dhcp-basics.
- `ip route` — Configure static route (IOS syntax) Vendor: cisco. Labs: cli-static-and-default.
- `ip route` — Configure static route (Aruba CX syntax) Vendor: aruba.
- `ip route-static` — Configure static route Labs: backup-static-route, default-route, fix-the-broken-network, static-routes, troubleshoot-missing-return-route.
- `ipv6 route` — Configure an IPv6 static route Labs: ipv6-static-route.
- `ipv6 unicast-routing` — Enable IPv6 forwarding on the router Labs: ipv6-static-route.
- `network` — Configure OSPF network (Aruba CX) Vendor: aruba.
- `no ip route` — Remove static route (IOS syntax) Vendor: cisco.
- `no ip route` — Remove static route (Aruba CX syntax) Vendor: aruba.
- `no vlan` — Delete a VLAN Vendor: cisco.
- `ospf` — Configure an OSPF process, its router ID and the networks of an area Labs: ospf-single-area, ospf-two-areas.
- `router ospf` — Enter OSPF router view Vendor: cisco. Labs: cli-ospf-single-area.
- `router ospf` — Enter OSPF router configuration (Aruba CX) Vendor: aruba.
- `router-id` — Configure OSPF router ID (Aruba CX) Vendor: aruba.
- `snetconf server enable` — Enable NETCONF server service
- `spanning-tree vlan` — Set the spanning tree root or priority of a VLAN Vendor: cisco.
- `stp` — Configure Spanning Tree Protocol Labs: spanning-tree-root.
- `sysname` — Set device hostname
- `undo ip route-static` — Delete a static route Vendor: huawei. Labs: fix-the-broken-network.
- `undo ospf network` — Remove an OSPF network statement Labs: ospf-single-area, ospf-two-areas.
- `undo vlan` — Delete a VLAN Vendor: huawei.
- `vlan` — Create a VLAN and enter VLAN view Vendor: cisco. Labs: cli-routing-between-vlans, cli-vlans-trunk.
- `vlan` — Configure VLANs Labs: inter-vlan-routing, router-on-a-stick, vlans-and-trunks, vrrp-gateway.

## interface-view

- `bpdu guard` — Configure BPDU guard on port Labs: edge-port-protection.
- `description` — Set interface description
- `dhcp relay server-ip` — Send DHCP requests of this interface to a server Vendor: huawei. Labs: dhcp-relay-between-vlans.
- `dhcp select` — Choose how this interface uses DHCP Vendor: huawei. Labs: dhcp-relay-between-vlans.
- `dot1q` — Set the 802.1Q VLAN of a subinterface Labs: router-on-a-stick.
- `eth-trunk` — Add port to Eth-Trunk aggregation group Labs: link-aggregation.
- `interface` — Enter interface configuration view Also: int. Labs: cli-access-list, cli-first-config, cli-routing-between-vlans, cli-vlans-trunk, dhcp-relay-between-vlans, edge-port-protection, fix-the-broken-network, inter-vlan-routing, ipv6-static-route, link-aggregation, nat-pat-small-office, router-on-a-stick, switch-management-address, troubleshoot-access-port-vlan, troubleshoot-native-vlan, troubleshoot-trunk-missing-vlan, vlans-and-trunks, vrrp-gateway.
- `ip access-group` — Apply an access list to an interface Vendor: cisco. Labs: cli-access-list.
- `ip address` — Configure IP address on interface Labs: cli-first-config, cli-routing-between-vlans, dhcp-relay-between-vlans, inter-vlan-routing, router-on-a-stick, switch-management-address, vrrp-gateway.
- `ip helper-address` — Configure DHCP relay helper address Vendor: cisco.
- `ip nat interface` — Mark the current interface as NAT inside or outside Vendor: cisco. Labs: nat-pat-small-office.
- `ipv6 enable` — Enable IPv6 on an interface without a global address
- `lacp mode` — Configure LACP mode on Eth-Trunk Labs: link-aggregation.
- `port default vlan` — Set default VLAN for port Labs: cli-routing-between-vlans, cli-vlans-trunk, inter-vlan-routing, router-on-a-stick, troubleshoot-access-port-vlan, vlans-and-trunks, vrrp-gateway.
- `port link-type` — Configure port link type Labs: cli-routing-between-vlans, cli-vlans-trunk, inter-vlan-routing, router-on-a-stick, vlans-and-trunks, vrrp-gateway.
- `port trunk allow-pass vlan` — Configure allowed VLANs on trunk port Labs: fix-the-broken-network, router-on-a-stick, troubleshoot-trunk-missing-vlan, vlans-and-trunks.
- `port trunk pvid vlan` — Set the native VLAN of a trunk port Labs: troubleshoot-native-vlan.
- `port-security` — Configure port security Labs: edge-port-protection.
- `portfast` — Configure PortFast on port Labs: edge-port-protection.
- `shutdown` — Disable interface Labs: cli-first-config, cli-routing-between-vlans, vrrp-gateway.
- `switchport trunk allowed vlan` — Set the VLANs a trunk carries Vendor: cisco. Labs: cli-vlans-trunk.
- `switchport trunk native vlan` — Set the native VLAN of a trunk port Vendor: cisco.
- `vrrp` — Configure VRRP on VLANIF interface: vrrp vrid <id> Labs: vrrp-gateway.

## bridge-domain

- `vxlan vni` — Map Bridge Domain to VXLAN VNI

## vlan-view

- `name` — Name the VLAN being configured Vendor: cisco.
- `vlan description` — Describe the VLAN being configured Vendor: huawei.

## pool-view

- `dns-list` — DNS servers handed out by the DHCP pool Labs: dhcp-basics.
- `excluded-ip-address` — Addresses the DHCP server never hands out Labs: dhcp-basics.
- `gateway-list` — Default gateway handed out by the DHCP pool Labs: dhcp-basics.
- `lease` — Lease time for the DHCP pool, in days
- `network` — Configure network for DHCP pool
- `static-bind` — Always give one client the same address

## bgp-view

- `display bgp` — Prints BGP peers and the BGP routing table. Sessions stay Idle, and no BGP route is learned.
- `evpn` — Enable EVPN address family in BGP
- `network` — Advertise network in BGP
- `peer` — Configure BGP peer
- `preference` — Set BGP preference / local-preference
- `router-id` — Set BGP Router ID

## ospf-view

- `network` — Advertise a network in an OSPF area Vendor: cisco. Labs: cli-ospf-single-area.
- `no network` — Remove an OSPF network statement Vendor: cisco. Labs: cli-ospf-single-area.
- `router-id` — Set the OSPF router ID Vendor: cisco. Labs: cli-ospf-single-area.

## Any view

- `?` — Show available commands Also: help.
- `/ip route print` — Display routing table (MikroTik RouterOS) Vendor: mikrotik.
- `/routing ospf instance print` — Display OSPF instances (MikroTik RouterOS) Vendor: mikrotik.
- `/routing ospf neighbor print` — Display OSPF neighbors (MikroTik RouterOS) Vendor: mikrotik.
- `abort` — Discard candidate configuration Vendor: yunshan.
- `acl rule add` — Add ACL rule Labs: access-list-block-host, acl-allow-web-only.
- `acl rule delete` — Delete ACL rule
- `arp` — Display ARP table
- `banner` — Prints a confirmation. The banner is not stored.
- `clear ip nat translation` — Remove dynamic NAT translations Vendor: cisco.
- `commit` — Commit candidate configuration to running configuration Vendor: yunshan.
- `copy running-config startup-config` — Prints a confirmation and raises a version counter. It does not keep a startup copy. Vendor: cisco.
- `dhclient` — Request an IP address from a DHCP server Labs: dhcp-basics, dhcp-relay-between-vlans.
- `diagnose` — Run consistency checks on the whole topology
- `display acl` — Display ACL rules Vendor: huawei. Also: dis acl.
- `display alarms` — Display recent system alarms Also: dis alarm, dis alarms, show alarms.
- `display arp` — Display ARP entries Also: dis arp, show arp.
- `display candidate-configuration` — Display candidate configuration Vendor: yunshan.
- `display current-configuration` — Display the current configuration
- `display eth-trunk` — Display Eth-Trunk information Vendor: huawei. Also: dis eth-trunk.
- `display interface` — Display interface information Also: dis int, display int.
- `display ip interface brief` — Display interface IP address and status Vendor: huawei. Also: dis ip int br, dis ip int b, display ip int brief, display ip int b.
- `display ip pool` — Show DHCP pools and leases
- `display ip routing-table` — Display IP routing table Vendor: huawei. Also: dis ip routing-table, dis ip route. Labs: backup-static-route.
- `display lldp neighbor brief` — Prints the LLDP neighbour table. The table is not filled from the cables, so it stays empty. Vendor: huawei. Also: dis lldp nei bri, dis lldp neighbor brief.
- `display loopback-detect` — Prints loopback detection status. No console command turns loopback detection on, so the table stays empty. Vendor: huawei. Also: dis loopback-detect.
- `display mac-address` — Display MAC address entries Also: dis mac-address, show mac-address-table, show mac address-table. Labs: two-pcs-one-switch.
- `display ospf lsdb` — Display OSPF Link State Database Vendor: huawei. Also: dis ospf lsdb.
- `display port vlan` — Display the link type and native VLAN of each port Vendor: huawei. Also: dis port vlan. Labs: troubleshoot-native-vlan.
- `display qos` — Prints QoS configuration. No console command sets QoS, so the table stays empty. Also: dis qos, show qos.
- `display snetconf server status` — Display NETCONF server status
- `display stp` — Display STP information Vendor: huawei. Also: dis stp, display stp brief, dis stp brief.
- `display this` — Display configuration in current view Vendor: yunshan.
- `display vlan` — Display VLAN information Vendor: huawei. Also: dis vlan.
- `enable` — Accepted on Cisco devices. The simulator has no privilege levels, so it changes nothing.
- `ip` — Configure IP address on PC Labs: same-subnet-hosts, troubleshoot-duplicate-address, troubleshoot-wrong-prefix, two-pcs-one-switch.
- `ipv6 address` — Configure an IPv6 address on a router interface or on a PC Labs: ipv6-static-route.
- `ipv6 gateway` — Set the IPv6 gateway of a PC Labs: ipv6-static-route.
- `motd` — Prints a confirmation. The message is not stored.
- `ping` — Send ICMP echo requests to test connectivity Labs: cli-first-config, cli-ospf-single-area, cli-routing-between-vlans, dhcp-relay-between-vlans, troubleshoot-duplicate-address, troubleshoot-missing-return-route, troubleshoot-native-vlan, two-pcs-one-switch.
- `reset saved-configuration` — Prints a warning and changes nothing.
- `return` — Return to user view Also: quit, q, exit. Labs: cli-first-config, cli-ospf-single-area, cli-routing-between-vlans, cli-vlans-trunk, inter-vlan-routing, link-aggregation, nat-pat-small-office, router-on-a-stick.
- `route -n` — Display kernel routing table
- `save` — Prints that the configuration was saved. It does not keep a startup copy.
- `show access-lists` — Show the extended access lists Vendor: cisco.
- `show interfaces trunk` — Display trunk ports and their native VLAN Vendor: cisco. Also: show int trunk.
- `show ip interface brief` — Display interface IP address and status Vendor: cisco. Also: show ip int br, show ip int brief. Labs: cli-first-config.
- `show ip nat` — Show NAT translations or statistics Vendor: cisco.
- `show ip route` — Display IP routing table Vendor: cisco. Labs: cli-ospf-single-area.
- `show ipv6 interface brief` — Display IPv6 addresses and status of interfaces
- `show ipv6 route` — Display the IPv6 routing table
- `show running-config` — Display current running configuration Vendor: cisco. Also: show run.
- `show spanning-tree` — Display spanning tree port roles and states Vendor: cisco. Also: show spanning-tree brief.
- `show version` — Display the simulator version and the device model
- `show vlan brief` — Display VLAN information in brief format Vendor: cisco. Also: show vlan.
- `system-view` — Enter system view Also: sys. Labs: access-list-block-host, acl-allow-web-only, backup-static-route, cli-access-list, cli-first-config, cli-ospf-single-area, cli-routing-between-vlans, cli-static-and-default, cli-vlans-trunk, default-route, dhcp-basics, dhcp-relay-between-vlans, edge-port-protection, fix-the-broken-network, inter-vlan-routing, ipv6-static-route, link-aggregation, nat-pat-small-office, ospf-single-area, ospf-two-areas, router-on-a-stick, spanning-tree-root, static-routes, switch-management-address, troubleshoot-access-port-vlan, troubleshoot-missing-return-route, troubleshoot-native-vlan, troubleshoot-trunk-missing-vlan, vlans-and-trunks, vrrp-gateway.
- `traceroute` — Trace route to destination IP
