# Changelog

All notable changes to NetSim will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.4.0] - 2026-12-29

### Added

- A command the simulator does not have says so, and names the nearest command of that device when one is close. The first words of a command this device does have are reported as incomplete.
- Native VLAN on a trunk: `port trunk pvid vlan` and `switchport trunk native vlan`. Untagged frames enter the native VLAN, and a mismatch is visible in ping and in `display port vlan` or `show interfaces trunk`. The guided lab "Troubleshooting: native VLAN mismatch on a trunk" starts with that mismatch.
- DHCP relay between VLANs: `dhcp select relay` with `dhcp relay server-ip`, and `ip helper-address`. A PC gets an address from a server in another VLAN only when the gateway relays and the server can send the reply back. The guided lab "DHCP relay between VLANs" asks for that setup.
- DHCP relay does not lease a VRRP virtual address, and a request that crosses a trunk follows the native VLAN of each end.
- Arrow keys move between devices on the map when the focused card is not selected, and move a selected card. Enter opens the console of the focused device, and Escape closes the exam result.
- Arrow keys move a box selection. Closing the console puts the focus back on the device card.
- `undo vrrp vrid <id>` removes a VRRP group on a VLANIF interface, and `undo vrrp vrid <id> virtual-ip <ip>` removes its virtual address, which removes the group too.
- Undo and redo cover map changes: adding, removing and moving a device, and adding or removing a cable. Console configuration is not undone. Ctrl+Z and Ctrl+Y (Cmd on a Mac) do nothing from a text field, a list, the console or an open modal dialog.
- A drag of one or more devices is one undo step. Undo on a deletion notice puts back that device or cable.
- A box selection drag and a held arrow key are one undo step. A deletion notice can still put back a device after another deletion, and a step that cannot apply does not block the ones under it.
- A cable never comes back onto a port that is in use. A step that no longer fits the map is dropped, and a device that is put back keeps only the cables whose ports are free.
- Undo on a deletion notice brings back the newest configuration of the device or cable, also after a redo.
- The map marks the port that spanning tree blocks, from the same view as display stp: a barred circle on the cable and a tag with the port name and the word blocked, readable at any zoom and on a phone. The Inspector shows the role and state of a port.
- `display stp vlan <id>` shows the ports that carry a VLAN, and the columns of `display stp` stay in place with long port names and flags.

### Fixed

- `display stp`, `display stp brief` and `show spanning-tree` show the role and state of each port.
- Spanning tree uses the neighbour port number to break a tie, treats an Eth-Trunk as one link, and prints the Huawei and Cisco tables.
- An Eth-Trunk shares one spanning tree role only when both ends form the bundle. The blocked port does not depend on the order the cables were drawn.
- `show spanning-tree` names the root of that switch and the cost of the path to it.
- A Cisco switch accepts `spanning-tree vlan` to set the root or the priority, and `show spanning-tree vlan`.
- Setting the Cisco spanning tree priority turns spanning tree on, and the saved configuration prints that priority.
- A cable from a switch to itself shows the higher port as backup.
- On a phone, a cable keeps its width on the screen when the map is small.
- On a phone, an open guided lab is a sheet of about half the height that folds to one line with the next step, so the network stays in sight. On a short screen the sheet stays low enough for its buttons and a strip of the map.
- On a short phone with a guided lab open, the zoom buttons stay 44 px and sit in two columns when a single column would not fit above the sheet.
- The diagnostics report and the inspector use the native VLAN of a trunk. A hybrid port still takes its PVID from `port default vlan`, including maps saved before the native VLAN had its own field. A saved trunk that stored its native VLAN in the access VLAN field now uses native VLAN 1.

## [1.3.0] - 2026-12-26

### Added

- **A new look**, with a light and a dark theme: flat panels with thin lines, devices drawn as front panels with their sockets, and a map of the guided labs by topic.
- A search box for the guided labs: by command, topic or level.
- Three troubleshooting labs: a VLAN missing on a trunk, a wrong default gateway and two hosts with the same address.
- A button on the empty canvas that opens the first lab.
- A console command typed in the style of another vendor answers with the matching command.
- On a phone every network opens as the whole map, with simple cards that show name and kind; "Zoom to devices" goes to the close view.
- VRRP is typed and shown as on Huawei VRP: `vrrp vrid 1 virtual-ip` and `vrrp vrid 1 priority`. Saved networks keep their VRRP.
- The key `I` opens the Inspector of the selected device.
- On a touch screen, a tap on a line of console output selects it and one button copies it.
- A hosted copy can show where its source code is, in the dock and on the first screen (`VITE_SOURCE_URL`, `VITE_LICENSE_URL`, `VITE_SITE_URL`).
- A device is deleted in the Inspector with a button that names it, such as "Delete SW1"; a deleted device or cable can be brought back with "Undo".
- The licence of each font ships beside its files.
- The inspector shows the MAC address of a device.
- A command reference in `docs/command-reference.md`, generated from the command registry.

### Changed

- One notice at a time; devices added in a row are counted in it.
- Devices added by hand get short names such as SW1, R1 and PC1. Saved networks keep their names.
- A file or link that uses a device model the app does not have is refused.

### Fixed

- Where a panel on the right leaves part of the map free, "Open Inspector" and its window stay in that part instead of under the panel.
- The console button on a device works with a hand that moves a little during the press.
- The map no longer moves by itself under a press made right after a panel or console closes.
- On a phone the console button of a switch is at the left of its header, so it is on the screen after "Zoom to devices".
- On a phone the foot of the app, with the links to the source, is no longer under the browser's own bar.
- The zoom buttons and the overview are not drawn on an empty map, where they lay over the first steps. On a short screen, such as a phone held sideways, the buttons are a little smaller, the overview is left out and the Inspector header is lower, so nothing is cut off.
- A broken file or share link says what is wrong with it.
- The switches of the inspector have names for screen readers.
- Devices and cables show the keyboard focus, and Escape closes the tools menu, the panels, the inspector and the console, one per press.
- The rack view says when part of the rack is off to the right.

## [1.2.1] - 2026-12-25

### Added

- **Two PCs and a switch.** A first guided lab for somebody who has never used a switch: cable two PCs, give each one an address, ping, and look at the MAC address table. It is first in the lab list.

### Fixed

- **The colours of the interface are back.** Theme colours were not built into the app, so the active tab showed black text on a dark background.
- Lab maps follow the cables: routers on top, switches under them, each PC under the device it is cabled to.
- In a lab, the map is fitted into the space left by the lab panel and the console, and the inspector no longer opens by itself.
- A port without a cable is shown as unused and no longer raises an alarm.
- Device names fit their cards, the console button stays large enough when you zoom out, grey text is easier to read, the Tools menu fits a phone and the console no longer breaks words in the middle.
- Quick topologies: cards no longer overlap, cables keep off the device names, and names stay readable when you zoom out.
- The node inspector stays on screen, also on a phone, and the rack view keeps all 42 units and their ports inside the frame.
- In the rack view, a port is lit only when a cable ends on it and both ends of that cable are on.
- A port that is shut down, or cabled to a shut down port, shows as down on the map, in the inspector and in the interface lists, IPv6 included.
- A VLAN interface is up only while a port of its VLAN is up. Both `ip interface brief` lists include VLAN interfaces.
- An address in a network that another interface of the same device already has is refused.
- On the map, ports that are up are green, cables between cards side by side run above them, and cables to a card below leave the port from underneath.
- The console header names the interface being configured, Huawei style consoles show `]` at the input line in configuration views, and the open console tab always has its close button.
- `show ip route` and `display ip routing-table` list the connected networks of the interfaces that are up and the routes learned through OSPF. The inspector counts them.
- The OSPF labs check the area of every advertised network, LANs included, so a LAN that is missing or in the wrong area no longer passes.
- A wrong OSPF network statement can be removed: `undo network` in Huawei style, `no network ... area` in Cisco style.
- Lab hints work when typed from the prompt the lab opens in.
- A command typed in the wrong mode answers with what to type first. Cisco style consoles no longer suggest `return`, mention the IP pool view or call a VLAN interface `vlanif`.
- MikroTik and Aruba devices are marked "Few commands" in the device list and in their console.
- `display version` and `show version` answer with the NetSim version and the device model, without the software or copyright notice of another company.
- The console banner no longer suggests `display this`, which most devices reject.
- Lab texts keep VLAN names and name the right mode for IPv6, and the page description promises only Huawei VRP and Cisco IOS style commands.

## [1.2.0] - 2026-12-24

### Fixed

- **Ping and traceroute follow the real topology.** In 1.1.0, a `ping` typed in the console got no answer because it crashed the WebAssembly engine, and `tracert` printed the same made-up hops for any address. Now cables, VLANs, subnets, routes and access lists decide whether a packet arrives.
- Settings typed in the console are applied to the devices on the canvas. Before, the WebAssembly engine accepted many commands without saving them.
- Full and short interface names are both accepted, and the commands a first course uses are recognised.
- The console runs a command on the first Enter, recalls earlier ones, shows the output of a repeated command and closes when its device is deleted.
- Router ports are drawn, new devices no longer land on top of each other, the console stays visible next to the lab instructions, and devices can be added from the keyboard.
- Narrow screens: the console fits and sits below the toolbar.
- A file opened in the app is checked more strictly.
- The canonical and social-card addresses of the page point to app.netsim.dev, and the pictures they name exist.
- Messages from the VLAN and OSPF commands that were in Spanish are in English.

### Added

- **27 guided labs with automatic checking**, 19 with Huawei VRP style commands and 8 with Cisco IOS style commands. Each one builds the starting topology and checks your configuration when you press Check. Each shows which command style it uses.
- The lab you are working on is kept in your browser, so reloading the page picks it up where you left it. Each lab is a small JSON file served with the app; the format is documented in `docs/labs-format.md`.
- Cisco IOS style commands for VLANs, trunks, interfaces, static routes, OSPF and extended access lists.
- DHCP server pools and the PC command `dhclient`, with excluded addresses and static bindings. DHCP relay is not included.
- NAT and PAT in the Cisco style console: inside and outside interfaces, pools, static entries, interface overload, standard access lists, show and clear commands, and running-config output. See `docs/features/nat.md`.
- IPv6 addresses and static routes.
- Static routes are chosen by preference, so a backup route takes over when the main one is down.
- Share links: a link can carry a whole network or open a guided lab. See `docs/share-links.md`.
- Topology diagnosis, with a panel and a `diagnose` console command.
- Flashcards with spaced repetition, a practice quiz, workspace snapshots and quick starter topologies.
- A button that lists the keyboard shortcuts.
- A first-lab guide for new contributors, issue forms, a security policy and a contributor licence agreement check for pull requests.

### Changed

- Cisco access lists drop a packet that matches none of their lines, as on a real device. An interface can name a list before it is written. Huawei ACLs still let unmatched packets through. Standard lists cannot be applied to an interface; NAT uses them.
- `arp` works on a PC, a VLAN can be deleted (`no vlan`, `undo vlan`) and VLAN names are saved with the topology.
- The "3D View" button, which did nothing, was removed.
- The single-area OSPF lab now requires area 0.
- The Labs button in the sidebar opens the guided labs.
- **28 of the 35 scenario labs were removed** because they could not be completed. The 7 that remain are listed inside the guided-lab panel.
- Labels that claimed encryption, accounts, plans, telemetry or a hand-written version were removed.
- The README was rewritten and contributor documentation was updated.
- CI now fails on a high or critical advisory in a dependency listed as part of the app.

### Dependencies

- dompurify 3.4.17 to 3.5.1 and cross-spawn 7.0.6 to 7.1.2, which clears the advisories reported by `npm audit`. Neither package is part of the built web app.
- Development tools: minimatch 11.0.10 and typescript-eslint 8.74.0.

### Known limitations

- BGP sessions stay Idle.
- There are no LLDP, VRRP, QoS, DHCP relay, OSPF for IPv6 or native VLAN commands.
- `quit` from the BGP view goes back to the user view, not to the system view.

### Corrections to earlier entries (24 December 2026)

- The 1.0.0 entry lists an AI assistant coach, a knowledge base with RAG search, collaborative editing, 3D network visualisation and NETCONF and RESTCONF simulation. The code in this repository has none of them.
- The 1.1.0 entry describes a Rust engine that runs the command line. It kept its own copy of the network, so many settings it accepted were never applied, and `ping` crashed it. From 1.2.0 the console runs TypeScript commands; the engine is still built and loaded with the app, and does not run the simulation.

## [1.1.0] - 2026-01-17

### 🚀 Major Features

#### WebAssembly (WASM) CLI Engine
- **New Rust/WASM Engine**: Complete rewrite of CLI command execution in Rust, compiled to WebAssembly for near-native performance
- **9 Command Modules**: System, Interface, VLAN, Routing (OSPF, BGP, Static), PC/Host, DHCP, Security/ACL, STP, and LAG
- **~2,500 lines of Rust**: Robust command parsing and execution with proper error handling

#### CLI View Validation
- **Realistic CLI Hierarchy**: Commands now require the correct CLI view to execute
  - `sysname`/`hostname` → requires `system-view`
  - `interface GE0/0/1` → requires `system-view`
  - `vlan 10` → requires `system-view`
  - `ip address` → requires `interface-view`
  - `ip route-static` → requires `system-view`
  - `ospf`/`bgp` → requires `system-view`
- **Proper Exit Navigation**: `exit`/`quit` now correctly navigates back one level (interface → system → user)

#### Hostname Synchronization
- **UI Sync**: When hostname is changed via CLI, the device label updates immediately in the canvas and Node Inspector
- **New `newHostname` Field**: Added to `CommandResult` for WASM→TypeScript state synchronization

### 🔧 Technical Changes

- Added `wasm-core/` Rust crate with full CLI implementation
- Updated `wasmBridge.ts` to pass current CLI view to WASM
- Updated `createCliSlice.ts` to handle view mapping and hostname sync
- Build script now includes `npm run build:wasm` for WASM compilation

### 📦 Dependencies

- Added `wasm-pack` for WASM compilation (dev)

---

## [1.0.0] - 2026-01-16

### 🎉 Initial Release

- First public release of NetSim Community Edition
- Complete network simulation with Huawei VRP and Cisco IOS syntax support
- React/TypeScript frontend with ReactFlow canvas
- Device Manager with Routers, Switches, and PCs
- CLI Terminal with command history and autocomplete
- VLAN, Interface, and Routing configuration
- Labs system with interactive exercises
- AI-powered Assistant Coach
- 3D Network Visualization
- NETCONF and RESTCONF simulation
- Collaborative editing support
- Knowledge Base with RAG AI search
