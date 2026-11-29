# MotionLab deck: claims and sources (Slide Prompt 1)

Prepared 2026-11-29 for Team Momentum's final presentation. Every implementation claim in [DECK.md](DECK.md) must
appear here with a source. **Verified revision:** `c64aa75` ("Misora Prompt 4: final verification and evidence",
branch `misora/refinement`, pull request to `main`). Test log: [../VERIFICATION.md](../VERIFICATION.md).

## Sources read

| Source | Used for |
|---|---|
| Proposal, "MotionLab - Interactive Physics Simulator" (team doc, outside the repo) | problem framing and intended uses only |
| Mid-program deck, "MotionLab Demo" (PDF, outside the repo) | original framing; it planned Matter.js, which the build replaced |
| Team prompt document (`MotionLab-Claude-Code-Prompts-LaTeX.pdf`, outside the repo) | architecture requirements below |
| Repository at `c64aa75` | every implementation claim |
| `npm test`, `npm run fixture:check`, `scripts/check-gravity.js`, `npm run demo:compare`, route tests | numbers and test claims |
| Browser runs in [../VERIFICATION.md](../VERIFICATION.md) and captures in [../evidence/](../evidence/) | demo and UI claims |
| **Judging criteria** | **Not available.** No criteria were found in the repo or the bootcamp announcements we have. The deck does not claim to meet any criterion |

## Story

1. **Problem (proposal):** understanding how objects move matters in physics, engineering, animation and games, but
   motion is hard to picture from equations and static diagrams alone.
2. **What we built:** drag blocks to build an experiment (bodies, gravity, velocity, force), press Run, and watch it
   move, with live numbers.
3. **How:** the blocks compile to a small versioned program; our own JavaScript engine steps it in fixed 1/120 s
   ticks; the canvas draws each snapshot. Everything runs in the browser.
4. **Proof:** tests, a closed-form gravity check, and a collision that conserves momentum, shown live.

## Claim-to-source table

| # | Claim on a slide | Implementation path | Evidence | Status |
|---|---|---|---|---|
| C1 | You build the scene by dragging blocks from a tray and snapping them under "When simulation starts" | `templates/lab.html`, `static/js/lab.js` (`wireTray`, `addBlockFromTray`), `static/js/motionlab/blocks.js` (`TRAY`, `BLOCK_DEFINITIONS`) | VERIFICATION.md steps 2–3 | Demonstrated |
| C2 | Six block types: When simulation starts, Create Ball, Create Box, Set Gravity, Set Initial Velocity, Apply Force | `static/js/motionlab/compile.js` `BLOCK_LABELS`, `BLOCK_TYPES` | `tests/compile.test.js` | Demonstrated |
| C3 | Blocks compile to a versioned JSON program (v1) that is validated before anything runs | `compile.js` `compileWorkspace`; `contract.js` `PROGRAM_VERSION`, `validateProgram` | `tests/contract.test.js`, `tests/compile.test.js` | Demonstrated |
| C4 | Problems point at the block that caused them and stop Run | `lab.js` `markBlocks`, `showErrors`; `messages.js` | VERIFICATION.md step 19; `tests/messages.test.js` | Demonstrated |
| C5 | Physics is our own JavaScript engine, no Matter.js | `static/js/motionlab/engine.js`, `collision.js` | `templates/lab.html` loads only Blockly + `lab.js`; all imports local; `package.json` has no dependencies; `tests/integrator.test.js` fails if the engine mentions Matter (HANDOFF.md, Prompt 11 section) | Demonstrated |
| C6 | Fixed time step of 1/120 s; semi-implicit Euler (v first, then x) | `contract.js` `DT`; `engine.js` `step()` | `tests/integrator.test.js` | Demonstrated |
| C7 | Contacts: impulse solver, 8 velocity passes, 4 position passes, restitution `max(eA, eB)`, no bounce below 0.2 m/s | `engine.js` (`SOLVER_ITERATIONS`, `POSITION_ITERATIONS`, `REST_SPEED`), `collision.js` | `tests/contacts.test.js`; CONTRACT.md "Step algorithm" | Demonstrated |
| C8 | Shapes: circles and axis-aligned boxes; infinite floor at y = 0 | `collision.js`, `contract.js` `FLOOR_Y` | `tests/contacts.test.js` | Demonstrated |
| C9 | Deterministic: Reset replays exactly | `engine.js` `reset()`; `session.js` | `tests/integrator.test.js` (reset reproducibility); VERIFICATION.md step 13 (deep-equal snapshot) | Demonstrated |
| C10 | Gravity check: velocity matches the formula to ~1e-14 m/s; height is 4.1 cm low after 1 s, exactly the integrator's known g·t·Δt/2 | `scripts/check-gravity.js` | `docs/evidence/gravity-check.json`; `tests/gravity-check.test.js` | Demonstrated |
| C11 | Collision demo: 2 kg box → ball −0.167, box 1.333 m/s; 0.5 kg box → ball 1.167, box 2.667 m/s; momentum 2.5 kg·m/s before and after | `scripts/compare-box-mass.js`, `fixtures/ball-and-box.*` | `docs/evidence/box-mass-comparison.json`; `tests/demo.test.js`; VERIFICATION.md steps 11, 15 | Demonstrated |
| C12 | Run / Pause / Resume / Reset / Step with one animation loop | `session.js`, `playback.js` | `tests/session.test.js`; VERIFICATION.md steps 9, 12, 13, 17 | Demonstrated |
| C13 | Save and reopen a project as a `.motionlab.json` file; bad files are refused without losing your blocks | `files.js`, `project-io.js` | `tests/project-files.test.js`, `tests/project-io.test.js`; VERIFICATION.md steps 16, 20 | Demonstrated |
| C14 | Runs in the browser; Flask only serves the pages and read-only example files; no database | `app.py`; ARCHITECTURE.md | `tests/test_routes.py` (writes get 405) | Demonstrated |
| C15 | Works at desktop, tablet and phone widths | `static/css/lab.css` | VERIFICATION.md steps 22–24; `evidence/refined-editor-375.jpg` | Demonstrated (layout only; touch-drag from the tray is not supported, tap adds instead) |
| C16 | 178 automated tests pass | `tests/*.test.js` | VERIFICATION.md | Demonstrated |

## Architecture requirements (from the team prompt document)

| Requirement | Demonstrated? | Evidence |
|---|---|---|
| Balls, boxes, gravity, mass, initial velocity, collisions, start/pause/reset | Yes | C2, C7, C11, C12 |
| Sketch layout: Files and Download on top, narrow Code Area left, larger Output right, Code Blocks tray at the bottom | Yes, against the written description | `evidence/final-editor-lightbox.jpg`. The sketch image itself (`IMG_4784.jpeg`) was never available to compare |
| Build the scene by dragging and connecting blocks | Yes | C1 |
| Team-written JavaScript physics engine instead of Matter.js | Yes | C5 |
| Browser-side execution and JSON project files | Yes | C13, C14 |

## Missing evidence (do not claim these)

| Gap | Why it matters | How to close it |
|---|---|---|
| Browser run of the **final** revision on the real Blockly 12.3.1 | Our browser results used a 13.5.0 stand-in | Run the demo steps once on the deployed site before presenting |
| Live Vercel site serving `c64aa75` | Not reachable from the test machine | Open the site, check the "Running"/"Paused" badge (new in this revision) is there |
| Any performance or frame-rate number | Not measured | Leave out |
| Accuracy beyond the two recorded checks | Only gravity-only motion and the 1D collision were measured | Say "checked against closed form in two cases", nothing broader |
| Classroom or user testing | None done | Present education as the intended use (from the proposal), not a result |
| Judging criteria | Not available | Ask the organisers; adapt the closing slide |
