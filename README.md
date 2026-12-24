# NetSim Community Edition

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg?style=flat-square)](https://www.gnu.org/licenses/agpl-3.0)
[![Version](https://img.shields.io/badge/version-1.1.0-blue.svg?style=flat-square)](https://github.com/anghabar/netsim/releases)

NetSim is an open-source network simulator that runs in your browser: you place
switches, routers and PCs, type device commands in a console, and follow guided
labs that check your configuration.

**Try it:** open **https://app.netsim.dev**. Nothing to install. The hosted
version may not be the same as this repository's `main` branch; run it locally
(below) to work on `main`.

![A NetSim lab session: switches on the canvas, a console and a guided lab step](docs/images/netsim-lab-session.png)

## What you can practice today

These are the 12 guided labs in [`public/labs/`](public/labs/). A guided lab
checks the state of the simulated network, not the commands you typed, so any
correct way of reaching the goal passes.

| Topic | Guided lab | What you do |
| :--- | :---: | :--- |
| VLANs and trunks | Yes | Create VLANs on two switches and carry them over one trunk. |
| Routing between VLANs | Yes | Use VLAN interfaces on a layer 3 switch so two VLANs can talk. |
| Spanning tree | Yes | Break a switching loop and choose the root bridge. |
| Port protection | Yes | Set PortFast, BPDU guard and port security on user ports. |
| Link aggregation (LACP) | Yes | Bundle two links between switches into one logical link. |
| Static routes | Yes | Reach two LANs through a point-to-point link; add a default route. |
| OSPF, one area | Yes | Bring up OSPF neighbours and learn every network. |
| OSPF, two areas | Yes | Join a backbone and a second area through a border router. |
| Access lists | Yes | Block one host, or allow only web traffic to a server. |
| Troubleshooting | Yes | Find and fix a VLAN trunk fault and a wrong static route. |
| Other topics (for example NAT, VRRP, BGP, DHCP, QoS) | No | The console has some commands for these. The Labs tab has older scenario labs for some of them; they are not checked by the guided-lab checker. |

## Run it locally

You need Node.js 22 (20.19 or newer also works) and npm.

```bash
git clone https://github.com/anghabar/netsim.git
cd netsim
npm install
npm run build:wasm   # compiles the Rust core; needs wasm-pack, see below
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
| `npm run lint` | Runs ESLint. It reports problems on `main` today. |
| `npm run build` | Builds the WebAssembly core, type-checks and writes the production bundle to `dist/`. |

`cargo test --manifest-path wasm-core/Cargo.toml` runs the Rust core's tests. The
core has no Rust tests yet, so the command currently reports 0 tests.

## How it works

- **`wasm-core/`** is a Rust crate compiled to WebAssembly. It parses and runs
  the console commands and keeps the simulated device state for them.
- **The web application** (React, TypeScript, Zustand, React Flow) draws the
  canvas and the panels. Its state is kept in the browser.
- **The guided-lab checker** works out the expected state (VLANs, spanning tree,
  OSPF neighbours and routes, static routes, reachability) from the device
  configuration. It does not run the protocols the way real equipment does. The
  rules are in [docs/labs-format.md](docs/labs-format.md).
- **The console** accepts some Huawei VRP commands and some Cisco IOS style
  commands. The guided labs use Huawei VRP style.

## Privacy

There is no account, no server and no analytics in the code. The application
loads its own files, including the lab files, and does not send your topology or
progress anywhere. Topologies and lab progress are kept in your browser's local
storage. A file leaves your machine only when you export it yourself.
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
