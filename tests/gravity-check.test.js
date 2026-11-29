// The quantitative evidence check (scripts/check-gravity.js) must keep passing: gravity-only motion matches
// closed-form kinematics, with velocity exact and position off by exactly the semi-implicit Euler offset.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runGravityCheck, INPUTS } from '../scripts/check-gravity.js';
import { DT } from '../static/js/motionlab/index.js';

test('gravity check: every sample is before floor contact and within its stated tolerance', () => {
  const rows = runGravityCheck();
  assert.equal(rows.length, INPUTS.sampleTimes.length);
  for (const row of rows) {
    assert.ok(row.aboveFloorBy > 0, `ball touches the floor by t = ${row.t}`);
    for (const q of row.quantities) {
      assert.ok(q.pass, `${q.quantity} at t = ${row.t}: |error| ${q.absError} > tolerance ${q.tolerance}`);
    }
  }
});

test('gravity check: the y error is the known g*t*DT/2 offset, not drift', () => {
  for (const row of runGravityCheck()) {
    const y = row.quantities.find((q) => q.quantity === 'y');
    const predicted = (Math.abs(INPUTS.gravity.y) * row.t * DT) / 2;
    assert.ok(Math.abs(y.absError - predicted) < 1e-9, `t = ${row.t}: y error ${y.absError} vs ${predicted}`);
    assert.ok(y.measured < y.expected, 'semi-implicit Euler should sit below the closed form under downward gravity');
  }
});
