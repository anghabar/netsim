# NAT and PAT (Cisco IOS style)

The simulator translates addresses on a router with the commands below. The
configuration is saved with the topology and shown in `show running-config`.

## Commands

| Where | Command | Effect |
|---|---|---|
| interface | `ip nat inside` / `ip nat outside` (and `no`) | Marks the interface. An interface cannot be both. |
| config | `ip nat pool <name> <first> <last> netmask <mask>` (and `no`) | Defines a range of up to 256 addresses. |
| config | `ip nat inside source static <inside> <outside>` (and `no`) | One-to-one, both ways. |
| config | `ip nat inside source list <1-99> pool <name> [overload]` (and `no`) | Translates the hosts the access list permits to pool addresses. With `overload`, one pool address is shared by port number. |
| config | `ip nat inside source list <1-99> interface <if> overload` (and `no`) | PAT: all permitted hosts share the interface address. |
| config | `access-list <1-99> permit\|deny any\|host <addr>\|<addr> [<wildcard>]`, `no access-list <n>` | Standard access list. The first matching line decides; no match means deny. |
| user | `show ip nat translations` | The static entries and the dynamic table. |
| user | `show ip nat statistics` | Counts of active translations and the inside and outside interfaces. |
| user | `clear ip nat translation *` | Removes dynamic entries. Static entries stay. |

Errors follow the IOS wording: `% Incomplete command.`,
`% Invalid input detected at '^' marker.`, and specific messages such as
`% Pool A is used by a NAT rule.`

## How it changes traffic

Reachability is checked hop by hop in `src/features/guided-labs/domain/l3.ts`
(the `ip-reachable` lab criterion). A router translates a packet that enters on
an inside interface and leaves on an outside interface. A reply that arrives on
an outside interface at an address that has a translation is translated back.
A pool or static address that no interface owns is answered by the router that
holds the translation. Translations made by one check are not saved.

The pure logic is in `src/features/nat/domain/`: `natModel.ts` (state, limits,
access-list match, bounded reader for saved topologies), `natEngine.ts` (the
translation decision) and `natFormat.ts` (the show and running-config text).

## Saved topologies

NAT state is stored in the device field `ipNat`. A save without the field opens
with no NAT. Malformed NAT fields are dropped one by one, as for other device
fields.

## Simplified compared with a real router

- Traffic from the console `ping` is not routed: the console ping does not walk
  the path, so a NAT rule does not change a console ping today. The effect is
  visible through the lab checker and `ip-reachable`.
- The dynamic table is not filled by traffic in the console. `show ip nat
  translations` lists static entries and any dynamic entries the state holds.
- No ports or protocols: a PAT entry is one per inside host, with a port number
  counted from 1024. Real routers keep one entry per flow.
- No hit or miss counters, no timeouts, no inside or outside on VLAN interfaces.
- Access lists are standard only (1 to 99); extended and named lists are not
  modelled.
- Interface names: the simulator names router ports `GE0/0/n`. The NAT commands
  also accept `GigabitEthernet0/0/n`; the `interface` command does not.
- Pool addresses are not checked against interface addresses or existing hosts.
