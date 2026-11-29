// Problems are shown with the block's on-screen name, not the contract op (Misora Prompt 2, triage T3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeProblem, OP_LABELS, problemCount } from '../static/js/motionlab/messages.js';
import { compileWorkspace } from '../static/js/motionlab/compile.js';
import { BLOCK_LABELS, BLOCK_TYPES } from '../static/js/motionlab/compile.js';
import { readFileSync } from 'node:fs';

test('every contract op has the label of its block', () => {
  for (const [type, { op }] of Object.entries(BLOCK_TYPES)) assert.equal(OP_LABELS[op], BLOCK_LABELS[type]);
});

test('an unknown body reference reads "Set Initial Velocity" and keeps the explanation', () => {
  const ws = JSON.parse(readFileSync(new URL('../fixtures/ball-and-box.workspace.json', import.meta.url)));
  // Point Set Initial Velocity at a body that does not exist.
  const walk = (b) => {
    for (; b; b = b.next?.block) if (b.type === 'motionlab_set_velocity') b.fields.ID = 'nope';
  };
  walk(ws.blocks.blocks[0]);
  const { errors } = compileWorkspace(ws);
  assert.equal(errors.length, 1);
  const shown = describeProblem(errors[0]);
  assert.equal(shown.block, 'Set Initial Velocity');
  assert.equal(shown.code, 'UNKNOWN_BODY');
  assert.match(shown.text, /^There is no body "nope"/);
  assert.doesNotMatch(shown.text, /setVelocity|command \d/);
});

test('messages without an op prefix pass through, capitalised, with no block name', () => {
  const shown = describeProblem({ code: 'NO_START_BLOCK', message: 'add a "When simulation starts" block.' });
  assert.equal(shown.block, null);
  assert.equal(shown.text, 'Add a "When simulation starts" block.');
  const warn = describeProblem({ code: 'DISCONNECTED_BLOCK', message: '"Set Gravity" is not connected.', warning: true });
  assert.equal(warn.block, null);
  assert.equal(warn.warning, true);
});

test('an unrecognised op name is left in the text rather than guessed', () => {
  const shown = describeProblem({ code: 'X', message: 'teleport (command 2): nope' });
  assert.equal(shown.block, null);
  assert.equal(shown.text, 'Teleport (command 2): nope');
});

test('problem count wording', () => {
  assert.equal(problemCount(1), '1 problem to fix');
  assert.equal(problemCount(3), '3 problems to fix');
});
