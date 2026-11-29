// Quantitative check: gravity-only motion against closed-form kinematics, before any floor contact.
//
//   node scripts/check-gravity.js            print the table, exit 1 if any tolerance fails
//   node scripts/check-gravity.js --write    also write docs/evidence/gravity-check.json
//
// The engine integrates with semi-implicit Euler at a fixed DT (v += a*DT, then x += v*DT). Under constant
// acceleration that scheme gives the exact velocity, and a position that trails the closed form by exactly
// g*t*DT/2 (the sum of n steps is DT^2 * n(n+1)/2 instead of t^2/2). The tolerances below say so explicitly:
// velocity must match to 1e-9 m/s, and position must match to the known discretisation error plus 1e-9 m.
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { createSimulation, DT } from '../static/js/motionlab/index.js';

export const INPUTS = Object.freeze({
  gravity: { x: 0, y: -9.81 }, // m/s^2
  ball: { x: 0, y: 10, radius: 0.25, mass: 1 }, // m, m, m, kg
  initialVelocity: { vx: 2, vy: 3 }, // m/s
  sampleTimes: [0.25, 0.5, 1.0], // s, all before the ball reaches the floor
});

export const PROGRAM = Object.freeze({
  version: 1,
  commands: [
    { op: 'setGravity', blockId: 'g', x: INPUTS.gravity.x, y: INPUTS.gravity.y },
    {
      op: 'createCircle', blockId: 'b', id: 'ball', x: INPUTS.ball.x, y: INPUTS.ball.y,
      radius: INPUTS.ball.radius, mass: INPUTS.ball.mass, restitution: 0, static: false,
    },
    { op: 'setVelocity', blockId: 'v', id: 'ball', vx: INPUTS.initialVelocity.vx, vy: INPUTS.initialVelocity.vy },
  ],
});

const EPS = 1e-9;

export function runGravityCheck() {
  const sim = createSimulation(PROGRAM);
  const g = INPUTS.gravity.y;
  const { x: x0, y: y0 } = INPUTS.ball;
  const { vx: vx0, vy: vy0 } = INPUTS.initialVelocity;
  const rows = [];
  let tick = 0;
  for (const t of INPUTS.sampleTimes) {
    const targetTick = Math.round(t / DT);
    let snap;
    while (tick < targetTick) {
      snap = sim.step();
      tick += 1;
    }
    const ball = snap.bodies.find((b) => b.id === 'ball');
    const tt = snap.time; // exactly targetTick * DT
    const expected = {
      x: x0 + vx0 * tt,
      y: y0 + vy0 * tt + 0.5 * g * tt * tt,
      vx: vx0,
      vy: vy0 + g * tt,
    };
    const measured = { x: ball.position.x, y: ball.position.y, vx: ball.velocity.x, vy: ball.velocity.y };
    const discretisation = (Math.abs(g) * tt * DT) / 2; // m, known semi-implicit Euler offset in y
    const tolerance = { x: EPS, y: discretisation + EPS, vx: EPS, vy: EPS };
    const quantities = ['y', 'vy', 'x', 'vx'].map((q) => {
      const absError = Math.abs(measured[q] - expected[q]);
      return {
        quantity: q,
        unit: q.startsWith('v') ? 'm/s' : 'm',
        expected: expected[q],
        measured: measured[q],
        absError,
        tolerance: tolerance[q],
        pass: absError <= tolerance[q],
      };
    });
    rows.push({ t: tt, tick: targetTick, aboveFloorBy: ball.position.y - INPUTS.ball.radius, quantities });
  }
  return rows;
}

function revision() {
  try {
    const sha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    const dirty = execSync('git status --porcelain -- static/js/motionlab', { encoding: 'utf8' }).trim() !== '';
    return dirty ? `${sha} + uncommitted engine changes` : sha;
  } catch {
    return 'unknown';
  }
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const rows = runGravityCheck();
  let allPass = true;
  console.log(`Gravity-only check, DT = 1/${Math.round(1 / DT)} s, g = ${INPUTS.gravity.y} m/s^2`);
  console.log('t (s)  qty  expected        measured        |error|      tolerance    pass');
  for (const r of rows) {
    for (const q of r.quantities) {
      allPass &&= q.pass;
      console.log(
        `${r.t.toFixed(3).padEnd(6)} ${q.quantity.padEnd(4)} ${q.expected.toFixed(9).padStart(14)}  ` +
          `${q.measured.toFixed(9).padStart(14)}  ${q.absError.toExponential(3).padEnd(11)}  ` +
          `${q.tolerance.toExponential(3).padEnd(11)}  ${q.pass ? 'yes' : 'NO'}`,
      );
    }
  }
  console.log(allPass ? 'All tolerances passed.' : 'A tolerance FAILED.');
  if (process.argv.includes('--write')) {
    const out = {
      check: 'gravity-only motion vs closed-form kinematics, before floor contact',
      revision: revision(),
      command: 'node scripts/check-gravity.js --write',
      units: 'SI: m, s, m/s, m/s^2, kg',
      fixedStep: { DT, label: '1/120 s' },
      integrator: 'semi-implicit Euler: v += a*DT, then x += v*DT',
      inputs: INPUTS,
      program: PROGRAM,
      tolerances: {
        velocity: 'abs error <= 1e-9 m/s',
        position: 'abs error <= |g|*t*DT/2 + 1e-9 m (known semi-implicit Euler offset in y; x has none)',
      },
      allPass,
      rows,
    };
    writeFileSync(new URL('../docs/evidence/gravity-check.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`);
    console.log('Wrote docs/evidence/gravity-check.json');
  }
  process.exit(allPass ? 0 : 1);
}
