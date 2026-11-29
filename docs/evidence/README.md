# Demo evidence: box mass changes the collision

Recorded 2026-11-27 on the working tree based on commit `d74aaf9`, plus this change; compare against the commit that
adds this folder. Fixed step 1/120 s, SI units.

## The two runs (one input changed)

| | Run 1: canonical Example | Run 2: second run |
|---|---|---|
| Project | `fixtures/ball-and-box.workspace.json` (Example button) | `fixtures/ball-and-box.light-box.motionlab.json` (Open…), or edit the box's mass on screen |
| Gravity | (0, −9.81) m/s² | same |
| Ball | 1 kg, r 0.25 m, restitution 0.6, starts at (0, 2) m, initial velocity (1.5, 0) m/s, plus 120 N for the first tick → 2.5 m/s | same |
| Box | **2 kg**, 1 × 1 m, restitution 0.2, at (2, 0.5) m on the floor, dynamic | **0.5 kg**, otherwise the same |

## Measured (engine, through the app's compile path)

`node scripts/compare-box-mass.js`; the raw numbers are in [box-mass-comparison.json](box-mass-comparison.json).
Velocities are horizontal, in m/s, measured 0.05 s after impact. Impact is at tick 61 (0.508 s) in both runs, on the
box's left face.

| run | box mass | ball vx before | ball vx after | box vx after | 1D formula, e = 0.6 (ball / box) | momentum before → after |
|---|---|---|---|---|---|---|
| 1 | 2 kg | 2.500 | **−0.167** (bounces back) | **1.333** | −0.167 / 1.333 | 2.500 → 2.500 kg·m/s |
| 2 | 0.5 kg | 2.500 | **+1.167** (keeps going) | **2.667** | 1.167 / 2.667 | 2.500 → 2.500 kg·m/s |

**What changed:** with the lighter box, the ball no longer bounces back but follows the box. The box leaves twice as
fast, and after 5 s it is about 6 m further right. Absolute errors against the formula are below 1e-9 m/s
(`tests/demo.test.js`).

## On screen (browser, block lab at 1440 × 900)

Both screenshots are paused at tick 64 (0.533 s), just after the hit. The readout under the canvas shows the
measured velocities.

| File | What it shows |
|---|---|
| [run1-box-2kg-tick64.jpg](run1-box-2kg-tick64.jpg) | ball against the box's left face; box vx 1.333, ball vx −0.167 |
| [run2-box-0.5kg-tick64.jpg](run2-box-0.5kg-tick64.jpg) | Create Box mass 0.5 kg (typed into the field); box vx 2.667, ball vx 1.167; longer arrow on the box |

Also checked in the browser: Save project, then Open, of both the edited project and the Example gives the same
programs and the same post-collision velocities. The checked-in light-box file opens and matches.

## Demo steps (about 60 s)

1. Press **Example**. The Code Area shows the stack: When simulation starts, Set Gravity, Create Box (2 kg), Create
   Ball (1 kg), Set Initial Velocity (1.5, 0), Apply Force (120, 0).
2. Press **Run**. The ball arcs right and hits the side of the box; it bounces back slightly and the box slides
   away (readout: ball vx −0.167, box vx 1.333).
3. Press **Reset**. Click the box's **mass** field, type `0.5`, press Enter.
4. Press **Run** again. This time the ball keeps moving right behind a faster box (ball vx 1.167, box vx 2.667).
5. Fallback: **Open…** `fixtures/ball-and-box.light-box.motionlab.json` for step 3.

## Quantitative check: gravity-only motion vs closed form (Prompt 11, 2026-11-29)

Reproduce: `npm run evidence:gravity` (writes [gravity-check.json](gravity-check.json)); `node scripts/check-gravity.js`
prints the same table without writing. Guarded by `tests/gravity-check.test.js`. The revision is stored in the JSON.

- Units SI. Fixed step DT = 1/120 s. Integrator: semi-implicit Euler (`v += a·DT`, then `x += v·DT`).
- Inputs: gravity (0, −9.81) m/s²; one ball, r 0.25 m, 1 kg, starting at (0, 10) m with velocity (2, 3) m/s.
  No floor contact before t = 1 s (the ball is still 7.8 m above the floor).
- Expected: x = x₀ + vx·t, y = y₀ + vy₀·t − ½·g·t², vy = vy₀ − g·t.
- Tolerances: velocity |error| ≤ 1e-9 m/s. Position |error| ≤ |g|·t·DT/2 + 1e-9 m. Semi-implicit Euler is exact for
  velocity under constant acceleration, and its position trails the closed form by exactly g·t·DT/2, so the
  tolerance states that known offset instead of hiding it. The second test checks the y error equals it to 1e-9 m.

| t (s) | quantity | expected | measured | abs error | tolerance | pass |
|---|---|---|---|---|---|---|
| 0.25 | y (m) | 10.443437500 | 10.433218750 | 1.022e-2 | 1.022e-2 | yes |
| 0.25 | vy (m/s) | 0.547500000 | 0.547500000 | 4.4e-16 | 1e-9 | yes |
| 0.50 | y (m) | 10.273750000 | 10.253312500 | 2.044e-2 | 2.044e-2 | yes |
| 0.50 | vy (m/s) | −1.905000000 | −1.905000000 | 6.7e-16 | 1e-9 | yes |
| 1.00 | y (m) | 8.095000000 | 8.054125000 | 4.088e-2 | 4.088e-2 | yes |
| 1.00 | vy (m/s) | −6.810000000 | −6.810000000 | 1.4e-14 | 1e-9 | yes |
| 1.00 | x (m) | 2.000000000 | 2.000000000 | 2.2e-15 | 1e-9 | yes |

**Result: all tolerances passed.** Read it honestly: velocities match the formula, and the height is low by 4.1 cm
after 1 s, which is the integrator's known first-order error at this step size, not a bug.

## Refined editor (Misora Prompt 2, 2026-11-29)

Captured from a real run (Example → Run → Pause at tick 77, 0.642 s, just after the impact) in headless Chromium.
Blockly here is a local **13.5.0** stand-in, because the capture machine cannot reach the CDN; the app itself pins
12.3.1 (see [TRIAGE.md](../TRIAGE.md)).

| File | What it shows |
|---|---|
| [refined-editor-1440-tick77.jpg](refined-editor-1440-tick77.jpg) | 1440×900: Paused badge by the clock, readout headers with units in brackets |
| [refined-editor-375.jpg](refined-editor-375.jpg) | 375 px, full page: one column, stack-list buttons 40 px and the mini link 43 px tall, no sideways scroll |
