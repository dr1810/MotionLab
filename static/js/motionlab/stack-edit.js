// Editing rules for the Code Area that lab.js applies to Blockly blocks. Kept here, DOM-free and Blockly-free, so the
// rules have regression tests (tests/stack-edit.test.js). lab.js passes real Blockly blocks; the tests pass fakes that
// follow Blockly's semantics (dispose() takes every block attached below with it).

/**
 * Remove one block from the Code Area without taking anything else with it.
 *
 * Blockly's `dispose(true)` heals the stack only when there is a block above to reconnect to. A top block (the
 * "When simulation starts" block, or the first block of a loose stack) has none, so dispose would delete the whole
 * stack under it (triage T1: one click on the start block's ✕ wiped the program). Here, the blocks under a top block
 * are unplugged first and stay where they are, as a loose stack that can be re-attached.
 *
 * @param {object} block  Blockly block: getPreviousBlock(), getNextBlock(), dispose(heal, animate)
 * @returns {{kept: number}} how many blocks were left behind as a loose stack (0 if none or healed into the stack)
 */
export function removeFromStack(block) {
  const above = block.getPreviousBlock?.() ?? null;
  const below = block.getNextBlock?.() ?? null;
  let kept = 0;
  if (!above && below) {
    below.unplug(false); // detach the rest of the stack; it keeps its place on the canvas
    for (let b = below; b; b = b.getNextBlock()) kept += 1;
  }
  block.dispose(true, true); // with a block above, the blocks below move up into the gap
  return { kept };
}

/**
 * Whether a keydown should undo/redo in the Code Area from anywhere on the page. Blockly only handles Ctrl/Cmd+Z while
 * the editor itself has focus; after clicking a stack-list button or a tray chip, focus is on the page, so the
 * shortcut did nothing (triage T1). Text fields keep their own undo.
 *
 * @param {{key: string, ctrlKey?: boolean, metaKey?: boolean, shiftKey?: boolean, altKey?: boolean}} e
 * @param {{inTextField: boolean, inEditor: boolean}} where
 * @returns {null | 'undo' | 'redo'}
 */
export function undoShortcut(e, { inTextField, inEditor }) {
  if (inTextField || inEditor) return null; // the field or Blockly handles it
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const key = String(e.key).toLowerCase();
  if (key === 'z') return e.shiftKey ? 'redo' : 'undo';
  if (key === 'y' && e.ctrlKey && !e.metaKey) return 'redo';
  return null;
}

/**
 * Where to put a new body so it does not start inside another one (triage T4: the tray's default "ball" at (0, 2) m
 * landed exactly on the Example's ball, and the overlap solver shoved both apart on the first ticks).
 * Moves right in `step` metres from the default until the new body's bounding box clears every existing one by `gap`.
 *
 * @param {{x: number, y: number, halfWidth: number, halfHeight: number}} body  the new body at its default spot
 * @param {Array<{x: number, y: number, halfWidth: number, halfHeight: number}>} others
 * @returns {number} x for the new body
 */
export function freeX(body, others, { step = 1, gap = 0.1, maxTries = 200 } = {}) {
  const overlaps = (x) => others.some((o) =>
    Math.abs(x - o.x) < body.halfWidth + o.halfWidth + gap && Math.abs(body.y - o.y) < body.halfHeight + o.halfHeight + gap);
  let x = body.x;
  for (let i = 0; i < maxTries && overlaps(x); i++) x = Math.round((x + step) * 1000) / 1000;
  return x;
}

/** Half extents of a body block's fields (Blockly field names), for freeX. */
export function bodyExtents(type, fields) {
  if (type === 'motionlab_create_circle') {
    const r = Number(fields.RADIUS) || 0;
    return { x: Number(fields.X) || 0, y: Number(fields.Y) || 0, halfWidth: r, halfHeight: r };
  }
  return { x: Number(fields.X) || 0, y: Number(fields.Y) || 0, halfWidth: (Number(fields.WIDTH) || 0) / 2, halfHeight: (Number(fields.HEIGHT) || 0) / 2 };
}
