# MotionLab handoff (for Misora)

Last updated 2026-11-27. Owner of setup, contract, interpreter, engine, frontend, blocks, rendering, file handling
and prototype tests: Claude. Spec: [CONTRACT.md](CONTRACT.md). Storage decision and project file contract:
[ARCHITECTURE.md](ARCHITECTURE.md).

**Architecture in use:** browser-side simulation and browser-side JSON project files (Save/Open, plus localStorage
autosave). Flask only serves pages and read-only fixtures: no database, no project API, and no route accepts writes.
Why: no judging criteria are available, the proposal made Flask and a database optional, and no existing feature
needs a server. Details and sources are in ARCHITECTURE.md.

## Prompt 11: verified handoff (2026-11-29)

Verified commit: the commit titled **"Prompt 11: verify prototype and hand off"** on `main` (parent `8746acf`,
"Prompt 10 commit"). Run by Claude Code for Misora, because Dharun's tokens ran out before Prompt 11.

**Checks on a fresh `git clone` of that revision** (Linux, Node 22.23.4, Python 3.13 with Flask 3.1.3):

| Check | Command | Result |
|---|---|---|
| Legacy demo syntax | `node --check static/js/simulation.js` | OK |
| Every module parses | `node --check` on `static/js/motionlab/*.js` and `static/js/lab.js` | OK |
| Recorded fixture reproduces | `npm run fixture:check` | up to date |
| Engine, contract, frontend tests | `npm test` | **167/167 pass** (165 + 2 new gravity-check tests) |
| Server route tests | `python3 -m unittest discover -s tests -p "test_*.py"` | **6/6 pass** |
| Canonical scene | `npm run demo:compare` | impact tick 61 (0.508 s); 2 kg box: ball −0.167, box 1.333 m/s; momentum 2.500 → 2.500 kg·m/s |
| Quantitative check | `npm run evidence:gravity` | all tolerances pass; table in [evidence/README.md](evidence/README.md) |

Clean install note: `pip install -r requirements.txt` could not reach PyPI from the verification machine (network
policy), so the system Flask 3.1.3, the same version pinned here, was used. The committed `.venv/` is Dharun's
macOS Python 3.9 environment; its `bin/python` is a symlink that does not exist on other machines, so on a fresh
machine create a new venv as in "Commands" instead of using `.venv/bin/python`.

**No third-party physics engine.** Runtime dependencies resolved from the tested tree:
- `templates/lab.html` loads exactly two scripts: Blockly 12.3.1 from jsDelivr, then `static/js/lab.js` (ES module).
  `templates/mini.html` loads only `static/js/simulation.js`.
- Every `import` under `static/js/` is a relative path inside `static/js/motionlab/`.
- `package.json` has no `dependencies` or `devDependencies`; `requirements.txt` has only `Flask>=3.0,<4`.
- `grep -rniE "matter\.js|matter-js|matter\.min|Matter\.(Engine|Bodies|World)"` outside `.venv/` and `.git/` finds
  only the comment in `engine.js` and this document. `tests/integrator.test.js` fails if the engine source ever
  mentions `matter`/`Matter`.
- Historical proposal files: none are in the repository (the proposal PDF lives outside it), so nothing was removed.

**Browser verification: not yet done for this revision.** The verification machine's network policy blocks
`cdn.jsdelivr.net` (Blockly), so the block lab cannot load there. The browser steps below still need a run in a
normal browser: fresh load, build a stack, Run the real collision, Pause, Resume, Reset, Save project, Open it again.
Dharun's browser checks from 2026-11-27 (further down) passed on the revision before this one; this commit changes
no app code, only a script, a test and docs.

**Handoff to Misora**
- Setup and test commands: "Commands" below. One-line full check on a machine with the venv: `npm run check`.
- Contract: [CONTRACT.md](CONTRACT.md). Storage and file format: [ARCHITECTURE.md](ARCHITECTURE.md).
- Fixtures: `fixtures/ball-and-box.program.json` (program), `fixtures/ball-and-box.workspace.json` (what Example
  loads), `fixtures/ball-and-box.expected.json`, `fixtures/ball-and-box.snapshots.json`,
  `fixtures/ball-and-box.light-box.motionlab.json` (demo second run).
- Baseline screenshots: `docs/baseline/desktop-1440x900.jpg` (also tablet and mobile), measurements in
  [baseline/README.md](baseline/README.md).
- Exact demo steps: [evidence/README.md](evidence/README.md#demo-steps-about-60-s).
- Remaining known issues: "Known failures / open items" below, plus: browser pass pending (above); committed
  `.venv/` and `.DS_Store`; the one unreproduced "edit then Run resumed the old session" report from 2026-11-27.

## Repo baseline (inspected 2026-11-27)

- Git: branch `main`, commits `3e2c69e` (Flask demo) and `a43a3f3` (an earlier prototype). At the start of this
  session, **every prototype file from `a43a3f3` was deleted in the working tree** (uncommitted). The prototype is
  being rebuilt from scratch to the current spec. The old version is still in `a43a3f3` (`git show a43a3f3:<path>`)
  and was not restored.
- Entry point: `app.py` (Flask 3.1.3, Python 3.9.6 in `.venv/`), serving on `http://127.0.0.1:5050`.
  Routes at baseline (since changed, see "Routes" below):
  Routes: `/` (projectile demo: `templates/index.html` + classic script `static/js/simulation.js`), `/lab`
  (block lab, renders `templates/lab.html`, pins `BLOCKLY_VERSION = "12.3.1"`), and `/fixtures/<name>.json`.
- Package managers: pip for Python (`requirements.txt`: `Flask>=3.0,<4`). npm only as a script runner
  (`package.json`, no dependencies, nothing to install).
- Tests: none survived the deletion. Rebuilt: `tests/*.test.js` with Node's built-in `node:test`.
- Examples: none besides the canonical fixture.
- Matter.js: **none**. No imports, no CDN tag, no bundled copy (`grep -rli matter` outside `.venv`/`.git` finds
  nothing). Decision: our own engine (see Assumptions).

## Baseline checks (before any changes)

| Check | Result |
|---|---|
| `.venv/bin/python --version` / Flask import | Python 3.9.6, Flask 3.1.3 OK |
| `node --version` / `npm --version` | v24.16.0 / 11.13.0 |
| `node --check static/js/simulation.js` | OK |
| Flask test client `GET /` | 200 |
| `GET /static/js/simulation.js`, `/static/css/style.css` | 200 (`text/javascript`, `text/css`) |
| `GET /lab` | **500, `TemplateNotFound: lab.html`** (template deleted). Fixed: page rebuilt |
| `GET /fixtures/ball-and-box.program.json` | **404** (fixture deleted). Now 200 again |
| `npm test` | not runnable (`package.json` deleted). Now 165/165 pass (167 after Prompt 11) (+ 6 Python route tests) |

## Current state

The whole prototype is in place: contract, validation, interpreter + engine (`createSimulation`), Blockly-JSON
compiler, view transform, canonical fixture, and the block lab frontend (blocks, renderer, playback, files,
autosave).

### Routes

| Route | Page |
|---|---|
| `/` | block lab (`templates/lab.html`): the main page |
| `/mini` | projectile mini demo (`templates/mini.html`, formerly `templates/index.html` at `/`) |
| `/lab` | 301 redirect to `/` (old address of the block lab) |
| `/fixtures/<name>.json` | fixture files (Example loads `ball-and-box.workspace.json`) |

The block lab links to `/mini` ("Projectile mini"), and the mini demo links back to `/` ("Try the block lab").
Templates use `url_for('lab')` and `url_for('mini')`.

| Path | Purpose |
|---|---|
| `static/js/motionlab/contract.js` | version, `DT`, `FLOOR_Y`, limits, ops, error codes, `validateProgram`, `ProgramError` |
| `static/js/motionlab/engine.js` | `createSimulation(program)` → `{step, reset, snapshot}`; integrator + contact solver |
| `static/js/motionlab/collision.js` | contact detection for every pair, normals/depths, safe-speed bound |
| `static/js/motionlab/compile.js` | Blockly workspace JSON (single start stack) → program v1 |
| `static/js/motionlab/view.js` | meter↔pixel transform; `view.floorPx` is the floor row |
| `static/js/motionlab/blocks.js` | Blockly block JSON generated from `BLOCK_TYPES`/`OPS`/`LIMITS`; the `TRAY` chip list, `hueToHex`, `uniqueBodyId` |
| `static/js/motionlab/renderer.js` | `drawScene(ctx, snapshot, view)`: grid, floor at `view.floorPx`, bodies, velocity arrows, labels |
| `static/js/motionlab/playback.js` | `createPlayback({step, onFrame})`: fixed 1/120 s steps driven by `requestAnimationFrame` time |
| `static/js/motionlab/session.js` | session controller: the active session plus Run/Pause/Reset/Step, one animation loop, fresh vs kept sessions, metrics text, high-DPI canvas sizing (DOM-free; the page injects the engine, requestAnimationFrame and the clock) |
| `tests/doubles/fixture-simulation.js` | fixture-backed `createSimulation` double (snapshots from `ball-and-box.snapshots.json`, counts steps and resets) and a manual frame clock, for isolated UI tests |
| `static/js/motionlab/files.js` | project envelope v1: save/open, validation, `FileFormatError` codes (see ARCHITECTURE.md) |
| `static/js/motionlab/project-io.js` | Files and Download actions: open (size check first, nothing changes on failure, fresh session on success), save, export (DOM-free; the page passes a Blockly editor adapter) |
| `static/js/motionlab/index.js` | public re-exports (also `programToWorkspace`) |
| `static/js/lab.js` | page glue: Blockly ↔ compiler ↔ engine ↔ canvas, files, autosave. No logic worth unit-testing lives here |
| `templates/lab.html`, `static/css/lab.css` | the block lab shell: top bar, Code Area, Simulation Output, Code Blocks tray |
| `docs/baseline/` | baseline screenshots (1440, 768, 375 px wide) and layout measurements for the design pass |
| `fixtures/ball-and-box.{program,workspace,expected}.json` | canonical fixture (the workspace is what Example loads) |
| `fixtures/ball-and-box.snapshots.json`, `scripts/record-fixture.js` | real snapshots recorded headlessly (setup → impact → rest), and the recorder |
| `fixtures/ball-and-box.editor.{workspace,program}.json` | a stack authored in the real editor (Blockly-generated ids, one disconnected block) and the exact program it must compile to |
| `static/js/motionlab/outline.js` | text model of the Code Area for the keyboard stack list: stack in order, loose stacks, unit-labelled summaries |
| `tests/{contract,engine,integrator,contacts,simulation,project-files,project-io,compile,view,frontend,outline,editor-fixture,session,demo,gravity-check}.test.js`, `tests/helpers.js` | 167 Node tests (with `gravity-check`) |
| `scripts/compare-box-mass.js`, `fixtures/ball-and-box.light-box.motionlab.json`, `docs/evidence/` | demo second run (box mass only), its project file, and the measured results and screenshots |
| `tests/test_routes.py` | 6 Python tests: routes are read-only GETs, writes get 405, the route table matches ARCHITECTURE.md |
| `package.json` | `"type": "module"`, `test` / `check` scripts |

## The block lab (`/`)

- Blockly **12.3.1** from `https://cdn.jsdelivr.net/npm/blockly@12.3.1/blockly.min.js` (global `Blockly`, English
  messages included; media from the same version's `/media/`). Version pinned by `BLOCKLY_VERSION` in `app.py`.
  Needs network; without it the page says so and disables its buttons.
- **Layout (the team sketch):** a top bar with **Files** (Example, New, Open…) and **Download** (Save project, Export
  program); **A. Code Area** (narrow, left: the Blockly editor); **B. Simulation Output** (larger, right: canvas, then
  Run, Pause, Reset and Step, then status, problems and the body readout); **C. Code Blocks** tray (full width,
  bottom). Below 960 px it becomes one column: Output, Code Area, tray. Baseline captures and measurements:
  [baseline/README.md](baseline/README.md).
- **Code Blocks tray** replaces Blockly's toolbox, because a toolbox is drawn inside the editor and can't span the
  page. Chips come from `TRAY` in `blocks.js` (Start, Bodies, World, Motion) and are coloured like their blocks.
  Drag a chip into the Code Area to place the block at the drop point, or click it (Enter/Space) to append the block
  to the end of the start stack. Only one start block can exist: its chip is unavailable while one is present
  (`maxInstances` also blocks duplicating it). The compiler still reports `MULTIPLE_START_BLOCKS` for loaded files.
- **Playback** (`session.js`, rules in CONTRACT.md "Playback"):
  - Run: disabled while running, and reads "Resume" when paused mid-run. It first compiles any pending edit.
  - Pause: enabled only while running; cancels the pending frame.
  - Reset: back to tick 0, with timing debt cleared. Step: one tick.
  - An edit that changes the program starts a fresh session. An edit that doesn't (dragging the stack around,
    changing a loose block) keeps the session, so a paused run can still resume.
- **Editor: Blockly**, with our HTML tray and a stack list (the decision and reasons are in
  [ARCHITECTURE.md](ARCHITECTURE.md#editor-decision-blockly-with-an-html-tray-and-a-stack-list)). The blocks are
  **When simulation starts**, **Create Ball**, **Create Box**, **Set Gravity**, **Set Initial Velocity** and
  **Apply Force**, with units on every number, an `id` field for objects, and restitution (0–1) and static inputs
  on the bodies.
- **Stack list** (under the editor, collapsible): the connected stack in run order with unit-labelled summaries.
  Each row has a select button and ↑ ↓ ✕ buttons; loose stacks are listed under "Not connected: these blocks don't
  run", with an Attach button. After a move, focus returns to the same button, so you can press Enter repeatedly.
  Shortcuts on the selected block: Alt+↑ / Alt+↓ move it, Delete/Backspace removes it (Blockly's own), and
  Ctrl/Cmd+Z undoes.
- **Disconnected blocks** (not under the start block) never run. They are drawn faded with a dashed red outline and
  a warning icon, listed as an amber `DISCONNECTED_BLOCK` under Problems and in the stack list's "Not connected"
  section, and counted in the status line. They don't block Run.
- Every non-UI change recompiles after 120 ms. Errors show as warning icons on blocks and in the list under the
  canvas; clicking an error centers and selects its block. Run/Step/Reset/Export are disabled while there are errors.
- A body block dragged in or pasted with a used name is renamed (`ball` → `ball2`) so it doesn't start as an error.
- Playback runs in real time: 120 ticks per second, at most 12 per frame (0.1 s of credit), so a background tab
  doesn't burst. The clock and per-body readout (x, y, vx, vy with units) sit in the Output panel and update every
  frame. The canvas backing store is CSS size × devicePixelRatio. It redraws (never steps) on resize and when the
  pixel density changes, for example when the window moves to another screen.
- Accessibility: a skip link to the Code Area, a visible `:focus-visible` outline on every control, chip and
  clickable problem, problems you can focus and open with Enter, and a live status line.
- Camera: fitted to the initial scene; it zooms out when a body leaves the view (e.g. the ball rolling away).
- Example loads `fixtures/ball-and-box.workspace.json`. Clear leaves only the start block. Open… accepts a project
  file (`.motionlab.json`, envelope v1) or a bare program JSON (converted to blocks). Save writes
  `experiment.motionlab.json`; Export writes `experiment.program.json` (valid programs only).
- Import checks the file size before reading it, then validates the whole file. A failed import leaves the editor,
  the session (tick included) and playback untouched, and says why in the status line. A successful import stops
  playback and compiles a fresh session from the blocks.
- Autosave: `localStorage` key `motionlab.workspace.v1` (per origin) after every compile, restored on reload.
- Console debugging: `window.motionlab.state` (workspace, compiled program, sim, current snapshot, view).

## Commands

Setup (fresh machine):

```bash
python3 -m venv .venv
```

```bash
.venv/bin/pip install -r requirements.txt
```

Node ≥ 20 is required for tests. There is nothing to `npm install`.

**Frontend entry point:** `GET /` renders `templates/lab.html`, which loads Blockly 12.3.1 from the CDN and then the
ES module `static/js/lab.js` (it imports `static/js/motionlab/*`). There is no build step.

Run, then open http://127.0.0.1:5050/ (block lab) or http://127.0.0.1:5050/mini (projectile mini). Restart it
after changing templates: with debug off, Flask caches templates.

```bash
.venv/bin/python app.py
```

Test (Node, everything in the browser code):

```bash
npm test
```

Server route tests (Python, uses the venv):

```bash
npm run test:server
```

Playback tests only (Run/Pause/Reset/Step transitions and metrics under a manual frame clock, with the
fixture-backed simulation double; plus one run against the real engine):

```bash
node --test tests/session.test.js
```

Editor tests only (the editor-authored fixture compiles to its expected program, disconnected blocks are flagged,
no JavaScript is generated, plus the stack-list model):

```bash
node --test tests/editor-fixture.test.js tests/outline.test.js
```

Files and Download tests (Save → Open round-trip of the editor-authored fixture, malformed / newer-version / oversized
/ unreadable files leave the editor and a running session untouched, a successful open stops playback and starts
fresh), plus the envelope tests:

```bash
node --test tests/project-io.test.js tests/project-files.test.js
```

Project file tests only (envelope round-trips and every import error code):

```bash
node --test tests/project-files.test.js
```

Engine integrator tests only (constant velocity, gravity, force on different masses, static bodies, first-tick force
lifetime, time from tick count, iteration order, reset reproducibility, detached snapshots, engine purity):

```bash
node --test tests/integrator.test.js
```

Contact tests only (normals and depths for every pair including coincident circles and a circle inside a box, floor
bounce and rest, static vs dynamic, separating contacts, overlap weighting, elastic momentum/energy, tunneling):

```bash
node --test tests/contacts.test.js
```

Session tests only (whole-program validation, malformed and out-of-order programs, static targets, multiple forces,
reset-and-replay, the recorded fixture, and drawing the recorded snapshots):

```bash
node --test tests/simulation.test.js
```

Re-run the fixture headlessly and compare it with the recorded snapshots (exit 1 if they differ), or re-record
after an intended engine change (then review the JSON diff):

```bash
npm run fixture:check
```

```bash
npm run fixture:record
```

Demo comparison (canonical vs. light box, measured post-collision velocities; add `--write` to regenerate the variant
project and the evidence file):

```bash
npm run demo:compare
```

Full check (syntax-check the legacy demo script, check the recorded snapshots, run the Node tests, then the server
route tests):

```bash
npm run check
```

Build: none. Flask serves the ES modules as static files; there is no bundler. Blockly comes from the pinned
jsDelivr CDN.

## Assumptions and decisions

0. **Storage stays in the browser** (2026-11-27): JSON project files and localStorage autosave, with Flask as a
   read-only static host. See ARCHITECTURE.md for the evidence. The envelope tag changed from `motionlab-workspace`
   to `motionlab-project`; old files still open.

1. **Own engine, not Matter.js.** Matter.js isn't in the repo, adding it means a download, and its y-down,
   per-step-velocity model fits an SI, exact-1/120 s, deterministic contract poorly. Trade-offs at first: no rotation
   and no friction. Friction, linear air resistance and per-body rotation were added later as opt-in blocks (Set
   Friction, Set Air Resistance, Allow Rotation); with none of them used, results are bit-identical to before (see
   CONTRACT.md, "Coordinates and units" and "Step algorithm"). Example scenes: `examples/*.program.json` (open them
   with Open…).
2. **ES modules** for all new code. The repo had no JS module convention (one classic script). That's what lets the
   same files run under `node --test` and in the browser.
3. **Hand-written validation** (no schema library). The repo has no JS dependencies, and the error-to-`blockId`
   mapping is easier to control by hand.
4. The floor is a contract constant (`FLOOR_Y = 0`), not a body. The renderer gets it from `view.floorPx`.
5. Restitution: `max(eA, eB)` for pairs, the body's own value against the floor. Contacts closing slower than 0.2 m/s
   don't bounce, which keeps resting bodies still.
6. `applyForce` is a one-tick force (impulse `F·DT`), summed per body. That's the spec; it is not a continuous
   force.
7. Static bodies still need a valid `mass`, and `setVelocity`/`applyForce` on them is an error (`STATIC_BODY`) rather
   than being silently ignored.
8. Bodies may not start below the floor (`BELOW_FLOOR`). This is stricter than the spec asks for; I added it so
   scenes never start by being shoved up.
9. Loose (unconnected) block stacks are ignored without an error, and disabled blocks in the start stack are skipped.
10. Errors are collected, not first-only, so the UI can mark every bad block at once.
11. Blockly from a pinned CDN, not vendored (no npm tooling in the repo). Vendoring `blockly.min.js` into
    `static/vendor/` would make the lab work offline.
12. Opening a bare program copies field values into blocks as-is; Blockly's number fields clamp out-of-range values
    on load, so such a file can load slightly different from its JSON. Saved workspace files are exact.

## Known failures / open items

- **Live demo: integration found a fixture defect, now fixed** (2026-11-27). In the old canonical scene the ball
  landed on top of the box, so the box never moved and changing its mass had no effect (measured: box vx 0 with
  2 kg and with 0.5 kg). The ball now starts at y = 2 m and hits the box's side. Program, fixtures, expected
  values, recorded snapshots and tests were updated together; see CONTRACT.md, "Canonical fixture" change log. The
  contract did not change.
- Demo second run (box mass 2 → 0.5 kg, one input changed), measured on screen and headlessly
  (`npm run demo:compare`, evidence in [evidence/](evidence/README.md)):
  - 2 kg box: the ball bounces back at −0.167 m/s, and the box slides at 1.333 m/s.
  - 0.5 kg box: the ball keeps going at +1.167 m/s, and the box slides at 2.667 m/s.
  - Both match the 1D formula with e = 0.6 and conserve momentum (2.5 kg·m/s).
  - Browser-checked: Example → Run shows the side hit; typing 0.5 into the box's mass field, then Run, gave the
    light-box numbers. Save, then Open, reproduced both the edited project and the Example exactly. The checked-in
    light-box file opens and gives the same numbers. No console errors.

- Files and Download: no failing cases (162/162 Node + 6/6 Python, 2026-11-27). Mutation-checked: not clearing the
  session on open, checking the size only after reading, dropping the rollback when the editor rejects, and clearing
  the session before validation each fail a `tests/project-io.test.js` test. (The first run of the rollback
  mutation passed, because the fake editor threw before changing anything. The fake now clears first, as Blockly
  does, and the mutation is caught.) Browser-checked on a fresh server:
  - **Save project**, while running, wrote the moved stack position (50, 35), the edited mass 1.8, the added block's
    Blockly id, and a program regenerated from the blocks. Playback kept running.
  - **Export program** wrote exactly the compiled program.
  - Opening a malformed file, a formatVersion 2 file, and a reported 3 MB file while running each showed the reason
    plus "Your current blocks were kept". Editor, session and playback were all unchanged, and it kept playing.
  - Opening the saved file stopped playback (running at tick 20), started a fresh session at tick 0, restored the
    identical workspace, and regenerated the identical program.
  - No console errors.

- Playback tests: no failing cases (152/152 Node + 6/6 Python, 2026-11-27). Mutation-checked:
  - Pause not cancelling the frame, and Run not cancelling a pending frame, both fail the one-loop test.
  - Keeping fractional timing debt fails both the Resume and the Reset tests.
  - Replacing an unchanged program fails the resume tests. Removing the catch-up cap fails the long-gap test.
- Browser-checked (fresh server, Blockly 12.3.1), with the pane in the background, so frames were throttled. Pace
  was not measured in the browser; that is covered by the controlled-timing tests.
  - Run scheduled one frame and ticks advanced. Pause cancelled it, and the tick stayed frozen at 21.
  - Dragging the stack recompiled with the same program, so the session was kept and Resume continued from tick 21.
  - Reset gave tick 0, no pending frame, and the label back to "Run".
  - An invalid body reference put the message on the block's warning icon, listed it under Problems, and disabled
    Run; fixing it cleared both.
  - A resize from 666 to 727 CSS px gave a 2× backing store (1454×558) and left the snapshot unchanged.
  - An edit followed immediately by Run gave a fresh session with the new value, from tick 0, in 4 of 5 attempts.
    The first attempt resumed the old session instead; it coincided with a reported user click in the tab and could
    not be reproduced in the next 4 attempts (including the same paused-mid-run state). **Treat it as open:**
    reproduce in a foreground tab before the demo.

- Editor tests: no failing cases (137/137 Node + 6/6 Python, 2026-11-27). Mutation-checked: replacing block ids with
  positions, and dropping the disconnected warnings, each fail the editor-fixture tests. Browser-checked on a fresh
  server (Blockly 12.3.1), through the real event path:
  - Stack-list ↓ and a real Enter on the focused button both moved Set Gravity down, with focus kept on the button.
  - Alt+↑ on the selected Create Ball moved it up, and the compiled program followed the visible order.
  - The Delete key removed a block and closed the gap; undo brought it back; ✕ in the list removed another.
  - A chip dropped loose was flagged (dashed class, warning icon, amber problem, "Not connected" row, status count)
    while Run stayed enabled. Attach moved it to the end of the stack and cleared every flag.
  - A real click on the ball's mass field, then typing 2.5 and Enter, changed the compiled mass to 2.5.
  - The editor fixture opened through Open, and Blockly re-saved it byte-for-byte.
- The baseline screenshots in `docs/baseline/` were taken before the blocks were renamed (they show "when experiment
  starts", "create circle", "bounce"). Layout and regions are unchanged.

- Project file tests: no failing cases (124/124 Node + 6/6 Python, 2026-11-27). Mutation-checked: accepting unknown
  block types, counting characters instead of UTF-8 bytes for the size limit, and accepting newer format versions
  each fail their test. Browser-checked on a fresh server (Blockly 12.3.1):
  - Save wrote the envelope (5 fields, `motionlab-project`).
  - Six failed imports (malformed JSON, newer format, unknown block type, bad bare program, a non-MotionLab file, a
    reported 5 MB file) each kept the editor, the session object and tick 30 unchanged, with the error shown.
  - A forced Blockly load failure restored the previous six blocks, still runnable.
  - Clear, then Open of the saved file, restored the identical workspace and program, stopped playback, and reset
    to tick 0.
  - No console errors.
- Session tests: no failing cases (108/108 total on Node 24.16.0, 2026-11-27). Mutation-checked: allowing
  velocity/force on static bodies fails the STATIC_BODY test, and changing `REST_SPEED` 0.2 → 0.21 fails the exact
  recorded-snapshot test and makes `npm run fixture:check` exit 1.
- Contact tests: no failing cases (94/94 total on Node 24.16.0, 2026-11-27). Mutation-checked: restitution
  `min` instead of `max`, ignoring mass in overlap correction, removing the impulse clamp, and a different
  coincident-circle normal each make the matching tests in `tests/contacts.test.js` fail.
- Known solver limits (documented in CONTRACT.md, "Supported range and tunneling"): no continuous collision, so fast
  thin bodies can pass through each other (a test pins this); collisions slower than 0.2 m/s are inelastic.
- Engine tests: no failing cases (76/76 on Node 24.16.0, 2026-11-27). The integrator tests were mutation-checked:
  not clearing one-tick forces, letting static bodies integrate, and swapping to explicit Euler each make the
  matching tests in `tests/integrator.test.js` fail.

- **Stale server:** the `app.py` process that was already on port 5050 (started 18:12, before the deletion) still
  serves the cached *old* `lab.html`, which has no readout table, so the block lab there logs "Cannot read properties of
  null (reading 'replaceChildren')". It also still has the old routes (block lab at `/lab`, projectile demo at
  `/`, no `/mini`). Restart that server. Verified on a fresh server (`flask --app app run --port 5051`).
- Browser checks done (Blockly 12.3.1, Chrome-based pane): example loads with no console errors; Step matches the
  fixture's tick 1; Run gives 120 ticks per 1.007 s of wall time and shows the ball bouncing off the box; Reset;
  error marking, disabled buttons, click-to-select; fix clears the error; body rename (`ball2`); single start block;
  Open (bare program and a bad file); Save/Export file contents (download click intercepted); autosave restore;
  camera follow; 375 px width with no horizontal scroll. Not clicked by hand: the real download/upload dialogs.
- Blockly 12 fires workspace events on animation frames. In a hidden or background tab nothing recompiles until the
  tab is visible again. That is expected, but it makes headless browser tests of editing flaky.
- Console shows Blockly's own deprecation warnings (`getAllVariables`, from inside Blockly 12.3.1). Not from our code.
- Engine change found while writing the tests: a ball landing on a box that rests on the floor lost its bounce with a
  naive solve-one-contact-at-a-time solver. The engine now uses a sequential-impulse solver with restitution targets
  fixed before solving. Test: `fixture: ball bounces off the top of the floor-supported box`.
- `.venv/bin/pip list` was reported to hang in this venv in an earlier session. I didn't re-run it. Use
  `.venv/bin/python -c "import importlib.metadata as m; print(m.version('flask'))"`.
- The Browser-pane preview only attaches to an already-running server (`.claude/launch.json`, port 5050). Start
  `app.py` in a terminal first.

## Diagnosing defects

0. Run `npm run fixture:check`. If it fails, the engine no longer reproduces the recorded run. Diff
   `fixtures/ball-and-box.snapshots.json` against `npm run fixture:record` output (in a scratch copy) to see
   which event changed first: setup/firstTick means the compiler or integrator, impact or later means contacts.
   The event table is in CONTRACT.md, "Canonical fixture".
1. Run `npm test`. The fixture tests in `tests/engine.test.js` compare against `fixtures/ball-and-box.expected.json`
   with tolerance 1e-9. If `afterTick1` fails, the integrator or force handling changed. If only a contact test fails,
   check `tests/contacts.test.js`. Detection lives in `collision.js` (normals/depths); resolution is
   `collectContacts` / `solveVelocities` / `correctPositions` in `engine.js`.
2. Reproduce in Node, from the repo root:
   ```bash
   node -e "import('./static/js/motionlab/index.js').then(m=>{const p=JSON.parse(require('fs').readFileSync('fixtures/ball-and-box.program.json'));const s=m.createSimulation(p);console.log(JSON.stringify(s.snapshot()));console.log(JSON.stringify(s.step()))})"
   ```
3. Validate a suspicious program: `validateProgram(p).errors`. Each error's `blockId` is the Blockly block id to
   highlight; `null` means a document-level problem (bad JSON shape or version, too many commands, no start block).
4. In the page, `motionlab.state.compiled` is the last compile result and `motionlab.state.current` the snapshot on
   screen. For a block program you can also log `compileWorkspace(Blockly.serialization.workspaces.save(ws))`. `program === null` means
   there is not exactly one start block.
