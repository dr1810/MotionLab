// Regression tests for the Code Area editing rules fixed in Misora's Prompt 3 (docs/TRIAGE.md T1, T4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { removeFromStack, undoShortcut, freeX, bodyExtents } from '../static/js/motionlab/stack-edit.js';

/** A tiny workspace whose blocks behave like Blockly's for unplug/dispose: dispose takes the blocks below with it. */
function makeWorkspace(types) {
  const alive = new Set();
  const blocks = types.map((type) => ({ type, prev: null, next: null }));
  blocks.forEach((b, i) => {
    b.prev = blocks[i - 1] ?? null;
    b.next = blocks[i + 1] ?? null;
    alive.add(b);
    b.getPreviousBlock = () => b.prev;
    b.getNextBlock = () => b.next;
    b.unplug = (heal) => {
      if (b.prev) b.prev.next = heal ? b.next : null;
      if (heal && b.next) b.next.prev = b.prev;
      if (!heal) b.prev = null;
      else {
        b.prev = null;
        b.next = null;
      }
    };
    b.dispose = (heal) => {
      if (heal && b.prev) b.unplug(true);
      // Blockly: everything still attached below is disposed with the block
      for (let x = b; x; x = x.next) alive.delete(x);
      if (b.prev) b.prev.next = null;
    };
  });
  return { blocks, alive };
}

test('T1: removing the start block keeps every block under it, as a loose stack in order', () => {
  const { blocks, alive } = makeWorkspace(['start', 'gravity', 'box', 'ball', 'velocity', 'force']);
  const { kept } = removeFromStack(blocks[0]);
  assert.equal(kept, 5);
  assert.equal(alive.has(blocks[0]), false);
  assert.deepEqual([...alive].map((b) => b.type), ['gravity', 'box', 'ball', 'velocity', 'force']);
  assert.equal(blocks[1].getPreviousBlock(), null, 'the old second block is now the top of a loose stack');
  const order = [];
  for (let b = blocks[1]; b; b = b.getNextBlock()) order.push(b.type);
  assert.deepEqual(order, ['gravity', 'box', 'ball', 'velocity', 'force']);
});

test('T1: removing a block in the middle heals the stack (unchanged behaviour)', () => {
  const { blocks, alive } = makeWorkspace(['start', 'gravity', 'box', 'ball']);
  const { kept } = removeFromStack(blocks[2]);
  assert.equal(kept, 0);
  assert.deepEqual([...alive].map((b) => b.type), ['start', 'gravity', 'ball']);
  assert.equal(blocks[1].getNextBlock(), blocks[3]);
});

test('T1: removing a lone top block or the last block removes only that block', () => {
  const lone = makeWorkspace(['start']);
  assert.equal(removeFromStack(lone.blocks[0]).kept, 0);
  assert.equal(lone.alive.size, 0);
  const tail = makeWorkspace(['start', 'gravity']);
  removeFromStack(tail.blocks[1]);
  assert.deepEqual([...tail.alive].map((b) => b.type), ['start']);
});

test('T1: Ctrl/Cmd+Z undoes from anywhere on the page, but not inside text fields or the editor', () => {
  const page = { inTextField: false, inEditor: false };
  assert.equal(undoShortcut({ key: 'z', ctrlKey: true }, page), 'undo');
  assert.equal(undoShortcut({ key: 'Z', metaKey: true }, page), 'undo');
  assert.equal(undoShortcut({ key: 'z', metaKey: true, shiftKey: true }, page), 'redo');
  assert.equal(undoShortcut({ key: 'y', ctrlKey: true }, page), 'redo');
  assert.equal(undoShortcut({ key: 'z' }, page), null);
  assert.equal(undoShortcut({ key: 'z', ctrlKey: true, altKey: true }, page), null);
  assert.equal(undoShortcut({ key: 'z', ctrlKey: true }, { inTextField: true, inEditor: false }), null);
  assert.equal(undoShortcut({ key: 'z', ctrlKey: true }, { inTextField: false, inEditor: true }), null);
});

test('T4: a new ball from the tray does not start inside the Example ball', () => {
  const example = [
    bodyExtents('motionlab_create_box', { X: 2, Y: 0.5, WIDTH: 1, HEIGHT: 1 }),
    bodyExtents('motionlab_create_circle', { X: 0, Y: 2, RADIUS: 0.25 }),
  ];
  const fresh = bodyExtents('motionlab_create_circle', { X: 0, Y: 2, RADIUS: 0.25 });
  const x = freeX(fresh, example);
  assert.equal(x, 1);
  // and the result clears every body
  for (const o of example) {
    const clear = Math.abs(x - o.x) >= fresh.halfWidth + o.halfWidth || Math.abs(fresh.y - o.y) >= fresh.halfHeight + o.halfHeight;
    assert.ok(clear);
  }
});

test('T4: a new box skips past the Example box; free spots are left alone', () => {
  const example = [bodyExtents('motionlab_create_box', { X: 2, Y: 0.5, WIDTH: 1, HEIGHT: 1 })];
  assert.equal(freeX(bodyExtents('motionlab_create_box', { X: 2, Y: 0.5, WIDTH: 1, HEIGHT: 1 }), example), 4);
  assert.equal(freeX(bodyExtents('motionlab_create_circle', { X: 0, Y: 2, RADIUS: 0.25 }), example), 0);
  assert.equal(freeX(bodyExtents('motionlab_create_circle', { X: 0, Y: 2, RADIUS: 0.25 }), []), 0);
});
