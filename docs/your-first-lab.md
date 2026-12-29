# Your first lab

This guide takes you from an empty folder to a guided lab that passes its
tests. It takes about 30 minutes, most of it waiting for the install. You do not
need Rust or `wasm-pack` for this: the lab tests run without the WebAssembly
core.

## 1. Install the tools

- Node.js 22 (20.19 or newer also works), with npm. Check with `node -v`.
- Git.

## 2. Get the code and install the dependencies

```bash
git clone https://github.com/anghabar/netsim.git
cd netsim
npm install
```

## 3. Run the tests for the guided labs

```bash
npx vitest run src/tests/features/guided-labs
```

Expected result: `Test Files 29 passed (29)` and `Tests 414 passed (414)`.

The labs test file plays each lab's solution through the simulated consoles and
checks that every task passes. Look at it for the first lab:

```bash
npx vitest run src/tests/features/guided-labs/labs.test.ts
```

Expected result: `Tests 14 passed (14)`. The test named "passes every check once
solved through the consoles" is the proof that the lab can be solved.

## 4. Read the lab

Open the lab file. It is plain JSON, about 40 KB at most.

```bash
cat public/labs/two-pcs-one-switch.json
```

Each lab has:

- `setup`: the devices, cables and starting addresses;
- `tasks`: the goals, each with hints and `criteria`.

The checker looks at the state of the simulated network, not at the commands you
typed. The format, the criteria and their fields are described in
[docs/labs-format.md](labs-format.md).

## 5. Open the lab in the app

```bash
npm run dev
```

Open the address it prints (by default `http://localhost:5173`), then open
**Tools > Guided labs**, or **Labs** in the top bar, and start **Two PCs and a switch**,
the first lab of the list. The panel shows each task with its checks. On a phone the open lab sits in a sheet at the bottom and folds to the next step, so the network stays in sight. The console commands that solve it are listed in
`src/tests/features/guided-labs/fixtures.ts` (the `SOLUTIONS` table), so you can
compare your own answer with them after you have tried.

## 6. Make your first change

Change a hint in `public/labs/two-pcs-one-switch.json`, for example by making the
first hint of the first task more specific. Then run the format tests, which
check the lab files, the vendor-neutral wording and the address ranges:

```bash
npx vitest run src/tests/features/guided-labs/format.test.ts
```

Expected result: `Tests 115 passed (115)`.

Keep the change, or revert it with `git checkout -- public/labs/two-pcs-one-switch.json`.

## 7. Where to go next

- Propose a lab with the **New guided lab** issue form. The checklist in
  [docs/labs-format.md](labs-format.md#adding-a-lab) lists what a new lab needs:
  a list entry, the JSON file, a console solution, and tests for the solved and
  the unsolved state.
- Propose a command with the **New or changed CLI command** issue form.
- Before you open a pull request, run the checks in
  [CONTRIBUTING.md](../CONTRIBUTING.md#checks-to-run-before-opening-a-pull-request).
  Note that `npm run lint` does not pass on `main` yet; see the open lint issues.
