# MotionLab refinement: triage (Misora, Prompt 1)

Branch `misora/refinement`, started from Dharun's verified handoff commit `059b06f` ("Prompt 11: verify prototype
and hand off"). Run by Claude Code for Misora on 2026-11-29.

## Setup and checks (before changing code)

Followed [HANDOFF.md](HANDOFF.md): `npm test` 167/167, Python route tests 6/6, `npm run fixture:check` up to date,
`npm run demo:compare` reproduces the 2 kg / 0.5 kg numbers. Server: `python3 app.py` (system Flask 3.1.3).

**Browser used for this triage.** Headless Chromium (Playwright) at 1440×900, 768×1024 and 375×812. The test
machine cannot reach `cdn.jsdelivr.net`, so the browser was given a local stand-in for Blockly:
`blockly_compressed.js` + `blocks_compressed.js` + `msg/en.js` from Blockly **13.5.0** (google/blockly `gh-pages`,
the only prebuilt copy reachable), served at the CDN URL. The app pins **12.3.1**. Everything below was observed with
13.5.0; anything Blockly-specific still needs a look on the deployed site, which loads the real 12.3.1.

## Reproduced before changing code

| Flow | Result |
|---|---|
| Example → Run | Ball hits the box's side; at 1.5 s ball vx −0.167, box vx 1.333 m/s (matches the evidence) |
| Pause / Resume / Reset | Pause froze tick 185 for 0.5 s; Resume continued (Run reads "Resume"); Reset → tick 0, label "Run" |
| Five quick Run clicks | One loop only: after 1 s, tick 131 (not 5×) |
| Edit box mass 2 → 0.5, Run | Fresh session; box vx 2.667, ball vx 1.167 (light-box numbers) |
| Edit then Run inside the 120 ms debounce | 8/8 fresh session with the new mass (the 2026-11-27 open item did not reproduce) |
| Save project → New → Open the saved file → Run | Same blocks and the same light-box numbers |
| Open a malformed JSON file | "The file is not valid JSON … Your current blocks were kept"; session untouched |
| Invalid body reference (`nope`) | Warning icon on the block, problem listed, Run and Export disabled |
| Chip dragged loose | Dashed/faded block, amber `DISCONNECTED_BLOCK`, "Not connected" row; Run stays enabled |
| Enter on a tray chip | Appends the block to the end of the stack, focus stays on the chip |
| 375 and 768 px | One column, no horizontal scroll, focus outline 3 px solid on every Tab stop |
| Console | No errors from our code |

**Sketch comparison.** `IMG_4784.jpeg` is not in the repo and was not provided, so the layout was compared with the
sketch's description in the prompt document and with `docs/baseline/desktop-1440x900.jpg`. Regions match: Files and
Download along the top, narrow Code Area left, larger Simulation Output right, full-width Code Blocks tray at the
bottom.

## Issues

Severity: **High** blocks creating a project, running it, or the live demo. **Medium** is confusing or wrong but
has a workaround. **Low** is polish.

| # | Severity | Issue | Steps to reproduce | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| T1 | **High** | Removing the start block from the Stack list deletes the whole program, and Ctrl/Cmd+Z does not bring it back | Example → Stack list, row 1 "When simulation starts" → ✕ → press Ctrl+Z | The blocks under it stay (as a loose stack) and undo works | All 6 blocks are deleted (`getAllBlocks().length` 0); Ctrl+Z still 0 blocks, because focus is on the page, not in Blockly | `lab.js` `removeBlock`: `dispose(true, true)` only heals when there is a block above; the start block has none |
| T2 | Medium | An invalid program blanks the canvas and the readout with no explanation | Example → set Set Initial Velocity's id to `nope` | Scene stays visible (dimmed) with a note to fix the problem | Empty grid, clock `tick – · – s`, empty readout | `p1-invalid-ref.png` (scratch capture) |
| T3 | Medium | Problems use internal names | Same as T2 | "Set Initial Velocity: there is no body "nope"…" | `UNKNOWN_BODY setVelocity (command 4): there is no body "nope"…` | same capture |
| T4 | Medium | A body added from the tray starts exactly on top of an existing one | Example → click (or Enter on) the Create Ball chip → Run | New ball starts clear of other bodies | `ball2` is created at (0, 2) m, inside `ball`; the overlap solver shoves both apart on the first ticks | `p1-late.png`; `DEFAULTS` in `blocks.js` |
| T5 | Low | Stack-list buttons and the "Projectile mini" link are small touch targets | 375 px wide | About 44 px tall on touch screens | ↑ ↓ ✕ are 28×26 px; the link is 19 px tall | narrow-layout measurement |
| T6 | Low | Repo hygiene: `.venv/` (macOS Python 3.9, broken symlink elsewhere) and `.DS_Store` are committed | `git ls-files .venv` | Ignored | 792 files tracked | `git ls-files` |

Not issues (checked): one animation loop under repeated Run clicks; stale state after edit or import; Reset
reproducibility; units on every number field and in the readout; gravity direction (+y up) matches the blocks'
tooltips and the canvas.

**Priority for the fixes (Prompt 3):** T1 first (it can wipe the demo scene with one click), then T4, T2, T3. T5 is
part of the UI pass (Prompt 2). T6 is left for Dharun: removing `.venv/` from git would also delete it from his
machine on the next pull, so it needs his go-ahead.

## Fixes (Misora Prompt 3, 2026-11-29)

| # | Status | Fixed at the source | Regression coverage | Browser check (Blockly 13.5.0 stand-in) |
|---|---|---|---|---|
| T1 | **Fixed** | `static/js/motionlab/stack-edit.js` `removeFromStack`: a top block's children are unplugged first and kept as a loose stack; `undoShortcut` + a page-level keydown in `lab.js` make Ctrl/Cmd+Z work when focus is outside the editor. The status line says how many blocks were kept and that Ctrl/Cmd+Z undoes | `tests/stack-edit.test.js` (start block, middle block, lone/last block, shortcut rules). Mutation-checked: restoring the old `dispose`-only removal fails the start-block test | ✕ on the start row left 5 blocks (5 "Not connected" rows); Ctrl+Z restored all 6 and the program ran (tick 148 after 1.2 s) |
| T2 | **Fixed** | `lab.js` `render`: while the program has problems, the last valid scene is drawn dimmed under the canvas note, instead of an empty grid. Cleared when another workspace or project is loaded, so an old scene never shows under a different project | Behaviour lives in page glue (canvas drawing), so it is covered by the browser check | Invalid reference: ball and box visible, dimmed; fixing it restored the scene, badge "Ready", note hidden |
| T3 | **Fixed in Prompt 2** | `static/js/motionlab/messages.js` `describeProblem` | `tests/messages.test.js` | "Set Initial Velocity: There is no body "nope"…" |
| T4 | **Fixed** | `stack-edit.js` `freeX` + `lab.js` `placeClearOfOtherBodies`: a body added from the tray moves right in 1 m steps until it clears every other body by 0.1 m | `tests/stack-edit.test.js` (ball vs Example ball → x = 1 m; box vs Example box → x = 4 m; free spots unchanged) | Create Ball chip on the Example → `ball2` at (1, 2) m |
| T5 | **Fixed in Prompt 2** | `lab.css` touch-target rules | Measured at 375 px: 40 px buttons, 43 px link | |
| T6 | **Open, for Dharun** | Removing `.venv/` from git would delete it from his machine on the next pull | | |

**Shared behaviour (for Dharun).** No change to the contract, the program format, the engine, the project file
format or any fixture. The changes are in the page only: removing a top block keeps the blocks under it, Ctrl/Cmd+Z
works from anywhere on the page outside text fields, new bodies from the tray start clear of others, problems lead
with the block name, and an invalid program shows the last scene dimmed. Two new modules: `messages.js` and
`stack-edit.js` (both DOM-free, exported nowhere else).

**Unresolved.** T6 above. The 2026-11-27 report "edit then Run resumed the old session" did not reproduce in 8
attempts (see the table at the top); if it shows up again, note the tick before and after the edit and whether the
edit was a typed value or a drag.
