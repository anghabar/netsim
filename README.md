# NetSim Community Edition

<div align="center">
  <img src="public/logo.png" alt="NetSim Logo" width="120" />
  <h1>The Open Source Network Simulator</h1>

  [![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg?style=flat-square)](https://www.gnu.org/licenses/agpl-3.0)
  [![Version](https://img.shields.io/badge/version-1.1.0-blue.svg?style=flat-square)](https://github.com/anghabar/netsim/releases)
  [![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square)](CONTRIBUTING.md)
  [![TypeScript](https://img.shields.io/badge/UI-TypeScript-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)

  <p>
    <strong>Network labs in your browser.</strong><br>
    The simulation is written in TypeScript and runs in the page.<br>
    No virtual machines, no server, no account.
  </p>

  [**Try it in your browser**](https://app.netsim.dev) • [**Releases**](https://github.com/anghabar/netsim/releases) • [**Report Bug**](https://github.com/anghabar/netsim/issues) • [**Request Feature**](https://github.com/anghabar/netsim/issues)
</div>

---

## 🚀 Overview

**NetSim Community Edition** is an open-source network simulator that runs entirely in your browser. You draw a network, type commands in the console of each device and see what the network does. It needs no virtual machines and no backend server.

The simulation (switching, VLANs, spanning tree, routing, NAT, DHCP and the command line) is written in TypeScript. The repository also holds a Rust engine in `wasm-core/`, compiled to WebAssembly and loaded by the app, which does not run the simulation today.

**Try it in your browser: https://app.netsim.dev** (hosted build of this repository, nothing to install).

<div align="center">
  <img src="docs/images/netsim-dashboard.png" alt="NetSim Dashboard" width="100%" style="border-radius: 8px; border: 1px solid #333;" />
</div>

---

## ✨ Key Features

* **🔌 Command line:** a subset of Huawei VRP and Cisco IOS style commands.
* **🔋 Guided labs:** step by step scenarios that check what you configured.
* **🌐 Client side:** the whole app is static files that run in your browser.
* **🔒 Privacy:** your topologies and configurations stay on your machine unless you export or share them.
* **🛠️ Stack:** React 19, TypeScript and React Flow.

---

## 👀 Visuals

<div align="center">
  <img src="docs/images/netsim-lab-session.png" alt="NetSim Lab Session" width="100%" style="border-radius: 8px; border: 1px solid #333; margin-top: 10px; margin-bottom: 20px;" />
</div>

---

## 📦 Quick Start

### Prerequisites

* **Node.js** 20.19+ or 22.12+ (required by the Vite 7 toolchain) with npm.
* **Rust** stable toolchain, installed with [rustup](https://rustup.rs/).
* **[wasm-pack](https://rustwasm.github.io/wasm-pack/installer/)**, used to compile the Rust engine to WebAssembly.

### Use it without installing anything

Open **https://app.netsim.dev** in a current browser. It is the same application as this repository, served as static files; everything runs on your machine.

### Run it locally

```bash
# 1. Clone the repository
git clone https://github.com/anghabar/netsim.git

# 2. Enter the directory
cd netsim

# 3. Install the JavaScript dependencies
npm install

# 4. Build the WebAssembly engine
#    (needed before the first run and after every change in wasm-core/)
npm run build:wasm

# 5. Start the development server
npm run dev
```

The development server prints the local address to open (by default `http://localhost:5173`).

### Scripts

| Command | What it does |
| :--- | :--- |
| `npm run build:wasm` | Compiles `wasm-core/` to WebAssembly with `wasm-pack` into `src/wasm/pkg`. |
| `npm run dev` | Starts the Vite development server. |
| `npm test` | Runs the unit tests with Vitest. |
| `npm run typecheck` | Type-checks the TypeScript sources. |
| `npm run lint` | Runs ESLint over the project. |
| `npm run build` | Builds the WebAssembly engine and the production bundle into `dist/`. |

The Rust tests run with `cargo test --manifest-path wasm-core/Cargo.toml`.

## 🏗️ Architecture

NetSim is a single page application. The network lives in a Zustand store, the simulation is TypeScript code that reads and updates it, and React Flow draws it.

| Layer | Technology | Description |
| :--- | :--- | :--- |
| **Simulation and command line** | TypeScript | Switching, VLANs, spanning tree, routing, NAT, DHCP and command parsing, in `src/`. |
| **State** | Zustand | Holds devices, cables and console output. |
| **Canvas** | React Flow | Interactive node based topology editor. |
| **Interface** | React and Tailwind CSS | Panels, console and dialogs. |
| **Rust engine** | Rust and WebAssembly | In `wasm-core/`. Built and loaded with the app; it does not run the simulation today. |

## 🔒 Privacy

NetSim is designed to run entirely in your browser: there is no account, no server and no telemetry or analytics. Topologies, lab progress and settings are kept in memory and in your browser's local storage, and they leave your machine only when you export a file yourself. Anything that breaks this promise is treated as a security issue; see [SECURITY.md](SECURITY.md).

## 🛡️ Security

Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md). Do not open a public issue for a suspected security problem.

## 🤝 Contributing & Governance

We welcome contributions! Please follow these steps:
1.  Read our [Code of Conduct](CODE_OF_CONDUCT.md) to maintain a professional environment.
2.  Read the [contributing guide](CONTRIBUTING.md): it covers the development setup, the checks to run before a pull request and the project policies.
3.  Fork the repo and create your branch as `<type>/<topic-in-english>`.
4.  Run the checks listed in the contributing guide, including `cargo test` for the Rust engine.
5.  Open a Pull Request and sign the [contributor licence agreement](CLA.md) by replying to the bot comment (one time only).

## 📄 License

NetSim is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0). See [LICENSE](LICENSE).

<div align="center">
  <p>netsim by anghabar · https://netsim.dev</p>
  <p><small>Copyright (c) 2026 anghabar. Licensed under the GNU AGPL-3.0 (see LICENSE).</small></p>
</div>
