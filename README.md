# NetSim Community Edition

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg?style=flat-square)](https://www.gnu.org/licenses/agpl-3.0)
[![Version](https://img.shields.io/badge/version-1.3.0-blue.svg?style=flat-square)](https://github.com/anghabar/netsim/releases)

NetSim is an open-source network simulator that runs in your browser: you place
switches, routers and PCs, type device commands in a console, and follow guided
labs that check your configuration.

**Try it:** open **https://app.netsim.dev**. Nothing to install. The hosted
version may not be the same as this repository's `main` branch; run it locally
(below) to work on `main`.

![A NetSim lab session: switches on the canvas, a console and a guided lab step](docs/images/netsim-lab-session.png)

## What you can practice today

There are 35 guided labs in [`public/labs/`](public/labs/): 27 use Huawei VRP
style commands and 8 use Cisco IOS style commands. A guided lab checks the state
of the simulated network, not the commands you typed, so any correct way of
reaching the goal passes. Press Check to see which requirements are met; the lab
you are working on survives a page reload.

| Topic | Guided labs |
| :--- | :--- |
| First steps | Two PCs and a switch; first router configuration; hosts in the same and in another network; a switch management address. |
| VLANs and trunks | VLANs on two switches over one trunk; routing between VLANs on a layer 3 switch; router on a stick with tagged subinterfaces. |
| Spanning tree and ports | Root bridge and blocked port; protecting the ports that face users; link aggregation with LACP. |
| Routing | Static and default routes; a backup static route; OSPF with one area and with two areas; a shared gateway that stays up when one switch fails. |
| Addresses and services | DHCP; DHCP relay between VLANs; NAT with port translation; IPv6 static routes. |
| Access lists | Block one host; allow only web traffic; an extended list on a router port. |
| Troubleshooting | A broken network; a port in the wrong VLAN; a missing return route; a wrong subnet mask; a VLAN missing on a trunk; a wrong gateway; two devices with the same address; a native VLAN mismatch on a trunk. |

The guided-lab panel also lists 7 scenario labs (more OSPF, static routing
between areas, Eth-Trunk load balancing, route redistribution and RIPv2). They
are not guided labs: the checker described here does not check them.

Not there today: BGP route exchange, QoS and OSPF for IPv6.

The console also has a `diagnose` command for the topology, and the app has
flashcards, a practice quiz, workspace snapshots and quick starter topologies.

## Run it locally

You need Node.js 22 (20.19 or newer also works) and npm.

```bash
git clone https://github.com/anghabar/netsim.git
cd netsim
npm install
npm run build:wasm   # compiles the Rust engine; needs wasm-pack, see below
npm run dev          # open the address it prints, by default http://localhost:5173
```

`npm run build:wasm` needs [wasm-pack](https://rustwasm.github.io/wasm-pack/installer/)
and a Rust toolchain from [rustup](https://rustup.rs/). Run it again after a change in `wasm-core/`.
The unit tests and the guided-lab tests do not need the WebAssembly build.

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Starts the development server. |
| `npm run build:wasm` | Compiles `wasm-core/` into `src/wasm/pkg` with wasm-pack. |
| `npm test` | Runs the unit tests with Vitest. |
| `npm run typecheck` | Type-checks the application code. |
| `npm run typecheck:tests` | Type-checks the tests and tool configuration. |
| `npm run lint` | Runs ESLint. It reports warnings today, and no errors. |
| `npm run build` | Builds the WebAssembly engine, type-checks and writes the production bundle to `dist/`. |

`cargo test --manifest-path wasm-core/Cargo.toml` runs the Rust engine's tests.
There are two today, for the IPv6 lines of its running configuration.

## How it works

- **The simulation** (switching, VLANs, spanning tree, routing, NAT, DHCP and
  the command line) is written in TypeScript, in `src/`.
- **`wasm-core/`** is a Rust engine compiled to WebAssembly. It is built and
  loaded with the app, and it does not run the simulation today.
- **The web application** (React, TypeScript, Zustand, React Flow) draws the
  canvas and the panels. Its state is kept in the browser.
- **The guided-lab checker** works out the expected state (VLANs, spanning tree,
  OSPF neighbours and routes, static routes, reachability) from the device
  configuration. It does not run the protocols the way real equipment does. The
  rules are in [docs/labs-format.md](docs/labs-format.md).
- **The console** accepts a subset of Huawei VRP and Cisco IOS style commands.
  Each guided lab shows which of the two it uses. MikroTik and Aruba
  devices can be placed too, but their consoles accept few commands.

## Privacy

There is no account, no server and no analytics in the code. The application
loads its own files, including the lab files, and does not send your topology or
progress anywhere. Topologies and lab progress are kept in your browser's local
storage. A network leaves your machine only when you export it
or send someone a link to it: [Copy link](docs/share-links.md) puts the network
in the link itself, and anyone who has the link can read it.
Read [SECURITY.md](SECURITY.md) for what counts as a security problem here.

## Contributing

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) for the project rules and the checks to run.
2. New to the code? Follow [your first lab](docs/your-first-lab.md): it takes you
   from a clone to a lab that passes its tests.
3. Use the issue forms for [bugs](../../issues/new?template=bug_report.yml),
   [new commands](../../issues/new?template=new_command.yml) and
   [new labs](../../issues/new?template=new_lab.yml).
4. Create your branch as `<type>/<topic-in-english>`, for example `fix/vlan-trunk-parsing`.
5. Open a pull request. The first pull request needs a one-time signature of the
   [contributor licence agreement](CLA.md); [CONTRIBUTING.md](CONTRIBUTING.md) explains how to sign.

Security problems are not reported in public issues. Use the private form in
[SECURITY.md](SECURITY.md).

## License

NetSim is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
See [LICENSE](LICENSE).
