// Friction, air resistance and rotation: contract rules, blocks, geometry and physics checked against textbook results.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, ERROR_CODES as E, validateProgram } from '../static/js/motionlab/contract.js';
import { createSimulation } from '../static/js/motionlab/engine.js';
import { contactManifold, floorManifold, halfExtents } from '../static/js/motionlab/collision.js';
import { compileWorkspace } from '../static/js/motionlab/compile.js';
import { describeBlock } from '../static/js/motionlab/outline.js';
import { drawScene } from '../static/js/motionlab/renderer.js';
import { createView } from '../static/js/motionlab/view.js';
import { box, circle, codes, program, prog } from './helpers.js';

const G = 9.81;
let n = 0;
const bid = () => `t${n++}`;
const friction = (mu) => ({ op: 'setFriction', blockId: bid(), mu });
const drag = (b) => ({ op: 'setAirResistance', blockId: bid(), b });
const rotate = (id, angle = 0, spin = 0) => ({ op: 'setRotation', blockId: bid(), id, angle, spin });
const velocity = (id, vx, vy = 0) => ({ op: 'setVelocity', blockId: bid(), id, vx, vy });
const b = (o) => box({ blockId: bid(), ...o });
const c = (o) => circle({ blockId: bid(), ...o });

function run(commands, seconds) {
  const sim = createSimulation(prog(...commands));
  let snap = sim.snapshot();
  for (let i = 0; i < Math.round(seconds / DT); i++) snap = sim.step();
  return snap;
}
const body = (snap, id) => snap.bodies.find((x) => x.id === id);

// ---------- contract ----------

test('new ops validate their ranges', () => {
  assert.equal(validateProgram(prog(friction(0), friction(2), drag(0), drag(1000))).ok, true);
  assert.deepEqual(codes(validateProgram(prog(friction(-0.1)))), [E.OUT_OF_RANGE]);
  assert.deepEqual(codes(validateProgram(prog(drag(1001)))), [E.OUT_OF_RANGE]);
  assert.deepEqual(codes(validateProgram(prog(b({}), rotate('box', 361)))), [E.OUT_OF_RANGE]);
  assert.deepEqual(codes(validateProgram(prog(b({}), rotate('box', 0, 4000)))), [E.OUT_OF_RANGE]);
});

test('Allow Rotation: unknown body, static tilt allowed, static spin rejected', () => {
  assert.deepEqual(codes(validateProgram(prog(rotate('nope')))), [E.UNKNOWN_BODY]);
  assert.equal(validateProgram(prog(b({ static: true, y: 2 }), rotate('box', 20))).ok, true);
  const r = validateProgram(prog(b({ static: true, y: 2 }), rotate('box', 20, 90)));
  assert.deepEqual(codes(r), [E.STATIC_BODY]);
  assert.match(r.errors[0].message, /tilted but cannot spin/);
});

test('the floor check uses the tilted outline of a box', () => {
  // A box 0.4 m wide and 2 m tall needs y >= 1 upright, but only y >= 0.2 when turned 90° onto its side.
  assert.equal(validateProgram(prog(b({ width: 0.4, height: 2, y: 0.2 }), rotate('box', 90))).ok, true);
  assert.deepEqual(codes(validateProgram(prog(b({ width: 0.4, height: 2, y: 0.2 })))), [E.BELOW_FLOOR]);
  // Tilting a wide box makes it reach lower.
  assert.deepEqual(codes(validateProgram(prog(b({ width: 2, height: 0.4, y: 0.25 }), rotate('box', 30)))), [E.BELOW_FLOOR]);
});

// ---------- blocks ----------

test('blocks compile to the new ops and describe themselves with units', () => {
  const blocks = [
    { type: 'motionlab_create_box', id: 'b1', fields: { ID: 'box', X: 0, Y: 0.6, WIDTH: 1, HEIGHT: 1, MASS: 1, RESTITUTION: 0, STATIC: false } },
    { type: 'motionlab_set_friction', id: 'f', fields: { MU: 0.3 } },
    { type: 'motionlab_set_air_resistance', id: 'd', fields: { B: 0.5 } },
    { type: 'motionlab_allow_rotation', id: 'r', fields: { ID: 'box', ANGLE: 10, SPIN: 45 } },
  ];
  for (let i = blocks.length - 1; i > 0; i--) blocks[i - 1].next = { block: blocks[i] };
  const r = compileWorkspace({ blocks: { blocks: [{ type: 'motionlab_start', id: 's', next: { block: blocks[0] } }] } });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.program.commands.slice(1), [
    { op: 'setFriction', blockId: 'f', mu: 0.3 },
    { op: 'setAirResistance', blockId: 'd', b: 0.5 },
    { op: 'setRotation', blockId: 'r', id: 'box', angle: 10, spin: 45 },
  ]);
  assert.equal(describeBlock(blocks[1]), 'Set Friction μ = 0.3');
  assert.equal(describeBlock(blocks[2]), 'Set Air Resistance b = 0.5 kg/s');
  assert.equal(describeBlock(blocks[3]), 'Allow Rotation of "box": start 10°, spin 45°/s');
});

// ---------- geometry ----------

test('tilted geometry: bounding box, floor corners, face-to-face manifold', () => {
  const tilted = { shape: 'box', x: 0, y: 1, width: 2, height: 1, angle: Math.PI / 2 };
  const e = halfExtents(tilted);
  assert.ok(Math.abs(e.hx - 0.5) < 1e-12 && Math.abs(e.hy - 1) < 1e-12);
  const sunk = floorManifold({ shape: 'box', x: 0, y: 0.49, width: 1, height: 1, angle: 0 });
  assert.equal(sunk.points.length, 2);
  assert.ok(Math.abs(sunk.depth - 0.01) < 1e-12);
  const corner = floorManifold({ shape: 'box', x: 0, y: Math.SQRT1_2 - 0.01, width: 1, height: 1, angle: Math.PI / 4 });
  assert.equal(corner.points.length, 1, 'a box on its corner touches at one point');
  const m = contactManifold({ shape: 'box', x: 0, y: 0.5, width: 1, height: 1, angle: 0 }, { shape: 'box', x: 0.2, y: 1.49, width: 1, height: 1, angle: 0.001 });
  assert.ok(m && m.ny > 0.99, 'normal points up from the lower box');
  assert.equal(m.points.length, 2, 'two faces resting on each other touch at two points');
});

// ---------- physics ----------

test('off by default: zero friction and zero drag change nothing, bit for bit', () => {
  const base = program();
  const withZeros = { ...base, commands: [...base.commands, friction(0), drag(0)] };
  const a = createSimulation(base);
  const z = createSimulation(withZeros);
  for (let i = 0; i < 600; i++) assert.deepEqual(z.step(), a.step());
});

test('friction: a sliding box stops after v0²/(2μg), plus the step method’s v0·Δt/2', () => {
  const snap = run([b({}), velocity('box', 4), friction(0.5)], 3);
  const x = body(snap, 'box');
  assert.equal(x.velocity.x, 0);
  const expected = 16 / (2 * 0.5 * G);
  assert.ok(Math.abs(x.position.x - expected - (4 * DT) / 2) < 0.002, `${x.position.x} vs ${expected}`);
  assert.equal(x.rotation, undefined, 'friction alone does not make a body turn');
});

test('air resistance: v(t) = (mg/b)(1 − e^(−bt/m)) and the terminal speed is exactly mg/b', () => {
  const v1 = body(run([c({ y: 500 }), drag(2)], 1), 'ball').velocity.y;
  const exact = -(G / 2) * (1 - Math.exp(-2));
  assert.ok(Math.abs(v1 - exact) / Math.abs(exact) < 0.005, `${v1} vs ${exact}`);
  const vt = body(run([c({ y: 900 }), drag(2)], 20), 'ball').velocity.y;
  assert.ok(Math.abs(vt + G / 2) < 1e-9, `${vt}`);
  // Stable even for a light body and a large b (b·Δt/m = 8333).
  const light = body(run([c({ y: 50, mass: 0.001 }), drag(1000)], 1), 'ball');
  assert.ok(Number.isFinite(light.velocity.y) && Math.abs(light.velocity.y) < 0.001);
});

test('rotation + friction: a sliding ball starts rolling at 2/3 v0 with v = ω·r', () => {
  const ball = body(run([c({ y: 0.25, radius: 0.25, restitution: 0 }), velocity('ball', 3), friction(0.3), rotate('ball')], 3), 'ball');
  assert.ok(Math.abs(ball.velocity.x - 2) < 1e-6, `${ball.velocity.x}`);
  const omega = (ball.rotation.spin * Math.PI) / 180;
  assert.ok(Math.abs(-omega * 0.25 - ball.velocity.x) < 1e-6, 'rolls without slipping (clockwise for +x)');
});

test('a block on a tilted ramp: holds when μ > tan θ, else slides at g(sin θ − μ cos θ)', () => {
  const th = 20;
  const r = (th * Math.PI) / 180;
  const d = 0.2 + 0.25;
  const scene = (mu) => [
    b({ id: 'ramp', x: 0, y: 2, width: 8, height: 0.4, static: true }), rotate('ramp', th),
    b({ id: 'block', x: -Math.sin(r) * d, y: 2 + Math.cos(r) * d, width: 0.5, height: 0.5 }), rotate('block', th),
    friction(mu),
  ];
  const speed = (snap) => Math.hypot(body(snap, 'block').velocity.x, body(snap, 'block').velocity.y);
  for (const mu of [0.5, 0.2]) {
    const accel = (speed(run(scene(mu), 1)) - speed(run(scene(mu), 0.5))) / 0.5;
    const expected = Math.max(0, G * (Math.sin(r) - mu * Math.cos(r)));
    assert.ok(Math.abs(accel - expected) < 0.01, `μ=${mu}: ${accel} vs ${expected}`);
  }
  assert.ok(Math.abs(body(run(scene(0.5), 1), 'ramp').rotation.angle - th) < 1e-9, 'a static ramp keeps its tilt');
});

test('an off-center hit knocks a tall box over; it lands on its side and comes to rest', () => {
  const scene = [
    b({ x: 2, y: 1, width: 0.4, height: 2 }), rotate('box'), friction(0.5),
    c({ x: 0, y: 1.8, radius: 0.15, restitution: 0 }), velocity('ball', 8),
  ];
  const fallen = body(run(scene, 3), 'box');
  assert.ok(Math.abs(fallen.rotation.angle + 90) < 0.1, `${fallen.rotation.angle}`);
  assert.ok(Math.abs(fallen.position.y - 0.2) < 0.002);
  assert.ok(Math.abs(fallen.rotation.spin) < 0.1 && Math.hypot(fallen.velocity.x, fallen.velocity.y) < 0.01);
});

test('a dropped tilted box settles flat; a stack of turning boxes stays put with friction', () => {
  const dropped = body(run([b({ y: 3 }), rotate('box', 30)], 4), 'box');
  assert.ok(Math.abs(dropped.rotation.angle) < 0.05 && Math.abs(dropped.position.y - 0.5) < 0.002, JSON.stringify(dropped));
  const stack = run([b({ id: 'a' }), rotate('a'), b({ id: 'b2', y: 1.5 }), rotate('b2'), b({ id: 'c2', y: 2.5 }), rotate('c2'), friction(0.5)], 20);
  for (const x of stack.bodies) {
    assert.ok(Math.abs(x.position.x) < 0.005 && Math.abs(x.rotation.angle) < 0.05, JSON.stringify(x));
  }
});

test('snapshots report rotation only for turning or tilted bodies; reset replays exactly', () => {
  const sim = createSimulation(prog(b({}), c({ x: -3 }), rotate('box', 0, 90)));
  const first = sim.snapshot();
  assert.deepEqual(body(first, 'box').rotation, { angle: 0, spin: 90 });
  assert.equal(body(first, 'ball').rotation, undefined);
  const run1 = Array.from({ length: 240 }, () => sim.step());
  sim.reset();
  const run2 = Array.from({ length: 240 }, () => sim.step());
  assert.deepEqual(run2, run1);
});

// ---------- drawing ----------

test('drawScene: a tilted box is drawn as a polygon, a turning ball gets a spoke', () => {
  const calls = [];
  const ctx = new Proxy({}, { get: (_, k) => (...args) => calls.push([k, ...args]), set: () => true });
  const view = createView({ width: 600, height: 300, scale: 50, worldLeft: -2, floorOffset: 40 });
  const snap = run([b({ x: 2, y: 1 }), rotate('box', 30), c({ x: 0, y: 1 }), rotate('ball', 0, 90)], 0);
  drawScene(ctx, snap, view);
  assert.equal(calls.filter((x) => x[0] === 'strokeRect').length, 0, 'no upright rectangle for a tilted box');
  assert.ok(calls.filter((x) => x[0] === 'lineTo').length >= 3 + 1);
});
