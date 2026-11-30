// MotionLab engine: interprets a program v1 into a deterministic 2D scene and steps it.
// Pure JavaScript, no physics library (no Matter.js) and no browser APIs: SI units, +x right, +y up,
// body-centered positions, boxes and circles. Optional extras, all off unless a block turns them on:
// friction (Set Friction), linear air resistance (Set Air Resistance) and rotation per body (Allow Rotation).
// With all three off, every step does exactly the same arithmetic as before they existed.
// The caller owns frame timing; each step() advances exactly DT. Spec: docs/CONTRACT.md

import { DT, FLOOR_Y, DEFAULT_GRAVITY, ProgramError, validateProgram } from './contract.js';
import { contactBetween, contactManifold, floorContact, floorManifold, halfExtents, isTilted } from './collision.js';

// Restitution rule: a contact closing at speed s (relative normal velocity at contact time, after this step's
// integration) separates at e * s, where e = max(eA, eB) for two bodies and the body's own e against the floor.
// Contacts closing slower than REST_SPEED do not bounce (e treated as 0), so resting bodies stay still.
/** Contacts closing slower than this (m/s) do not bounce. Stops resting bodies from jittering. */
export const REST_SPEED = 0.2;
/** Velocity (impulse) solver passes per step. */
export const SOLVER_ITERATIONS = 8;
/** Position-correction passes per step. */
export const POSITION_ITERATIONS = 4;
// Both counts are fixed and small, so each step costs O(iterations * bodies^2) at most (32 bodies max).
const BODY_CORRECTION = 0.8; // share of body-body overlap removed per pass
const BODY_SLOP = 0.0005; // m of body-body overlap tolerated
/** The floor as an immovable contact partner. */
const FLOOR = Object.freeze({ vx: 0, vy: 0, omega: 0, restitution: 0 });
const DEG = Math.PI / 180;

function makeBody(cmd, shape) {
  const circle = shape === 'circle';
  return {
    id: cmd.id,
    shape,
    x: cmd.x,
    y: cmd.y,
    vx: 0,
    vy: 0,
    radius: circle ? cmd.radius : 0,
    width: circle ? 0 : cmd.width,
    height: circle ? 0 : cmd.height,
    mass: cmd.mass,
    invMass: cmd.static ? 0 : 1 / cmd.mass, // static bodies: zero inverse mass, never integrated
    restitution: cmd.restitution,
    static: cmd.static,
    fx: 0, // one-tick force (N): applied by the first step, then cleared; reset() restores it
    fy: 0,
    angle: 0, // rad, counterclockwise
    omega: 0, // rad/s, counterclockwise
    rotates: false, // set by Allow Rotation
    invI: 0, // 1 / moment of inertia about the center; 0 = never turns
  };
}

/** Moment of inertia about the center (kg·m²): solid disc or solid rectangle. */
function inertia(b) {
  return b.shape === 'circle' ? 0.5 * b.mass * b.radius * b.radius : (b.mass * (b.width * b.width + b.height * b.height)) / 12;
}

/**
 * Scene compiler: one handler per contract op, keyed by op name. Commands are plain JSON data; only ops that
 * are own keys of this table are ever dispatched (validateProgram has already rejected anything else).
 */
const COMMAND_HANDLERS = Object.freeze({
  createCircle(scene, cmd) {
    scene.add(makeBody(cmd, 'circle'));
  },
  createBox(scene, cmd) {
    scene.add(makeBody(cmd, 'box'));
  },
  setGravity(scene, cmd) {
    scene.gravity = { x: cmd.x, y: cmd.y }; // the last one wins
  },
  setVelocity(scene, cmd) {
    const body = scene.get(cmd.id); // the last one wins
    body.vx = cmd.vx;
    body.vy = cmd.vy;
  },
  applyForce(scene, cmd) {
    const body = scene.get(cmd.id); // several forces on one body add up
    body.fx += cmd.fx;
    body.fy += cmd.fy;
  },
  setFriction(scene, cmd) {
    scene.friction = cmd.mu; // the last one wins
  },
  setAirResistance(scene, cmd) {
    scene.drag = cmd.b; // the last one wins
  },
  setRotation(scene, cmd) {
    const body = scene.get(cmd.id); // the last one wins
    body.angle = cmd.angle * DEG;
    if (body.static) return; // static bodies can be tilted (a ramp) but never turn
    body.omega = cmd.spin * DEG;
    body.rotates = true;
    body.invI = 1 / inertia(body);
  },
});

/**
 * Compile a validated program into the initial scene by running its commands once, in stack order.
 * Returns plain data that the step loop copies; the program object is never retained.
 */
function compileScene(program) {
  const byId = new Map();
  const scene = {
    gravity: { x: DEFAULT_GRAVITY.x, y: DEFAULT_GRAVITY.y },
    friction: 0,
    drag: 0,
    bodies: [],
    add(body) {
      this.bodies.push(body);
      byId.set(body.id, body);
    },
    get: (id) => byId.get(id),
  };
  for (const cmd of program.commands) {
    if (!Object.prototype.hasOwnProperty.call(COMMAND_HANDLERS, cmd.op)) throw new Error(`unvalidated op ${cmd.op}`);
    COMMAND_HANDLERS[cmd.op](scene, cmd);
  }
  return { gravity: scene.gravity, friction: scene.friction, drag: scene.drag, bodies: scene.bodies };
}

const cloneBodies = (bodies) => bodies.map((b) => ({ ...b }));
const clean = (n) => (n === 0 ? 0 : n); // normalize -0 so snapshots compare and serialize cleanly

const invMass = (b) => (b === FLOOR ? 0 : b.invMass);
const invInertia = (b) => (b === FLOOR ? 0 : b.invI);
/** Lever-arm cross product r × n for a contact point p on body b (exactly 0 for a circle: its normal passes through the center). */
const leverN = (b, p, nx, ny) => (b === FLOOR || b.shape === 'circle' ? 0 : (p.x - b.x) * ny - (p.y - b.y) * nx);
/**
 * Lever arm r × t along the tangent t = (-ny, nx). For a circle r = ±radius·n (+ for the first body of the pair,
 * whose surface faces along n), so r × t = ±radius exactly.
 */
function leverT(b, p, nx, ny, sideSign) {
  if (b === FLOOR) return 0;
  if (b.shape === 'circle') return sideSign * b.radius;
  return (p.x - b.x) * nx + (p.y - b.y) * ny;
}
/** Does this pair need contact points (something can turn, or a box is tilted)? */
const needsPoints = (a, b) => invInertia(a) !== 0 || invInertia(b) !== 0 || isTilted(a) || isTilted(b);

/**
 * Collect this step's contacts (body pairs in creation order, then the floor) after integration.
 * Each contact fixes its target separation speed from the velocities before solving, so a bounce
 * survives being solved together with other contacts (e.g. a ball landing on a box that rests on the floor).
 * Pairs where nothing can turn and no box is tilted get one contact through the centers, exactly as before rotation
 * existed. Other pairs get one contact per manifold point, with lever arms so pushes and friction make bodies spin.
 */
function collectContacts(bodies, warm) {
  const contacts = [];
  // rnA/rnB: r × n and rtA/rtB: r × t for each body's lever arm to the contact point (0 when nothing turns).
  const add = (a, b, nx, ny, rnA = 0, rnB = 0, rtA = 0, rtB = 0) => {
    const ia = invMass(a);
    const ib = invMass(b);
    const iIa = invInertia(a);
    const iIb = invInertia(b);
    const kn = ia + ib + iIa * rnA * rnA + iIb * rnB * rnB;
    if (kn === 0) return;
    const kt = ia + ib + iIa * rtA * rtA + iIb * rtB * rtB;
    const vn0 = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + b.omega * rnB - a.omega * rnA;
    const e = Math.max(a.restitution, b.restitution);
    contacts.push({ a, b, ia, ib, iIa, iIb, nx, ny, rnA, rnB, rtA, rtB, kn, kt, target: vn0 < -REST_SPEED ? -e * vn0 : 0, impulse: 0, tangent: 0 });
  };
  const addPoints = (a, b, m) => {
    const first = contacts.length;
    m.points.forEach((p, k) => {
      const before = contacts.length;
      add(a, b, m.nx, m.ny, leverN(a, p, m.nx, m.ny), leverN(b, p, m.nx, m.ny), leverT(a, p, m.nx, m.ny, 1), leverT(b, p, m.nx, m.ny, -1));
      if (contacts.length === before) return;
      const c = contacts[before];
      c.key = `${a === FLOOR ? '' : a.id}|${b.id}|${p.feature ?? k}`;
      // Warm start a resting contact with last step's impulses, so stacks settle instead of jittering.
      const prev = warm.get(c.key);
      if (prev && c.target === 0) {
        c.impulse = prev.n;
        c.tangent = prev.t;
      }
    });
    // Two points on one face: the solver alternates which goes first, so neither corner is always favored.
    if (contacts.length - first === 2) contacts[first].pairedWithNext = true;
  };
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      if (needsPoints(a, b)) {
        const m = contactManifold(a, b);
        if (m) addPoints(a, b, m);
      } else {
        const c = contactBetween(a, b);
        if (c) add(a, b, c.nx, c.ny);
      }
    }
  }
  for (const b of bodies) {
    if (b.static) continue;
    if (needsPoints(FLOOR, b)) {
      const m = floorManifold(b);
      if (m) addPoints(FLOOR, b, m);
    } else if (floorContact(b)) {
      add(FLOOR, b, 0, 1);
    }
  }
  for (const c of contacts) {
    if (c.impulse || c.tangent) applyContactImpulse(c, c.impulse, c.tangent);
  }
  return contacts;
}

/** Apply a normal impulse jn and a tangent impulse jt at contact c (a gets the negative). */
function applyContactImpulse(c, jn, jt) {
  const { a, b, ia, ib, nx, ny } = c;
  const px = jn * nx - jt * ny;
  const py = jn * ny + jt * nx;
  if (ia) {
    a.vx -= px * ia;
    a.vy -= py * ia;
  }
  b.vx += px * ib;
  b.vy += py * ib;
  if (c.iIa) a.omega -= (jn * c.rnA + jt * c.rtA) * c.iIa;
  if (c.iIb) b.omega += (jn * c.rnB + jt * c.rtB) * c.iIb;
}

/**
 * One sequential-impulse pass. Accumulated normal impulse per contact is clamped >= 0 (contacts only push).
 * With friction mu > 0, the accumulated tangent impulse is then clamped to |jt| <= mu * jn (Coulomb's law).
 */
function solveVelocities(contacts, mu, pass) {
  const flip = pass % 2 === 1;
  for (let i = 0; i < contacts.length; i++) {
    if (flip && contacts[i].pairedWithNext) {
      solveContact(contacts[i + 1], mu);
      solveContact(contacts[i], mu);
      i += 1;
    } else {
      solveContact(contacts[i], mu);
    }
  }
}

/** Normal impulse (clamped >= 0), then friction (clamped to the Coulomb cone) for one contact. */
function solveContact(c, mu) {
  {
    const { a, b, ia, ib, nx, ny } = c;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + b.omega * c.rnB - a.omega * c.rnA;
    const total = Math.max(c.impulse + (c.target - vn) / c.kn, 0);
    const j = total - c.impulse;
    c.impulse = total;
    if (j !== 0) {
      if (ia) {
        a.vx -= j * ia * nx;
        a.vy -= j * ia * ny;
      }
      b.vx += j * ib * nx;
      b.vy += j * ib * ny;
      if (c.iIa) a.omega -= j * c.rnA * c.iIa;
      if (c.iIb) b.omega += j * c.rnB * c.iIb;
    }
    if (mu > 0) {
      const tx = -ny;
      const ty = nx;
      const vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty + b.omega * c.rtB - a.omega * c.rtA;
      const max = mu * c.impulse;
      const tTotal = Math.max(-max, Math.min(max, c.tangent - vt / c.kt));
      const jt = tTotal - c.tangent;
      c.tangent = tTotal;
      if (jt !== 0) {
        if (ia) {
          a.vx -= jt * ia * tx;
          a.vy -= jt * ia * ty;
        }
        b.vx += jt * ib * tx;
        b.vy += jt * ib * ty;
        if (c.iIa) a.omega -= jt * c.rtA * c.iIa;
        if (c.iIb) b.omega += jt * c.rtB * c.iIb;
      }
    }
  }
}

/** Push overlapping bodies apart (split by inverse mass), then put every dynamic body back on or above the floor. */
function correctPositions(bodies, pass) {
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      const ia = invMass(a);
      const ib = invMass(b);
      if (ia + ib === 0) continue;
      if (needsPoints(a, b)) {
        correctAtPoints(a, b, contactManifold(a, b), pass, false);
        continue;
      }
      const c = contactBetween(a, b);
      if (!c) continue;
      const corr = (Math.max(c.depth - BODY_SLOP, 0) * BODY_CORRECTION) / (ia + ib);
      a.x -= c.nx * corr * ia;
      a.y -= c.ny * corr * ia;
      b.x += c.nx * corr * ib;
      b.y += c.ny * corr * ib;
    }
  }
  for (const b of bodies) {
    if (b.static) continue;
    if (b.invI) correctAtPoints(FLOOR, b, floorManifold(b), pass);
    if (floorContact(b)) b.y = FLOOR_Y + halfExtents(b).hy;
  }
}

/**
 * Position correction for a manifold where something can turn: push apart at each contact point in proportion to
 * inverse mass. Against the floor (turn = true) the push also turns the body, so a sunk corner is lifted by tipping
 * as well as sliding. Between two bodies it only slides them apart: turning there makes a loaded box tilt a little
 * every step, and a box resting on a corner rocks.
 */
function correctAtPoints(a, b, m, pass, turn = true) {
  if (!m) return;
  const share = 1 / m.points.length;
  const points = pass % 2 === 1 ? [...m.points].reverse() : m.points; // alternate, like the velocity solver
  for (const p of points) {
    const ia = invMass(a);
    const ib = invMass(b);
    const iIa = turn ? invInertia(a) : 0;
    const iIb = turn ? invInertia(b) : 0;
    const rnA = leverN(a, p, m.nx, m.ny);
    const rnB = leverN(b, p, m.nx, m.ny);
    const k = ia + ib + iIa * rnA * rnA + iIb * rnB * rnB;
    if (k === 0) continue;
    const P = (Math.max(p.depth - BODY_SLOP, 0) * BODY_CORRECTION * share) / k;
    if (P === 0) continue;
    if (ia) {
      a.x -= m.nx * P * ia;
      a.y -= m.ny * P * ia;
    }
    if (iIa) a.angle -= P * rnA * iIa;
    b.x += m.nx * P * ib;
    b.y += m.ny * P * ib;
    if (iIb) b.angle += P * rnB * iIb;
  }
}

function bodySnapshot(b) {
  return {
    id: b.id,
    shape: b.shape,
    position: { x: clean(b.x), y: clean(b.y) },
    velocity: { x: clean(b.vx), y: clean(b.vy) },
    dimensions: b.shape === 'circle' ? { radius: b.radius } : { width: b.width, height: b.height },
    static: b.static,
    // Only bodies that can turn or are tilted report a rotation, so scenes without rotation snapshot as before.
    ...(b.rotates || b.angle !== 0 ? { rotation: { angle: clean(b.angle / DEG), spin: clean(b.omega / DEG) } } : {}),
  };
}

/**
 * Compile and start a simulation.
 * @param {{version: 1, commands: object[]}} program  program v1 (see docs/CONTRACT.md)
 * @returns {{step: () => Snapshot, reset: () => Snapshot, snapshot: () => Snapshot}}
 * @throws {ProgramError} with .code 'INVALID_PROGRAM' and .errors (validateProgram list) when invalid
 */
export function createSimulation(program) {
  // The whole program is validated before anything runs: an invalid program never yields a session.
  const { ok, errors } = validateProgram(program);
  if (!ok) throw new ProgramError(errors);

  const initial = compileScene(program);
  const { gravity, friction, drag } = initial;
  let bodies;
  let tick;
  let warm; // contact key -> last step's { n, t } impulses (contact-point path only)

  function snapshot() {
    return { tick, time: tick * DT, bodies: bodies.map(bodySnapshot) };
  }

  function reset() {
    bodies = cloneBodies(initial.bodies);
    tick = 0;
    warm = new Map();
    return snapshot();
  }

  function step() {
    // Bodies are always visited in creation order, so results are deterministic.
    for (const b of bodies) {
      if (b.invMass === 0) continue; // static
      // Semi-implicit Euler: a = g + F/m; v += a*dt; then p += v*dt with the new velocity.
      const ax = gravity.x + b.fx * b.invMass;
      const ay = gravity.y + b.fy * b.invMass;
      b.vx += ax * DT;
      b.vy += ay * DT;
      if (drag > 0) {
        // Air resistance F = -b·v, taken implicitly (v_new = (v + a·dt) / (1 + (b/m)·dt)) so it is stable for any
        // b and m; the terminal speed is exactly |g| m / b.
        const k = 1 + drag * b.invMass * DT;
        b.vx /= k;
        b.vy /= k;
      }
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      if (b.invI) b.angle += b.omega * DT;
      // One-tick forces live for this step only.
      b.fx = 0;
      b.fy = 0;
    }
    const contacts = collectContacts(bodies, warm);
    for (let pass = 0; pass < SOLVER_ITERATIONS; pass++) solveVelocities(contacts, friction, pass);
    warm = new Map();
    for (const c of contacts) if (c.key) warm.set(c.key, { n: c.impulse, t: c.tangent });
    for (let pass = 0; pass < POSITION_ITERATIONS; pass++) correctPositions(bodies, pass);
    tick += 1; // time is always derived as tick * DT, never accumulated
    return snapshot();
  }

  reset();
  return Object.freeze({ step, reset, snapshot });
}

