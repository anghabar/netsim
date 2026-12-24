# IPv6 basics

A basic IPv6 model in Cisco IOS syntax: addresses on router interfaces and on
PCs, IPv6 unicast routing with static routes, and ping by IPv6 address across
routers. It is a teaching model. It does not run the protocols.

## Commands

| Where | Command | Effect |
|---|---|---|
| system view (`configure terminal`) | `ipv6 unicast-routing`, `no ipv6 unicast-routing` | Router forwards IPv6 packets. |
| system view | `ipv6 route <prefix>/<len> <next-hop>`, `no ipv6 route <prefix>/<len>` | Static route. `::/0` is the default route. One next hop per prefix. |
| interface view | `ipv6 address <addr>/<len>` | Address on the interface. |
| interface view | `ipv6 address <prefix>/64 eui-64` | Address built from the interface MAC. |
| interface view | `ipv6 address <addr> link-local` | Link-local address (fe80::/10). |
| interface view | `ipv6 enable` | Link-local address from the MAC, no global address. |
| interface view | `no ipv6 address [<same arguments>]` | Removes one address, or all addresses when given no arguments. |
| PC console | `ipv6 address <addr>/<len>`, `ipv6 gateway <addr>` | Host address and default gateway. |
| PC console | `ping <ipv6-address>` | Ping by IPv6 address. |
| any | `show ipv6 interface brief` (and `show ipv6 int br`) | Addresses and status per interface. |
| any | `show ipv6 route` | Connected (C, L) and static (S) routes. |

Errors start with `%` and nothing is stored.

## How a ping works

The request is forwarded from the PC. A PC sends to its gateway unless the
destination is on its own prefix. A router forwards only with
`ipv6 unicast-routing` on, and uses the longest matching prefix among its
connected networks and its static routes. The reply is forwarded the same way
from the target. The ping works only when both directions have routes.

## Where the state lives

Optional fields on the existing objects. Topologies saved before IPv6 existed
open unchanged.

- `port.config.ipv6Addresses`: the argument text of each line (for example
  `2001:db8::1/64`, `2001:db8:1::/64 eui-64`, `fe80::1 link-local`, `enable`).
- `device.ipv6UnicastRouting`, `device.ipv6Routes`, `device.ipv6DefaultGateway`.

Address arithmetic is in `domain/address.ts` (no I/O, bounded input).
Forwarding is in `domain/forwarding.ts`. Running-config lines are in
`domain/runningConfig.ts`.

## Simplified

- Link layer: two devices are on the same link when only switches lie between
  them in the cable graph. VLANs, spanning tree and port modes are ignored.
- Ping: one packet, a fixed time per hop. No ICMPv6 errors, no hop limit.
- `show ipv6 route` lists connected and static routes only. Static routes use
  administrative distance 1 and metric 0 as shown.
- A static route with a next hop must name an address that is on a shared link.
  Link-local next hops are not supported.
- Addresses are shown in lower case, in RFC 5952 form.
- `show running-config` in the app is answered by the WASM engine from its own
  copy of the device, which the console does not refresh after each command. The
  IPv6 lines appear there after a topology load or edit, like the IPv4 lines.

## Not in this feature

OSPFv3, DHCPv6, SLAAC (stateless autoconfiguration), neighbour discovery
(`show ipv6 neighbors` is not shown), IPv6 access lists, NAT66, and multicast
routing.

## Lab

`public/labs/ipv6-static-route.json`: two IPv6 networks joined by two routers,
with addresses, gateways and static routes in each direction. Its criteria are
`ipv6-route` and `ipv6-reachable` (see `docs/labs-format.md`).
