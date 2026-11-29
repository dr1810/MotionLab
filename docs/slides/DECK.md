# MotionLab: final deck (Team Momentum)

Slide-ready outline: one `##` per slide, the slide copy under it, then **Speaker notes** with an owner cue. The team
has no deck file in the repo, so this is the deliverable; paste each slide into Google Slides (or the team's tool).
Every implementation claim is listed in [CLAIMS.md](CLAIMS.md). Verified revision: `c64aa75`.

**Owner cues are a suggestion** (Misora: problem, workflow, UI, validation, demo driving; Dharun: architecture and
engine). Swap names freely. Target: about 5 minutes plus the live demo.

---

## 1. MotionLab

**Build a physics experiment from blocks, then watch it move.**

Team Momentum · LeetCode Bootcamp final presentation

*Visual:* `docs/evidence/final-editor-lightbox.jpg`

> **Speaker notes (Misora, 15 s).** "We're Team Momentum, and this is MotionLab: you snap blocks together to set
> up a physics experiment, press Run, and watch it happen."

---

## 2. The problem

- Understanding how objects move matters in physics, engineering, animation and games.
- Equations describe motion in symbols. Static diagrams freeze one moment.
- Neither lets you **change one thing and see what happens**.

> **Speaker notes (Misora, 30 s).** This is the proposal's framing. Don't claim classroom results: we haven't tested
> with students. Say "we built this for learners", not "learners improved".

---

## 3. How you use it

1. **Drag** blocks from the Code Blocks tray into the Code Area.
2. **Snap** them under *When simulation starts*: Create Ball, Create Box, Set Gravity, Set Initial Velocity,
   Apply Force. Every number has a unit (m, kg, m/s, N).
3. **Run**, **Pause**, **Reset**, or **Step** one tick, and read positions and velocities live.
4. **Save** the experiment as a file, **Open** it later.

Mistakes are caught before running: the block gets a warning and the problem says which block and why.

*Visual:* `docs/evidence/refined-editor-1440-tick77.jpg` (or the live site)

> **Speaker notes (Misora, 30 s).** Point at the four regions: Files and Download on top, Code Area left, Simulation
> Output right, tray at the bottom. Source: `templates/lab.html`, `static/js/lab.js`, `static/js/motionlab/blocks.js`.

---

## 4. Live demo

*(Switch to the browser. Script: "Live demo script" below. Fallback: `docs/evidence/demo-ball-and-box.mp4`.)*

---

## 5. Architecture: from blocks to pixels

![Data flow](data-flow.png)

- **Build:** the Blockly workspace is saved as JSON; `compileWorkspace()` (compile.js) turns the connected stack into
  **program v1**, checked by `validateProgram()` (contract.js).
- **Run:** `createSimulation()` (engine.js + collision.js) steps it; `drawScene()` (renderer.js + view.js) draws
  each snapshot. session.js + playback.js own Run / Pause / Reset / Step.
- **Files:** project files are JSON, saved and opened in the browser (files.js, project-io.js).
- **Server:** Flask (`app.py`) only serves the pages and read-only example files. No database, no project API.

> **Speaker notes (Dharun, 45 s).** Everything runs in the browser. Why a program format in the middle: the engine
> never sees Blockly, so it can be tested on its own in Node (178 tests), and every error carries the id of the
> block that caused it. Proposal-only: the proposal mentioned an optional Flask backend and database; we decided
> not to build them (ARCHITECTURE.md).

---

## 6. One tick of our engine (1/120 s)

1. **Integrate** each moving body: `a = g + F/m`, `v += a·Δt`, then `x += v·Δt` (semi-implicit Euler).
   Apply Force acts on the first tick only.
2. **Find contacts**: body pairs, then the floor at y = 0.
3. **Resolve velocities**: 8 impulse passes. Bounce uses restitution `max(eA, eB)`; contacts slower than 0.2 m/s
   don't bounce, so resting bodies stay still.
4. **Fix overlaps**: 4 position passes, then clamp to the floor.

Same input → same output, every time. Reset replays exactly.

> **Speaker notes (Dharun, 45 s).** Source: `engine.js` `step()`, `collision.js`; constants `DT`,
> `SOLVER_ITERATIONS`, `POSITION_ITERATIONS`, `REST_SPEED`. Fixed steps are what make Reset reproducible and the
> tests exact.

---

## 7. Our own engine, not Matter.js

- The mid-program plan used Matter.js. The final app uses **none**.
- The block lab page loads two scripts: Blockly (the block editor) and our `lab.js`. Every import after that is our
  own module.
- `package.json` has no dependencies. A test fails if the engine ever mentions Matter.
- **Supported:** circles and axis-aligned boxes, gravity, mass, restitution, initial velocity, one-tick forces,
  static bodies, up to 32 bodies.
- **Not supported:** rotation, friction, continuous collision (very fast, thin bodies can pass through each other).

> **Speaker notes (Dharun, 30 s).** Evidence: `templates/lab.html` script tags, HANDOFF.md "No third-party physics
> engine". The limits are documented in CONTRACT.md ("Supported range and tunneling"). Be upfront: a box sliding on
> the floor never slows down, because there is no friction.

---

## 8. Does the physics match the formulas?

**Check 1: gravity only, before the ball reaches the floor**

Ball dropped from (0, 10) m with velocity (2, 3) m/s, g = −9.81 m/s², Δt = 1/120 s.

| t | quantity | formula | engine | error | allowed |
|---|---|---|---|---|---|
| 1.00 s | vy | −6.810 m/s | −6.810 m/s | 1.4 × 10⁻¹⁴ m/s | 10⁻⁹ m/s |
| 1.00 s | y | 8.0950 m | 8.0541 m | 0.0409 m | g·t·Δt/2 + 10⁻⁹ = 0.0409 m |

Velocity is exact. Height is 4.1 cm low after 1 s: the step method's known error, exactly as predicted. **Pass.**

**Check 2: collision** · 2 kg box: ball −0.167, box 1.333 m/s · 0.5 kg box: ball 1.167, box 2.667 m/s ·
momentum 2.500 kg·m/s before and after, both runs.

178 automated tests pass.

> **Speaker notes (Misora, 40 s).** Numbers: `docs/evidence/gravity-check.json` (`npm run evidence:gravity`) and
> `docs/evidence/box-mass-comparison.json` (`npm run demo:compare`). Say the 4 cm plainly: smaller steps would
> shrink it. Don't say "accurate" in general; we checked two cases.

---

## 9. What we'd do next

- Friction and rotation, so things roll and slow down.
- Show the numbers behind the motion: momentum and energy next to each body.
- Share an experiment with a link instead of a file.

*These are future work, not built.*

> **Speaker notes (Dharun or Misora, 20 s).** Keep this short.

---

## 10. Thank you

**MotionLab** · github.com/dr1810/MotionLab · motion-lab-bootcamp-final.vercel.app

Questions?

> **Speaker notes (both).** Check both links on the day.

---

## Live demo script (60–90 s)

Verified from a fresh load on `c64aa75` (VERIFICATION.md). **Misora drives, Dharun narrates** (suggested).

| Time | Do | Say |
|---|---|---|
| 0:00 | Open the site (Example is already loaded; otherwise press **Example**) | "Here's an experiment built only from blocks." |
| 0:08 | Point down the Code Area stack | "Gravity, a 2 kg box, a 1 kg ball, a starting velocity, and one push." |
| 0:20 | **Run** | "Our engine is stepping 120 times a second." |
| 0:25 | **Pause** after the hit; point at the readout | "The ball bounced back at 0.17 m/s; the box slides at 1.33." |
| 0:35 | **Reset** | "Reset puts everything back exactly." |
| 0:40 | Click the box's **mass** field, type `0.5`, Enter | "Now one change: a lighter box." |
| 0:50 | **Run**, then **Pause** | "Same push. Now the ball keeps going, 1.17 m/s, and the box flies off at 2.67." |
| 1:05 | Point at both rows | "Lighter box, more speed for the box, and momentum is 2.5 both times, like the formula says." |
| 1:15 | Back to the slides | |

**If something goes wrong:** play `docs/evidence/demo-ball-and-box.mp4` (16 s), or **Open…**
`fixtures/ball-and-box.light-box.motionlab.json` for the second run.

**Rehearsal record.** The exact clicks were run from a fresh load, twice: in the scripted verification (25/25) and in
the recording. The readout matched the script both times (2 kg: −0.167 / 1.333; 0.5 kg: 1.167 / 2.667). Still to do:
one rehearsal on the **live site** with real Blockly 12.3.1, out loud, with a timer.

---

## Fact-check checklist (Slide Prompt 4)

Checked against `c64aa75` on 2026-11-29. ✅ = checked, ⬜ = do on the day.

| Item | Check | Result |
|---|---|---|
| Block names on slides 3, 5 | `compile.js` `BLOCK_LABELS` | ✅ match |
| Regions on slide 3 | `templates/lab.html` | ✅ match |
| Data flow (slide 5) | each arrow is a real call: `serialization.workspaces.save`, `compileWorkspace`, `createSimulation`, `step`, `drawScene` | ✅ |
| No backend beyond static serving (slide 5) | `app.py` routes; `tests/test_routes.py` | ✅ |
| Tick order and constants (slide 6) | `engine.js` `step()`, `SOLVER_ITERATIONS` 8, `POSITION_ITERATIONS` 4, `REST_SPEED` 0.2 | ✅ |
| No Matter.js (slide 7) | script tags, imports, `package.json`, grep | ✅ |
| 32-body limit, shapes, limits (slide 7) | `contract.js` `LIMITS.maxBodies`; CONTRACT.md | ✅ |
| Gravity numbers (slide 8) | `docs/evidence/gravity-check.json` | ✅ |
| Collision numbers (slides 8, demo) | `npm run demo:compare` output | ✅ |
| 178 tests | `npm test` on `c64aa75` | ✅ |
| Demo actions (script) | VERIFICATION.md browser pass | ✅ (13.5.0 stand-in) · ⬜ live site with 12.3.1 |
| Fallback video plays | `docs/evidence/demo-ball-and-box.mp4`, 15.6 s, H.264 | ✅ |
| Links on slide 10 | open both | ⬜ |
| Speculative claims removed | no performance, accuracy-in-general, or user-result claims; next steps marked future | ✅ |
