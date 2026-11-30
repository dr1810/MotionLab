# MotionLab: final verification

Run on 2026-11-29 on branch `ui-fixes-and-final-deck`. **Final commit:** `ea78739` ("Final browser verification and
demo evidence", parent `00f657c`). The deck uses this revision.

## Environment

| | |
|---|---|
| Browser | Headless Chromium (Playwright, preinstalled), fresh browser profile for every run, so `localStorage` starts empty |
| Blockly | Local stand-in **13.5.0** (`blockly_compressed.js` + `blocks_compressed.js` + `msg/en.js` from google/blockly `gh-pages`), served at the CDN URL. The app pins **12.3.1**; the test machine cannot reach `cdn.jsdelivr.net`. The demo was rerun on the live site with 12.3.1, see "Live site check" below |
| Server | `python3 app.py` (Flask 3.1.3, Python 3.13), http://127.0.0.1:5050 |
| Node | 22.23.4 |

## Automated checks on the final revision

| Check | Result |
|---|---|
| `node --check` on `static/js/simulation.js`, every `static/js/motionlab/*.js` and `static/js/lab.js` | OK |
| `npm run fixture:check` | recorded snapshots up to date |
| `npm test` | **178/178 pass** (167 at handoff + 5 `messages` + 6 `stack-edit`) |
| `python3 -m unittest discover -s tests -p "test_*.py"` | **6/6 pass** |
| `node scripts/check-gravity.js` | all tolerances pass ([evidence/gravity-check.json](evidence/gravity-check.json)) |
| `npm run demo:compare` | 2 kg box: ball −0.167, box 1.333 m/s; 0.5 kg box: ball 1.167, box 2.667 m/s; momentum 2.500 → 2.500 kg·m/s |
| Engine, contract, compiler, fixtures changed since the handoff `059b06f`? | No (`git diff --stat` empty). Refinements touched only the page |

## Browser pass from a fresh load (25/25 + 1 recheck)

| # | Step | Result |
|---|---|---|
| 1 | Fresh load | Example loaded: "Loaded the ball-and-box example. Press Run." |
| 2 | Drag the Set Gravity chip into the Code Area | 1 loose block, flagged |
| 3 | Mouse-drag that block to snap it under the stack | stack ends with Set Gravity; no loose blocks |
| 4 | Select it, Alt+↑ twice | moved up two places |
| 5 | Stack list: Enter on ↓ twice | moved back to the end |
| 6 | ✕ on that row | stack back to the Example's 6 blocks |
| 7 | Click the box's mass field, type 1.8, Enter | compiled mass 1.8 kg (recheck; the first run typed the existing value 2) |
| 8 | Run 0.3 s | gravity points down: ball y 2 → 1.571 m, vy −2.861 m/s; canvas draws +y upward |
| 9 | Pause | tick frozen at 161 for 0.5 s |
| 10 | Identities | Code Area, simulation and readout all list `box, ball` |
| 11 | Collision | box vx 1.333, ball vx −0.167 m/s (matches the evidence) |
| 12 | Resume | tick 161 → 200 |
| 13 | Reset | snapshot identical to the initial one (deep equal) |
| 14 | Units | readout headers `x (m) y (m) vx (m/s) vy (m/s)` |
| 15 | Box mass 0.5 kg, Run | box 2.667, ball 1.167 m/s |
| 16 | Save project, open it in a fresh page, Run | box vx 2.667 m/s again |
| 17 | Six quick Run clicks | tick 128 after about 1 s: one loop |
| 18 | Drop Apply Force loose | flagged "not connected", Run stays enabled |
| 19 | Set Initial Velocity id `nope` | Run disabled; "Set Initial Velocity: There is no body "nope"…" |
| 20 | Open a malformed JSON file | refused, "not valid JSON", workspace byte-identical |
| 21 | Console | no errors from our code |
| 22–24 | 1440, 768, 375 px | no horizontal scroll |

Also checked while fixing: ✕ on the start row keeps the 5 blocks under it and Ctrl+Z restores the program; a new
ball from the tray starts at (1, 2) m, clear of the Example ball; an invalid program keeps the scene visible, dimmed.

## Evidence

| File | What |
|---|---|
| [evidence/final-editor-lightbox.jpg](evidence/final-editor-lightbox.jpg) | 1440×900, paused after the 0.5 kg rerun: box 2.667, ball 1.167 m/s |
| [evidence/demo-ball-and-box.mp4](evidence/demo-ball-and-box.mp4) | 16 s recording of the demo steps below (1280×800, H.264) |
| [evidence/refined-editor-1440-tick77.jpg](evidence/refined-editor-1440-tick77.jpg), [evidence/refined-editor-375.jpg](evidence/refined-editor-375.jpg) | refined editor, desktop and phone |
| [evidence/run1-box-2kg-tick64.jpg](evidence/run1-box-2kg-tick64.jpg), [evidence/run2-box-0.5kg-tick64.jpg](evidence/run2-box-0.5kg-tick64.jpg) | Dharun's 2026-11-27 captures with real Blockly 12.3.1 |
| [evidence/gravity-check.json](evidence/gravity-check.json), [evidence/box-mass-comparison.json](evidence/box-mass-comparison.json) | quantitative results |

## Judge demo, exact steps (verified from a fresh load)

1. Open the site. The ball-and-box Example is already loaded (or press **Example**).
2. Point at the Code Area: When simulation starts → Set Gravity (0, −9.81) → Create Box 2 kg → Create Ball 1 kg →
   Set Initial Velocity (1.5, 0) → Apply Force (120, 0).
3. **Run**. The ball arcs right and hits the side of the box. **Pause** after the hit. Readout: ball vx −0.167
   (bounced back), box vx 1.333 m/s.
4. **Reset**. Click the box's **mass** field, type `0.5`, Enter.
5. **Run**. The ball now follows the box. **Pause**: ball vx 1.167, box vx 2.667 m/s.
6. Explain: same push, lighter box, so the box takes more speed and the ball keeps going; momentum is 2.5 kg·m/s
   both times.
7. Fallback if the live site misbehaves: play `docs/evidence/demo-ball-and-box.mp4`, or **Open…**
   `fixtures/ball-and-box.light-box.motionlab.json` for step 4.

## Live site check (2026-11-30, after merging PR #2)

On https://motion-lab-bootcamp-final.vercel.app in Chrome, with the **real Blockly 12.3.1** from the CDN, `main` at
`83edaa7`: the page shows the new state badge and `x (m)` headers; Example → Run → Pause gave box 1.333, ball −0.167
m/s; Reset → click the box mass field, type 0.5, Enter → Run → Pause gave box 2.667, ball 1.167 m/s; ✕ on the start
row kept the 5 blocks under it and Cmd+Z restored all 6. Example was reloaded afterwards.

## Remaining issues

- **Real Blockly 12.3.1.** The demo and the start-block fix were rechecked on the live site (section above); the
  full 25-step pass used the 13.5.0 stand-in.
- T6 (committed `.venv/`, `.DS_Store`) is left for Dharun ([TRIAGE.md](TRIAGE.md)).
- Known engine limits, unchanged: no rotation, no friction, no continuous collision detection (fast thin bodies can
  pass through each other), contacts slower than 0.2 m/s don't bounce ([CONTRACT.md](CONTRACT.md)).
