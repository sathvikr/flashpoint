'use strict';
// World coordinates are in stage units. Combat and input buffer durations are 60 Hz ticks.
const clamp = (v, a, b) => Math.max(a, Math.min(v, b)),
  lerp = (a, b, k) => a + (b - a) * k;
const sign = (x) => (x < 0 ? -1 : 1),
  random = (n) => Math.random() * n;
const names = ['Minato', 'Whis', 'Sasuke', 'Itachi', 'Obito', 'Madara'],
  colors = ['#ffbf38', '#70efff', '#ae92ff', '#f05356', '#ff9343', '#c0afff'];
const meterName = (id) => (id === 1 ? 'Ki' : 'Chakra');
const GRAB_CONTACT = 10,
  GRAB_END = 27;
const DASH_TICKS = 11,
  DOUBLE_CONTACT = 160,
  CHARGE_RATE = 20;
const GUARD_DASH_TICKS = 14,
  ARC_TICKS = 22,
  TIRED_TICKS = 42,
  THROW_TICKS = 46;
const grabReach = (id, sixPaths = false) =>
  sixPaths && id === 5 ? 630 : sixPaths && id === 4 ? 370 : id === 0 ? 295 : 204;
const guarding = (f) => f.mode === 'guard' || f.mode === 'guardDash';
// Input, simulation and the online packet validator must agree on every seat.
const guardDashFighter = (id, chronos) =>
  id === 0 || (id === 1 && chronos) || id === 2 || id === 5;
// Camera cuts, poses and the name brush share the same simulation clock.
const ENTRANCE_TICKS = 29;
function openingSeat(b) {
  if (!b.intro || b.kind === 2 || b.round !== 1 || b.time >= 2 * ENTRANCE_TICKS) return -1;
  return b.time < ENTRANCE_TICKS ? 0 : 1;
}
// Stage units per tick, in roster order. Dash timing and recovery stay shared.
const movement = [
  { run: 9.25, dash: 48, retreat: 34 },
  { run: 11.1, dash: 56, retreat: 40 },
  { run: 9.25, dash: 44, retreat: 34 },
  { run: 9.25, dash: 46, retreat: 34 },
  { run: 9.25, dash: 46, retreat: 34 },
  { run: 9.1, dash: 46, retreat: 34 },
];
const STAGE_HALF = 1480,
  START_X = 417,
  BASE_ZOOM = 0.73;
const STAGE_DEPTH = 960;
const depthLimit = (z) => clamp(z, -STAGE_DEPTH, STAGE_DEPTH);
// A one-bit difference in a normalized axis can change a flank decision,
// then every subsequent CPU roll. Combat coordinates are stage-bounded,
// so all peers can use the same sequence of operations without rescaling.
// Narrow transcendental results where they enter the simulation, before
// any comparisons. The camera and rendering keep native precision.
const combatScalar = (n) => Math.round(n * 1e10) / 1e10;
const combatGeometry = {
  hypot: (x, z, y = 0) => Math.sqrt(x * x + z * z + y * y),
  sin: (angle) => combatScalar(Math.sin(angle)),
  cos: (angle) => combatScalar(Math.cos(angle)),
  atan2: (y, x) => combatScalar(Math.atan2(y, x)),
  pow: (base, power) => combatScalar(Math.pow(base, power)),
};
const separation = (a, b, geometry = Math) => geometry.hypot(a.x - b.x, a.z - b.z);
// A projected hit can empty the visible bar down to its last sliver, never score a KO.
const apparentHP = (f) => Math.max(Math.min(1, f.hp), +(f.hp - (f.illusionDamage || 0)).toFixed(2));
const TAG_REACH = 177;
const canTag = (a, b, geometry) =>
  !a.id && separation(a, b, geometry) <= TAG_REACH && Math.abs(a.y - b.y) < 114;
// The HUD's combo count lingers after a player can move freely. Restrict
// manual warps during live hit stun and linked attacks, not that display tail.
const inCombo = (a, b) =>
  a.hp > 0 &&
  b.hp > 0 &&
  a.mode !== 'down' &&
  b.mode !== 'down' &&
  (a.mode === 'hit' ||
    b.mode === 'hit' ||
    (a.link > 0 &&
      !!a.move &&
      (a.connected || ['kick', 'cross', 'finish', 'barrage'].includes(a.mode))) ||
    (b.link > 0 &&
      !!b.move &&
      (b.connected || ['kick', 'cross', 'finish', 'barrage'].includes(b.mode))));
const BLINK_TICKS = 3;
const DANCE_COST = 3,
  DANCE_DAMAGE = 3,
  DANCE_DEFENSE_COST = 12,
  DANCE_REACH = 800,
  DANCE_RELINK = 13;
const SPECIAL_STARTUP_INV = 14;
const danceTiming = [9, 10, 19, 217, 2, 0];
const REWIND_TICKS = 3 * 60,
  REWIND_DURATION = 24;
const REPRISE_TICKS = 48,
  REPRISE_COST = 15,
  PRISM_COST = 15,
  PRISM_SPAWN = 9,
  PRISM_DURATION = 180;
const prismNormals = [
  [1, 0], [0.5, Math.sqrt(3) / 2], [-0.5, Math.sqrt(3) / 2],
  [-1, 0], [-0.5, -Math.sqrt(3) / 2], [0.5, -Math.sqrt(3) / 2],
];
const SWAP_COST = 5,
  SWAP_COOLDOWN = 90,
  ILLUSION_TICKS = 180;
const GENJUTSU_TICKS = 6 * 60,
  PHANTOM_TICKS = 72,
  FALSE_SECURITY_TICKS = 6 * 60,
  SUPPRESSION_TICKS = 4 * 60;
const genjutsuChoices = ['jab', 'nova', 'shot'];
const genjutsuStates = ['genjutsu', 'phantom', 'falseSecurity', 'suppressed'];
const ANCHOR_TICKS = 7 * 60;
const KUNAI_TICKS = 30 * 60;
const PILLAR_RADIUS = 147;
const INSTINCT_MARGIN = 80; // Extra reach for sensing a miss, never for dealing damage.
const FLAME_SPEED = 31;
const DRAGON_RADIUS = 122;
const GATE_HEIGHT = 480;
const SHOT_RADIUS = 55,
  SHOT_LOW = 12,
  SHOT_HIGH = 249;
function projectileRadius(s, fallback = SHOT_RADIUS) {
  if (s.type === 'dragon') return DRAGON_RADIUS;
  if (s.type === 'vortex') return 109;
  return fallback;
}
// The wave is a moving arc. Gameplay, teleport previews and the renderer
// use the same dimensions in stage units, measured from its leading center.
function majesticProfile(age) {
  const t = clamp(age / 26, 0, 1);
  const spread = t * (1.65 - 0.65 * t);
  const width = lerp(95, 930, spread);
  return { width, bow: width * 0.24, height: lerp(205, 540, spread), depth: lerp(72, 120, spread) };
}
function majesticContact(s, target, geometry, ticks = 0, y = target.y || 0) {
  const x = target.x - s.x,
    z = target.z - s.z;
  const speed = geometry.hypot(s.vx, s.vz);
  const { width, bow, height, depth } = majesticProfile(s.age + ticks);
  const lateral = (x * s.vz - z * s.vx) / (speed * width);
  if (Math.abs(lateral) > 1) return false;
  const along = (x * s.vx + z * s.vz) / speed - ticks * speed;
  const floor = s.y - 164;
  const offset = along + bow * lateral ** 2;
  // The first update advances before testing contact. Include the starting
  // position so the wave cannot skip someone standing right against Madara.
  const trail = s.age + ticks === 1 ? speed : 0;
  return (
    offset >= -depth - trail && offset <= depth &&
    y < floor + height * (1 - 0.32 * lateral ** 2) &&
    y + SHOT_HIGH > floor
  );
}
function majesticCrossing(s, p, height, first, last, geometry) {
  for (let t = first; t <= last; t++) if (majesticContact(s, p, geometry, t, height)) return true;
  return false;
}

const pillarHits = [12, 21, 30, 39];
const onStage = (x) => clamp(x, -STAGE_HALF, STAGE_HALF);
const specials = ['super', 'barrage', 'nova', 'susanoo', 'kirin', 'inferno', 'prison'];
// Preserve the existing I / W+I / S+I / W+O codes on the wire. Both
// seats interpret those buttons under the rules negotiated for this room.
const sasukeButtons = { super: 'inferno', barrage: 'susanoo', nova: 'prison', susanoo: 'super' };
const PRISON_RADIUS = 215, PRISON_TICKS = 222;
const prisonCues = {
  0: 'warp', 34: 'charge', 76: 'heavy', 94: 'blackfire', 132: 'susanoo',
  160: 'swordrush', 177: 'heavy', 190: 'meteor', 199: 'blast',
};
// Fixed I, W+I and S+I prices. Older rooms retain the per-move values
// below. Flash Dance still spends DANCE_COST on each pass separately.
const SPECIAL_COST = { super: 30, barrage: 30, nova: 50 };
const KI_COST = {
  pull: 15,
  inferno: 50,
  prison: 75,
  super: 50,
  barrage: 50,
  nova: 50,
  amaterasu: 25,
  susanoo: 75,
  kirin: 50,
};
const LIMBO_RESERVE = 1,
  LIMBO_DURATION = 12 * 60,
  LIMBO_RECHARGE = 6 * 60,
  SHIFT_RECOVERY = 90;
const LIMBO_COST = { fan: 25, step: 5 };
// All three strikes share one recovery. Store the timing and the footprint
// together so each warning ring describes the corresponding hit exactly.
const cleaveMove = [24, 29, 53, 1180, 25, 0];
const meteorMoves = [
  [28, 30, 80, 540, 10, 0],
  [41, 43, 80, 580, 10, 0],
  [54, 56, 80, 650, 14, 0],
];
const PUSH_COST = 15,
  PUSH_RADIUS = 430,
  PUSH_RECOVERY = 60;
const KIRIN_TICKS = 360,
  KIRIN_RADIUS = 221;
const enders = { brand: 'burial', lift: 'fireball', snare: 'planet' };
const airRoute = { air: 'arc', arc: 'wheel', wheel: 'dive' };
// Visual gait is sampled independently from the distance counter used
// for seeded dust events in 2.1. Each snapshot owns an immutable sample.
const footwork = Symbol('footwork');
const easeUnit = (u) => ((u = clamp(u, 0, 1)), u * u * (3 - 2 * u));
function travelSample(f, other, geometry = Math) {
  const stride = f[footwork];
  const moving = f.mode === 'run';
  if (!moving && f.mode !== 'idle') {
    f[footwork] = null;
    return;
  }
  const x = f.x - f.lastX,
    z = f.z - f.lastZ;
  const speed = geometry.hypot(x, z);
  const gap = separation(f, other, geometry);
  const near = 1 - easeUnit((gap - 100) / 163);
  // Ground control applies 41% of the velocity difference per tick,
  // retaining 81% after motion. Normalize by that steady-state speed.
  const pace = speed / ((movement[f.id].run * 0.41) / (1 - 0.59 * 0.81));
  const exertion = easeUnit((pace - 0.31) / 0.63);
  // Take short, guarded steps for the last body length. A stationary
  // fighter displaced by contact takes a real supporting step backwards.
  const run = moving ? exertion * (1 - near) : 0;
  const shuffle = easeUnit((speed - 0.22) / 3.25);
  const length = lerp(153, f.id === 1 ? 317 : 278, run);
  const step = shuffle ? Math.min(0.065, speed / length) : 0;
  const old = stride?.phase ?? 0.425;
  const yaw = speed > 0.2 ? geometry.atan2(x, z) : (stride?.yaw ?? 0);
  f[footwork] = {
    phase: (old + step) % 1,
    step,
    yaw,
    length,
    run,
    shuffle,
    near,
    speed: Math.min(1, pace),
  };
}
const fieldRadius = 142;
const rushCommands = ['chakraDash', 'chakraRetreat'];
const dashCommands = ['dash', 'chase', 'evade', ...rushCommands];
const RUSH_COST = 10,
  RUSH_STOP = 105,
  RUSH_LIMIT = 40,
  RETREAT_TICKS = 14;
const ranged = ['shot', 'fan'];
// Simulation, choreography and camera share the same impact clock. A pass
// starts at disappearance. Its travel and recovery need not be symmetrical.
const flashPasses = [
  { blink: 1, hit: 7, angle: 0.56, gap: 172, height: 26, speed: 10, lift: -1 },
  { blink: 12, hit: 18, angle: 0.78, gap: 193, height: 48, speed: 10, lift: 1.25 },
  { blink: 23, hit: 30, angle: 0.68, gap: 183, height: 0, speed: 11, lift: 0 },
  { blink: 35, hit: 45, angle: 0.79, gap: 242, height: 169, speed: 12, lift: -7.1 },
];
const extensions = {
  // Light chain follow-ups, directional variants, projectiles and special attacks.
  cross: [7, 10, 24, 188, 6, 0],
  finish: [8, 11, 32, 195, 10, 0],
  rise: [7, 11, 28, 206, 8, 7],
  step: [10, 14, 36, 193, 9, 0],
  shot: [7, 8, 26, 0, 7, 0],
  fan: [11, 12, 39, 0, 5, 0],
  barrage: [7, 40, 62, 208, 6, 0],
  nova: [20, 25, 49, 209, 29, 0],
};
const FLIGHT_COST = 20;
const EYE_DURATION = 180,
  EYE_RANGE = 698;
const COUNTER_COST = 15,
  PAUSE_TICKS = 18,
  MIRROR_TICKS = 48;
const ONLINE_INPUT_DELAY = 3;
const canCounter = (f) =>
  f.id === 3 && f.mode === 'hit' && f.stun > 0 && f.hp > 0 && !f.tsuku && !f.veil && !f.flight;
const counterRange = (a, b, geometry) =>
  b.hp > 0 && b.mode !== 'down' && separation(a, b, geometry) <= EYE_RANGE;
const KAMUI_SHARED = 15 * 60,
  KAMUI_SOLO = 5 * 60;
// Forest Eruption uses half-width in place of forward reach. The line
// spans the entire playable floor, including the space behind the caster.
const forestMove = [9, 15, 30, 112, 10, 0];
const legacyForestMove = [9, 15, 30, 112, 15, 0];
const isForestMove = (move) => move === forestMove || move === legacyForestMove;
function inForest(point, body, margin = 0) {
  const cross = (body.x - point.x) * point.line.z - (body.z - point.z) * point.line.x;
  return Math.abs(cross) <= forestMove[3] + margin && body.y < 640 + margin;
}
const RIFT_COST = { fan: 15, step: 20, super: 25, absorb: 50, barrage: 50, nova: 75 };
const vanished = (f) => !!(f.flight || f.riftEscape);
const outOfReach = (f) => !!(f.phaseTicks || f.riftEscape);
// Commands are already resolved here. Sasuke's 'super' is Chidori
// on W+O, so map only his three actual I moves back to their slots.
const sasukeSlots = { inferno: 'super', susanoo: 'barrage', prison: 'nova' };
function costOf(id, key, battle) {
  if (id === 1 && battle?.timeKit && key === 'fan') return PRISM_COST;
  const slot = id === 2 ? sasukeSlots[key] : key === 'absorb' ? 'barrage' : key;
  const price = battle?.specialTiers && battle.stormKit ? SPECIAL_COST[slot] : undefined;
  if (id === 4) {
    if (battle?.realm && slot === 'barrage') return 0;
    return (price ?? RIFT_COST[key] ?? 0) * (battle?.realm ? 0.5 : 1);
  }
  if (price !== undefined) return price;
  if (id === 1 && key === 'nova') return 90;
  if (id === 5) return LIMBO_COST[key] ?? KI_COST[key];
  if (id === 3 && key === 'nova') return 75;
  if (id === 3 && key === 'super') return 25;
  if (id === 2 && battle?.stormKit && key === 'susanoo') return 50;
  return KI_COST[key];
}
const lightFollow = { jab: 'kick', kick: 'cross', cross: 'finish' };
const chainTiming = [6, 10, 26, 260, 4, 0];
const endTiming = [11, 13, 35, 290, 12, 0];
const kits = [
  // startup, last active, recovery end, reach, damage, horizontal momentum
  {
    ...extensions,
    barrage: [7, 47, 67, 208, 6, 0],
    tag: [5, 8, 21, TAG_REACH, 0, 4.5],
    jab: [5, 8, 18, 151, 6, 5],
    kick: [9, 13, 30, 189, 8, 5],
    heavy: [14, 19, 38, 196, 15, 9],
    air: [4, 11, 21, 188, 9, 4],
    super: [13, 21, 43, 215, 28, 9],
  },
  {
    ...extensions,
    // Whis advances with his staff. The two rewinds have no hitbox.
    cross: [7, 10, 24, 236, 6, 6],
    finish: [9, 12, 32, 251, 10, 6],
    step: [1, 1, 19, 0, 0, 0],
    riposte: [5, 5, 23, Math.hypot(STAGE_HALF, STAGE_DEPTH) * 2, 12, 0],
    barrage: [12, 41, 62, PILLAR_RADIUS, 6, 0],
    nova: [1, 1, 34, 0, 0, 0],
    jab: [5, 9, 20, 152, 6, 4],
    kick: [9, 13, 30, 221, 8, 4],
    heavy: [16, 22, 41, 244, 15, 6],
    air: [5, 12, 24, 201, 9, 3],
    super: [16, 25, 49, STAGE_HALF * 2, 26, 0],
  },
  {
    ...extensions,
    jab: [5, 9, 19, 175, 6, 5],
    kick: [9, 13, 28, 207, 8, 5],
    cross: [7, 10, 24, 335, 6, 7],
    finish: [9, 12, 32, 362, 10, 7],
    heavy: [14, 19, 38, 408, 15, 7],
    rise: [7, 11, 28, 330, 8, 7],
    air: [5, 8, 22, 235, 7, 4],
    arc: [6, 9, 22, 249, 5, 4],
    wheel: [7, 10, 24, 252, 6, 4],
    dive: [9, 12, 34, 352, 12, 0],
    brand: [7, 9, 26, 330, 4, 6],
    lift: [7, 10, 29, 352, 4, 6],
    snare: [8, 10, 29, 392, 4, 0],
    burial: [11, 14, 40, 490, 9, 0],
    fireball: [12, 16, 39, 690, 11, 0],
    inferno: [13, 13, 42, 0, 26, 0],
    prison: [21, 23, 52, 1050, 50, 0],
    planet: [30, 33, 58, 529, 14, 0],
    pull: [9, 9, 28, 960, 0, 0],
    kirin: [34, 38, 67, 0, 35, 0],
    amaterasu: [13, 14, 32, 0, 0, 0],
    susanoo: [22, 33, 61, 590, 34, 0],
    step: [1, 1, 13, 0, 0, 0],
    shot: [7, 8, 24, 0, 8, 0],
    fan: [10, 11, 32, 0, 5, 0],
    super: [15, 22, 44, 216, 28, 0],
    barrage: [7, 47, 67, 216, 6, 0],
    nova: [14, 16, 45, 660, 10, 0],
  },
  {
    ...extensions,
    jab: [5, 8, 18, 162, 6, 5],
    kick: [8, 12, 28, 200, 8, 5],
    heavy: [13, 18, 36, 218, 15, 8],
    air: [5, 9, 22, 212, 8, 5],
    super: [12, 14, 32, 0, 0, 0],
    barrage: [14, 15, 37, EYE_RANGE, 0, 0],
    nova: [18, 33, 58, 545, 42, 0],
    blackfire: [0, 0, 0, 0, 18, 0],
  },
  {
    ...extensions,
    jab: [5, 8, 18, 162, 6, 5],
    kick: [8, 11, 25, 198, 7, 5],
    cross: [6, 9, 23, 202, 6, 4],
    finish: [9, 12, 31, 238, 9, 4],
    heavy: [11, 14, 33, 361, 14, 3],
    rise: [7, 11, 28, 224, 8, 6],
    air: [5, 8, 22, 219, 7, 4],
    arc: [6, 9, 22, 231, 5, 4],
    wheel: [7, 10, 24, 251, 6, 4],
    dive: [9, 12, 34, 312, 12, 0],
    shot: [7, 8, 24, 0, 8, 0],
    fan: [5, 6, 14, 0, 0, 0],
    super: [13, 15, 38, 0, 25, 0],
    absorb: [11, 14, 32, 214, 0, 3],
    nova: [20, 29, 48, 550, 38, 0],
  },
  {
    ...extensions,
    jab: [5, 8, 18, 171, 7, 5],
    kick: [8, 12, 26, 211, 8, 5],
    cross: [7, 10, 23, 235, 7, 5],
    finish: [9, 12, 31, 248, 10, 5],
    heavy: [14, 18, 37, 277, 15, 7],
    rise: [8, 11, 29, 235, 8, 6],
    air: [5, 10, 22, 213, 8, 5],
    shot: [7, 8, 25, 0, 7, 0],
    fan: [10, 10, 24, 0, 0, 0],
    step: [1, 1, 11, 0, 0, 0],
    repulse: [0, 0, 16, 0, 0, 0],
    super: [15, 16, 40, 0, 26, 0],
    barrage: [19, 21, 44, 253, 25, 0],
    nova: [28, 31, 57, 250, 34, 0],
  },
];
// Only these attack profiles changed in 3.18. Keep the original timings
// and power in kits for matches negotiated with an earlier client.
const balancedMoves = [
  { fan: [11, 12, 32, 0, 5, 0] },
  { riposte: [5, 5, 23, kits[1].riposte[3], 7, 0] },
  {},
  { jab: [5, 8, 18, 162, 8, 5], kick: [8, 12, 28, 200, 10, 5] },
  {},
  {},
];
class Actor {
  constructor(id, x, side) {
    if (id === 5) {
      this.limbo = [];
      this.limboCD = this.shiftCD = 0;
    }
    if (id === 4) {
      this.phaseTicks = this.riftEscape = 0;
      this.feint = false;
    }
    Object.assign(this, {
      id,
      x,
      // Combat aim stays locked to the opponent. Travel is a world-space
      // heading so the visual rig can turn freely without reversing controls.
      face: side,
      travelYaw: null,
      steering: null,
      pass: null,
      drift: null,
      stride: 0,
      strideStep: 0,
      [footwork]: null,
      side,
      y: 0,
      z: 0,
      vz: 0,
      vx: 0,
      vy: 0,
      hp: 100,
      red: 100,
      energy: 50,
      mode: 'idle',
      t: 0,
      stun: 0,
      inv: 0,
      guard: 0,
      combo: 0,
      link: 0,
      cd: 0,
      hidden: 0,
      // Actors are recreated on round start. Only a clean palm sets this.
      mark: false,
      notice: '',
      noticeTime: 0,
      barrier: 0,
      barrierCD: 0,
      swapCD: 0,
      storm: 0,
      illusion: 0,
      veil: null,
      flight: 0,
      eyeCD: 0,
      eyeRequest: false,
      counterUntil: -1,
      mindPause: 0,
      tsuku: 0,
      captiveDamage: 0,
      backpedal: false,
      guardLatch: false,
      pendingReveal: false,
      spent: 0,
      gained: 0,
      exposure: 0,
      route: '',
      stage: 0,
      finisher: false,
      dodge: 0,
      dodgeSide: 1,
      trainingRecovery: 0,
      rewindRequest: false,
      focusPoint: null,
      assistCD: 0,
      jumps: 0,
      slice: 0,
      tagged: false,
      queuedDir: 0,
      cancelDir: null,
      flash: 0,
      wait: 0,
      intent: 0,
      defend: 0,
      queue: '',
      followUps: [],
      ttl: 0,
      trail: [],
      lastHit: 0,
    });
  }
  set(m, keepTravel = false) {
    if (this.retreatPath) {
      delete this.retreatPath;
      this.drift = null;
    }
    if (this.chakraRush) delete this.chakraRush;
    if (this.comboRush) delete this.comboRush;
    if (this.freeSwing) delete this.freeSwing;
    if (this.chaseEscape) delete this.chaseEscape;
    if (this.raijinRoute) delete this.raijinRoute;
    if (this.grip) delete this.grip;
    if (this.cleave) delete this.cleave;
    if (this.meteors) delete this.meteors;
    if (this.dance) delete this.dance;
    if (this.mode === 'throw' || this.mode === 'caught') {
      delete this.thrower;
      delete this.throwCrossed;
    }
    if (this.mode === 'guardDash') delete this.stepLane;
    this.mode = m;
    if (this.rewound) delete this.rewound;
    if (this.staffGate) delete this.staffGate;
    if (this.id === 4) this.feint = false;
    if (this.nearUntil) delete this.nearUntil;
    if (!keepTravel && !['run', 'guard', 'idle', 'jump'].includes(m)) {
      this.steering = this.drift = this.pass = null;
    }
    this.broken = false;
    if (m !== 'chain') {
      this.stage = 0;
      this.route = '';
      this.finisher = false;
      if (this.recallPoint) delete this.recallPoint;
    }
    this.t = 0;
    this.used = false;
    this.connected = false;
    this.tagged = false;
    this.slice = 0;
    this.approach = null;
    this.pursuit = false;
  }
  // Only the visual rig disappears during the travelling flash. Collision,
  // camera tracking and arrival remain tied to the actual dash path.
  get flashStep() {
    if (this.mode === 'guardDash' && this.stepLane?.arc)
      return !this.id && this.t >= 3 && this.t < 16;
    return this.id === 0 && this.mode === 'dash' && !this.tagged && this.t >= 1 && this.t < 8;
  }
  get move() {
    if (this.cleave) return cleaveMove;
    if (this.meteors) return meteorMoves[this.slice];
    if (this.mode === 'dance') return danceTiming;
    if (this.mode === 'chain') return this.finisher ? endTiming : chainTiming;
    if (this.id === 4 && this.mode === 'nova' && this.focusPoint?.line)
      return this.balance318 ? forestMove : legacyForestMove;
    if (this.balance318 && balancedMoves[this.id][this.mode])
      return balancedMoves[this.id][this.mode];
    return kits[this.id][this.mode];
  }
  get contactTick() {
    if (this.mode === 'barrage' && this.id !== 3 && this.id !== 5)
      return this.id === 1 ? pillarHits[this.slice] : flashPasses[this.slice].hit;
    return this.move?.[0] ?? 0;
  }
  get airborne() {
    return this.y > 0;
  }
  get dir() {
    return this.face * (this.id === 1 ? -1 : 1);
  }
  get screenX() {
    // Follow the travelling light while the fighter is invisible.
    return this.hidden
      ? lerp(this.warpFrom, this.x, (BLINK_TICKS - this.hidden + 0.5) / BLINK_TICKS)
      : this.x;
  }
  get pose() {
    const m = this.mode,
      staff = this.id === 1,
      t = this.t;
    if (m === 'run' || m === 'dash')
      return staff ? (t < 4 ? 4 : t < 8 ? 5 : t % 24 < 20 ? 6 : 7) : 4 + (Math.floor(t / 4) % 4);
    if (m === 'barrage') {
      const offset = t - this.contactTick + 7;
      if (this.slice === 3)
        return staff ? (offset < 5 ? 29 : 31) : offset < 5 ? 29 : offset < 14 ? 30 : 31;
      return [16, 20, 24][this.slice] + (offset < 2 ? 0 : offset < 7 ? 1 : 2);
    }
    if (m === 'nova')
      return t < 8 ? 28 : t < 15 ? 8 : t < 19 ? 25 : t < 28 ? (staff ? 26 : 30) : 27;
    if (ranged.includes(m))
      return staff
        ? t < 5
          ? 28
          : t < this.move[0]
            ? 29
            : t < this.move[0] + 7
              ? 31
              : 30
        : t < 4
          ? 24
          : t < this.move[0]
            ? 25
            : t < this.move[0] + 6
              ? 18
              : 19;
    if (m === 'air') return t < 3 ? 8 : 9;
    if (m === 'guard') return 10;
    if (m === 'hit') return 11;
    if (m === 'down') return 12 + Math.min(3, Math.floor(t / 6));
    if (m === 'jump') return 8;
    if (this.move) {
      const [a, b, end] = this.move;
      const frame = t < a * 0.48 ? 0 : t < a ? 1 : t <= b + 3 ? 2 : 3;
      if (m === 'super' && staff) return t < a * 0.4 ? 28 : t < a * 0.75 ? 29 : t < a ? 30 : 31;
      return (
        ({
          tag: 16,
          jab: 16,
          kick: 20,
          heavy: 24,
          super: 28,
          rise: 20,
          step: 24,
          cross: 24,
          finish: staff ? 24 : 28,
        }[m] ?? 24) + frame
      );
    }
    return [0, 1, 0, 3, 2, 3][Math.floor(t / 9) % 6];
  }
}
// Only the opponent's location and visible pose are recorded. No health,
// resources, hitboxes or live input queues can be restored by playback.
// Symbols survive pose copies without changing the version 2.1 online
// checksum, which includes the oldest sample as a JSON object.
const replayJumps = Symbol('jump pose');
const replayDash = Symbol('guard dash pose');
function rewindSample(f, axis) {
  const { x, y, z, mode, t, face, travelYaw, stride, vy, slice, tagged, reaction } = f;
  return {
    x,
    y,
    z,
    mode,
    t,
    face,
    travelYaw,
    stride,
    vy,
    slice,
    tagged,
    reaction,
    [replayJumps]: f.jumps,
    [replayDash]: mode === 'guardDash' && f.stepLane?.arc
      ? { turn: f.stepLane.turn, drift: f.drift && { x: f.drift.x, z: f.drift.z } }
      : null,
    [footwork]: f[footwork],
    strideStep: f.strideStep,
    route: f.route,
    stage: f.stage,
    finisher: f.finisher,
    backpedal: f.backpedal,
    axis,
  };
}
// The path runs newest to oldest. Use the preceding simulation sample,
// not the previous rendered frame (which travels in reverse). Rebuild only
// the visual dash tangent, never the live steering target or attack state.
function setRewindPose(pose, path, index) {
  const sample = path[index], previous = path[index + 1] ?? sample;
  const dash = sample[replayDash];
  return Object.assign(pose, sample, {
    lastX: previous.x,
    lastZ: previous.z,
    stepLane: dash ? { arc: true, turn: dash.turn } : undefined,
    drift: dash?.drift ?? null,
  });
}
class Battle {
  constructor(kind, choice, difficulty, silent = false, rival = choice === 0 ? 1 : 0) {
    if (choice === rival || ![choice, rival].every((id) => Number.isInteger(id) && kits[id]))
      throw new RangeError('Choose two distinct fighters.');
    this.silent = silent;
    this.kind = kind;
    // The room handshake selects compatible rules for older 3.5 peers.
    this.guardSpacing = kind !== 3;
    this.timedKunai = true;
    this.rinneganSight = true;
    this.rinneganBreak = true;
    this.lockOnSteering = true;
    this.gravityKit = true;
    this.instinctCounter = true;
    this.instinctEvades = true;
    this.genjutsuKit = true;
    this.duelUpdate = true;
    this.illusoryDouble = true;
    this.revealCast = true;
    this.phaseOnHit = true;
    this.mirrorUpdate = true;
    this.kamuiUpdate = true;
    this.smartRaijin = true;
    this.raijinRoutes = true;
    this.forestLine = true;
    this.flashDance = true;
    this.guardKit = true;
    this.escapeKit = true;
    this.arcDash = true;
    this.flashPriority = true;
    this._balance318 = true;
    this.limboFour = true;
    this.limboCombat = true;
    this.limboHalfDamage = true;
    this.majesticWave = true;
    this.stablePhysics = kind === 3;
    this.limboPressure = true;
    this.chakraDash = true;
    this.zigzagRetreat = true;
    this.sixPaths = true;
    this.comboDash = true;
    this.doubleCharge = true;
    this.stormKit = true;
    this.specialTiers = true;
    this.spatialKit = true;
    this.instantBarrier = true;
    this.fullBarrier = true;
    this.chronos = true;
    this.foldKit = true;
    this.prismKit = true;
    this.finaleKit = true;
    this.longStamina = true;
    this.level = difficulty;
    this.choice = choice;
    this.rival = rival;
    this.score = [0, 0];
    this.round = 0;
    this.reset();
  }
  get geometry() {
    return this.stablePhysics ? combatGeometry : Math;
  }
  distance(a, b) {
    return separation(a, b, this.geometry);
  }
  get balance318() {
    return this._balance318;
  }
  set balance318(enabled) {
    this._balance318 = enabled;
    // Negotiation follows construction. Actor.move is also read directly by
    // the animator. Older peers checksum the original set of actor keys.
    for (const f of this.p) {
      if (enabled) f.balance318 = true;
      else delete f.balance318;
    }
  }
  reset() {
    this.round++;
    this.mirror = null;
    this.clock = 99 * 60;
    this.realm = 0;
    this.outside = null;
    this.p = [new Actor(this.choice, -START_X, 1), new Actor(this.rival, START_X, -1)];
    this.balance318 = this._balance318;
    this.axis = { x: 1, z: 0 };
    this.moveAxis = this.axis;
    this.settle = 0;
    this.fx = [];
    this.scars = [];
    this.shots = [];
    this.dummyShot = false;
    this.history = [];
    this.sinceRewind = 0;
    this.staffRecall = null;
    this.prism = null;
    this.rewind = null;
    this.anchors = [];
    this.nextRaijinId = 0;
    this.zones = [];
    this.focus = 0;
    this.zoom = BASE_ZOOM;
    this.impact = 0;
    this.impactSide = 0;
    this.beat = null;
    this.shake = 0;
    this.stop = 0;
    this.cut = 0;
    this.finale = null;
    this.planetAge = null;
    this.time = 0;
    this.ending = 0;
    this.intro = this.kind === 2 ? 24 : 99;
    this.flash = 0;
    this.win = -1;
    this.done = false;
    this.action = null;
    if (this.kind === 2) this.p[0].energy = 100;
    if (!this.silent) Sound.play('round');
  }
  swapCost() {
    return this.gravityKit ? SWAP_COST : 20;
  }
  piercesGenjutsu(target) {
    return this.rinneganSight && target.id === 2;
  }
  canBreakTsuku(f) {
    return this.rinneganBreak && this.piercesGenjutsu(f) && f.tsuku > 0 && f.hp > 0 && !this.ending;
  }
  releaseTsuku(f) {
    f.tsuku = f.ttl = f.stun = f.followUps.length = f.exposure = 0;
    f.set(f.airborne ? 'jump' : 'idle');
  }
  // One screen is shared in Versus and Training. Networked clients always
  // render their own view, even when the other seat is the host.
  seesDeception(f) {
    return this.kind === 1 || this.kind === 2 || this.p[this.localSeat ?? 0] === f;
  }
  clearGenjutsu(f) {
    delete f.genjutsu;
    delete f.phantom;
    delete f.phantomAxis;
    delete f.falseSecurity;
    delete f.falseBlades;
    delete f.suppressed;
    delete f.eyeChoice;
  }
  releaseSecurity(f) {
    delete f.falseSecurity;
    delete f.falseBlades;
    f.notice = 'ILLUSION BROKEN';
    f.noticeTime = 42;
    Sound.play('warp', this.pan(f.x));
  }
  // Never create an anchor for a fake blade. Recall recent landings as
  // immutable positions so a rollback can share this short history safely.
  rememberBlade(p) {
    const f = p.owner;
    if (!this.genjutsuKit || f?.id !== 0 || !this.p.some((r) => r.id === 2)) return;
    const point = { x: p.x, z: p.z, born: this.time, life: ANCHOR_TICKS, decoy: true };
    // Keep one blade lifetime of landings, regardless of volley size.
    const recent = (f.spentBlades || []).filter((p) => this.time - p.born <= ANCHOR_TICKS);
    f.spentBlades = [...recent, point];
    if (f.falseSecurity) f.falseBlades = [...(f.falseBlades || []), point];
  }
  blockedPower(f, key) {
    if (!f.suppressed) return false;
    if (f.id === 5) return ['fan', 'step', 'barrage'].includes(key);
    if (f.id === 4)
      return (
        key === 'fan' || key === 'step' || (!this.realm && ['barrage', 'absorb'].includes(key))
      );
    if (!f.id) return ['step', 'groundWarp', 'chase', 'barrage', 'dance', 'nova'].includes(key);
    return f.id === 3 && ['step', 'eyeCounter', 'barrage'].includes(key);
  }
  trapInGenjutsu(a, b) {
    this.clearGenjutsu(b);
    b.genjutsu = GENJUTSU_TICKS;
    b.set('hit');
    b.stun = 12;
    b.reaction = null;
    b.vx = b.vy = b.vz = b.ttl = b.combo = b.link = b.followUps.length = 0;
    b.cancelDir = null;
    a.ttl = a.followUps.length = 0;
    const ring = this.effect('illusion', b.x, b.y + 167, a.face, colors[2], 1, 20, b.z);
    ring.attackerId = a.id;
    ring.targetId = b.id;
    this.stop = 4;
    Sound.play('tsukuyomi', this.pan(b.x));
  }
  chooseGenjutsu(a, b, key) {
    // A confirmed cast has one free follow-up. Cancel only its own recovery.
    delete b.genjutsu;
    if (a.mode === 'nova') a.set(a.airborne ? 'jump' : 'idle');
    a.ttl = a.followUps.length = 0;
    if (key === 'nova') {
      b.falseSecurity = FALSE_SECURITY_TICKS;
      if (!b.id)
        b.falseBlades = (b.spentBlades || []).filter((p) => this.time - p.born <= ANCHOR_TICKS);
      return;
    }
    if (b.flight) {
      b.flight = 0;
      b.set('idle');
      b.vx = b.vy = b.vz = 0;
      b.guardLatch = false;
      this.effect('flock', b.x, b.y + 110, b.face, colors[3], 1, 18, b.z).actorId = b.id;
    }
    if (key === 'shot') {
      // Absolute Suppression dispels the double at the hidden body's position.
      if (this.rinneganBreak && b.veil) this.reveal(b, a);
      b.suppressed = SUPPRESSION_TICKS;
      if (b.riftAxis) this.endSolo(b);
      if (b.id === 4) b.phaseTicks = b.riftEscape = 0;
      b.dodge = 0;
      b.guardLatch = false;
      b.eyeRequest = false;
      if (b.id !== 1) b.cancelDir = null;
      if (b.ttl && this.blockedPower(b, b.queue)) b.ttl = 0;
      b.followUps = b.followUps.filter((q) => !this.blockedPower(b, q.press));
      if (
        (!b.id && (this.blockedPower(b, b.mode) || (b.mode === 'dash' && b.tagged))) ||
        (b.id === 1 && b.mode === 'riposte') ||
        (b.id === 4 && this.blockedPower(b, b.mode))
      ) {
        b.set(b.airborne ? 'jump' : 'idle');
        b.hidden = b.inv = b.vx = b.vz = 0;
      }
      if (!b.id) b.tagged = false;
      this.effect('suppression', b.x, b.y, a.face, colors[2], 1, 32, b.z).targetId = b.id;
      Sound.play('block', this.pan(b.x));
      return;
    }
    // The victim sees the apparent impact. Only the short lock is real.
    const span = this.distance(a, b);
    b.phantomAxis =
      span > 0.01
        ? { x: (b.x - a.x) / span, z: (b.z - a.z) / span }
        : { x: this.axis.x * a.face, z: this.axis.z * a.face };
    b.phantom = PHANTOM_TICKS;
    this.breakCombo(b);
    b.set(b.airborne ? 'jump' : 'idle');
    b.stun = b.inv = b.vx = b.vz = b.vy = b.dodge = b.hidden = b.flash = 0;
    b.cancelDir = b.reaction = null;
    b.eyeRequest = false;
    b.trail.length = 0;
    Sound.play('swordrush', this.pan(b.x));
  }
  advanceGenjutsu(f, status) {
    if (!f[status]) return;
    if (--f[status] === 0) {
      this.clearGenjutsu(f);
      return;
    }
    if (status === 'phantom' && f.phantom === PHANTOM_TICKS - 16 && this.seesDeception(f))
      Sound.play('blast', this.pan(f.x));
  }
  resolveGenjutsu(i, inputs) {
    const a = this.p[i],
      b = this.p[1 - i],
      input = inputs[i];
    const choice = a.eyeChoice || input.press;
    delete a.eyeChoice;
    if (
      !b.genjutsu ||
      (this.rinneganBreak && a.tsuku) ||
      !genjutsuChoices.includes(choice) ||
      input.guard ||
      a.stun ||
      a.mode === 'down' ||
      !a.hp ||
      !b.hp
    )
      return;
    this.chooseGenjutsu(a, b, choice);
    inputs[i] = { ...input, press: '' };
  }
  showTruth(f) {
    return (
      this.kind === 2 ||
      (this.kind !== 1 && this.p[this.localSeat ?? 0] === f) ||
      (f.id === 3 && this.p.some((rival) => this.piercesGenjutsu(rival)))
    );
  }
  roll(n) {
    // Local duels normally vary. A scripted replay can supply the same
    // seed as a room, so combat decisions repeat without seeding rendering.
    if (this.kind !== 3 && this.netSeed == null) return random(n);
    this.netSeed = (Math.imul(this.netSeed, 1664525) + 1013904223) >>> 0;
    return (this.netSeed / 4294967296) * n;
  }
  effect(type, x, y, dir, color, size = 1, life = 24, z = 0) {
    const fx = {
      type,
      x,
      y,
      z,
      dir,
      color,
      size,
      life,
      born: this.time,
      axis: this.axis,
      t: 0,
      seed: this.roll(1000),
    };
    this.fx.push(fx);
    return fx;
  }
  // Only the six newest marks can be visible. Use immutable records so
  // rollback can restore the old array without retriggering an impact or
  // drawing random numbers from the match seed.
  markFloor(point, radius, scorch = false) {
    const { x, z } = point;
    const kept = this.scars.filter(
      (s) => s.scorch !== scorch || this.geometry.hypot(s.x - x, s.z - z) > 64,
    );
    this.scars = [...kept.slice(-5), { x, z, radius, scorch, born: this.time }];
  }
  // A perpendicular flank or cross-up can leave an almost-zero dot
  // product. Give both peers the same tie-break as sign(0).
  projectionSign(dot) {
    return this.stablePhysics && Math.abs(dot) < 1e-8 ? 1 : sign(dot);
  }
  // The signed combat axis drives facing, knockback and hitboxes. It can
  // turn significantly in a single step at close range.
  direction(a, b) {
    if (a.riftAxis) return a.riftAxis.face;
    if (b.riftAxis) return -b.riftAxis.face;
    const axis =
      this.mirror && (a === this.mirror.copy || b === this.mirror.copy)
        ? this.mirror.axis
        : this.axis;
    return this.projectionSign((b.x - a.x) * axis.x + (b.z - a.z) * axis.z);
  }
  orient() {
    if (this.p[0].riftAxis || this.p[1].riftAxis) return;
    if (this.mirror) {
      const { copy, target } = this.mirror;
      const gap = this.distance(target, copy);
      if (gap >= 1) {
        const k = this.direction(target, copy) / gap;
        this.mirror.axis = { x: (copy.x - target.x) * k, z: (copy.z - target.z) * k };
      }
    }
    const [a, b] = this.p,
      span = this.distance(a, b);
    if (span < 1) return;
    const scale = this.direction(a, b) / span;
    this.axis = { x: (b.x - a.x) * scale, z: (b.z - a.z) * scale };
  }
  pan(x) {
    return clamp(((x - this.focus) * this.zoom) / 720, -1, 1);
  }
  frameFighters() {
    const [a, b] = this.p;
    const middle = (a.screenX + b.screenX) / 2;
    const radius = Math.abs(a.screenX - b.screenX) / 2;
    const top = Math.max(a.y + (a.id === 1 ? 308 : 255), b.y + (b.id === 1 ? 308 : 255));
    const close = clamp((START_X - radius) / 300, 0, 1);
    const dramatic = this.impact > 0 || specials.includes(a.mode) || specials.includes(b.mode);
    const desired = dramatic ? 1.02 : BASE_ZOOM + 0.12 * close * close * (3 - 2 * close);
    // Reserve room for an outstretched staff, camera shake, and the upper HUD.
    const fit = (offset) => Math.min(615 / (radius + 228 + offset), 450 / top);
    const limit = (z) => clamp(1820 - 640 / z, 0, 1180);
    const target = Math.min(desired, fit(0));
    // Lead a retreating dash, so the camera does not have to snap on arrival.
    const retreat = Math.abs(a.x - b.x) > 2 * radius;
    const goal = clamp(retreat ? (a.x + b.x) / 2 : middle, -limit(target), limit(target));
    const follow = lerp(this.focus, goal, retreat ? 0.24 : 0.12);
    const zoom = lerp(this.zoom, target, target < this.zoom ? 0.2 : 0.095);
    // After a long warp, let the camera pan before it pushes back into the fight.
    const safePush = Math.max(this.zoom, fit(Math.abs(middle - follow)));
    this.zoom = clamp(Math.min(zoom, fit(0), safePush), 0.35, 1.02);
    const allowance = Math.max(0, 615 / this.zoom - radius - 228);
    const bound = limit(this.zoom);
    this.focus = clamp(clamp(follow, middle - allowance, middle + allowance), -bound, bound);
    if (this.impact) this.impact--;
  }
  ai(a, b, double = false) {
    const d = this.distance(a, b),
      face = this.direction(a, b),
      attack = b.move,
      lv = double ? 1 : this.level;
    // Double and Limbo decisions run on both peers and replay from the match seed.
    const pick = (n = 1) => (double ? this.roll(n) : random(n));
    let press = '';
    const neutral = { dir: 0, depth: 0, press: '' };
    if (a.dance && !a.broken) return { ...neutral, dance: true };
    if (
      this.guardKit &&
      !double &&
      !a.stun &&
      !a.move &&
      !a.airborne &&
      (b.mode === 'tired' || (b.mode === 'guard' && b.guard > 23)) &&
      a.mode !== 'grab' &&
      d <= grabReach(a.id, this.sixPaths) &&
      b.t >= [18, 10, 5][lv] &&
      pick() < 0.13
    )
      return { ...neutral, guard: true, press: 'grab' };
    if (a.riftAxis || b.riftAxis) {
      if (a.energy < 85) return { ...neutral, charge: true };
      if (a.riftAxis && a.riftEscape < KAMUI_SOLO - 75) return { ...neutral, press: 'step' };
      return { ...neutral, walk: true, dir: Math.floor(this.time / 42) % 2 ? 1 : -1 };
    }
    if (a.tsuku || a.mindPause || a.phantom) return neutral;
    if (a.id === 2 && !a.stun && b.genjutsu) {
      const r = pick();
      return { ...neutral, press: r < 0.4 ? 'jab' : r < 0.72 ? 'shot' : 'nova' };
    }
    if (b.phantom && !a.move) {
      if (d > 150) return { ...neutral, dir: face };
      return b.phantom > 26 ? neutral : { ...neutral, press: 'jab' };
    }
    // A fooled CPU also trusts the projected resources and teleport points.
    if (a.falseSecurity && !a.stun && !a.move && !a.flight && a.wait <= 1) {
      if (a.falseBlades?.length && d > 260) return { ...neutral, press: 'step' };
      const key = a.id === 1 ? 'nova' : 'super';
      const cost = costOf(a.id, key, this);
      if (a.energy < cost && a.energy + 20 >= cost) return { ...neutral, press: key };
    }
    if (
      a.id === 5 &&
      a.stun === 7 &&
      this.pushWindow(a) &&
      !a.pushCD &&
      a.energy >= PUSH_COST &&
      d <= PUSH_RADIUS &&
      pick() < 0.24 + lv * 0.22
    )
      return { ...neutral, press: 'step' };
    if (a.id === 5 && !a.suppressed && !this.realm) {
      const s = this.limboTarget(a, b);
      if (
        s &&
        !a.shiftCD &&
        a.energy >= LIMBO_COST.step &&
        ((a.mode === 'hit' && a.stun === 7 && pick() < 0.24 + lv * 0.22) ||
          (!a.move && !a.stun && d > 550 && this.distance(s, b) < 200))
      )
        return { ...neutral, press: 'step' };
      if (
        !s &&
        !a.limboCD &&
        !a.move &&
        !a.stun &&
        d > 395 &&
        a.energy >= LIMBO_COST.fan &&
        a.wait <= 1
      )
        return { ...neutral, press: 'fan' };
    }
    if (this.gravityKit && a.id === 2) {
      if (a.mode === 'pull' && a.connected && a.t === 15 && !a.ttl)
        return { ...neutral, press: 'jab' };
      if (
        a.mode === 'hit' &&
        a.stun === 8 &&
        b.combo >= 2 &&
        !a.swapCD &&
        a.energy >= this.swapCost() &&
        pick() < 0.15 + 0.2 * lv
      ) {
        const press = this.swapTarget(a, b, 'rivalSwap')
          ? 'rivalSwap'
          : this.swapTarget(a, b, 'selfSwap')
            ? 'selfSwap'
            : 'step';
        return { ...neutral, press };
      }
    }
    if (
      a.id === 4 &&
      a.mode === 'hit' &&
      b.combo >= 2 &&
      a.stun === 7 &&
      (!this.kamuiUpdate || (!this.realm && !a.kamuiCD)) &&
      a.energy >= costOf(4, 'step', this) &&
      !a.suppressed &&
      pick() < 0.15 + 0.22 * lv
    )
      return { ...neutral, press: 'step' };
    if (a.flight) return { ...neutral, walk: true, depth: -1, press: a.flight >= 24 ? 'step' : '' };
    if (a.veil && !double) {
      // A CPU caster holds E independently of the double's own block decisions.
      const caster = this.illusoryDouble ? a.veil : a;
      return { ...neutral, walk: true, depth: -1, guard: --caster.defend > 0 };
    }
    // A double can block and attack, but cannot cast a second genjutsu.
    const canFool = !double;
    const useCounter = this.mirrorUpdate
      ? !this.mirror && !a.suppressed
      : !this.piercesGenjutsu(b) && counterRange(a, b, this.geometry);
    if (
      canCounter(a) &&
      b.combo >= 3 &&
      a.energy >= (useCounter ? COUNTER_COST : FLIGHT_COST) &&
      a.stun === 6 &&
      pick() < 0.18 + 0.18 * lv
    )
      return {
        ...neutral,
        press: useCounter ? 'eyeCounter' : 'step',
      };
    // Only risk charging at a distance, and release before an incoming shot.
    if (
      !double &&
      !b.tsuku &&
      d > 520 &&
      a.energy < (a.mode === 'charge' ? 50 : 21) &&
      ['run', 'idle', 'charge'].includes(a.mode) &&
      !b.move &&
      !this.shots.some((s) => s.owner === b && !s.evaded)
    )
      return { ...neutral, charge: true };
    if (b.tsuku && !a.move)
      return d > 145 ? { ...neutral, dir: face } : { ...neutral, press: 'jab' };
    if (--a.wait <= 0) {
      // Genjutsu delays only a CPU opponent's next decision. Both human
      // controllers retain their normal input timing, including online.
      a.wait = Math.floor(24 - 7 * lv + pick(13 - 3 * lv)) + Math.min(12, a.illusion);
      a.intent = d >= 192 ? face : d < 124 && pick() < 0.3 ? -face : 0;
      const r = pick();
      const incoming = this.shots.some(
        (s) => s.owner === b && !s.evaded && this.distance(s, a) < 550,
      );
      const pressure =
        (attack && b.t <= attack[1] && (d < 270 || specials.includes(b.mode))) || incoming;
      const clearField = a.mark && (this.anchors.length >= 2 || incoming);
      if (
        a.id === 1 &&
        a.energy >= costOf(1, 'nova', this) &&
        (a.mode === 'hit' ||
          (clearField && lv > 0) ||
          (pressure && this.history.length && this.distance(this.history[0], a) > 450)) &&
        r < 0.31 + 0.21 * lv
      )
        press = 'nova';
      else if (
        a.id === 1 &&
        (this.timeKit
          ? a.mode === 'hit' && a.energy >= REPRISE_COST && this.recoverable(a, true) > 0
          : pressure && !a.barrier && !a.barrierCD) &&
        r < 0.18 + 0.09 * lv
      )
        press = 'step';
      else if (
        pressure &&
        a.id === 2 &&
        !a.swapCD &&
        a.energy >= this.swapCost() &&
        r < 0.17 + 0.09 * lv
      )
        press = 'step';
      else if (pressure && r < 0.19 + 0.23 * lv)
        a.defend = (a.id === 3 && !double ? (this.duelUpdate && canFool ? 72 : 28) : 14) + pick(10);
      else if (a.id === 2 && a.storm && a.energy >= KI_COST.kirin && b.mode !== 'down' && r < 0.56)
        press = this.gravityKit ? 'kirin' : 'fan';
      else if (this.stormKit && a.id === 2 && a.energy >= costOf(2, 'prison', this) &&
        d <= kits[2].prison[3] && b.mode !== 'down' && !guarding(b) && r < 0.18)
        press = 'nova';
      else if (
        this.gravityKit &&
        a.id === 2 &&
        d > 310 &&
        !a.swapCD &&
        a.energy >= this.swapCost() &&
        r < 0.28 &&
        this.swapTarget(a, b, 'rivalSwap')
      ) {
        return { ...neutral, press: 'rivalSwap' };
      } else if (
        this.gravityKit &&
        a.id === 2 &&
        d > 240 &&
        d < 900 &&
        a.energy >= KI_COST.pull &&
        r < 0.42
      )
        press = 'fan';
      else if (a.id === 2 && a.energy >= costOf(2, 'susanoo', this) && d < 520 && r < 0.23)
        press = this.stormKit ? 'barrage' : 'susanoo';
      else if (this.stormKit && a.id === 2 && a.energy >= costOf(2, 'inferno', this) &&
        d >= 520 && d <= 1430 && r < 0.56)
        press = 'super';
      else if (a.id === 2 && a.energy >= 25 && d > 250 && d < 940 && r > 0.68 && !this.zones.length)
        press = 'amaterasu';
      else if (a.id === 3 && a.energy >= costOf(3, 'super', this) && d > 300 && r > 0.76 && !this.zones.length)
        press = 'super';
      else if (
        a.id === 4 &&
        !a.suppressed &&
        d < 185 &&
        !this.realm &&
        !a.kamuiCD &&
        a.energy >= costOf(4, 'absorb', this) &&
        r < 0.24
      )
        press = 'barrage';
      else if (
        a.id === 4 &&
        (d < 500 || (this.forestLine && r >= 0.24)) &&
        a.energy >= costOf(4, 'nova', this) &&
        r < 0.34
      )
        press = 'nova';
      else if (a.id === 4 && d > 370 && a.energy >= costOf(4, 'fan', this) && r < 0.24)
        press = 'fan';
      else if (
        this.flashDance &&
        !a.id &&
        r < 0.32 &&
        a.energy >= DANCE_COST &&
        this.anchors.some(
          (p) =>
            p.owner === a && (b.mark || this.distance(p, b) < (this.escapeKit ? DANCE_REACH : 350)),
        )
      )
        return { ...neutral, press: 'barrage', dance: true };
      else if (canTag(a, b, this.geometry) && !b.mark && r < 0.34 + 0.07 * lv) press = 'shot';
      else if (
        a.energy >= (this.specialTiers ? costOf(a.id, a.id === 2 ? 'inferno' : 'super', this) : 50) &&
        r < 0.21 + 0.096 * lv &&
        (a.id || b.mark || d < 260)
      ) {
        if (a.id === 1) press = pick() < 0.45 ? 'super' : 'barrage';
        else if (a.id === 2 && this.stormKit)
          press = d > 980 ? 'super' : d < 360 && a.energy >= KI_COST.super && pick() < 0.5 ? 'susanoo' : 'barrage';
        else if (a.id === 2)
          press =
            d > 980
              ? 'dash'
              : d < kits[2].nova[3] && !b.illusion && pick() < 0.34
                ? 'nova'
                : pick() < 0.5
                  ? 'super'
                  : 'barrage';
        else if (a.id === 5)
          press = (this.sixPaths ? d < cleaveMove[3] : d < 890 && a.limbo.length)
            ? 'barrage'
            : a.energy >= costOf(5, 'nova', this) && pick() < 0.5
              ? 'nova'
              : 'super';
        else if (a.id === 3)
          press =
            a.energy >= costOf(3, 'nova', this) && d < 460
              ? 'nova'
              : canFool && !a.eyeCD && d < 540
                ? 'barrage'
                : 'super';
        else if (!a.id && b.mark) {
          const count = a.energy >= costOf(0, 'nova', this) ? 3 : 2;
          press = ['super', 'barrage', 'nova'][Math.floor(pick(count))];
        } else press = 'super';
      } else if (b.mark && canTag(a, b, this.geometry) && (a.mode === 'tag' || r < 0.43))
        press = 'shot';
      else if (d < 192) press = r < 0.49 ? 'jab' : r < 0.85 ? 'heavy' : 'jump';
      else if (!a.id && b.mark && d > 220) press = 'chase';
      else if (!a.id && this.anchors.some((p) => p.owner === a) && d > 390 && r < 0.38)
        press = 'step';
      else if (d > 290 && r < 0.5) press = 'dash';
      else if (d > 230 && r < 0.84) press = r < 0.69 ? 'shot' : 'fan';
      else if (r > 0.89) press = 'jump';
    }
    if (
      a.move &&
      a.used &&
      a.t > a.move[1] &&
      ['jab', 'kick', 'cross'].includes(a.mode) &&
      pick() < 0.03 + 0.12 * lv
    )
      press = 'jab';
    if (a.airborne && d < 185 && a.y < 125 && a.vy < 0) press = 'jab';
    if (!a.ttl && !a.followUps.length && a.move) {
      if (a.id === 2 && a.mode === 'step' && a.t === 4) press = 'jab';
      else if (a.connected && a.t === a.move[0] + 1 && pick() < 0.61 + 0.17 * lv) {
        if (a.mode === 'finish' || (a.id === 3 && a.mode === 'cross'))
          press = ['rise', 'heavy', 'jab'][Math.floor(pick(3))];
        else if (
          ['jab', 'kick', 'cross', 'air'].includes(a.mode) ||
          (a.mode === 'chain' && !a.finisher) ||
          (a.id === 2 && (a.mode === 'rise' || enders[a.mode] || airRoute[a.mode]))
        )
          press = 'jab';
      }
    }
    // A short guard after repeated hits gives the CPU a way out of jab loops.
    if (
      a.stun === 2 &&
      a.mode === 'hit' &&
      b.combo >= 2 &&
      a.guard < 40 &&
      pick() < 0.1 + 0.26 * lv
    )
      a.defend = 13;
    const guard = a.defend > 0;
    if (guard) a.defend--;
    const depth =
      d > 270 && (this.shots.some((s) => s.owner === b) || this.time % 210 < 46)
        ? this.time % 420 < 210
          ? -1
          : 1
        : 0;
    if (this.blockedPower(a, press)) press = d < 170 ? 'jab' : 'dash';
    if (a.id === 4) {
      // Start swinging under E, then materialize between the first two beats.
      if (guard && d < 185 && !a.move) press = 'jab';
      if (a.feint && ['jab', 'kick', 'cross'].includes(a.mode) && a.t === a.move[1]) {
        press = 'jab';
        if (a.mode !== 'jab' || pick() < 0.63) a.defend = 0;
      }
      if (a.mode === 'fan' && a.t === 6) press = 'jab';
      return { dir: a.intent, depth, press, guard: a.defend > 0 };
    }
    // A running CPU's movement intention isn't a manual blade selection.
    const dir = this.smartRaijin && !a.id && press === 'step' ? 0 : a.intent;
    return { dir, depth, press: guard ? '' : press, guard };
  }
  buffer(a, input, combo) {
    if (a.mindPause || a.phantom || (this.rinneganBreak && a.tsuku)) return;
    if (a.riftAxis && input.press !== 'step') return;
    if (this.guardKit && (a.mode === 'tired' || a.mode === 'grab')) return;
    if (input.press === 'grab' || input.press === 'guardDash') {
      if (
        !this.guardKit ||
        a.flight ||
        a.airborne ||
        a.mode === 'down' ||
        (a.stun && !a.veil && !guarding(a)) ||
        (a.move && !a.veil)
      )
        return;
      a.followUps.length = 0;
      a.ttl = 14;
      a.queue = input.press;
      a.queuedDir = input.dir || 0;
      a.queuedDepth = input.depth || 0;
      return;
    }
    if (a.dance && !a.broken) {
      // A release during hit-stop still ends the loop. Preserve the
      // current paid swing and accept follow-ups even with W held.
      if (!input.dance && !a.dance.released && !(this.kind === 0 && a === this.p[1]))
        a.dance = { ...a.dance, released: true };
      if (input.press === 'rise') input = { ...input, press: 'jab' };
      if (input.press === 'barrage') input = { ...input, press: 'super' };
      if (input.press === 'step') {
        a.cancelDir = input.dir || 0;
        if (this.escapeKit) a.sealFallback = true;
        a.ttl = a.followUps.length = 0;
        return;
      }
    }
    if (this.blockedPower(a, input.press)) return this.refuse(a, 'SUPPRESSED');
    if (
      a.id === 2 &&
      genjutsuChoices.includes(input.press) &&
      !input.guard &&
      this.p.some((f) => f.genjutsu)
    ) {
      if (!a.stun) a.eyeChoice ??= input.press;
      return;
    }
    if (
      input.press === 'eyeCounter' ||
      (!this.mirrorUpdate && input.press === 'fan' && canCounter(a))
    ) {
      if (this.counterWindow(a)) a.eyeRequest = true;
      return;
    }
    if (a.veil) {
      if (!input.guard) a.pendingReveal = true;
      // Hit-stop can span the entire W+I tap. Store it on the hidden
      // fighter so it never becomes the double's next attack.
      if (this.revealCast && input.press === 'barrage') this.queueMove(a.veil, input);
      if (input.press === 'step') a.cancelDir = 0;
      return;
    }
    if (a.tsuku || a.mode === 'reform') return;
    if (input.press === 'groundWarp') {
      // A last-frame escape can arrive after recovery online. Never
      // reinterpret it as an ordinary warp or trigger a second jump.
      if (!a.id && a.hp > 0 && a.mode !== 'down' && !(a.mode === 'dash' && a.tagged)) {
        a.cancelDir = input.dir || 0;
        if (this.escapeKit) a.sealFallback = true;
        a.ttl = a.followUps.length = 0;
      }
      return;
    }
    if (a.id === 1 && this.timeKit && input.press === 'step') {
      if (!this.intro && !this.ending && a.hp > 0) a.repriseRequest = true;
      return;
    }
    if (a.id === 1 && input.press === 'nova') {
      // A nonlethal launch freezes the impact with Whis already down.
      // Preserve a single tap through that pause, even before he lands.
      if (!this.intro && !this.ending && a.hp > 0) a.rewindRequest = true;
      return;
    }
    // A cancel has its own slot so a quick press during hit-stop can't be
    // buried behind buffered jabs. Keep queued strikes for an offensive shield.
    if (a.id === 3 && input.press === 'step') {
      a.cancelDir = 0;
      return;
    }
    if (a.id === 2 && this.gravityKit && ['selfSwap', 'rivalSwap'].includes(input.press)) {
      if (a.hp && a.mode !== 'down') {
        a.cancelSwap = input.press;
        a.cancelDir = input.dir || 0;
        a.ttl = a.followUps.length = 0;
      }
      return;
    }
    if (input.press === 'step' || (!a.id && input.press === 'chase')) {
      if (a.mode === 'down') return;
      // Active shields cannot stack. In 3.35, a hit can consume the
      // shield early enough to recast during the original animation.
      const barrier = this.instantBarrier && a.id === 1;
      if (barrier && a.barrier) return;
      if (combo || a.id >= 2 || (barrier && a.mode === 'step')) {
        if (a.id === 2) {
          delete a.cancelSwap;
          a.ttl = a.followUps.length = 0;
        }
        a.cancelDir = input.dir || 0;
        if (this.escapeKit && !a.id) a.sealFallback = input.press === 'step';
        return;
      }
    }
    this.queueMove(a, input);
  }
  queueMove(a, input) {
    // A dash replaces the old string, but strikes entered *after* it
    // during hit-stop belong to the new string, in their original order.
    if (this.comboDash && input.press === 'chakraDash') a.followUps.length = 0;
    if (
      this.comboDash &&
      a.ttl &&
      a.queue === 'chakraDash' &&
      !a.stun &&
      ['jab', 'rise', 'heavy'].includes(input.press)
    ) {
      if (a.followUps.length < 6) a.followUps.push({ press: input.press, dir: input.dir });
      return;
    }
    // Keep quick taps ordered across hit-stop. Movement and defense can replace a pending route.
    const linking =
      ['chain', 'finish', 'air', 'pull', 'riposte'].includes(a.mode) ||
      ((a.id === 2 || a.id === 4) && (enders[a.mode] || airRoute[a.mode])) ||
      ['jab', 'kick', 'cross', 'step', 'rise', 'tag', 'shot', 'fan', 'dash'].includes(a.mode);
    const waiting =
      a.ttl &&
      (['jab', 'rise', 'jump', 'heavy'].includes(a.queue) ||
        (this.gravityKit && a.id === 2 && a.queue === 'fan'));
    if (input.press && linking && waiting && !dashCommands.includes(input.press) && !a.stun) {
      if (a.followUps.length < 6) a.followUps.push({ press: input.press, dir: input.dir });
      return;
    }
    if (!a.ttl && a.followUps.length) {
      if (input.press) a.followUps.push({ press: input.press, dir: input.dir });
      input = a.followUps.shift();
    } else if (input.press) a.followUps.length = 0;
    if (!input.press) return;
    a.queue = input.press;
    a.queuedDir = input.dir || 0;
    a.ttl =
      a.id === 2 && this.gravityKit && (a.mode === 'pull' || input.press === 'fan')
        ? 28
        : a.id === 2 && a.mode === 'fireball' && input.press === (this.gravityKit ? 'kirin' : 'fan')
          ? 32
          : a.mode === 'shot' && !a.id && input.press === 'shot'
            ? 25
            : 16;
  }
  blink(a, x, y = a.y, z = a.z) {
    // An instant move needs a seal, a kunai, or a confirmed melee link.
    if (a.id || !a.tagged || a.suppressed) return;
    const dest = onStage(x),
      height = clamp(y, 0, 201);
    const fx = this.effect('blink', a.x, a.y + 125, sign(dest - a.x), colors[a.id], 1, 17, a.z);
    fx.attackerId = a.id;
    fx.attack = a.mode;
    fx.slice = a.slice;
    fx.toZ = depthLimit(z);
    fx.toX = dest;
    fx.toY = height + 125;
    a.trail.push({ pose: a.pose, x: a.x, y: a.y, dir: a.dir, age: 0 });
    a.warpFrom = a.x;
    a.warpFromY = a.y;
    a.warpFromZ = a.z;
    a.z = fx.toZ;
    a.vz = 0;
    a.x = dest;
    a.y = height;
    a.vx = a.vy = 0;
    this.prismWarp(a);
    a.hidden = BLINK_TICKS;
    a.inv = Math.max(a.inv, BLINK_TICKS + 2);
    Sound.play('warp', this.pan(a.x));
  }
  beside(a, b, behind, gap = 128, y = b.y) {
    if (a.suppressed) return;
    let side = this.direction(b, a) * (behind ? -1 : 1);
    // Never squeeze a fighter offstage just to swap sides at a wall.
    const { x, z } = this.attackAxis(a);
    if (Math.abs(b.x + x * side * gap) > STAGE_HALF || Math.abs(b.z + z * side * gap) > STAGE_DEPTH)
      side = -side;
    this.blink(a, b.x + x * side * gap, y, b.z + z * side * gap);
    a.face = -side;
  }
  // Pick an open sector around the target rather than alternating the same
  // two coordinates. At the edge try the reverse arc, then a shorter step.
  flashPass(a, b, pass) {
    const side = this.direction(a, b);
    const axis = this.attackAxis(a);
    const base = this.geometry.atan2(axis.z, axis.x);
    const hand = a.side;
    const candidates = [hand * pass.angle, -hand * pass.angle, hand * 0.22, -hand * 0.22, 0];
    let best;
    for (const flip of [1, -1]) {
      for (const theta of candidates) {
        const dx = this.geometry.cos(base + theta) * side * flip,
          dz = this.geometry.sin(base + theta) * side * flip;
        const x = onStage(b.x + dx * pass.gap),
          z = depthLimit(b.z + dz * pass.gap);
        const space = this.geometry.hypot(b.x - x, b.z - z);
        const score = Math.min(space, pass.gap) - 0.02 * Math.abs(dx) - (flip < 0 ? 13 : 0);
        if (!best || score > best.score + 1) best = { x, z, score, space };
        if (space > pass.gap - 0.01) break;
      }
      if (best.space > pass.gap - 0.01) break;
    }
    this.blink(a, best.x, b.y + pass.height, best.z);
    a.face = this.direction(a, b);
    a.vy = pass.lift;
    a.approach = {
      speed: Math.max(0, Math.min(pass.speed, (best.space - 105) / (pass.hit - pass.blink + 1))),
      hit: pass.hit,
    };
    this.orient();
  }
  shoot(a, b, mode) {
    // Untargeted throws stay in the outside arena and follow its fixed heading.
    if (b.riftAxis) {
      const { x, z, face } = b.riftAxis;
      b = { x: a.x - x * face * 900, z: a.z - z * face * 900, y: 0, id: b.id };
    }
    const shuriken = this.gravityKit && a.id === 2 && mode === 'shot';
    const assist = mode === 'assist',
      dir = this.direction(a, b),
      x = assist ? onStage(a.x - this.axis.x * dir * 118) : a.x,
      z = assist ? depthLimit(a.z - this.axis.z * dir * 118) : a.z,
      range = Math.max(0.01, this.geometry.hypot(b.x - x, b.z - z)),
      dx = (b.x - x) / range,
      dz = (b.z - z) / range;
    const height = assist ? 158 : a.id === 1 ? 208 : 164;
    const y = height + a.y;
    if (assist) {
      const echo = this.effect('echo', x, a.y, dir, colors[a.id], 1, 26, z);
      echo.id = a.id;
      a.assistCD = 360;
    }
    // The middle shot still tracks the full initial line. The outer
    // blades diverge across the floor and stick at staggered distances.
    const vortex = (a.id === 4 || a.id === 5) && mode === 'super';
    const dragon = this.spatialKit && mode === 'inferno';
    const wave = (!dragon && mode === 'inferno') || (this.majesticWave && a.id === 5 && vortex);
    const fireType = dragon ? 'dragon' : wave ? 'majestic' : a.id === 5 && vortex ? 'vortex' : null;
    const speed =
      mode === 'blackfire' ? 26 : fireType || vortex ? FLAME_SPEED : [40, 26, 34, 37, 43, 37][a.id];
    const slope = (b.y + 137 - y) / Math.max(90, range);
    const pitch = dragon ? clamp(slope, -0.25, 0.35) : clamp(slope, -0.55, 0.55);
    const angles = mode !== 'fan' ? [0] : a.id ? [-0.235, 0, 0.235] : [-0.76, -0.34, 0, 0.34, 0.76];
    for (const theta of angles) {
      const overlap = (dragon || wave) && range <= 0.01;
      const ux = overlap
        ? this.axis.x * dir
        : dx * this.geometry.cos(theta) - dz * this.geometry.sin(theta);
      const uz = overlap
        ? this.axis.z * dir
        : dz * this.geometry.cos(theta) + dx * this.geometry.sin(theta);
      const scatter = !a.id && theta !== 0;
      const reach = scatter
        ? Math.abs(theta) > 0.5
          ? clamp(range * 0.68, 340, 640)
          : clamp(range * 1.13, 530, 1190)
        : range + 315;
      const flight = Math.max(1, Math.ceil((reach - 70) / speed));
      const spawn = { x: x + ux * 70, z: z + uz * 70, y };
      if (this.prism && this.prismKit) {
        // The launch offset itself can clear a wall at point-blank range.
        if (a.id !== 1 && this.blockAtPrism(a, spawn, y)) continue;
        if (a.id === 1)
          this.openPrism({ x, z, y }, { x: b.x, z: b.z, y: y + pitch * range }, speed);
      }
      this.shots.push({
        id: a.id,
        ...spawn,
        vx: ux * speed,
        vz: uz * speed,
        vy: wave ? 0 : scatter ? -y / flight : speed * pitch,
        age: 0,
        assist,
        owner: a,
        mode,
        ...(fireType ? { type: fireType } : {}),
        ...(a.id === 4 ? { type: vortex ? 'vortex' : 'lance', feint: !!a.phaseTicks } : {}),
        ...(shuriken ? { shuriken } : {}),
        ...(this.illusoryDouble && a.veil ? { illusory: true } : {}),
        ...(this.instinctEvades && b.id === 1 && mode === 'fan' ? { volley: this.time } : {}),
        plantAt: (!a.id && !assist) || shuriken ? flight : Infinity,
        damage: assist ? 6 : kits[a.id][mode][4],
      });
    }
    if (!wave && !dragon) Sound.play(a.id ? 'swing' : 'kunai', this.pan(x));
  }
  plant(s) {
    if ((s.id && !s.shuriken) || s.assist || !s.owner.hp) return;
    const blade = {
      x: onStage(s.x),
      z: depthLimit(s.z),
      owner: s.owner,
      born: this.time,
    };
    // Each landing gets its own lifetime, even at the same spot.
    if (s.shuriken) blade.shuriken = true;
    if (s.shuriken || this.timedKunai)
      blade.life = this.duelUpdate && !s.shuriken ? KUNAI_TICKS : ANCHOR_TICKS;
    this.anchors.push(blade);
    this.effect('dust', blade.x, 4, 1, colors[s.id], 0.36, 12, blade.z);
  }
  breakWave(s) {
    if (s.type === 'dragon') {
      const fx = this.effect('dragonWake', s.x, s.y, 1, '#ff7215', 1, 16, s.z);
      Object.assign(fx, { vx: s.vx, vy: s.vy, vz: s.vz, age: s.age });
      return;
    }
    // Finish the roll in the effects layer without leaving a second hitbox.
    const fx = this.effect('majesticWake', s.x, s.y, 1, '#ff7816', 1, 27, s.z);
    Object.assign(fx, { vx: s.vx, vz: s.vz, age: s.age });
    if (s.mode === 'inferno') fx.inferno = true;
  }
  projectiles() {
    this.shots = this.shots.filter((s) => {
      const a = s.owner,
        b = this.targetFor(a, this.p[a === this.p[0] ? 1 : 0]);
      const wave = s.type === 'majestic';
      const flame = s.mode === 'blackfire' && s.id === 3;
      if (flame && s.age < 19 && !s.evaded && !vanished(b)) {
        const d = Math.max(1, this.distance(b, s));
        s.vx = lerp(s.vx, (26 * (b.x - s.x)) / d, 0.19);
        s.vz = lerp(s.vz, (26 * (b.z - s.z)) / d, 0.19);
        s.vy = clamp((b.y + 125 - s.y) * 0.22, -9, 9);
      }
      if (s.id === 3 && s.mode === 'fan' && !s.bounced) {
        if (Math.abs(s.x + s.vx) > STAGE_HALF) {
          s.vx *= -1;
          s.bounced = true;
        }
        if (Math.abs(s.z + s.vz) > STAGE_DEPTH) {
          s.vz *= -1;
          s.bounced = true;
        }
      }
      if (a.id !== 1 && this.prism &&
          this.blockAtPrism(s, { x: s.x + s.vx, z: s.z + s.vz }, s.y)) return false;
      s.x += s.vx;
      s.z += s.vz;
      s.y += s.vy;
      s.age++;
      // Don't let a wide flame or a blade's contact radius reach through
      // a panel before the center of the projectile gets there.
      const screened = b.id === 1 && this.prismWall(s, b);
      if (
        !screened &&
        !s.evaded &&
        !b.flight &&
        !b.riftAxis &&
        !b.inv &&
        b.mode !== 'down' &&
        b.hp > 0 &&
        (wave
          ? majesticContact(s, b, this.geometry)
          : this.distance(s, b) <= projectileRadius(s) &&
            s.y >= b.y + SHOT_LOW &&
            s.y <= b.y + SHOT_HIGH)
      ) {
        const result = this.strike(a, b, [0, 0, 0, 0, s.damage], s.mode, s);
        if (result === 'reflected') return true;
        // A dodge lets the object pass. It cannot hit twice on the way out.
        if (result !== 'dodge') {
          if (wave || s.type === 'dragon') this.breakWave(s);
          if (s.shuriken) this.plant(s);
          if (flame && result !== 'blocked') this.blackFire(s, 3);
          if (s.mode === 'inferno' && result !== 'blocked') {
            // Ignite the contact point and let the launch resolve before
            // the first burn tick.
            this.blackFire(b);
            this.zones.at(-1).wait = 48;
            Sound.play('blackfire', this.pan(b.x));
          }
          return false;
        }
        s.evaded = true;
      } else if (
        !screened &&
        this.countEvades &&
        b.id === 1 &&
        !s.evaded &&
        !s.instinctPassed &&
        !s.feint &&
        !a.phaseTicks &&
        !a.tsuku &&
        !b.flight &&
        this.distance(s, b) <= (s.type === 'dragon' ? DRAGON_RADIUS : SHOT_RADIUS) + INSTINCT_MARGIN &&
        s.y >= b.y + SHOT_LOW - INSTINCT_MARGIN &&
        s.y <= b.y + SHOT_HIGH + INSTINCT_MARGIN &&
        // Only count a pass when the projectile has crossed Whis's line.
        (s.x - b.x) * s.vx + (s.z - b.z) * s.vz >= 0 &&
        this.recordInstinct(a, b, s.damage, false, s)
      ) {
        s.evaded = true;
      }
      // A wing can still be in the arena after the center passes the boundary.
      const arc = wave && majesticProfile(s.age);
      const overhang = wave ? arc.bow + arc.depth : 0;
      if (
        Math.abs(s.x) >
          STAGE_HALF + overhang + (wave ? (arc.width * Math.abs(s.vz)) / FLAME_SPEED : 0) ||
        Math.abs(s.z) >
          STAGE_DEPTH + overhang + (wave ? (arc.width * Math.abs(s.vx)) / FLAME_SPEED : 0) ||
        s.y <= 0 ||
        s.y > 550 ||
        s.age >= s.plantAt ||
        s.age > (flame ? 39 : 142)
      ) {
        if (wave || s.type === 'dragon') this.breakWave(s);
        if (flame) this.blackFire(s, 3);
        this.plant(s);
        return false;
      }
      return true;
    });
  }
  needMeter(a, cost, legacyChakra = false) {
    // Older clients include the exact notice in their network checksum.
    // The HUD can still localize that legacy unit without mutating it.
    const unit = this.guardKit ? meterName(a.id).toUpperCase() : legacyChakra ? 'CHAKRA' : 'KI';
    return 'NEED ' + cost + ' ' + unit;
  }
  refuse(a, text) {
    a.notice = text;
    a.noticeTime = 58;
    a.ttl = 0;
  }
  // The ring and the actual teleport use the same live candidates. Older
  // rooms still roll for a blade, so previewing one must never advance RNG.
  raijinPreview(a, direction = 0) {
    if (
      !this.smartRaijin ||
      a.id ||
      !a.hp ||
      a.mode === 'down' ||
      (this.guardKit && ['tired', 'grab', 'throw', 'caught'].includes(a.mode)) ||
      a.suppressed ||
      a.tsuku ||
      a.mindPause ||
      a.phantom ||
      this.ending ||
      this.intro ||
      this.rewind
    )
      return null;
    const rival = this.p[a === this.p[0] ? 1 : 0];
    return this.bladeTarget(a, a.cancelDir != null || inCombo(a, rival), a.cancelDir ?? direction);
  }
  // Project straight-line motion through the first few vulnerable frames
  // after a warp. A kunai is spent even on a bad landing, so prefer safety.
  exposedLanding(a, p, rival) {
    const height = p === a ? a.y : clamp((p.y || 0) - 105, 0, 201);
    const first = p === a ? 0 : BLINK_TICKS + 2;
    const last = 15;
    for (const zone of this.zones) {
      const rift = zone.type === 'rift';
      if (zone.id === a.id || zone.life - zone.age < first || zone.wait > last) continue;
      if (
        this.distance(zone, p) <= (rift ? 92 : fieldRadius) &&
        Math.abs((zone.y || 0) - height) <= (rift ? 163 : 94)
      )
        return true;
    }
    if (rival.focusPoint && !rival.broken) {
      if (
        isForestMove(rival.move) &&
        !rival.used &&
        rival.t <= forestMove[1] &&
        inForest(rival.focusPoint, { x: p.x, z: p.z, y: height })
      )
        return true;
      const radius =
        rival.id === 1 && rival.mode === 'barrage' && rival.t < 39
          ? PILLAR_RADIUS
          : rival.mode === 'amaterasu' && rival.t < 13
            ? fieldRadius
            : rival.mode === 'kirin' && rival.t < 38
              ? KIRIN_RADIUS
              : 0;
      if (radius && this.distance(rival.focusPoint, p) <= radius) return true;
    }
    return this.shots.some((s) => {
      if (s.owner === a || s.evaded || s.feint) return false;
      if (s.type === 'majestic') return majesticCrossing(s, p, height, first, last, this.geometry);
      const dx = p.x - s.x,
        dz = p.z - s.z;
      const end = Math.min(last, (s.plantAt ?? Infinity) - (s.age || 0));
      if (end < first) return false;
      const t = clamp((dx * s.vx + dz * s.vz) / Math.max(1, s.vx * s.vx + s.vz * s.vz), first, end);
      const y = (s.y ?? 137) + t * (s.vy || 0) - height;
      return (
        y >= SHOT_LOW &&
        y <= SHOT_HIGH &&
        this.geometry.hypot(dx - t * s.vx, dz - t * s.vz) < projectileRadius(s, 85)
      );
    });
  }
  canEscapeTag(a, b) {
    // A clean palm during a close exchange may reach through the small
    // knockback of the incoming blow. Don't target a hidden body.
    return (
      !a.id &&
      !b.mark &&
      b.hp > 0 &&
      !this.prismWall(a, b) &&
      !vanished(b) &&
      !b.phaseTicks &&
      !b.inv &&
      !b.barrier &&
      !guarding(b) &&
      b.mode !== 'down' &&
      (canTag(a, b, this.geometry) ||
        (a.mode === 'hit' && this.distance(a, b) <= 285 && Math.abs(a.y - b.y) < 160))
    );
  }
  placeEscapeSeal(a, b) {
    a.ttl = 0;
    if (this.canEscapeTag(a, b)) {
      b.mark = true;
      this.effect('seal', b.x, b.y + 195, this.direction(a, b), colors[0], 1, 24, b.z);
      Sound.play('kunai', this.pan(b.x));
      return;
    }
    if (a.groundSeal) return this.refuse(a, 'ON YOUR SEAL');
    // The field belongs to this arena. Keep it independent of consumable
    // weapons and immutable so predictions can restore an earlier frame.
    a.groundSeal = { x: a.x, z: a.z, y: 0, seal: true, born: this.time };
    a.notice = 'GROUND SEAL SET';
    a.noticeTime = 43;
    Sound.play('kunai', this.pan(a.x));
  }
  escapeTarget(a, planted, direct, groundOnly) {
    const rival = this.targetFor(a, this.p[a === this.p[0] ? 1 : 0]);
    const foe = rival.riftOrigin || rival;
    // Only a deliberate, safe single throw is an offensive exception.
    // Walking sideways must never override a panic escape or its preview.
    const pressure =
      groundOnly ||
      this.distance(a, foe) <= 355 ||
      (!rival.riftAxis && (rival.move || rival.mode === 'grab' || this.swapPressure(a, rival))) ||
      this.exposedLanding(a, a, rival);
    if (direct && !pressure && !this.exposedLanding(a, direct, rival)) return direct;
    if (a.groundSeal && this.distance(a, a.groundSeal) >= 85) planted.push(a.groundSeal);
    let best = null;
    let bestDistance = -1;
    let unsafe = true;
    for (const p of planted) {
      if (this.distance(a, p) <= 1) continue;
      const danger = this.exposedLanding(a, p, rival);
      if (!unsafe && danger) continue;
      const distance = Math.round(this.distance(p, foe) * 1000);
      if ((unsafe && !danger) || distance > bestDistance) {
        best = p;
        bestDistance = distance;
        unsafe = danger;
      }
    }
    return best || null;
  }
  raijinTarget(a, blades, direct, groundOnly) {
    const rival = this.targetFor(a, this.p[a === this.p[0] ? 1 : 0]);
    // Never use an unseen body as a position sensor through Kamui.
    const foe = rival.riftOrigin || rival;
    // A buffered ground escape can reach the host just after hit stun.
    // Cancelling our own confirmed string is still an offensive warp.
    const escaping = groundOnly && (!!a.dance || (!a.link && rival.mode !== 'hit'));
    const retreat =
      escaping ||
      (!rival.riftAxis && this.swapPressure(a, rival)) ||
      this.exposedLanding(a, a, rival);
    let best = null,
      high = -Infinity,
      unsafe = true;
    for (const p of blades) {
      const danger = this.exposedLanding(a, p, rival);
      // Keep U into S+U for catching a deliberate single throw in flight.
      if (!retreat && !danger && p === direct) return p;
      if (!unsafe && danger) continue;
      const range = this.distance(p, foe);
      // A close cross-up gives Minato a jab or a seal without another dash.
      const behind =
        range <= TAG_REACH && (p.x - foe.x) * (foe.x - a.x) + (p.z - foe.z) * (foe.z - a.z) > 0;
      const score = Math.round(retreat ? range : (behind ? 90 : 0) - Math.abs(range - 120));
      // A lone dangerous blade can still break a combo. Stable insertion
      // order resolves ties without a random draw on either peer.
      if ((unsafe && !danger) || score > high) {
        best = p;
        high = score;
        unsafe = danger;
      }
    }
    return best;
  }
  bladeTarget(a, groundOnly = false, direction = a.queuedDir) {
    const flying = groundOnly ? [] : this.shots.filter((s) => s.owner === a && !s.assist);
    const direct = flying.findLast((s) => s.mode === 'shot');
    if (!this.smartRaijin && direct) return direct;
    // Prefer a different destination over a blade directly underfoot.
    const planted = this.anchors.filter((p) => p.owner === a);
    // Only Minato aiming his own warp can select a remembered landing.
    // Sasuke's object swaps and other physical interactions see real blades.
    if (a.falseSecurity && a.falseBlades) planted.push(...a.falseBlades);
    if (this.escapeKit && this.smartRaijin && !a.id && !this.film)
      return this.escapeTarget(a, planted, direct, groundOnly);
    const blades = flying.concat(planted.filter((p) => this.distance(p, a) > 1));
    if (!blades.length) return planted[0] ?? null;
    // A/D explicitly select the leftmost or rightmost usable point
    // projected onto the current fight axis, even in a dangerous area.
    if (direction) {
      const axis = this.smartRaijin ? this.attackAxis(a) : this.axis;
      const score = (p) => (p.x * axis.x + p.z * axis.z) * direction;
      return blades.reduce((best, p) => (score(p) > score(best) ? p : best));
    }
    if (this.smartRaijin) return this.raijinTarget(a, blades, direct, groundOnly);
    return blades[Math.floor(this.roll(blades.length))];
  }
  flyToBlade(a, b, p) {
    // Remove only the selected blade, even if several landed together.
    const index = this.shots.indexOf(p);
    if (index !== -1) this.shots.splice(index, 1);
    else if (this.timedKunai) {
      const planted = this.anchors.indexOf(p);
      if (planted !== -1) this.anchors.splice(planted, 1);
    }
    a.set('dash');
    a.ttl = a.noticeTime = 0;
    a.tagged = true;
    this.blink(a, p.x, Math.max(0, (p.y || 0) - 105), p.z);
    a.face = this.direction(a, b);
    this.orient();
  }
  // Freeze a world-space escape lane at takeoff. Its immutable waypoints
  // survive rollback and keep an opponent's strafe from steering the dash.
  planRetreat(a, b) {
    const away = -this.direction(a, b);
    const axis = this.attackAxis(a);
    let dx = axis.x * away,
      dz = axis.z * away;
    const room = (pos, dir, limit) =>
      Math.abs(dir) < 1e-8 ? Infinity : (limit - pos * sign(dir)) / Math.abs(dir);
    const width = room(a.x, dx, STAGE_HALF),
      depth = room(a.z, dz, STAGE_DEPTH);
    let length = Math.min(width, depth);
    let endX = onStage(a.x + dx * length),
      endZ = depthLimit(a.z + dz * length);
    // With our back against a wall, continue down that wall toward its
    // open end. Clipping each step against it would erase the cuts.
    if (length < 540) {
      if (width <= depth) endZ = -sign(b.z) * STAGE_DEPTH;
      else endX = -sign(b.x) * STAGE_HALF;
      if (this.geometry.hypot(endX - a.x, endZ - a.z) < 540) {
        if (width <= depth) endZ = -endZ;
        else endX = -endX;
      }
      length = this.geometry.hypot(endX - a.x, endZ - a.z);
      dx = (endX - a.x) / length;
      dz = (endZ - a.z) / length;
    }
    const path = [{ x: a.x, z: a.z, t: 0 }];
    const reach = Math.min(410, length * 0.21);
    const speed = movement[a.id].retreat * 3.35;
    let side = 1;
    for (const [u, scale] of [
      [0.25, 1],
      [0.54, -0.92],
      [0.71, 0.64],
      [0.86, -0.43],
      [1, 0],
    ]) {
      const x = lerp(a.x, endX, u),
        z = lerp(a.z, endZ, u);
      const space = (s) => Math.min(room(x, -dz * s, STAGE_HALF), room(z, dx * s, STAGE_DEPTH));
      if (path.length === 1 && space(1) < Math.min(reach, space(-1))) side = -1;
      const turn = side * sign(scale);
      const offset = turn * Math.min(space(turn), reach * Math.abs(scale));
      const next = { x: onStage(x - dz * offset), z: depthLimit(z + dx * offset) };
      const prev = path[path.length - 1];
      next.t = prev.t + Math.max(3, Math.ceil(this.distance(prev, next) / speed));
      path.push(next);
    }
    return path;
  }
  followRetreat(a, b) {
    const path = a.retreatPath;
    const i = path.findIndex((p) => p.t > a.t);
    if (i < 0) return false;
    const from = path[i - 1],
      to = path[i];
    const progress = (a.t + 1 - from.t) / (to.t - from.t);
    const u = lerp(progress, easeUnit(progress), 0.38);
    const x = lerp(from.x, to.x, u) - a.x,
      z = lerp(from.z, to.z, u) - a.z;
    // A swap or forced displacement must not snap the fighter back.
    if (this.geometry.hypot(x, z) > 180) return false;
    this.drive(a, { x, z }, 1, this.attackAxis(a));
    a.face = this.direction(a, b);
    if (a.t === from.t && a.t && !a.airborne)
      this.effect('dust', a.x, 3, -a.face, colors[a.id], 0.86, 14, a.z).actorId = a.id;
    return true;
  }
  // The signed combat axis tracks the actual target, even through camera
  // turns. Do not let the held movement lane bend either rush sideways.
  advanceRush(a, b) {
    if (a.retreatPath) return this.followRetreat(a, b);
    const back = a.chakraRush < 0;
    if (a.t >= (back ? RETREAT_TICKS : RUSH_LIMIT)) return false;
    if (!back && b.riftAxis) return false;
    const remaining = this.distance(a, b) - RUSH_STOP;
    // At point blank, give the defender a few ticks to finish a queued
    // escape. Recompute the gap and direction on every tick of pursuit.
    if (!back && remaining <= 1 && a.t >= (a.comboRush ? 4 : 1)) return false;
    const speed = movement[a.id];
    const launch = Math.min(1, 0.45 + 0.25 * a.t);
    const travel = back
      ? speed.retreat * 2 * Math.min(launch, (RETREAT_TICKS - a.t) / 4)
      : Math.min(speed.dash * 2.2 * launch, Math.max(0, remaining), 30 + remaining * 0.45);
    a.face = this.direction(a, b);
    a.vx = a.face * a.chakraRush * travel;
    a.vz = 0;
    return true;
  }
  dash(a, b, key, dir, walking) {
    a.vz = 0;
    a.set('dash');
    a.ttl = a.noticeTime = 0;
    // A marked warp neither starts nor resets the ground dash cooldown.
    if (key === 'chase' && !a.id && b.mark && !vanished(b)) {
      a.tagged = true;
      this.beside(a, b, true, 124);
      return;
    }
    a.cd = 28;
    // The charging copy still needs to catch a blade or take a hit.
    a.inv = a.veil && this.duelUpdate ? 0 : 8;
    const retreat = key === 'evade' || key === 'chakraRetreat';
    let heading;
    if (rushCommands.includes(key)) {
      a.energy -= RUSH_COST;
      a.chakraRush = retreat ? -1 : 1;
      if (retreat && this.zigzagRetreat) a.retreatPath = this.planRetreat(a, b);
      this.advanceRush(a, b);
      heading = a.face * a.chakraRush;
    } else {
      if (walking && dir && !retreat) a.steering = this.moveAxis;
      heading = retreat ? -a.face : dir || a.face;
      const speeds = movement[a.id];
      a.vx = heading * (retreat ? speeds.retreat : speeds.dash);
    }
    if (!a.id || a.retreatPath) {
      const life = a.retreatPath ? a.retreatPath.at(-1).t + 10 : 16;
      const flash = this.effect(
        a.id ? 'retreatWake' : 'flashDash',
        a.x,
        a.y + 125,
        heading,
        colors[a.id],
        1,
        life,
        a.z,
      );
      if (a.chakraRush && this.zigzagRetreat) flash.chakraRush = true;
      if (a.retreatPath) {
        flash.zigzag = true;
        flash.actorId = a.id;
        flash.path = [];
      }
    }
    this.effect('dust', a.x, a.y + 4, heading, colors[a.id], 0.9, 15, a.z).actorId = a.id;
    Sound.play('dash', this.pan(a.x));
  }
  // Use the combat frame, including during hit-stop, for both the Rinnegan
  // markers and the exchange itself. Never use renderer state or randomness.
  swapPressure(a, b) {
    if (a.mode === 'hit') return true;
    if (b.mode === 'hit' || b.mode === 'charge' || a.connected) return false;
    const gap = this.distance(a, b);
    if (b.mode === 'dash') return b.vx * this.direction(b, a) > 0;
    if (b.move && !b.broken && b.t <= b.move[1] && !ranged.includes(b.mode))
      return gap < Math.max(310, b.move[3] + 180) || b.mode === 'barrage';
    if (b.mode !== 'run' || gap > 380) return false;
    return b.vx * this.direction(b, a) > 3;
  }
  swapTarget(a, b, kind, manual = 0) {
    const self = kind === 'selfSwap';
    if (!this.gravityKit || a.id !== 2 || (!self && (vanished(b) || b.mode === 'down')))
      return null;
    const actor = self ? a : b,
      other = self ? b : a;
    const retreat = this.swapPressure(a, b),
      gap = this.distance(a, b);
    const lane = this.moveAxis;
    const weapons = this.shots.filter((s) => !s.assist && (s.mode === 'shot' || s.mode === 'fan'));
    let best = null,
      high = -Infinity;
    // Planted weapons win ties. Quantizing tiny distance differences stops
    // the marker hopping back and forth between a symmetrical pair of kunai.
    for (const obj of this.anchors.concat(weapons)) {
      const travel = this.distance(obj, actor);
      if (travel < 36 || Math.abs(obj.x) > STAGE_HALF || Math.abs(obj.z) > STAGE_DEPTH) continue;
      const range = this.distance(obj, other);
      const fire = this.zones.find(
        (z) =>
          z.type === 'fire' &&
          (self ? z.id !== a.id : z.id === a.id) &&
          z.age < z.life &&
          this.distance(z, obj) <= fieldRadius &&
          (obj.y ?? 0) < 229,
      );
      const trap = !self && !!fire;
      let score;
      if (manual) {
        // Project the oblique fight view onto a common right vector.
        const dx = obj.x - a.x,
          dz = obj.z - a.z;
        score = manual * ((lane.x - lane.z) * dx + (lane.z + lane.x) * dz);
      } else if (retreat) {
        if (range < Math.max(285, gap + 75)) continue;
        score = range + (trap ? 140 : 0);
      } else {
        const behind =
          self && range < 260 && (obj.x - b.x) * (b.x - a.x) + (obj.z - b.z) * (b.z - a.z) > 0;
        if (gap > 250 && range > gap - 65 && !trap) continue;
        if (gap <= 250 && range > 270 && !trap) continue;
        score = -Math.abs(range - 108) + (behind ? 105 : 0) + (trap ? 245 : 0);
      }
      if (self && !manual) {
        if (fire) continue;
        // Ignore the weapon being displaced. Check where the others will
        // pass as Sasuke's short invulnerability ends.
        const exposed = this.shots.some((s) => {
          if (s === obj || s.owner === a || s.evaded) return false;
          if (s.type === 'majestic') return majesticCrossing(s, obj, 0, 6, 15, this.geometry);
          const dx = obj.x - s.x,
            dz = obj.z - s.z;
          const t = clamp((dx * s.vx + dz * s.vz) / Math.max(1, s.vx * s.vx + s.vz * s.vz), 6, 15);
          return this.geometry.hypot(dx - t * s.vx, dz - t * s.vz) < 85;
        });
        if (exposed) continue;
      }
      score = Math.round(score / 12);
      if (score > high) {
        high = score;
        best = obj;
      }
    }
    return best;
  }
  swapEffect(a, from, to) {
    const fx = this.effect(
      'swap',
      from.x,
      from.y + 125,
      from.face ?? a.face,
      colors[2],
      1,
      17,
      from.z,
    );
    Object.assign(fx, {
      attackerId: a.id,
      attack: a.mode,
      slice: a.slice,
      toX: to.x,
      toY: to.y + 125,
      toZ: to.z,
    });
  }
  exchangeWeapon(a, b, kind, obj, defending) {
    const f = kind === 'selfSwap' ? a : b;
    const flying = obj.y != null;
    const landing = { x: obj.x, y: flying ? clamp(obj.y - 137, 0, 201) : 0, z: obj.z };
    this.swapEffect(a, f, landing);
    this.swapEffect(a, landing, f);
    // Preserve ownership, trajectory and remaining life, including for
    // Minato's kunai. The displaced weapon is still his escape point.
    obj.x = f.x;
    obj.z = f.z;
    if (flying) obj.y = f.y + 137;
    if (defending) {
      this.breakCombo(b, true);
      if (b.mode === 'dash' && !b.comboRush) {
        b.set(b.airborne ? 'jump' : 'idle');
        b.hidden = b.inv = 0;
        b.vx = b.vz = 0;
      }
    } else if (b.mode === 'hit') {
      // Leave enough time to confirm the buffered pursuit cut.
      b.stun = Math.max(16, b.stun);
      a.link = Math.max(20, a.link);
    }
    f.x = f.lastX = landing.x;
    f.y = f.lastY = landing.y;
    f.z = f.lastZ = landing.z;
    this.prismWarp(f);
    f.drift = f.steering = f.pass = f.travelYaw = null;
    f.trail.length = 0;
    f.vx = f.vy = f.vz = a.vx = a.vy = a.vz = 0;
    this.orient();
    a.face = this.direction(a, b);
    b.face = -a.face;
    Sound.play('warp', this.pan(f.x));
  }
  // Exchange both positions in one tick. The sword special uses the same
  // visual endpoints but pays for all four passes when the cast starts.
  swapPlaces(a, b) {
    for (const from of [a, b]) {
      const to = from === a ? b : a;
      this.swapEffect(a, from, to);
    }
    for (const axis of ['x', 'y', 'z']) [a[axis], b[axis]] = [b[axis], a[axis]];
    this.prismWarp(a);
    for (const f of [a, b]) {
      f.lastX = f.x;
      f.lastY = f.y;
      f.lastZ = f.z;
      f.vx = f.vy = f.vz = 0;
      f.travelYaw = null;
      f.trail.length = 0;
    }
    this.orient();
    a.face = this.direction(a, b);
    b.face = -a.face;
    Sound.play('warp', this.pan(a.x));
  }
  // Re-evaluate both ends on each pass. The first blade wins a tie for
  // the hub and the last wins for departure, including stacked landings.
  danceBlades(a, b) {
    let near,
      far,
      count = 0,
      low = Infinity,
      high = -1;
    for (const p of this.anchors) {
      if (p.owner !== a || p.shuriken || p.decoy) continue;
      const d = this.distance(p, b);
      if (d < low) {
        near = p;
        low = d;
      }
      if (d >= high) {
        far = p;
        high = d;
      }
      count++;
    }
    return { near, far, count };
  }
  // W+I owns attack clashes from the paid startup through the last
  // active frame. Derive it from the move so a breaker, counter or
  // follow-up removes priority immediately, even during rollback.
  hasFlashPriority(f) {
    if (!this.flashPriority || this.film || f.id !== 0 || !f.tagged || f.broken || f.suppressed)
      return false;
    if (f.mode === 'barrage') return f.t <= f.move[1];
    if (!f.dance || f.mode !== 'dance') return false;
    if (f.t <= danceTiming[1]) return true;
    // The next cut starts on tick 13. Bridge the two transition ticks
    // only while there is actually another cut to chain.
    return (
      f.t < DANCE_RELINK &&
      f.slice !== 3 &&
      !f.dance.released &&
      !f.ttl &&
      f.energy >= DANCE_COST &&
      this.anchors.some((p) => p.owner === f && !p.shuriken && !p.decoy)
    );
  }
  // A special's opening protection can lose a clash. Defensive invulnerability
  // from an evade, escape or riposte still works against the strike.
  flashClash(a, b) {
    return (
      b.inv > 0 &&
      specials.includes(b.mode) &&
      b.t < SPECIAL_STARTUP_INV &&
      this.hasFlashPriority(a)
    );
  }
  danceBlink(a, b, p) {
    this.blink(a, p.x, p.y || 0, p.z);
    // The blink timer and attack priority have separate lifetimes.
    a.inv = a.hidden;
    this.orient();
    a.aim = this.attackAxis(a);
    a.face = this.direction(a, b);
  }
  startDancePass(a, b, held) {
    const { near, far, count } = this.danceBlades(a, b);
    if (!far || a.suppressed || vanished(b)) return false;
    // Once the first cut connects, allow enough slack for the stagger
    // from that cut. A clean escape or a new route uses the normal limit.
    const linked = a.dance && a.connected && b.mode === 'hit' && b.stun > 0;
    const reach = DANCE_REACH + (linked ? 100 : 0);
    if (this.escapeKit && !b.mark && this.distance(near, b) > reach + 0.001) {
      this.refuse(a, 'NO KUNAI IN REACH');
      return false;
    }
    if (a.energy < DANCE_COST) {
      this.refuse(a, this.needMeter(a, DANCE_COST));
      return false;
    }
    const turn = a.dance ? a.dance.turn + 1 : 0;
    a.set('dance');
    a.dance = {
      turn,
      fromX: a.x,
      fromZ: a.z,
      marked: !!b.mark,
      returning: count > 1 || !!b.mark,
      released: !held,
    };
    // Finish on the last full slash before the shared 22 HP exchange cap.
    const finish = count === 1 || (this.escapeKit && b.exposure + 2 * DANCE_DAMAGE > 22);
    a.slice = finish ? 3 : turn % 3;
    a.tagged = true;
    a.energy -= DANCE_COST;
    a.ttl = a.noticeTime = a.followUps.length = 0;
    // A paid blade leaves the field. Keep its original position and lifetime
    // immutable until contact so prediction can roll back a returned blade.
    if (this.balance318 && !far.retried) a.dance.anchor = far;
    this.anchors.splice(this.anchors.indexOf(far), 1);
    this.danceBlink(a, b, far);
    return true;
  }
  resolveDanceDefense(a, b, outcome) {
    if (outcome === 'blocked' && this.prismWall(a, b)) return;
    const double = b.veil;
    const anchor = a.dance?.anchor;
    if (anchor && (outcome === 'dodge' || double)) {
      this.anchors.push({ ...anchor, retried: true });
      a.dance = { ...a.dance, anchor: null };
    }
    // Charge the real Itachi, never the projected HP/Chakra on his double.
    // A normal block, Angel Barrier, Mirror and passive riposte are separate.
    if (double || b.phaseTicks || (b.id === 1 && guarding(b) && !b.suppressed)) {
      const defender = double || b;
      defender.energy = Math.max(0, defender.energy - DANCE_DEFENSE_COST);
    }
  }
  advanceDance(a, b) {
    const { returning, marked, turn } = a.dance;
    if (a.suppressed || vanished(b)) return this.breakCombo(a);
    if (a.t === 4 && returning) {
      if (marked && b.mark) {
        // Cross the rival's body relative to the previous strike, even
        // when every planted blade is on the same side of the arena.
        const dx = b.x - a.dance.fromX,
          dz = b.z - a.dance.fromZ;
        const d = Math.max(1, this.geometry.hypot(dx, dz));
        let x = onStage(b.x + (dx * 148) / d),
          z = depthLimit(b.z + (dz * 148) / d);
        if (this.geometry.hypot(x - b.x, z - b.z) < 90) {
          x = onStage(b.x - (dx * 148) / d);
          z = depthLimit(b.z - (dz * 148) / d);
        }
        this.danceBlink(a, b, { x, y: b.y, z });
      } else {
        // The hub may have moved or expired during the outbound flash.
        const { near } = this.danceBlades(a, b);
        if (!near) return this.breakCombo(a);
        this.danceBlink(a, b, near);
      }
    }
    if (this.escapeKit && a.t === 4 && !marked) {
      const gap = this.distance(a, b);
      // Recheck after the outbound blink. Leave room for ordinary movement
      // between ticks, while still allowing a deliberate long-range escape.
      if (gap > DANCE_REACH + 120) return this.breakCombo(a);
      if (gap > 207) {
        a.dance = { ...a.dance, chasing: true };
        this.effect(
          'flashDash',
          a.x,
          a.y + 125,
          this.direction(a, b),
          colors[0],
          0.7,
          10,
          a.z,
        ).pursuit = true;
        this.effect('dust', a.x, a.y + 5, a.face, colors[0], 0.64, 12, a.z).actorId = 0;
      }
    }
    if (a.t === a.contactTick - 2) Sound.play('swing', this.pan(a.x));
    if (a.t <= 4 || a.t > a.contactTick) {
      a.vx = a.vz = 0;
      return;
    }
    // Strike out of the landing in a short arc. No unmarked homing from
    // across the field. A rival who leaves the blade behind can escape.
    const gap = this.distance(a, b);
    a.face = this.direction(a, b);
    if (this.escapeKit) {
      // Cover most of the gap before the active frame, leaving one tick
      // for a small correction. The chase uses actual ground movement.
      const chase = a.dance.chasing;
      const weight = chase ? [0.26, 0.43, 0.73, 0.95, 1][a.t - 5] : 1 / (a.contactTick + 1 - a.t);
      a.vx =
        a.face * clamp((gap - 112) * weight, 0, chase ? (a.t === a.contactTick ? 32 : 260) : 48);
      a.vz = marked ? 0 : a.side * (turn % 2 ? -1 : 1) * [8, 13, 8, 3, 0][a.t - 5];
      return;
    }
    a.vx = a.face * clamp((gap - 108) / (a.contactTick + 1 - a.t), 0, 46);
    const curve = turn % 2 ? -0.6 : 0.17;
    a.vz = marked || gap > 340 || a.t === a.contactTick ? 0 : a.side * curve * Math.min(90, gap);
  }
  rasenganRoute(a, b, all) {
    // Lock the order at cast time. A later throw cannot extend the route,
    // and even a stack of simultaneous landings has distinct destinations.
    const blades = this.anchors.filter((p) => p.owner === a && !p.shuriken);
    if (!blades.length) return null;
    const target = b.riftOrigin || b;
    blades.sort((p, q) => this.distance(q, target) - this.distance(p, target));
    const points = (all ? blades : blades.slice(-1)).map(
      (p) => (p.raijinId ??= ++this.nextRaijinId),
    );
    return { points, index: 0 };
  }
  advanceRaijin(a, b) {
    const { points, index } = a.raijinRoute;
    const [hit, end] = a.move;
    if (a.suppressed || !a.tagged) {
      delete a.raijinRoute;
      return;
    }
    if (a.t === 8 || (a.t === end + 1 && index < points.length)) {
      // Look up live positions after a swap or rollback. Skip expired
      // destinations without ever falling back to a free enemy warp.
      for (let i = index; i < points.length; i++) {
        const at = this.anchors.findIndex((p) => p.owner === a && p.raijinId === points[i]);
        if (at < 0) continue;
        const [blade] = this.anchors.splice(at, 1);
        this.blink(a, blade.x, 0, blade.z);
        this.orient();
        a.face = this.direction(a, b);
        a.aim = this.attackAxis(a);
        // Replay the wind-up and active frames, not the paid cut-in.
        a.t = 8;
        a.used = a.connected = false;
        a.raijinRoute = { points, index: i + 1 };
        return;
      }
      delete a.raijinRoute;
    } else if (a.t > 8 && a.t <= hit && !vanished(b)) {
      // A short thrust out of each flash. Distant blades can still miss.
      a.face = this.direction(a, b);
      a.vx = a.face * clamp((this.distance(a, b) - 112) / (hit + 1 - a.t), 0, 36);
    }
  }
  // Shadows are separate from the two hitboxes, camera and assist slots.
  // Their late decisions and fixed swing direction are part of the match
  // state, so both seats see the same misses after rollback.
  summonLimbo(a) {
    const axis = this.attackAxis(a);
    const make = (forward, across, wait) => {
      const along = forward * a.face;
      const x = onStage(a.x + axis.x * along - axis.z * across);
      const z = depthLimit(a.z + axis.z * along + axis.x * across);
      return {
        x,
        y: 0,
        z,
        lastX: x,
        lastZ: z,
        ax: axis.x * a.face,
        az: axis.z * a.face,
        face: a.face,
        mode: 'idle',
        t: 0,
        life: LIMBO_DURATION,
        wait,
        goalX: x,
        goalZ: z,
      };
    };
    a.limbo = [make(155, -125, 10), make(-365, 220, 26)];
    if (this.limboFour) a.limbo.push(make(100, 185, 18), make(-95, -255, 30));
    Sound.play('warp', this.pan(a.x));
  }
  limboTarget(a, b) {
    if (!a.limbo?.length || a.suppressed || this.realm || a.tsuku || a.phantom) return null;
    const retreat = this.distance(a, b) < 315 || this.swapPressure(a, b);
    // Equal-radius flanks keep summon order, including after a recoil.
    const distance = (s) => {
      const d = this.distance(s, b);
      return (retreat ? 1 : -1) * (this.stablePhysics ? combatScalar(d) : d);
    };
    return a.limbo.reduce((best, s) => (distance(s) > distance(best) ? s : best));
  }
  // The same S+U tap becomes a defensive burst only during hit or block
  // stun. Active shadows keep Shift even while it is recharging.
  pushWindow(a) {
    return (
      this.limboPressure &&
      a.id === 5 &&
      !a.limbo.length &&
      a.hp > 0 &&
      !a.suppressed &&
      !a.tsuku &&
      !a.phantom &&
      !a.mindPause &&
      a.stun > 0 &&
      ((a.mode === 'hit' && (!a.genjutsu || !!a.reaction)) || guarding(a))
    );
  }
  almightyPush(a, b) {
    if (a.pushCD || a.energy < PUSH_COST) {
      this.refuse(a, a.pushCD ? 'PUSH RECHARGING' : this.needMeter(a, PUSH_COST));
      return false;
    }
    a.energy -= PUSH_COST;
    // Rooms with a 3.25 peer still run the old four-second timer.
    a.pushCD = this.chakraDash ? PUSH_RECOVERY : 4 * 60;
    a.set('repulse');
    a.face = this.direction(a, b);
    a.inv = 20;
    a.vx = a.vy = a.vz = a.stun = a.flash = a.ttl = a.link = a.combo = a.noticeTime = 0;
    a.travelYaw = a.reaction = a[footwork] = null;
    a.trail.length = a.followUps.length = 0;
    a.queue = '';
    // Release tracked attacks (including a distant Universal Pull) without
    // making a projectile that triggers hit rewards or counterattacks.
    const close =
      this.distance(a, b) <= PUSH_RADIUS &&
      !this.blockAtPrism(a, b) &&
      b.hp > 0 &&
      b.mode !== 'down' &&
      !vanished(b) &&
      !b.phaseTicks &&
      !b.tsuku &&
      !b.phantom;
    if (close || b.link || b.approach) this.breakCombo(b);
    if (close && !b.inv && !b.barrier && !(b.id === 1 && guarding(b) && !b.suppressed)) {
      // Use the fight axis even after a cross-up. Where a wall blocks
      // the recoil, give Madara the missing space on his side instead.
      const dir = a.face;
      const dx = onStage(b.x + this.axis.x * dir * 330) - b.x;
      const dz = depthLimit(b.z + this.axis.z * dir * 330) - b.z;
      a.vx = -dir * (12 + (330 - this.geometry.hypot(dx, dz)) / 5);
      b.set('hit');
      b.stun = 17;
      b.vx = dir * 65;
      b.vy = 4;
      b.vz = 0;
      b.reaction = {
        attack: 'repulse',
        attacker: 5,
        at: this.time,
        dir,
        x: this.axis.x * dir,
        z: this.axis.z * dir,
        stop: 0,
        guard: false,
        launch: false,
      };
    }
    this.effect('repulse', a.x, a.y + 100, a.face, colors[5], 1, 22, a.z).actorId = a.id;
    this.shake = 7;
    Sound.play('blast', this.pan(a.x));
    return true;
  }
  shiftLimbo(a, b) {
    const s = this.limboTarget(a, b);
    if (!s || a.shiftCD || a.energy < LIMBO_COST.step) {
      this.refuse(
        a,
        !s
          ? this.realm
            ? 'OUTSIDE KAMUI'
            : 'NO SHADOW'
          : a.shiftCD
            ? 'SHIFT RECHARGING'
            : this.needMeter(a, LIMBO_COST.step),
      );
      return false;
    }
    if (a.mode === 'hit') this.breakCombo(b, true);
    if (this.limboCombat && this.limboFour) {
      this.resetLimboAttack(s);
      s.regroup = 8;
    }
    a.energy -= LIMBO_COST.step;
    a.shiftCD = SHIFT_RECOVERY;
    // Swap the bodies. The shadow left behind cannot finish a buffered
    // punch on the very frame that the caster escapes a combo.
    const { x, y, z } = a;
    a.set('step');
    this.swapEffect(a, a, s);
    a.x = a.lastX = s.x;
    a.z = a.lastZ = s.z;
    a.y = a.lastY = s.y;
    this.prismWarp(a);
    a.travelYaw = a.reaction = null;
    a[footwork] = null;
    a.vx = a.vy = a.vz = a.stun = a.flash = a.ttl = a.link = a.combo = a.noticeTime = 0;
    a.trail.length = a.followUps.length = 0;
    a.inv = 8;
    a.warpFrom = x;
    a.warpFromY = y;
    a.warpFromZ = z;
    a.hidden = BLINK_TICKS;
    Object.assign(s, {
      x,
      y,
      z,
      lastX: x,
      lastZ: z,
      mode: 'idle',
      t: 0,
      wait: this.limboFour && s === a.limbo[LIMBO_RESERVE] ? 2 : 30,
      goalX: x,
      goalZ: z,
    });
    this.orient();
    a.face = this.direction(a, b);
    Sound.play('warp', this.pan(a.x));
    return true;
  }
  // Meet from three directions. At a wall, fan out on the playable side
  // instead of clamping two attackers onto the same point in the corner.
  limboFlank(a, target, i) {
    const wallX = Math.abs(target.x) > STAGE_HALF - 115;
    const wallZ = Math.abs(target.z) > STAGE_DEPTH - 115;
    const axis = this.attackAxis(a);
    let x = -axis.x * a.face,
      z = -axis.z * a.face;
    if (wallX || wallZ) {
      const scale = wallX && wallZ ? Math.SQRT1_2 : 1;
      x = wallX ? -sign(target.x) * scale : 0;
      z = wallZ ? -sign(target.z) * scale : 0;
    }
    const side = i === 0 ? 0 : i === 2 ? 1 : -1;
    const corner = wallX && wallZ;
    const front = !side ? 110 : corner ? 77 : 0;
    const across = side * (corner ? 77 : 110);
    return {
      x: onStage(target.x + x * front - z * across),
      z: depthLimit(target.z + z * front + x * across),
      tolerance: corner ? 20 : 65,
    };
  }
  resetLimboAttack(s) {
    s.assault = s.connected = s.used = s.follow = false;
    s.cd = s.defend = s.regroup = 0;
  }
  limboContact(a, target, s, reach) {
    // The shortest light-to-light link takes 14 ticks with hit-stop.
    // Overlapping CPUs must still leave time to guard between impacts.
    if (
      this.limboCombat && this.limboFour && !s.assault &&
      target.reaction?.attack === 'limbo' && this.time - target.reaction.at < 14
    )
      return null;
    const dx = target.x - s.x,
      dz = target.z - s.z;
    if (
      dx * s.ax + dz * s.az < 0 ||
      this.geometry.hypot(dx, dz) > reach ||
      Math.abs(dx * s.az - dz * s.ax) >= 67 ||
      target.y >= 95 ||
      target.stun ||
      target.inv ||
      target.tsuku ||
      target.mode === 'down' ||
      this.stop ||
      this.hasFlashPriority(target)
    )
      return null;
    // Source the contact from the shadow, without consuming Madara's own
    // attack or extending the stun of a teammate's last hit.
    // Use the matching attack's power, including the coordinated jab in W+I.
    const move = this.limboCombat && this.limboFour ? kits[a.id][s.mode] : [12, 12, 30, reach, 3, 0];
    const result = this.strike(a, target, move, 'limbo', null, s);
    return result === 'hit' || result === 'blocked';
  }
  startLimboStrike(s, target, mode) {
    const d = this.distance(s, target);
    if (d > 1) {
      s.ax = (target.x - s.x) / d;
      s.az = (target.z - s.z) / d;
    }
    s.face = this.direction(s, target);
    s.mode = mode;
    s.t = 0;
    s.used = s.connected = s.follow = false;
  }
  fightLimbo(a, target, s, i) {
    if (s.regroup) {
      s.regroup--;
      return;
    }
    if (s.cd) s.cd--;
    const move = kits[5][s.mode];
    const gap = this.distance(s, target);
    const pressure = this.limboPressure;
    const dash = s.mode === 'dash';
    const flank = !move && (!dash || pressure) && this.limboFlank(a, target, i);
    if (!dash) {
      // The same Normal CPU as an attacking double makes the reads, including
      // hit confirms. No meter, inventory or second summon belongs to a shadow.
      const mind = {
        ...s, id: 5, energy: 0, illusion: 0, move, followUps: [], ttl: s.follow ? 1 : 0,
      };
      const { press, guard } = this.ai(mind, target, true);
      s.wait = mind.wait;
      s.defend = mind.defend;
      if (move) {
        if (!s.used && s.t >= move[0] && s.t <= move[1]) {
          const contact = this.limboContact(a, target, s, move[3]);
          s.connected = contact === true;
          s.used = contact !== null || s.t === move[1];
        }
        const next = lightFollow[s.mode];
        if (next && s.connected && press === 'jab') s.follow = true;
        if (s.follow && s.t > move[1] && gap < kits[5][next][3] && target.mode !== 'down') {
          this.startLimboStrike(s, target, next);
        } else if (s.t >= move[2]) {
          s.mode = 'idle';
          s.t = 0;
          s.wait = pressure ? 3 + Math.floor(this.roll(5)) : 10 + Math.floor(this.roll(15));
          s.used = s.connected = s.follow = false;
        }
        return;
      }
      const span = this.distance(s, flank);
      if (
        (press === 'jab' || press === 'heavy') &&
        gap <= kits[5][press][3] &&
        span < flank.tolerance &&
        target.mode !== 'down' &&
        target.y < 100
      ) {
        this.startLimboStrike(s, target, press);
        return;
      }
      // A shadow cannot guard, jump or throw projectiles. Retry a missed
      // attack decision quickly once it reaches striking range.
      if (pressure && span <= flank.tolerance) s.wait = Math.min(4, s.wait);
      if ((!pressure && guard) || target.mode === 'down') {
        if (s.mode !== 'idle') s.t = 0;
        s.mode = 'idle';
        return;
      }
      // Burst on separation without waiting for a random ranged decision.
      const rush = pressure ? span > 165 : span > 255 && ['dash', 'shot', 'fan'].includes(press);
      if (!s.cd && rush) {
        s.mode = 'dash';
        s.cd = pressure ? 15 : 28;
        s.t = 0;
      }
    }
    // Track the opponent during the burst. Once the punch starts, its
    // aim stays locked. Older rooms commit to a fixed point for the dash.
    if (flank) {
      s.goalX = flank.x;
      s.goalZ = flank.z;
    }
    const x = s.goalX - s.x,
      z = s.goalZ - s.z,
      distance = this.geometry.hypot(x, z);
    // A shadow hit causes exactly two units of recoil. Do not turn a
    // roundoff at that boundary into an extra run step or dash.
    const arrived = distance <= (this.stablePhysics ? 2 + 1e-8 : 2);
    if (dash && (s.t >= 11 || arrived || (pressure && distance < 16))) {
      s.mode = 'idle';
      s.t = 0;
      s.wait = 1;
      return;
    }
    if (s.mode !== 'dash') {
      const mode = arrived ? 'idle' : 'run';
      if (s.mode !== mode) s.t = 0;
      s.mode = mode;
    }
    if (arrived) return;
    const speed = s.mode === 'dash' ? movement[5].dash : movement[5].run * (pressure ? 1.2 : 0.78);
    const stride = Math.min(distance, speed);
    s.ax = x / distance;
    s.az = z / distance;
    s.x += s.ax * stride;
    s.z += s.az * stride;
    s.face = this.direction(s, target);
  }
  advanceLimbo(a, b) {
    if (!a.limbo.length) return;
    const target = this.targetFor(a, b);
    const paused =
      a.suppressed || this.realm || vanished(b) || a.tsuku || a.phantom || !a.hp || !b.hp;
    for (const [i, s] of a.limbo.entries()) {
      s.life--;
      s.t++;
      s.lastX = s.x;
      s.lastZ = s.z;
      s.y = Math.max(0, s.y - 10);
      if (paused || s.y > 0) {
        if (this.limboCombat && this.limboFour) this.resetLimboAttack(s);
        s.mode = 'idle';
        s.wait = 20;
        s.goalX = s.x;
        s.goalZ = s.z;
        continue;
      }
      if (this.limboCombat && this.limboFour && i !== LIMBO_RESERVE && !s.assault) {
        this.fightLimbo(a, target, s, i);
        continue;
      }
      const dx = target.x - s.x,
        dz = target.z - s.z;
      const d = this.geometry.hypot(dx, dz);
      const age = LIMBO_DURATION - s.life;
      // Three attackers and a permanent reserve. In 3.19 rooms the
      // original two shadows still take turns every three seconds.
      const lead = this.limboFour ? i !== LIMBO_RESERVE : Math.floor(age / 180) % 2 === i;
      const pursue = lead && this.limboFour;
      if (s.mode === 'jab') {
        if (s.t === 12) this.limboContact(a, target, s, 164);
        if (s.t >= 30) {
          if (s.assault) this.resetLimboAttack(s);
          s.mode = 'idle';
          s.t = 0;
          s.wait = lead ? 58 + i * 17 : 1;
          s.goalX = s.x;
          s.goalZ = s.z;
        }
        continue;
      }
      // Use only the last observed position. Once a jab begins, its aim is locked.
      if (--s.wait <= 0 || (!this.limboFour && age % 180 === 0)) {
        const ux = d > 1 ? dx / d : a.face * this.axis.x,
          uz = d > 1 ? dz / d : a.face * this.axis.z;
        const flank = pursue && this.limboFlank(a, target, i);
        if (
          lead &&
          d < 144 &&
          target.y < 100 &&
          (!flank || this.distance(s, flank) < flank.tolerance)
        ) {
          Object.assign(s, { mode: 'jab', t: 0, ax: ux, az: uz, face: this.direction(s, target) });
          continue;
        }
        const back = lead ? 98 : 535;
        const offset = (i ? 1 : -1) * (lead ? 26 : 240);
        s.goalX = flank ? flank.x : onStage(target.x - ux * back - uz * offset);
        s.goalZ = flank ? flank.z : depthLimit(target.z - uz * back + ux * offset);
        // If the wall would pin the reserve next to the opponent, retreat into open space.
        if (
          this.limboFour &&
          !lead &&
          this.geometry.hypot(s.goalX - target.x, s.goalZ - target.z) < 445
        ) {
          s.goalX = target.x - sign(target.x) * 430;
          s.goalZ = target.z - sign(target.z) * 400;
        }
        s.wait = pursue ? 28 + 2 * i : 32 + 9 * i;
      }
      const x = s.goalX - s.x,
        z = s.goalZ - s.z,
        span = this.geometry.hypot(x, z);
      const mode = span > 2 ? 'run' : 'idle';
      if (s.mode !== mode) {
        s.mode = mode;
        s.t = 0;
      }
      if (span > 2) {
        s.ax = x / span;
        s.az = z / span;
        const stride = Math.min(pursue ? 4.6 : 4, span);
        s.x += s.ax * stride;
        s.z += s.az * stride;
        s.face = this.direction(s, target);
      }
    }
    if (this.prism && this.prismKit) {
      // CPU dashes use a separate movement path from the main fighters.
      // Keep each shadow on its original side until Madara trades places.
      for (const s of a.limbo) {
        const old = { x: s.lastX, z: s.lastZ };
        const wall = this.prismWall(old, s);
        if (wall) {
          const back = Math.max(0, wall.t - 0.001);
          s.x = lerp(old.x, s.x, back);
          s.z = lerp(old.z, s.z, back);
        }
      }
    }
    if (!a.limbo[0].life) {
      a.limbo = [];
      a.limboCD = LIMBO_RECHARGE;
    }
  }
  limboAssault(a, b) {
    const t = a.t,
      axis = this.attackAxis(a);
    if (t === 8 && !vanished(b) && !this.realm) {
      for (const [i, s] of a.limbo.entries()) {
        if (this.limboFour && i === LIMBO_RESERVE) continue;
        if (this.limboCombat && this.limboFour) {
          this.resetLimboAttack(s);
          s.assault = true;
        }
        const side = i ? -1 : 1;
        const flank = this.limboFour && this.limboFlank(a, b, i);
        s.x = s.lastX = flank ? flank.x : onStage(b.x - axis.z * side * 110);
        s.z = s.lastZ = flank ? flank.z : depthLimit(b.z + axis.x * side * 110);
        const length = Math.max(1, this.distance(s, b));
        Object.assign(s, {
          mode: 'jab',
          t: flank && i === 2 ? 0 : 2 * side,
          y: 0,
          ax: flank ? (b.x - s.x) / length : axis.z * side,
          az: flank ? (b.z - s.z) / length : -axis.x * side,
          face: a.face,
        });
      }
    }
    if (t >= 9 && t <= 19) {
      a.face = this.direction(a, b);
      a.vx = a.face * clamp((this.distance(a, b) - 126) / (20 - t), 0, 66);
    } else if (t > 19) a.vx = 0;
  }
  advanceAttack(a, b) {
    const m = a.mode,
      move = a.move,
      t = a.t;
    if (a.broken) {
      a.vx = a.vz = 0;
      return;
    }
    if (m === 'dance') return this.advanceDance(a, b);
    if (m === 'chain') this.strikeLink(a, b);
    // An air string has its own forward momentum. The much faster juggle
    // chase needs a launch or a target already inside the swing.
    const chase =
      !this.stormKit ||
      this.film ||
      !airRoute[m] ||
      b.mode === 'hit' ||
      b.tsuku ||
      this.distance(a, b) <= move[3];
    if (a.id === 3) {
      if (m === 'super' && t === 12) {
        this.shoot(a, b, 'blackfire');
        Sound.play('blackfire', this.pan(a.x));
      }
      if (m === 'nova' && t === 31) {
        a.used = false;
        a.slice = 1;
      }
      if (m === 'nova' && t === 10) Sound.play('susanoo', this.pan(a.x));
    }
    if (m === 'riposte') {
      // Step off the attack line and into palm range. At longer distances
      // the pressure wave travels to the shooter.
      a.face = this.direction(a, b);
      const gap = this.distance(a, b);
      a.vz = t <= 5 ? a.dodgeSide * [0, 12, 11, 9, 6, 2][t] : 0;
      a.vx = t <= 5 && gap < 270 ? a.face * clamp((gap - 110) / (6 - t), 0, 13) : 0;
    } else if (m !== 'chain' && t < move[0]) a.vx = a.face * move[5];
    if ((m === 'cross' || m === 'finish') && this.staffBranch(a) && b.mode === 'hit' &&
        a.link && t <= move[0]) {
      // Follow a confirmed rising kick into the air, or close the distance
      // of the sweep's grounded slide. Never chase a whiff or an escape.
      const remaining = move[0] - t + 1;
      a.vx = a.face * clamp((this.distance(a, b) - 110) / remaining, -4, 18);
      // A late switch to S still needs to reach the juggle started on W.
      const lift = Math.max(0, b.y - 41);
      a.vy = clamp((lift - a.y) / remaining, -18, 17);
    }
    if (t === move[0] - 2)
      Sound.play(
        specials.includes(m) ? 'blast' : m === 'heavy' && !a.id ? 'kunai' : 'swing',
        this.pan(a.x),
      );
    if (a.id === 4) {
      if (m === 'fan' && t === move[0]) this.riftWarp(a, b);
      if (m === 'super' && t === move[0]) {
        this.shoot(a, b, m);
        Sound.play('fireball', this.pan(a.x));
      }
      if (m === 'nova' && t === move[0]) {
        this.shake = 8;
        Sound.play('heavy', this.pan(a.focusPoint.x));
      }
      // A feint advances this attacker's sequence without giving either
      // fighter hit stun, combo credit, meter, a mark or a guard reaction.
      if (a.phaseTicks && t >= move[0] && t <= move[1]) a.feint = true;
      if (chase && (airRoute[m] || m === 'dive')) {
        if (t <= move[0]) a.vx = a.face * clamp(this.distance(a, b) - 121, 0, 30);
        if (t <= move[1] && b.mode === 'hit') a.vy = clamp((b.y - a.y + 14) * 0.42, -19, 19);
      }
    }
    if (a.id === 5) {
      if (m === 'fan' && t === move[0]) this.summonLimbo(a);
      if (m === 'super' && t === move[0]) {
        this.shoot(a, b, m);
        Sound.play(this.majesticWave ? 'majestic' : 'fireball', this.pan(a.x));
      }
      if (a.cleave) {
        if (t === 4) Sound.play('susanoo', this.pan(a.x));
        if (t === 18) Sound.play('swordrush', this.pan(a.x));
        if (t === move[0]) {
          Sound.play('heavy', this.pan(a.x));
          this.shake = 11;
          for (let d = 170; d <= move[3]; d += 200) {
            const x = a.x + a.aim.x * a.face * d,
              z = a.z + a.aim.z * a.face * d;
            if (x !== onStage(x) || z !== depthLimit(z) || this.prismWall(a, { x, z })) break;
            this.markFloor({ x, z }, 1.15);
            this.effect('dust', x, 6, a.face, '#b9c8eb', 1.35, 24, z);
          }
        }
      } else if (m === 'barrage') this.limboAssault(a, b);
      if (a.meteors) {
        const index = meteorMoves.findIndex((strike) => t === strike[0]);
        if (index >= 0) {
          a.slice = index;
          a.used = false;
          const p = this.prismTarget(a, a.meteors[index]);
          this.shake = 8 + 2 * index;
          this.markFloor(p, meteorMoves[index][3] / 143, true);
          Sound.play('meteor', this.pan(p.x));
        }
      } else if (m === 'nova' && t === move[0]) {
        this.shake = 12;
        Sound.play('meteor', this.pan(a.focusPoint.x));
      }
    }
    if (this.timeKit && a.id === 1 && m === 'fan') {
      if (t === PRISM_SPAWN && !this.realm && !vanished(b)) {
        this.prism = { x: b.x, z: b.z, radius: 370, life: PRISM_DURATION, age: 0 };
        Sound.play('warp', this.pan(b.x));
      }
    } else if (ranged.includes(m) && t === move[0] && !((a.id === 4 || a.id === 5) && m === 'fan'))
      this.shoot(a, b, m);
    if (a.id === 2) {
      if (a.pursuit && t <= move[0]) {
        a.vx = (a.face * Math.max(0, this.distance(a, b) - 112)) / (move[0] - t + 1);
        a.vy = (b.y - a.y) / (move[0] - t + 1);
      } else if (a.pursuit && t === move[0] + 1) {
        a.vx = a.vy = 0;
      }
      if (m === 'amaterasu' && t === move[0]) {
        if (!this.blockAtPrism(a, a.focusPoint)) {
          this.blackFire(a.focusPoint);
          Sound.play('blackfire', this.pan(a.focusPoint.x));
        }
      }
      if (m === 'inferno' && t === move[0]) {
        this.shoot(a, b, m);
        Sound.play('fireball', this.pan(a.x));
      }
      if (m === 'fireball' && t === 3) Sound.play('fireball', this.pan(a.x));
      if (m === 'cross' && t === 4) Sound.play('swordrush', this.pan(a.x));
      if (m === 'susanoo' && t === 31) {
        a.slice = 1;
        a.used = false;
        Sound.play('heavy', this.pan(a.x));
      }
      if (m === 'susanoo' && t >= 8 && t < 22)
        a.vx = a.face * clamp(this.distance(a, b) - 390, 0, 31);
      if (chase && ['brand', 'lift', 'arc', 'wheel', 'air', 'dive'].includes(m) && t <= move[0])
        a.vx = a.face * clamp(this.distance(a, b) - 127, 0, 35);
      if (['arc', 'wheel', 'air', 'dive'].includes(m) && t <= move[1] && b.mode === 'hit')
        a.vy = clamp((b.y - a.y + (m === 'dive' ? 64 : 12)) * 0.45, -19, 19);
    }
    if (a.raijinRoute) this.advanceRaijin(a, b);
    else if (m === 'super' && !a.id && t === 8 && a.tagged && !vanished(b))
      this.beside(a, b, false, 161);
    if (this.prism && m === 'super' && a.id === 1 && t === move[0] - 4) {
      const aim = a.aim || this.axis;
      const ray = 3700 * a.face;
      this.openPrism({ x: a.x, y: a.y + 212, z: a.z },
        { x: a.x + aim.x * ray, y: a.y + 212, z: a.z + aim.z * ray });
    }
    if (m === 'super' && a.id === 1 && t === move[0]) {
      const aim = a.aim || this.axis;
      this.effect(
        'beam',
        a.x + aim.x * 120 * a.face,
        a.y + 212,
        a.face,
        colors[1],
        1,
        17,
        a.z + aim.z * 120 * a.face,
      ).axis = aim;
    }
    if (!a.id && a.tagged && !vanished(b) && ['step', 'cross', 'finish'].includes(m) && t === 2) {
      // Reappear outside arm's reach and carry the exit velocity through
      // the swing. The basic route preserves the player's original axis.
      const elevation = m === 'finish' ? 76 : m === 'cross' ? 41 : 13;
      const gap = m === 'finish' ? 190 : m === 'cross' ? 164 : 176;
      this.beside(a, b, true, gap, b.y + elevation);
      a.approach = { speed: (gap - 116) / (a.contactTick - 1), hit: a.contactTick };
      a.vy = -elevation / (a.contactTick - 1) + 0.48 * (a.contactTick - 2);
    }
    if (m === 'barrage' && !a.id && !vanished(b)) {
      const i = flashPasses.findIndex((pass) => pass.blink === t);
      if (i >= 0) {
        a.slice = i;
        a.used = false;
        this.flashPass(a, b, flashPasses[i]);
        if (i === 3) Sound.play('charge', this.pan(a.x));
      }
      if (t === a.contactTick - 2 && i < 0 && a.slice !== 0)
        Sound.play(a.slice === 3 ? 'blast' : 'swing', this.pan(a.x));
    }
    if (a.approach) {
      const remaining = a.approach.hit - t;
      a.vx = a.face * a.approach.speed * (remaining >= 0 ? 1 : Math.max(0, 1 + remaining / 4));
      if (remaining === -4) a.approach = null;
    }
    if (m === 'barrage' && a.id === 1) {
      const pulse = pillarHits.indexOf(t);
      if (pulse >= 0) {
        a.slice = pulse;
        a.used = false;
        Sound.play(pulse === 3 ? 'blast' : 'swing', this.pan(a.focusPoint.x));
      }
    }
    if (a.id === 2 && m === 'super') {
      if (t === 5) {
        const surge = this.effect('lightning', a.x, a.y + 137, a.face, colors[2], 1, 21, a.z);
        surge.attackerId = a.id;
        surge.axis = this.axis;
      }
      a.vx = t >= 5 && t <= 20 ? a.face * clamp(this.distance(a, b) - 108, 0, 49) : 0;
    }
    if (a.id === 2 && m === 'barrage' && !vanished(b) && !this.hasFlashPriority(b)) {
      const pass = flashPasses.findIndex((p) => p.blink === t);
      if (pass >= 0) {
        a.slice = pass;
        a.used = false;
        this.swapPlaces(a, b);
      }
      a.vx = t <= a.contactTick ? a.face * clamp(this.distance(a, b) - 128, 0, 110) : 0;
      if (t === a.contactTick - 2 && a.slice)
        Sound.play(a.slice === 3 ? 'blast' : 'swing', this.pan(a.x));
    }
    if (m === 'nova' && !a.id && !vanished(b)) {
      if (t === 8) this.beside(a, b, true, 98, 199);
      if (t >= 9 && t <= 13) a.vy = 0;
      if (t === 14) a.vy = -25;
      if (t === 20) {
        this.shake = 12;
        this.effect('dust', a.x, 0, a.face, '#bddaff', 2.2, 24, a.z);
        this.effect('hit', a.x, 18, a.face, colors[a.id], 1.8, 22, a.z);
      }
    }
  }
  // Clip the whole segment against the six faces. A projectile can spawn
  // past a wall, or pass through a corner with both ends outside.
  prismWall(from, to) {
    const c = this.prism;
    if (!c || !this.prismKit) return null;
    let enter = 0, leave = 1, near, far;
    for (const normal of prismNormals) {
      const [nx, nz] = normal;
      const start = (from.x - c.x) * nx + (from.z - c.z) * nz - c.radius;
      const end = (to.x - c.x) * nx + (to.z - c.z) * nz - c.radius;
      if (start > 1e-6 && end > 1e-6) return null;
      if (start > 1e-6) {
        const t = start / (start - end);
        if (t > enter) { enter = t; near = normal; }
      } else if (end > 1e-6) {
        const t = Math.max(0, -start / (end - start));
        if (t < leave) { leave = t; far = normal; }
      }
      if (enter > leave) return null;
    }
    if (!near && !far) return null;
    const t = near ? enter : leave;
    const [wallX, wallZ] = near || far;
    return { x: lerp(from.x, to.x, t), z: lerp(from.z, to.z, t), wallX, wallZ, t };
  }
  prismTarget(from, to) {
    const wall = this.prismWall(from, to);
    return wall ? { ...to, x: wall.x, z: wall.z } : to;
  }
  blockAtPrism(from, to, height) {
    const wall = this.prismWall(from, to);
    if (!wall) return false;
    const { x, z, wallX, wallZ } = wall;
    const y = clamp(height ?? (to.y ?? 0) + 125, 24, 356);
    const hit = this.effect('prismHit', x, y, sign(wallX), colors[1], 1, 18, z);
    const outside = (from.x - x) * wallX + (from.z - z) * wallZ > 0;
    Object.assign(hit, { blocked: true, wallX, wallZ, outside });
    Sound.play('block', this.pan(x));
    return true;
  }
  // Whis alone can send Ki through. The aperture is visual and never
  // removes a collision plane, even for a shot meeting his in mid-flight.
  openPrism(from, to, speed = 0) {
    const wall = this.prismWall(from, to);
    if (!wall) return;
    const y = lerp(from.y, to.y, wall.t);
    if (y > 385) return;
    const lead = speed ? Math.max(0, Math.floor((this.distance(from, wall) - 70) / speed) - 4) : 0;
    const port = this.effect('prismPort', wall.x, y, 1, colors[1], speed ? 0.49 : 0.64,
      lead + (speed ? 17 : 25), wall.z);
    Object.assign(port, { lead, wallX: wall.wallX, wallZ: wall.wallZ });
  }
  // Register actual discontinuities only. Flash-styled dashes, movement
  // under guard and knockback still meet the solid wall.
  prismWarp(f) {
    const c = this.prism;
    if (!c || !this.prismKit || f.id === 1) return;
    const outside = prismNormals.some(([nx, nz]) =>
      (f.x - c.x) * nx + (f.z - c.z) * nz > c.radius + 1e-6);
    this.prism = { ...c, outside: outside ? { x: f.x, z: f.z } : null };
  }
  // Project back inside the same six planes drawn by the prism shader.
  // Even an instant cross-up can cross several walls in a single tick.
  projectToPrism(f) {
    const c = this.prism;
    const x = f.x - c.x, z = f.z - c.z;
    let extent = 0;
    for (const [nx, nz] of prismNormals) extent = Math.max(extent, nx * x + nz * z);
    if (extent <= c.radius) return 0;
    f.x = c.x + x * (c.radius / extent);
    f.z = c.z + z * (c.radius / extent);
    return extent - c.radius;
  }
  confine(f) {
    const c = this.prism;
    if (!c || vanished(f)) return;
    let blocked;
    if (c.outside) {
      // An escape leaves the cage standing. Stop re-entry at the first
      // panel, preserving the component of motion along its surface.
      const wall = this.prismWall(c.outside, f);
      if (wall) {
        const depth = (wall.x - f.x) * wall.wallX + (wall.z - f.z) * wall.wallZ;
        f.x = onStage(f.x + (depth + 0.01) * wall.wallX);
        f.z = depthLimit(f.z + (depth + 0.01) * wall.wallZ);
        blocked = depth > 0.1;
      }
      if (c.outside.x !== f.x || c.outside.z !== f.z)
        this.prism = { ...c, outside: { x: f.x, z: f.z } };
    } else blocked = this.projectToPrism(f) > 0.1;
    if (blocked && c.age >= (c.pulse ?? 0)) {
      this.effect('prismHit', f.x, f.y + 115, f.face, colors[1], 1, 15, f.z);
      this.prism = { ...this.prism, pulse: c.age + 10 };
    }
  }
  get spatialRecall() {
    return this.foldKit && this.timeKit;
  }
  get timeKit() {
    return this.chronos && !this.film;
  }
  // Use the same active-tick history for movement and real HP. The short
  // window starts over on each cast, so one injury can't fuel repeated escapes.
  recoverable(a, mini) {
    const ticks = mini ? Math.min(this.sinceRewind, REPRISE_TICKS) : REWIND_TICKS;
    let previous = a.hp;
    for (let i = Math.max(0, this.history.length - ticks); i < this.history.length; i++)
      previous = Math.max(previous, this.history[i].whisHP ?? a.hp);
    return Math.min(mini ? 6 : 22, +((previous - a.hp) * (mini ? 0.5 : 1)).toFixed(2));
  }
  temporalDoOver(a, opponent, mini = false) {
    this.mirror = null;
    if (!mini && opponent.limbo?.length) {
      opponent.limbo = [];
      opponent.limboCD = LIMBO_RECHARGE;
    }
    if (opponent.id === 4) {
      if (!mini && this.realm) this.shiftRealm(opponent, a, false);
      if (opponent.riftAxis) this.endSolo(opponent);
      opponent.phaseTicks = opponent.riftEscape = 0;
      delete opponent.phaseTap;
    }
    if (opponent.veil) this.reveal(opponent, a);
    opponent.flight = 0;
    const path = [
      rewindSample(opponent, this.axis),
      ...this.history.slice(mini ? -REPRISE_TICKS : 0).reverse(),
    ];
    // Allocate screen time to distance as well as time. Instant kunai
    // transfers then travel visibly, while a stationary pose still reads.
    const timing = [0];
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1],
        p = path[i];
      timing.push(
        timing[i - 1] + 4 + this.geometry.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z),
      );
    }
    this.rewind = {
      path,
      timing,
      t: 0,
      ...(mini && { mini: true }),
      duration: mini ? 16 : REWIND_DURATION,
      cursor: 0,
      lastCursor: 0,
      pose: setRewindPose(new Actor(opponent.id, opponent.x, opponent.side), path, 0),
    };
    a.energy -= mini ? REPRISE_COST : costOf(1, 'nova', this);
    const restored = this.timeKit ? this.recoverable(a, mini) : 0;
    if (this.timeKit) {
      this.sinceRewind = 0;
      a.hp = Math.min(100, +(a.hp + restored).toFixed(2));
      a.red = Math.max(a.red, a.hp);
      a.lastHit = 0;
      delete a.repriseRequest;
    }
    // Cancel both sides of the exchange, including follow-ups queued in
    // hit-stop. Replayed poses are visual only and cannot strike again.
    for (const f of this.p) {
      f.set(f === a ? (mini ? 'step' : 'nova') : f.airborne ? 'jump' : 'idle');
      f.illusion = f.mindPause = 0;
      if (this.genjutsuKit) this.clearGenjutsu(f);
      f.eyeRequest = false;
      f.counterUntil = -1;
      f.vx = f.vy = f.vz = 0;
      f.strideStep = f.stun = f.hidden = f.dodge = f.flash = f.inv = f.combo = f.link = f.ttl = 0;
      f.focusPoint = f.cancelDir = f.travelYaw = null;
      delete f.cancelSwap;
      f.steering = f.drift = f.pass = null;
      f.queue = '';
      f.followUps.length = f.trail.length = 0;
      f.noticeTime = 0;
    }
    this.beat = null;
    this.impact = this.impactSide = this.shake = 0;
    this.action = a;
    if (mini) {
      this.cut = 0;
      a.notice = 'REPRISE  +' + restored + ' HP';
      a.noticeTime = 64;
      this.effect('rewind', a.x, a.y + 125, a.face, colors[1], 1, 28, a.z).mini = true;
      Sound.play('warp', this.pan(a.x));
      return;
    }
    this.cut = 38;
    Sound.play('charge');
    const sealed = a.mark || !!opponent.groundSeal;
    if (opponent.groundSeal) {
      const p = opponent.groundSeal;
      this.effect('unseal', p.x, 12, a.face, colors[1], 1.15, 24, p.z);
      delete opponent.groundSeal;
    }
    // Erase the current threats at cast time. Returned bolts already belong
    // to Whis. New kunai thrown after the rewind behave normally.
    // Clear every warp point, but sample at most 48 ground flashes so a
    // long round cannot exhaust the effect buffer on the rewind frame.
    const stride = Math.max(1, Math.ceil(this.anchors.length / 48));
    const erased = [
      ...this.anchors.filter((_, index) => index % stride === 0),
      ...this.shots.filter((s) => s.owner === opponent),
      ...this.zones,
    ];
    opponent.storm = 0;
    this.zones.length = 0;
    this.anchors.length = 0;
    this.shots = this.shots.filter((s) => s.owner !== opponent);
    this.fx = this.fx.filter(
      (e) =>
        ![
          'seal',
          'blink',
          'flashDash',
          'beam',
          'illusion',
          'suppression',
          'swap',
          'lightning',
        ].includes(e.type) && !(e.type === 'echo' && e.id === opponent.id),
    );
    for (const p of erased)
      this.effect('unseal', p.x, p.y ?? 12, a.face, colors[1], p.y == null ? 1 : 0.8, 24, p.z);
    if (a.mark) this.effect('unseal', a.x, a.y + 165, a.face, colors[1], 1.35, 24, a.z);
    a.mark = false;
    const cleared =
      opponent.id === 2 && erased.length
        ? 'JUTSU CLEARED'
        : sealed
          ? erased.length
            ? 'SEAL + KUNAI CLEARED'
            : 'SEAL CLEARED'
          : erased.length
            ? 'KUNAI CLEARED'
            : '';
    a.notice = restored ? 'REWOUND  +' + restored + ' HP' : cleared || 'TIME REWOUND';
    a.noticeTime = 72;
    this.effect('rewind', a.x, a.y + 125, a.face, colors[1], 1, 46, a.z);
  }
  advanceRewind() {
    const r = this.rewind,
      whis = this.action,
      opponent = this.p[0] === whis ? this.p[1] : this.p[0];
    whis.t = ++r.t;
    r.lastCursor = r.cursor;
    const end = r.timing.length - 1;
    const elapsed = r.timing[end] * (r.t / r.duration);
    let segment = Math.floor(r.lastCursor);
    while (segment < end && r.timing[segment + 1] <= elapsed) segment++;
    r.cursor =
      segment === end
        ? end
        : segment + (elapsed - r.timing[segment]) / (r.timing[segment + 1] - r.timing[segment]);
    const i = Math.floor(r.cursor),
      from = r.path[i],
      to = r.path[i + 1] ?? from;
    for (const axis of ['x', 'y', 'z']) opponent[axis] = lerp(from[axis], to[axis], r.cursor - i);
    setRewindPose(r.pose, r.path, Math.round(r.cursor));
    this.fx = this.fx.filter((e) => ++e.t < e.life);
    // Keep the casting axis through rapid cross-ups. Reacquire only on
    // arrival so the players' left and right controls stay consistent.
    if (r.t < r.duration) return;
    this.orient();
    opponent.face = this.direction(opponent, whis);
    whis.face = -opponent.face;
    this.rewind = null;
    opponent.jumps = opponent.airborne ? 1 : 0;
    for (const f of this.p) f.set(f.airborne ? 'jump' : 'idle');
    if (r.mini) {
      // Whis gets the first turn, including against active shots and Limbo.
      whis.inv = 14;
      opponent.set('hit');
      opponent.reaction = null;
      opponent.stun = 22;
      opponent.rewound = true;
    }
    if (this.prism) this.confine(opponent);
  }
  raiseBarrier(a) {
    a.barrier = 120;
    // Older peers include the original six-second timer in their simulation.
    a.barrierCD = this.instantBarrier ? 0 : 360;
    a.noticeTime = 0;
    Sound.play('charge', this.pan(a.x));
  }
  // Fixed targets stay in world space when combatants exchange positions.
  // Recasting Amaterasu replaces the earlier fire, limiting area denial.
  blackFire(point, id = 2) {
    // A double's flames must never replace real fire cast before concealment.
    const illusory = !!point.illusory;
    this.zones = this.zones.filter(
      (z) => z.type !== 'fire' || (z.id ?? 2) !== id || !!z.illusory !== illusory,
    );
    if (!illusory) this.markFloor(point, 1.52, true);
    this.zones.push({
      type: 'fire',
      ...(illusory ? { illusory } : {}),
      id,
      x: onStage(point.x),
      z: depthLimit(point.z),
      y: 0,
      age: 0,
      life: id === 3 ? 54 : 300,
      wait: id === 3 ? 22 : 0,
    });
  }
  hazards() {
    if (!this.zones.length) return;
    this.zones = this.zones.filter((zone) => {
      const a = this.p.find((f) => f.id === (zone.id ?? 2)),
        b = this.targetFor(
          a,
          this.p.find((f) => f !== a),
        );
      if (!a || !b) return false;
      const rift = zone.type === 'rift';
      if (++zone.age > zone.life) return false;
      if (zone.wait > 0) zone.wait--;
      if (
        vanished(b) ||
        zone.wait ||
        (rift && zone.age < 11) ||
        b.mode === 'down' ||
        !b.hp ||
        !a.hp
      )
        return true;
      const gap = this.distance(zone, b) - (rift ? 92 : fieldRadius);
      const height = Math.abs(zone.y - b.y) - (rift ? 163 : 94);
      const damage = rift ? (this.balance318 ? 9.5 : 7) : zone.age < 5 ? 10 : 5;
      if (b.inv || this.hasFlashPriority(b) || gap > 0 || height > 0) {
        // A fresh flame or the last frame of an unspent rift is one attack.
        // Walking along the edge of a lingering fire cannot build the counter.
        if (
          this.countEvades &&
          !a.tsuku &&
          !this.prismWall(zone, b) &&
          zone.age === (rift ? zone.life : 1) &&
          gap <= INSTINCT_MARGIN &&
          height <= INSTINCT_MARGIN
        )
          this.recordInstinct(a, b, damage, false);
        return true;
      }
      zone.wait = rift ? zone.life : 48;
      // An area attack can be dodged or absorbed. It has no projectile
      // velocity to reverse, and cannot mark an unrelated melee move used.
      this.strike(a, b, [0, 0, 0, 0, damage], rift ? 'rift' : 'blaze', null, zone);
      return true;
    });
  }
  canRestart(a) {
    return (
      this.comboDash &&
      a.pressure > 0 &&
      a.move &&
      !a.stun &&
      !a.veil &&
      (!a.broken || a.chaseEscape) &&
      !specials.includes(a.mode) &&
      !ranged.includes(a.mode) &&
      a.mode !== 'absorb'
    );
  }
  // A relocation ends the old hit sequence. Keep a deliberate pursuit
  // through the move, never the next strikes from the abandoned string.
  endString(attacker, relocated) {
    if (relocated && this.canRestart(attacker)) attacker.chaseEscape = true;
    const pursuing =
      relocated &&
      (attacker.comboRush ||
        (attacker.chaseEscape && attacker.ttl && attacker.queue === 'chakraDash'));
    if (!pursuing) attacker.followUps.length = attacker.ttl = 0;
    attacker.link = attacker.combo = 0;
    attacker.connected = false;
  }
  // Break tracking as well as the hit counter. Otherwise later passes
  // of a barrage can swap the defender straight back off a distant blade.
  breakCombo(attacker, relocated = false) {
    this.endString(attacker, relocated);
    attacker.approach = null;
    if (attacker.raijinRoute) delete attacker.raijinRoute;
    if (attacker.move) {
      attacker.broken = true;
      attacker.used = true;
      attacker.vx = attacker.vz = 0;
    }
  }
  // Only the affected fighter's attacks get a different body to aim at.
  // Keep the two players as the camera and input reference.
  targetFor(f, rival) {
    return this.mirror && this.mirror.target === f ? this.mirror.copy : rival;
  }
  attackAxis(f) {
    const m = this.mirror;
    return m && (f === m.copy || f === m.target) ? m.axis : this.axis;
  }
  mirrorPoint(caster, target) {
    const gap = this.distance(caster, target);
    if (caster.mode === 'hit' && gap < 350) return caster;
    // Meet an incoming shot on the flight line. Prefer the middle of a
    // fan, and never bring an outbound or spent projectile back into play.
    let best = Infinity,
      point;
    for (const s of this.shots) {
      if (s.owner !== target || s.evaded || s.feint) continue;
      const dx = caster.x - s.x,
        dz = caster.z - s.z;
      const speed = this.geometry.hypot(s.vx, s.vz);
      const toward = (dx * s.vx + dz * s.vz) / speed;
      if (!(toward > 0)) continue;
      const score = Math.abs(dx * s.vz - dz * s.vx) / speed + toward * 0.2;
      if (score >= best) continue;
      best = score;
      const frames = clamp(toward / speed, 1, 4);
      point = {
        x: onStage(s.x + s.vx * frames),
        z: depthLimit(s.z + s.vz * frames),
        y: clamp(s.y + s.vy * frames - 145, 0, 201),
      };
    }
    if (point) return point;
    if (
      target.focusPoint &&
      (['kirin', 'planet', 'burial', 'amaterasu'].includes(target.mode) ||
        (target.id === 4 && target.mode === 'nova') ||
        (target.id === 1 && target.mode === 'barrage'))
    )
      return target.focusPoint;
    if (gap <= 161) return caster;
    return {
      x: lerp(target.x, caster.x, 132 / gap),
      z: lerp(target.z, caster.z, 132 / gap),
      y: target.y,
    };
  }
  castMirror(caster, target) {
    if (!target.hp || caster.suppressed) return;
    if (target.riftAxis) return this.refuse(caster, 'NO TARGET');
    if (target.id === 1 && this.blockAtPrism(caster, target)) return this.refuse(caster, 'PRISM WALL');
    if (caster.energy < COUNTER_COST) return this.refuse(caster, 'NEED 15 CHAKRA');
    const point = this.mirrorPoint(caster, target);
    const copy = new Actor(target.id, point.x, caster.side);
    copy.lastX = copy.x;
    copy.y = copy.lastY = point.y ?? 0;
    copy.z = copy.lastZ = point.z;
    copy.mark = caster.mark;
    if (caster.mode === 'hit' && point === caster) {
      copy.set('hit');
      copy.stun = caster.stun;
      copy.reaction = caster.reaction;
      copy.vy = caster.vy;
      copy.vx = caster.vx;
    }
    caster.energy -= COUNTER_COST;
    caster.set(caster.airborne ? 'jump' : 'idle');
    caster.stun = caster.flash = caster.ttl = caster.followUps.length = 0;
    caster.noticeTime = caster.vx = caster.vy = caster.vz = 0;
    caster.reaction = caster.drift = caster.steering = caster.pass = caster.cancelDir = null;
    caster.queue = '';
    // Clear the copy's silhouette without taking Itachi out of jab range.
    if (this.distance(copy, caster) < 90) {
      const { x, z } = this.axis;
      let step = 104 * caster.side;
      if (Math.abs(caster.x - z * step) > STAGE_HALF || Math.abs(caster.z + x * step) > STAGE_DEPTH)
        step *= -1;
      caster.x = caster.lastX = onStage(caster.x - z * step);
      caster.z = caster.lastZ = depthLimit(caster.z + x * step);
    }
    this.mirror = { caster, target, copy, left: MIRROR_TICKS, axis: this.axis, recoil: null };
    this.orient();
    copy.face = this.direction(copy, target);
    target.face = -copy.face;
    // The copy's entrance belongs to both views. Only motion effects
    // attached to an actor carry its actorId for per-seat masking.
    this.effect('flock', copy.x, copy.y + 110, copy.face, colors[3], 1, 16, copy.z);
    Sound.play('flock', this.pan(copy.x));
  }
  advanceCopy() {
    const { copy, target } = this.mirror;
    copy.lastX = copy.x;
    copy.lastY = copy.y;
    copy.lastZ = copy.z;
    copy.t++;
    if (copy.flash) copy.flash--;
    if (copy.stun && !--copy.stun) copy.set(copy.airborne ? 'jump' : 'idle');
    this.physics(copy);
    copy.face = this.direction(copy, target);
  }
  endMirror() {
    const { copy, target, recoil } = this.mirror;
    this.mirror = null;
    this.effect('reveal', copy.x, copy.y + 105, copy.face, colors[3], 1, 28, copy.z);
    Sound.play('reveal', this.pan(copy.x));
    if (!recoil || target.tsuku || (target.hp && target.mode === 'down')) return;
    this.breakCombo(target);
    target.set(recoil.mode);
    target.stun = Math.max(target.stun, recoil.stun);
    target.hidden = target.inv = 0;
    target.cancelDir = null;
    delete target.cancelSwap;
    if (target.riftAxis) this.endSolo(target);
    if (target.id === 4) target.phaseTicks = target.riftEscape = 0;
    const { x, z } = this.axis;
    // Preserve the last hit's world direction across sidesteps and cross-ups.
    target.vx = recoil.x * x + recoil.z * z;
    target.vz = recoil.z * x - recoil.x * z;
    target.vy = recoil.vy;
    target.flash = 5;
    target.reaction = this.beat = { ...recoil.reaction, at: this.time, stop: 0 };
    this.effect('hit', target.x, target.y + 145, target.face, colors[3], 1, 15, target.z);
    Sound.play('hit', this.pan(target.x));
  }
  counterWindow(f) {
    if (this.mirrorUpdate)
      return (
        f.id === 3 &&
        f.hp > 0 &&
        !this.mirror &&
        !this.ending &&
        !f.veil &&
        !f.flight &&
        !f.tsuku &&
        !f.phantom &&
        f.mode !== 'down' &&
        f.mode !== 'reform'
      );
    // Only the explicit defensive packet can use these last delayed frames.
    // In older rooms a new W+U after recovery still means shuriken spread.
    return (
      canCounter(f) ||
      (this.kind === 3 &&
        f.id === 3 &&
        f.counterUntil >= this.time &&
        f.hp > 0 &&
        !f.veil &&
        !f.tsuku &&
        ['idle', 'run', 'jump'].includes(f.mode))
    );
  }
  // Resolve the same command for new and legacy room rules. The old
  // false menu must only be simulated when an older peer expects it.
  eyeCounter(a, b) {
    if (a.suppressed || !this.counterWindow(a)) return;
    a.counterUntil = -1;
    if (this.mirrorUpdate) return this.castMirror(a, b);
    if (this.piercesGenjutsu(b)) return this.refuse(a, 'RINNEGAN');
    if (!counterRange(a, b, this.geometry)) return this.refuse(a, 'OUT OF RANGE');
    if (a.energy < COUNTER_COST) return this.refuse(a, 'NEED ' + COUNTER_COST + ' CHAKRA');
    a.energy -= COUNTER_COST;
    this.breakCombo(b);
    for (const f of [a, b]) {
      f.set(f.airborne ? 'jump' : 'idle');
      f.stun = f.flash = f.ttl = f.hidden = f.followUps.length = 0;
      f.vx = f.vz = f.vy = 0;
      f.drift = f.steering = f.pass = f.cancelDir = null;
      f.rewindRequest = false;
      f.queue = '';
    }
    a.noticeTime = 0;
    a.inv = Math.max(6, a.inv);
    b.mindPause = PAUSE_TICKS;
    this.effect('illusion', b.x, b.y + 165, b.face, colors[3], 1, 18, b.z).targetId = b.id;
    Sound.play('tsukuyomi', this.pan(b.x));
  }
  comboCancel(a, b) {
    const direction = a.cancelDir,
      kind = a.cancelSwap;
    delete a.cancelSwap;
    a.cancelDir = null;
    const sealFallback = a.sealFallback;
    delete a.sealFallback;
    if (a.mode === 'down' || !a.hp || (!a.id && a.suppressed)) return false;
    const hit = a.mode === 'hit';
    if (a.id === 5) {
      if (!this.limboPressure || a.limbo.length) return this.shiftLimbo(a, b);
      if (this.pushWindow(a)) return this.almightyPush(a, b);
      this.refuse(a, a.suppressed ? 'SUPPRESSED' : 'PUSH ON HIT OR BLOCK');
      return false;
    }
    if (a.id === 2 && vanished(b) && kind !== 'selfSwap') {
      this.refuse(a, 'NO TARGET');
      return false;
    }
    if (a.id === 2) {
      const cost = this.swapCost();
      if (a.swapCD || a.energy < cost) {
        a.notice = a.swapCD ? 'SWAP RECHARGING' : this.needMeter(a, cost);
        a.noticeTime = 50;
        return false;
      }
      const obj = kind && this.swapTarget(a, b, kind, direction);
      if (kind && !obj) {
        this.refuse(a, 'NO SWAP TARGET');
        return false;
      }
      const defending = kind && this.swapPressure(a, b);
      a.energy -= cost;
      a.swapCD = SWAP_COOLDOWN;
      a.set('step');
      a.inv = 7;
      a.noticeTime = 0;
      // A tap received after the swap during hit-stop is a pursuit input.
      if (!['jab', 'heavy'].includes(a.queue)) a.ttl = a.followUps.length = 0;
      if (hit) {
        a.stun = a.flash = 0;
        b.combo = b.link = 0;
      }
      if (obj) {
        this.exchangeWeapon(a, b, kind, obj, defending);
        return true;
      }
      if (hit && this.gravityKit) this.breakCombo(b, true);
      this.swapPlaces(a, b);
      // Leave a delayed sword cut where Sasuke stood. Catching an active
      // attack steals its startup. An alert neutral rival can guard or dash.
      this.zones.push({ type: 'rift', x: b.x, y: b.y, z: b.z, age: 0, life: 15, wait: 0 });
      if (
        b.move &&
        b.mode !== 'step' &&
        b.mode !== 'nova' &&
        !b.inv &&
        !b.barrier &&
        !outOfReach(b) &&
        b.t <= b.move[1]
      ) {
        b.set('hit');
        b.stun = 14;
        b.ttl = b.followUps.length = 0;
        b.combo = b.link = 0;
        b.reaction = null;
      }
      return true;
    }
    const blade = a.id === 1 ? null : this.bladeTarget(a, true, direction);
    if (blade?.decoy) {
      this.releaseSecurity(a);
      return false;
    }
    if (!a.id && !blade && sealFallback) {
      // Place a mark without buying a free hit-stun reset or stealing a turn.
      this.placeEscapeSeal(a, b);
      return false;
    }
    if (a.id ? a.barrierCD : !blade) {
      a.notice = a.id ? 'BARRIER RECHARGING' : 'NO PLANTED KUNAI';
      a.noticeTime = 50;
      return false;
    }
    if (a.id) {
      this.raiseBarrier(a);
      if (!hit) return false; // Whis may keep swinging under his barrier.
    }
    if (hit) {
      a.stun = a.flash = 0;
      if (!a.id || b.mode === 'pull' || b.dance) this.breakCombo(b, !a.id);
      else b.combo = b.link = 0;
    }
    a.followUps.length = 0;
    a.ttl = 0;
    if (!a.id) this.flyToBlade(a, b, blade);
    else {
      a.face = this.direction(a, b);
      a.vx = a.vz = 0;
      a.set('step');
    }
    return true;
  }
  // One tick uses 600 subunits per point. Rates stay exact through releases,
  // rollback and repeated toggles at a special's resource threshold.
  spend(f, rate) {
    const left = Math.round(f.energy * 600) - rate * 10;
    f.energy = clamp(left, 0, 60000) / 600;
    return left >= 0;
  }
  // Movement and camera share a ground reference independent of rendering.
  // Keep right fixed during a sidestep, including a brief stop or reversal.
  // Only visible movement can turn the reference shared by both players.
  updateMoveAxis() {
    if (this.p[0].riftAxis || this.p[1].riftAxis) return;
    const moving = this.p.find((f) => f.steering);
    if (moving) {
      this.moveAxis = moving.steering;
      this.settle = 12;
      return;
    }
    // After a cross-up the previous sidestep may point straight at the
    // opponent. Reacquire before the next strafe, leaving held lanes alone.
    if (
      this.lockOnSteering &&
      !this.film &&
      this.p.some(
        (f) =>
          f.move || f.mode === 'dash' || f.mode === 'run' || (f.mode === 'charge' && f.strideStep),
      )
    ) {
      const { x, z } = this.axis;
      const side = this.projectionSign(this.moveAxis.x * x + this.moveAxis.z * z);
      this.moveAxis = { x: x * side, z: z * side };
      this.settle = 0;
      return;
    }
    if (this.settle) {
      this.settle--;
      return;
    }
    // Reacquire during an approach or attack. Once stopped, keep the
    // picked lane so a later opposite input retraces the path.
    if (this.p.every((f) => !f.move && !f.flight && f.mode !== 'dash' && !f.strideStep)) return;
    const { x, z } = this.moveAxis;
    const dot = x * this.axis.x + z * this.axis.z;
    const cross = x * this.axis.z - z * this.axis.x;
    const angle = this.geometry.atan2(cross * this.projectionSign(dot), Math.abs(dot));
    const delta = clamp(angle, -0.026, 0.026);
    const c = this.geometry.cos(delta),
      s = this.geometry.sin(delta);
    this.moveAxis = { x: x * c - z * s, z: x * s + z * c };
  }
  // Lock the course of a held chord in world space. A normal W/S step
  // tracks the target. During a free pass the same press carries through.
  walkVector(f, rival, input, speed, passThrough = false) {
    const side = input.dir || 0,
      forward = -(input.depth || 0);
    f.steering = side ? f.steering || this.moveAxis : null;
    let lane = f.steering || this.moveAxis;
    let dx = rival.x - f.x,
      dz = rival.z - f.z;
    const gap = this.geometry.hypot(dx, dz);
    if (f.riftAxis || rival.riftAxis) {
      const face = f.riftAxis ? f.riftAxis.face : -rival.riftAxis.face;
      dx = this.axis.x * face;
      dz = this.axis.z * face;
    } else if (gap > 0.01) {
      dx /= gap;
      dz /= gap;
    } else {
      dx = this.axis.x * f.face;
      dz = this.axis.z * f.face;
    }
    if (!forward || !(passThrough || side)) f.pass = null;
    else {
      if (!f.pass || f.pass.forward !== forward || f.pass.side !== side) {
        if (side) {
          const facing = this.projectionSign(dx * lane.x + dz * lane.z);
          // The opponent may now be far off the original sidestep axis.
          // Aim a fresh diagonal at their current bearing, then hold it.
          if (this.lockOnSteering) f.steering = lane = { x: dx * facing, z: dz * facing };
          else {
            dx = lane.x * facing;
            dz = lane.z * facing;
          }
        }
        f.pass = { x: dx, z: dz, forward, side };
      }
      dx = f.pass.x;
      dz = f.pass.z;
    }
    const step = speed / (side && forward ? Math.SQRT2 : 1);
    f.backpedal = forward < 0;
    return { x: step * (forward * dx - side * lane.z), z: step * (forward * dz + side * lane.x) };
  }
  // Physics and attack reactions use the fight axis. Project only at the
  // boundary so turning to face the adversary never rotates prior momentum.
  drive(a, vector, rate = 1, axis = this.axis) {
    const prior = a.drift;
    const x = lerp(prior?.x || 0, vector.x, rate);
    const z = lerp(prior?.z || 0, vector.z, rate);
    a.drift = { x: x * 0.81, z: z * 0.81 };
    a.vx = x * axis.x + z * axis.z;
    a.vz = z * axis.x - x * axis.z;
  }
  locomotion(a, input, scale = 1) {
    // Only brake a straight approach. A side chord, hidden pass or dash
    // must still be able to carry the fighter past the opponent.
    const other = this.targetFor(a, this.p[a === this.p[0] ? 1 : 0]);
    const approaching = input.walk
      ? input.depth === -1 && !input.dir
      : input.dir === a.face && !input.depth;
    const approach =
      this.guardSpacing &&
      !outOfReach(a) &&
      !other.riftAxis &&
      !a.airborne &&
      other.y < 86 &&
      approaching
        ? clamp((this.distance(a, other) - 110) / 53, 0, 1)
        : 1;
    const boost = a.riftAxis ? 1.65 : this.realm && a.id === 4 ? 1.25 : 1;
    const speed = movement[a.id].run * scale * approach * boost;
    const rate = a.airborne ? 0.14 : 0.41;
    if (input.walk) {
      this.drive(a, this.walkVector(a, other, input, speed, outOfReach(a)), rate);
      return;
    }
    // CPU and cinema commands already specify radial and tangent motion.
    a.steering = a.pass = a.drift = null;
    const stride = speed / (input.dir && input.depth ? Math.SQRT2 : 1);
    a.vx = lerp(a.vx, (input.dir || 0) * stride, rate);
    a.vz = lerp(a.vz, (input.depth || 0) * stride, rate);
    a.backpedal = false;
  }
  conceal(a) {
    const real = Object.assign(new Actor(3, a.x, a.side), a, {
      trail: [],
      followUps: [],
      cancelDir: null,
      ttl: 0,
      veil: null,
    });
    // Sasuke's active effects keep counting down on the fighter.
    // Revealing must not resurrect a captured or expired effect.
    if (this.rinneganBreak) this.clearGenjutsu(real);
    real.vx = real.vy = real.vz = 0;
    real.drift = real.pass = null;
    a.steering = a.pass = a.drift = null;
    real.set('guard');
    a.veil = real;
    if (this.illusoryDouble) {
      a.wait = a.intent = a.defend = 0;
    }
    a.set('idle');
    a.vx = a.vy = a.vz = a.ttl = 0;
    a.followUps.length = 0;
    a.backpedal = false;
  }
  doubleInput(a, b) {
    const cmd = { dir: 0, depth: 0, press: '' };
    if (this.illusoryDouble) {
      // Only the visible body's range can influence its decisions. Otherwise
      // the opponent could locate the hidden caster by watching the aura.
      const gap = this.distance(a, b);
      if (this.doubleCharge && gap > movement[a.id].dash * DASH_TICKS + DOUBLE_CONTACT)
        return { ...cmd, charge: true };
      // Rush on entry or the moment a charging double can close the gap.
      const opening = a.veil.t === 1 || (this.doubleCharge && a.mode === 'charge');
      if (opening && gap >= 280 && !a.cd)
        return { ...cmd, dir: this.direction(a, b), press: 'dash' };
      if (a.veil.t < 11 || a.mode === 'dash') return cmd;
      return this.ai(a, b, true);
    }
    // Earlier peers must replay the original decisions exactly.
    if (a.stun || a.broken || !b.hp) return cmd;
    const gap = this.distance(a, b);
    if (this.rinneganBreak) {
      // One opening dash, then a predictable single punch. Commit before
      // swinging so a retreat, jump or guard can bait a miss. No reads,
      // follow-ups or repeated dashes, even if the first punch connects.
      const age = a.veil.t;
      if (a.move) return cmd;
      if (a.doubleJabAt != null && age < a.doubleJabAt + 90) {
        if (age === a.doubleJabAt) cmd.press = 'jab';
        return cmd;
      }
      if (gap <= 160) a.doubleJabAt = age + 24;
      else {
        cmd.dir = this.direction(a, b);
        if (age === 1 && gap >= 280 && !a.cd) cmd.press = 'dash';
      }
      return cmd;
    }
    // Match the previous playtest's stronger double in mixed rooms.
    if (a.move) {
      // Confirm each light hit before committing to the next. Stop after
      // the first two-hit link so the rival gets a chance to respond.
      if (
        a.connected &&
        !a.ttl &&
        a.t === a.move[1] &&
        ['jab', 'kick', 'cross'].includes(a.mode) &&
        b.mode === 'hit' &&
        gap <= 245
      )
        cmd.press = 'jab';
      return cmd;
    }
    if (gap > 160) {
      cmd.dir = this.direction(a, b);
      if (gap >= 280 && !a.cd && a.mode !== 'dash' && !a.airborne) cmd.press = 'dash';
    } else if (a.veil.t >= 8 && !b.inv && b.mode !== 'down' && Math.abs(a.y - b.y) < 114) {
      cmd.press = (a.link && a.combo >= 3) || (b.mode === 'guard' && b.id !== 1) ? 'heavy' : 'jab';
    }
    return cmd;
  }
  faceHidden(real, b) {
    const gap = this.distance(real, b);
    if (gap < 1) return;
    real.face = this.direction(real, b);
    real.axis = { x: ((b.x - real.x) * real.face) / gap, z: ((b.z - real.z) * real.face) / gap };
  }
  walkHidden(a, b, input) {
    const real = a.veil;
    real.t++;
    real.lastX = real.x;
    real.lastZ = real.z;
    const move = this.walkVector(real, b, input, movement[3].run * 0.79, true);
    real.x = onStage(real.x + move.x);
    real.z = depthLimit(real.z + move.z);
    this.faceHidden(real, b);
    real.strideStep = this.geometry.hypot(real.x - real.lastX, real.z - real.lastZ) / 184;
    real.stride = (real.stride + real.strideStep) % 1;
    if (real.strideStep)
      real.travelYaw = this.geometry.atan2(real.x - real.lastX, real.z - real.lastZ);
    for (const k of ['illusion', 'assistCD', 'cd', 'eyeCD', 'inv', 'lastHit'])
      if (real[k]) real[k]--;
    real.red = lerp(real.red, real.hp, 0.08);
  }
  reveal(a, b) {
    const real = a.veil;
    if (!real) return;
    if (this.distance(real, a) > 2 || a.hp !== real.hp || a.mark !== real.mark || a.stun) {
      this.effect('reveal', a.x, a.y + 105, a.face, colors[3], 1, 28, a.z).actorId = a.id;
      Sound.play('reveal', this.pan(a.x));
    }
    if (this.illusoryDouble) {
      // Discard the projection, never restore a snapshot of the rival.
      // A real shot fired before E still counts even if it lands during E.
      delete b.illusionDamage;
      delete b.illusionRed;
      delete b.illusionExposure;
      this.shots = this.shots.filter((s) => !s.illusory);
      this.zones = this.zones.filter((z) => !z.illusory);
      real.combo = real.link = real.gained = 0;
    } else if (this.duelUpdate) {
      // Earlier rooms carry the double's real combo across the handoff.
      real.combo = a.combo;
      real.link = a.link;
      real.gained = a.gained;
      real.defend = a.defend;
    }
    delete a.doubleJabAt;
    Object.assign(a, real, {
      // Only the private rig needs its own facing. The public fighter must
      // resume tracking the live battle axis on the very first frame.
      axis: null,
      pass: null,
      drift: null,
      veil: null,
      guardLatch: true,
      pendingReveal: false,
      ttl: 0,
      stun: 0,
      trail: [],
      followUps: [],
      cancelDir: null,
    });
    a.set('idle');
    a.lastX = a.x;
    a.lastY = a.y;
    a.lastZ = a.z;
    this.orient();
    a.face = this.direction(a, b);
    if (!b.move && !b.stun && !vanished(b)) b.face = -a.face;
    if (b.link || b.mode === 'barrage' || b.mode === 'chain' || b.approach) {
      this.endString(b, true);
      b.approach = null;
      b.used = true;
      if (b.move) b.broken = true;
      b.vx = b.vz = 0;
    }
  }
  startFlight(a, b, input) {
    if (
      (a.mode === 'down' && !a.veil) ||
      a.mode === 'reform' ||
      (a.veil || a).energy < FLIGHT_COST
    ) {
      if (!a.veil) this.refuse(a, this.needMeter(a, FLIGHT_COST));
      if (a.falseSecurity && a.energy < FLIGHT_COST) this.releaseSecurity(a);
      return false;
    }
    if (a.veil) this.reveal(a, b);
    if (a.stun || b.approach || (b.link && b.move)) this.breakCombo(b);
    a.energy -= FLIGHT_COST;
    a.ttl = a.stun = a.inv = a.vx = a.vz = a.vy = a.flash = a.followUps.length = 0;
    a.flight = 1;
    a.releaseDown = input.depth > 0;
    a.guardLatch = true;
    a.set('flock');
    this.effect('flock', a.x, a.y + 110, a.face, colors[3], 1, 20, a.z).actorId = a.id;
    Sound.play('flock', this.pan(a.x));
    return true;
  }
  fly(a, b, input, toggle) {
    if (!input.depth || input.depth < 0) a.releaseDown = false;
    if (toggle || (a.flight >= 30 && (!a.energy || !this.spend(a, 10)))) {
      a.flight = 0;
      a.set('reform');
      a.inv = 6;
      a.vx = a.vz = a.vy = 0;
      this.effect('flock', a.x, a.y + 110, a.face, colors[3], 1, 15, a.z).actorId = a.id;
      Sound.play('flock', this.pan(a.x));
      return;
    }
    a.flight++;
    const command = a.releaseDown ? { ...input, depth: 0 } : input;
    this.drive(a, this.walkVector(a, b, command, 16, true));
    a.face = this.direction(a, b);
    a.vy = -Math.min(a.y, 8);
    a.ttl = a.followUps.length = 0;
  }
  // A missed swing can hand off to another swing, never a chase or a finisher.
  beginLink(a, b, route, stage, freeSwing = false) {
    a.set('chain');
    a.stage = stage;
    a.route = route;
    a.finisher = stage === 3 || route === 'flame';
    a.face = this.direction(a, b);
    a.ttl = 0;
    a.vz = 0;
    if (freeSwing) {
      a.freeSwing = true;
      a.vx = a.face * 5;
      return;
    }
    a.vx = a.face * clamp(this.distance(a, b) - 124, 0, 14);
    if (!a.id && !a.suppressed) a.tagged = true;
    if (this.spatialRecall && a.id === 1 && a.recallPoint && stage % 2) a.vx = a.vy = 0;
    else if ((route === 'up' && stage === 1) || route === 'air') a.vy = clamp((b.y - a.y) * 0.22, 4, 14);
    if (a.finisher) {
      if (
        (!a.id && route === 'neutral') ||
        (a.id === 3 && ['neutral', 'flame'].includes(route)) ||
        (a.id === 1 && (!this.timeKit || route === 'air'))
      ) {
        const fx = this.effect('firecast', a.x, a.y + 159, a.face, colors[a.id], 1, 11, a.z);
        Object.assign(fx, { attackerId: a.id, toX: b.x, toY: b.y + 92, toZ: b.z });
        Sound.play(a.id === 3 ? 'fireball' : 'charge', this.pan(a.x));
      }
    }
  }
  staffBranch(a) {
    if (a.id === 1 && this.prismKit && this.spatialRecall && !a.suppressed &&
        (a.route === 'up' || a.route === 'down')) return a.route;
  }
  // The target enters, then exits on Whis's other side. Give the caster
  // three frames to turn. Only a live, confirmed hit can move a rival.
  staffGate(a, b) {
    if (a.stage !== 0 && a.stage !== 2) return;
    const branch = this.staffBranch(a);
    if (!b.stun || b.inv || outOfReach(b) || vanished(b) || this.mirror) return;
    if (a.t === 1) {
      const axis = this.axis;
      const side = this.direction(a, b);
      let exit;
      for (const sign of [-side, side]) {
        const point = {
          x: onStage(a.x + axis.x * sign * 140),
          z: depthLimit(a.z + axis.z * sign * 140),
          y: branch === 'up' ? 22 : branch === 'down' ? 180 :
            clamp(a.y + (a.route === 'up' ? 43 : a.route === 'down' ? 69 : 10), 0, 195),
        };
        if (this.prism && !this.prism.outside) this.projectToPrism(point);
        if (!exit || this.distance(a, point) > this.distance(a, exit)) exit = point;
        if (this.distance(a, point) >= 112) break;
      }
      if (this.distance(a, exit) < 84) return;
      a.staffGate = exit;
      a.face = this.direction(a, exit);
      const fx = this.effect('whisPortal', b.x, b.y + 99, a.face, colors[1], 1, 17, b.z);
      Object.assign(fx, {
        toX: exit.x, toY: exit.y + 99, toZ: exit.z, targetId: b.id, stage: a.stage, route: a.route,
      });
      Sound.play('warp', this.pan(b.x));
    }
    if (a.staffGate && a.t <= 4) {
      a.vx = a.vy = a.vz = b.vx = b.vy = b.vz = 0;
      if (branch) a.vy = -Math.min(a.y / (5 - a.t), 24);
      if (a.t === 4) {
        Object.assign(b, a.staffGate);
        this.prismWarp(b);
        if (branch === 'down') b.vy = -23;
        delete a.staffGate;
        this.orient();
        b.face = this.direction(b, a);
        a.face = -b.face;
        // The old reaction faced the entrance. Turn back toward the chop.
        if (b.reaction)
          b.reaction = { ...b.reaction, x: this.axis.x * a.face, z: this.axis.z * a.face };
      }
    }
  }
  // Each recorded pose precedes physics. Once the next tap has committed,
  // play only the flight since the second chop, without replaying the hit.
  beginStaffRecall(a, b) {
    const spot = a.recallPoint;
    delete a.recallPoint;
    if (
      !spot || a.broken || a.suppressed || b.mode !== 'hit' || !b.stun ||
      b.inv || outOfReach(b) || vanished(b) || this.mirror || !b.t ||
      b.reaction?.attacker !== 1 || b.reaction.attack !== 'chain'
    ) return;
    const flight = this.history.slice(-b.t).reverse();
    const path = [rewindSample(b, this.axis), ...flight.map((s) => s.doublePose || s)];
    const dest = path[path.length - 1];
    if (this.distance(dest, spot) > 1 || Math.abs(dest.y - spot.y) > 1) return;
    const duration = 15;
    this.staffRecall = { path, targetId: b.id, t: 0, duration };
    a.vx = a.vy = a.vz = b.vx = b.vy = b.vz = 0;
    const fx = this.effect('whisRecall', b.x, b.y + 99, a.face, colors[1], 1, 20, b.z);
    Object.assign(fx, {
      toX: dest.x, toY: dest.y + 99, toZ: dest.z, targetId: b.id,
      stage: a.stage, route: a.route, path, duration,
    });
    Sound.play('warp', this.pan(b.x));
  }
  advanceStaffRecall(inputs) {
    const r = this.staffRecall;
    const victim = this.p[0].id === 1 ? this.p[1] : this.p[0];
    // A short hit pause accepts defensive cancels and the next attack,
    // but cannot advance any world timers, apply damage or consume a seal.
    for (let i = 0; i < 2; i++) {
      const f = this.p[i];
      if ((this.kind === 0 || this.kind === 2) && i === 1) continue;
      if (f.id === 4 && inputs[i].guard && this.canPhaseHit(f)) f.phaseTap = true;
      if (inputs[i].press) this.buffer(f, inputs[i], true);
    }
    const t = r.t + 1;
    const cursor = easeUnit(t / r.duration) * (r.path.length - 1);
    const index = Math.floor(cursor);
    const from = r.path[index], to = r.path[index + 1] || from;
    for (const key of ['x', 'y', 'z', 't', 'vy'])
      victim[key] = lerp(from[key], to[key], cursor - index);
    this.fx = this.fx.filter((e) => ++e.t < e.life);
    if (t === r.duration) {
      const whis = this.p[0].id === 1 ? this.p[0] : this.p[1];
      // The last low recall lifts the victim into the overhead staff.
      victim.vy = whis.finisher && this.staffBranch(whis) === 'down' ? 16.5 : 0;
      victim.stun = Math.max(16, victim.stun);
      this.staffRecall = null;
      this.orient();
    } else this.staffRecall = { ...r, t };
    this.frameFighters();
  }
  // 3.37 mixed rooms keep the original caster crossing and instant return.
  foldStaff(a, b) {
    const { stage, route, t } = a;
    const recall = stage === 1 || stage === 3;
    if (t !== (recall ? 3 : 1) || b.inv || !b.stun || outOfReach(b) || vanished(b)) return;
    const body = recall ? b : a;
    let dest;
    if (recall) {
      dest = a.recallPoint;
      if (!dest) return;
      delete a.recallPoint;
    } else {
      const axis = this.attackAxis(a);
      const side = this.direction(a, b);
      const gap = stage === 0 ? 158 : 181;
      const height = route === 'down' ? 92 : route === 'up' ? -24 : 0;
      // At a wall, exit on the open side instead of stacking both bodies.
      for (const sign of [side, -side]) {
        const candidate = {
          x: onStage(b.x + axis.x * sign * gap),
          z: depthLimit(b.z + axis.z * sign * gap),
          y: clamp(b.y + height, 0, 201),
        };
        if (!dest || this.distance(candidate, b) > this.distance(dest, b)) dest = candidate;
        if (this.distance(dest, b) >= gap - 1) break;
      }
    }
    const fx = this.effect(
      recall ? 'whisRecall' : 'whisPortal',
      body.x,
      body.y + 99,
      a.face,
      colors[1],
      1,
      recall ? 18 : 16,
      body.z,
    );
    Object.assign(fx, { toX: dest.x, toY: dest.y + 99, toZ: dest.z, route, stage });
    Object.assign(body, dest, { vx: 0, vy: 0, vz: 0 });
    this.orient();
    a.face = this.direction(a, b);
    Sound.play(recall ? 'dash' : 'warp', this.pan(body.x));
  }
  strikeLink(a, b) {
    const { t, stage, route } = a;
    if (!a.finisher && t === 9 && (a.connected || a.feint || (this.stormKit && !this.film))) {
      a.slice = 1;
      a.used = false;
      Sound.play('swing', this.pan(a.x));
    }
    if (a.freeSwing || (b.mode !== 'hit' && !b.tsuku)) return;
    const staff = this.timeKit && a.id === 1 && route !== 'air';
    if (staff && !a.suppressed) {
      if (this.spatialRecall) {
        this.staffGate(a, b);
        if (a.staffGate || a.t === 4 && (stage === 0 || stage === 2)) return;
      } else this.foldStaff(a, b);
    }
    const range = this.distance(a, b);
    if (t === 1 && !a.id && (stage !== 1 || route === 'down')) {
      this.beside(a, b, true, 156, b.y + (route === 'down' && a.finisher ? 113 : 16));
    }
    if (t === 2 && a.id === 3 && route === 'down' && stage === 2) {
      this.effect('flock', a.x, a.y + 116, a.face, colors[3], 1, 18, a.z).actorId = a.id;
      const x = onStage(b.x + this.axis.x * a.face * 112),
        z = depthLimit(b.z + this.axis.z * a.face * 112);
      if (this.geometry.hypot(x - b.x, z - b.z) > 86) {
        a.x = x;
        a.z = z;
        a.face = -a.face;
        this.orient();
        this.effect('flock', x, a.y + 116, a.face, colors[3], 1, 14, z).actorId = a.id;
      }
    }
    if (a.id === 3 && route === 'up' && stage === 1 && t === 2)
      this.effect('flock', a.x, a.y + 90, a.face, colors[3], 1, 22, a.z).actorId = a.id;
    if (a.id === 3 && route !== 'up' && stage === 1 && t === 1) {
      const clone = this.effect('echo', a.x, a.y, a.face, colors[3], 1, 23, a.z + 58);
      clone.id = 3;
    }
    if (!staff && a.id === 1 && route === 'down' && stage === 1 && t === 2)
      this.effect('shield', b.x, b.y + 12, a.face, colors[1], 0.8, 20, b.z);
    if (t <= a.move[0]) {
      const keep =
        route === 'flame' || (a.id === 3 && a.finisher && route === 'neutral') ? 240 : 114;
      a.vx = a.face * clamp((range - keep) / (a.move[0] - t + 1), -12, 26);
      const branch = staff && this.staffBranch(a);
      const height = route === 'flame' ? 110 : staff && route === 'down' ? 58 : 0;
      if (branch === 'down') {
        // Both of the low sweeps keep their feet planted. Only the final
        // spike gets a short forward hop to meet the airborne opponent.
        a.vy = a.finisher && t === 1 ? 14 : a.finisher ? a.vy : -Math.min(a.y, 20);
      } else {
        const aim = branch === 'up' ? Math.max(0, b.y - 50) : b.y + height;
        a.vy = clamp((aim - a.y) / (a.move[0] - t + 1), -22, 19);
      }
    }
  }
  canPhaseHit(f) {
    // Sasuke's initial eye trap also uses the hit pose, without a physical impact.
    return this.phaseOnHit && f.mode === 'hit' && f.stun > 0 && (!f.genjutsu || !!f.reaction);
  }
  // E is sampled independently of the attack timeline. Releasing E never
  // resets a move, consumes the next queued jab or starts a recovery timer.
  updatePhase(f, input) {
    const onHit = this.canPhaseHit(f);
    const guard = input.guard || (onHit && f.phaseTap);
    if (f.phaseTap) delete f.phaseTap;
    if (!guard) f.guardLatch = false;
    if (
      !guard ||
      (this.guardKit &&
        (f.mode === 'grab' || input.press === 'grab' || (f.ttl && f.queue === 'grab'))) ||
      f.guardLatch ||
      f.suppressed ||
      f.tsuku ||
      f.phantom ||
      (f.stun && !onHit) ||
      f.mindPause ||
      f.riftEscape ||
      !f.hp
    ) {
      f.phaseTicks = 0;
      return;
    }
    // A simultaneous S+U needs its full meter and still interrupts the attacker.
    if (
      (onHit || this.kamuiUpdate) &&
      (!this.kamuiUpdate || (!this.realm && !f.kamuiCD)) &&
      (input.press === 'step' || f.cancelDir !== null) &&
      f.energy >= costOf(4, 'step', this)
    )
      return;
    // The hit-stun price replaces the entry price. Charge once, alongside
    // the first tick of upkeep, without taking a partial fee on failure.
    const entry = this.balance318 ? (onHit ? 8 : f.phaseTicks ? 0 : 3) : 0;
    if (
      (!this.kamuiUpdate && f.phaseTicks === 300) ||
      (this.balance318 && f.energy < entry + 1.5 / 60) ||
      !this.spend(f, 1.5 + 60 * entry)
    ) {
      f.guardLatch = true; // Release and press again, even on the next tick.
      f.phaseTicks = 0;
      return;
    }
    if (onHit) {
      // Release just Obito. The attacker keeps swinging, so a subsequent
      // contact passes through him only for as long as E stays held.
      f.stun = f.flash = f.vx = f.vy = f.vz = 0;
      f.reaction = null;
      f.set(f.airborne ? 'jump' : 'idle');
    }
    f.phaseTicks++;
  }
  riftFX(f) {
    this.effect('rift', f.x, f.y + 146, f.face, colors[4], 1, 19, f.z);
    Sound.play('warp', this.pan(f.x));
  }
  riftWarp(a, b) {
    if (a.suppressed || vanished(b)) return;
    this.riftFX(a);
    let side = this.direction(a, b);
    const { x, z } = this.attackAxis(a);
    if (Math.abs(b.x + x * side * 119) > STAGE_HALF || Math.abs(b.z + z * side * 119) > STAGE_DEPTH)
      side = -side;
    a.x = a.lastX = onStage(b.x + x * side * 119);
    a.z = a.lastZ = depthLimit(b.z + z * side * 119);
    a.y = a.lastY = b.y;
    this.prismWarp(a);
    a.vx = a.vy = a.vz = 0;
    a.trail.length = 0;
    a.face = -side;
    a.travelYaw = null;
    this.orient();
    this.riftFX(a);
  }
  endSolo(f) {
    if (!f.riftAxis) return;
    // Count active combat ticks, including the entry tick. Never charge
    // a full five seconds for a brief visit or a forced return.
    f.kamuiCD = Math.max(1, KAMUI_SOLO - f.riftEscape);
    f.riftEscape = 0;
    delete f.riftAxis;
    delete f.riftOrigin;
    this.prismWarp(f);
    f.drift = f.steering = f.pass = f.travelYaw = null;
    f.vx = f.vz = f.ttl = f.followUps.length = 0;
    f.set(f.airborne ? 'jump' : 'idle');
    this.orient();
    this.riftFX(f);
  }
  riftStep(a, b, input) {
    const toggle = input.press === 'step' || a.cancelDir !== null;
    a.cancelDir = null;
    if (a.riftAxis) {
      if (toggle) this.endSolo(a);
      // Let the ordinary run and charge animations advance until exit.
      return toggle;
    }
    if (a.riftEscape) {
      if (toggle || --a.riftEscape === 0) {
        a.riftEscape = 0;
        a.vx = a.vz = 0;
        a.set(a.airborne ? 'jump' : 'idle');
        this.riftFX(a);
      } else this.locomotion(a, input, 1.65);
      return true;
    }
    if (!toggle || a.suppressed || a.mode === 'down' || !a.hp) return false;
    if (this.kamuiUpdate && (this.realm || a.kamuiCD)) {
      a.notice = this.realm ? 'ALREADY IN KAMUI' : 'KAMUI RECOVERING';
      a.noticeTime = 38;
      return false;
    }
    const cost = costOf(4, 'step', this);
    if (a.energy < cost) {
      this.refuse(a, 'NEED ' + cost + ' CHAKRA');
      return false;
    }
    a.energy -= cost;
    if (this.kamuiUpdate) {
      if (this.mirror?.target === a) {
        this.endMirror();
        b = this.p[a === this.p[0] ? 1 : 0];
      }
      // Both players keep their entry heading. Turning either camera
      // toward a hidden body would betray movement in the other realm.
      const face = this.direction(a, b);
      a.riftAxis = { x: this.axis.x, z: this.axis.z, face };
      a.riftOrigin = { x: a.x, y: a.y, z: a.z };
      this.moveAxis = this.axis;
      a.face = face;
      b.face = -face;
      b.steering = b.pass = null;
      a.reaction = null;
      a.noticeTime = a.hidden = a.trail.length = 0;
      // Lose the target lock, but an existing False Security illusion persists.
      delete a.genjutsu;
    }
    if (a.stun || b.link || b.approach) this.breakCombo(b);
    a.stun = a.flash = a.ttl = a.followUps.length = a.phaseTicks = 0;
    a.vx = a.vy = a.vz = a.combo = a.link = a.inv = 0;
    a.drift = a.steering = a.pass = null;
    a.set('idle');
    a.riftEscape = this.kamuiUpdate ? KAMUI_SOLO : 42;
    this.riftFX(a);
    return true;
  }
  shiftRealm(a, b, enter) {
    this.prism = null;
    // Freeze the field left behind. Restoring copies keeps snapshots from
    // older rollback frames immutable as weapons start moving again.
    if (enter) {
      this.outside = {
        anchors: this.anchors,
        shots: this.shots,
        zones: this.zones,
        scars: this.scars,
      };
      if (b.groundSeal) {
        this.outside.groundSeal = b.groundSeal;
        delete b.groundSeal;
      }
      this.realm = this.kamuiUpdate ? KAMUI_SHARED : 480;
      this.anchors = [];
      this.shots = [];
      this.zones = [];
      this.scars = [];
    } else {
      const copy = (obj) => ({ ...obj });
      this.anchors = this.outside.anchors.map(copy);
      this.shots = this.outside.shots.map(copy);
      this.zones = this.outside.zones.map(copy);
      this.scars = this.outside.scars;
      if (this.outside.groundSeal) b.groundSeal = this.outside.groundSeal;
      else delete b.groundSeal;
      this.outside = null;
      if (this.kamuiUpdate) a.kamuiCD = Math.max(1, KAMUI_SHARED - this.realm);
      this.realm = 0;
    }
    this.fx.length = 0;
    this.effect(
      enter ? 'absorb' : 'unfold',
      (a.x + b.x) / 2,
      137,
      a.face,
      colors[4],
      1.6,
      34,
      (a.z + b.z) / 2,
    );
    this.flash = 0.22;
    this.shake = 5;
    Sound.play('warp', this.pan(a.x));
  }
  // Choose the lane once, before the combat axis starts to turn. In a
  // mixed-version room use the original fixed-vector guard step.
  guardStep(a, b, input) {
    const reference = a.steering || this.moveAxis;
    a.set('guardDash');
    a.cd = 22;
    a.ttl = a.followUps.length = 0;
    if (this.arcDash) {
      const side = input.dir || 0;
      const center = b.riftOrigin || b;
      const d = this.distance(a, center);
      const x = d > 1 ? (a.x - center.x) / d : -a.face * this.axis.x;
      const z = d > 1 ? (a.z - center.z) / d : -a.face * this.axis.z;
      // side is already camera-relative. Convert to a signed tangent
      // once, including when the fighters have traded places.
      let turn = side * this.projectionSign(x * reference.x + z * reference.z);
      const retreat = input.depth > 0;
      a.backpedal = retreat;
      if (side) {
        a.steering = reference;
        // If a wall leaves less than one body width on the requested
        // side, use the open shoulder instead of crossing through a body.
        const clear = (s) => {
          const px = center.x - z * s * 135,
            pz = center.z + x * s * 135;
          return px === onStage(px) && pz === depthLimit(pz);
        };
        if (!retreat && !clear(turn) && clear(-turn)) turn = -turn;
      }
      a.stepLane = {
        arc: true,
        side,
        turn,
        retreat,
        x,
        z,
        d,
        cx: center.x,
        cz: center.z,
        forward: input.depth < 0,
      };
      if (!a.id) {
        const flash = this.effect(
          'flashDash',
          a.x,
          a.y + 125,
          retreat ? -a.face : a.face,
          colors[0],
          1,
          28,
          a.z,
        );
        flash.guarded = true;
        flash.path = [];
      }
    } else a.stepLane = this.walkVector(a, b, input, 1);
    this.effect('dust', a.x, 5, a.face, colors[a.id], 0.86, 17, a.z).actorId = a.id;
    Sound.play('dash', this.pan(a.x));
    this.glide(a, b);
  }
  glide(a, b) {
    if (this.timeKit && a.id === 1) this.spend(a, 1.2);
    const lane = a.stepLane;
    if (lane.arc) return this.sweepGuard(a, b, lane);
    const speed = 5 + 34 * (1 - easeUnit(a.t / GUARD_DASH_TICKS));
    this.drive(a, { x: lane.x * speed, z: lane.z * speed });
    a.face = this.direction(a, b);
    if (!a.steering && !a.backpedal) {
      a.vx = a.face * clamp(this.distance(a, b) - 114, 0, speed);
      a.vz = 0;
    }
  }
  sweepGuard(a, b, lane) {
    const { x, z, d, turn, retreat, forward } = lane;
    const progress = (a.t + 1) / ARC_TICKS;
    // Take a small first step, pick up speed during the flash, then
    // ease the last foot down. Never change the active collision body.
    const u = lerp(progress, easeUnit(progress), 0.82);
    const range = a.id === 0 ? 744 : a.id === 1 ? 820 : 686;
    let radial,
      lateral = 0;
    if (retreat) {
      radial = d + u * range * (turn ? 0.76 : 1);
      lateral = turn * range * 0.65 * u;
    } else if (!turn) {
      const span = clamp(d - 112, 0, range);
      // Front-load a short closing step, then brake into grab range.
      const brake = range / Math.max(138, span);
      radial = d - span * (1 - this.geometry.pow(1 - u, 1 + (brake - 1) * 1.64));
    } else {
      // Curve around one shoulder and come to rest at striking distance.
      // Beyond dash range sweep toward a flank, without warping across
      // the entire arena. W+side commits more of the dash to pursuit.
      const reach = range + (forward ? 220 : 100);
      const wide = easeUnit((d - reach) / 340);
      const end = lerp(forward ? -126 : -154, d - range * 0.76, wide);
      const along = lerp(easeUnit(u), u, wide);
      radial = lerp(d, end, along);
      const bow = 4 * u * (1 - u) * clamp(214 + d * 0.064, 218, 277);
      lateral = turn * lerp(bow, range * 0.68 * u, wide);
    }
    // Carry the arc with an ordinary stride, but never chase an unseen
    // position, a teleport or another dash. Replace rather than mutate
    // the lane so rollback snapshots keep their original coordinates.
    let { cx, cz } = lane;
    if (!retreat && !lane.detached && d < range + 360) {
      const dx = b.x - cx,
        dz = b.z - cz;
      if (b.riftAxis || vanished(b) || this.geometry.hypot(dx, dz) > 14) {
        a.stepLane = { ...lane, detached: true };
      } else if (dx || dz) {
        cx += dx;
        cz += dz;
        a.stepLane = { ...lane, cx, cz };
      }
    }
    const vx = cx + x * radial - z * lateral - a.x;
    const vz = cz + z * radial + x * lateral - a.z;
    const k = Math.min(1, 92 / Math.max(1, this.geometry.hypot(vx, vz)));
    this.drive(a, { x: vx * k, z: vz * k });
    a.face = this.direction(a, b);
  }
  rest(a) {
    a.set('tired');
    a.stun = TIRED_TICKS;
    a.vx = a.vz = a.inv = a.dodge = a.barrier = 0;
    a.cancelDir = null;
    a.ttl = a.followUps.length = a.combo = a.link = 0;
    delete a.pressure;
    delete a.pressureGap;
    if (a.id === 4) a.phaseTicks = 0;
    this.effect('dust', a.x, a.y, a.face, '#ead8bc', 0.57, 14, a.z).actorId = a.id;
  }
  // Resolve after both players move and normal strikes have had their turn.
  // A clean interruption or simultaneous throw never starts a camera cut.
  tryThrow(a, b) {
    if (
      a.mode !== 'grab' ||
      a.t !== GRAB_CONTACT ||
      a.stun ||
      !a.hp ||
      !b.hp ||
      this.mirror ||
      a.riftAxis ||
      vanished(b) ||
      b.inv ||
      this.hasFlashPriority(b) ||
      b.phaseTicks ||
      b.airborne ||
      b.tsuku ||
      b.phantom ||
      b.mode === 'down' ||
      b.mode === 'hit' ||
      this.distance(a, b) > grabReach(a.id, this.sixPaths)
    )
      return;
    if (b.id === 1 && this.blockAtPrism(a, b)) return;
    if (b.mode === 'grab' && b.t === GRAB_CONTACT && !(a.id === 1 && this.prismWall(b, a))) {
      for (const f of [a, b]) {
        f.t = 15;
        f.vx = -f.face * 12;
      }
      this.effect('shield', (a.x + b.x) / 2, 140, a.face, '#ffe4b5', 0.6, 12, (a.z + b.z) / 2);
      Sound.play('block', this.pan(a.x));
      return;
    }
    if (b.id === 1 && this.defendWhis(a, b, null, a.face)) return;
    if (b.veil) {
      this.effect('flock', b.x, 125, b.face, colors[3], 1, 17, b.z).actorId = 3;
      return;
    }
    const side = this.direction(a, b);
    for (const f of [a, b]) {
      this.breakCombo(f);
      f.vx = f.vy = f.vz = f.stun = f.hidden = f.dodge = f.inv = f.flash = 0;
      f.cancelDir = null;
      f.rewindRequest = f.eyeRequest = false;
      f.reaction = null;
      delete f.pressure;
      delete f.pressureGap;
    }
    a.set('throw');
    b.set('caught');
    a.face = side;
    b.face = -side;
    b.thrower = a.id;
    if (this.sixPaths && (a.id >= 2 || (this.spatialKit && a.id === 1))) {
      const gap = this.distance(a, b);
      // Capture the actual line of contact, including a sidestep during startup.
      a.grip = {
        x: a.x,
        z: a.z,
        gap,
        dx: gap ? (b.x - a.x) / gap : this.axis.x * side,
        dz: gap ? (b.z - a.z) / gap : this.axis.z * side,
      };
    }
    const spark = this.effect('hit', b.x, 149, side, colors[a.id], 0.7, 12, b.z);
    spark.attackerId = a.id;
    spark.attack = 'grab';
    Sound.play('hit', this.pan(b.x));
    this.shake = 2;
  }
  signatureThrow(a, b, t) {
    const { x, z, gap, dx, dz } = a.grip;
    if (a.id === 3) {
      // The flock conceals the cross-up. Keep the original side if the
      // arena wall leaves no room to reappear behind the victim.
      if (t <= 8) {
        const shift = (gap - 144) * easeUnit(t / 8);
        a.x = onStage(x + dx * shift);
        a.z = depthLimit(z + dz * shift);
      } else if (t === 18) {
        const tx = onStage(b.x + dx * 144),
          tz = depthLimit(b.z + dz * 144);
        if (this.geometry.hypot(tx - b.x, tz - b.z) >= 120) {
          a.x = a.lastX = tx;
          a.z = a.lastZ = tz;
          a.face *= -1;
          b.face = -a.face;
          a.throwCrossed = b.throwCrossed = true;
        }
      }
      if (t === 10 || t === 26) Sound.play('reveal', this.pan(a.x));
    } else {
      const angel = a.id === 1,
        crush = a.id === 2,
        chain = a.id === 4;
      const u = chain ? easeUnit((t - 10) / 13) : easeUnit(t / (angel ? 9 : crush ? 8 : 17));
      const reach = lerp(gap, angel ? 220 : crush ? 206 : chain ? 165 : 150, u);
      // If the victim backs into a wall, give the same space to the caster.
      b.x = onStage(x + dx * reach);
      b.z = depthLimit(z + dz * reach);
      a.x = onStage(b.x - dx * reach);
      a.z = depthLimit(b.z - dz * reach);
      if (angel) {
        // The first gate swallows the rig below the floor. Change height
        // while hidden, then accelerate out of the upper gate into impact.
        const fall = clamp((t - 24) / (THROW_TICKS - 24), 0, 1);
        b.y = t < 22 ? 0 : GATE_HEIGHT * (1 - fall * (0.65 + 0.35 * fall));
        if (t === 22) b.lastY = b.y;
        if (t === 3 || t === 22) Sound.play('warp', this.pan(b.x));
        if (t === 16) Sound.play('charge', this.pan(a.x));
        if (t === THROW_TICKS) {
          this.shake = 7;
          this.effect('dust', b.x, 2, a.face, '#c9b799', 1.35, 20, b.z);
          this.effect('shockwave', b.x, 4, a.face, '#85faff', 1.2, 16, b.z);
          Sound.play('heavy', this.pan(b.x));
        }
      } else if (crush) {
        b.y = 78 * easeUnit((t - 10) / 13) * (1 - easeUnit((t - 36) / 10));
        if (t === 9) Sound.play('susanoo', this.pan(a.x));
        if (t === 29) {
          Sound.play('heavy', this.pan(b.x));
          this.shake = 5;
        }
      } else if (chain) {
        b.y = 115 * easeUnit((t - 12) / 13) * (1 - easeUnit((t - 31) / 9));
        if (t === 10) Sound.play('swing', this.pan(b.x));
        if (t === 40) {
          this.shake = 6;
          this.effect('dust', b.x, 3, a.face, '#d4ba9b', 1.4, 19, b.z);
        }
      } else {
        b.y = 45 * easeUnit(t / 14) * (1 - easeUnit((t - 36) / 9));
        if (t === 1) Sound.play('warp', this.pan(b.x));
        if (t === 39) this.effect('shockwave', b.x, 128, a.face, '#dcc6ff', 1.3, 19, b.z);
      }
    }
    this.orient();
    if (t === 18 || t === THROW_TICKS) this.updateMoveAxis();
  }
  // Both actors share one 46-tick timeline. Projectiles, the round clock,
  // hazards and status timers wait so an unrelated hit cannot strand either rig.
  advanceThrow(a, b) {
    const t = ++a.t;
    b.t = t;
    if (a.grip) this.signatureThrow(a, b, t);
    else if (t <= 8) {
      // Ease to arm's length without snapping on the first close-up frame.
      const gap = this.distance(a, b);
      const step = (gap - 144) / (9 - t);
      a.x = onStage(a.x + this.axis.x * a.face * step);
      a.z = depthLimit(a.z + this.axis.z * a.face * step);
      this.orient();
    }
    if (a.hidden) a.hidden--;
    if (a.inv) a.inv--;
    if (a.id === 0 && t === 18 && !a.suppressed) {
      const face = a.face;
      a.tagged = true;
      this.beside(a, b, true, 144, 0);
      if (face !== a.face) a.throwCrossed = b.throwCrossed = true;
      b.face = -a.face;
      this.orient();
      this.updateMoveAxis();
    }
    if (!a.grip && a.id === 1 && t === 26) {
      this.effect('shield', b.x, 40, a.face, colors[1], 0.76, 22, b.z);
      Sound.play('charge', this.pan(a.x));
    }
    if (!a.grip && a.id === 2 && t === 16) {
      this.effect('dust', b.x, 5, a.face, '#c2aaee', 0.93, 17, b.z).actorId = 2;
      Sound.play('swing', this.pan(a.x));
    }
    if (!a.grip && a.id === 3 && t === 13) {
      this.effect('flock', a.x, 121, a.face, colors[3], 1, 27, a.z).actorId = 3;
      Sound.play('reveal', this.pan(a.x));
    }
    if (!a.grip && a.id === 4 && t === 24) {
      this.effect('phase', b.x, 153, a.face, colors[4], 1.4, 22, b.z);
      Sound.play('warp', this.pan(b.x));
    }
    if (t === 39)
      Sound.play(['kunai', 'swing', 'swordrush', 'swing', 'heavy', 'heavy'][a.id], this.pan(a.x));
    if (t < THROW_TICKS) return;
    a.set('idle');
    this.strike(a, b, [0, 0, 0, 0, 7, 0], 'throw');
    if (a.id === 1) b.vy = this.spatialKit && this.sixPaths ? 8.5 : 13;
    if (this.sixPaths && a.id === 2) b.vy = 3;
    if (this.sixPaths && a.id === 5) {
      b.vx = 29 * a.face;
      b.vy = 11;
    }
    if (a.id === 4) {
      this.markFloor(b, 1.44);
      b.vy = 4;
      this.effect('shockwave', b.x, 0, a.face, '#ffad69', 0.88, 21, b.z);
    }
    this.finishRound();
  }
  control(a, b, input, combo) {
    if (this.instinctCounter && a.id === 1) {
      a.instinctHits ??= 0;
      // Only earlier rooms give S / Down a second role during an attack.
      a.instinctDown =
        !this.duelUpdate &&
        (this.kind === 2 && a === this.p[1]
          ? !!this.dummyInstinctDown
          : !(this.kind === 0 && a === this.p[1]) && input.depth === 1);
    }
    if (a.tsuku || a.phantom) return;
    if (this.guardKit && a.mode === 'tired') {
      a.t++;
      if (a.lastHit) a.lastHit--;
      if (a.cd) a.cd--;
      if (a.noticeTime) a.noticeTime--;
      if (--a.stun <= 0) a.set(a.airborne ? 'jump' : 'idle');
      return;
    }
    if (this.guardKit && a.pressure) {
      if (!a.move && ++a.pressureGap > 12) {
        delete a.pressure;
        delete a.pressureGap;
      }
    }
    if (this.guardKit && (input.press === 'grab' || (a.ttl && a.queue === 'grab'))) {
      if (a.veil) this.reveal(a, b);
      input = { ...input, guard: false, press: 'grab' };
    }
    if (this.blockedPower(a, input.press)) {
      this.refuse(a, 'SUPPRESSED');
      input = { ...input, press: '' };
    }
    if (a.id === 4) {
      if (this.riftStep(a, b, input)) return;
      if (a.riftAxis) input = { ...input, press: '', guard: false };
      // The stance doesn't occupy guard's action slot. Keep ordinary
      // blocking available during active suppression.
      if (!a.suppressed) input = { ...input, guard: false, charge: input.charge && !a.phaseTicks };
      if (input.press === 'step') input = { ...input, press: '' };
    }
    if (!input.guard && a.id !== 4) a.guardLatch = false;
    if (a.id === 3) {
      const toggle = input.press === 'step' || a.cancelDir !== null;
      a.cancelDir = null;
      if (a.flight) {
        a.t++;
        if (a.eyeCD) a.eyeCD--;
        this.fly(a, b, input, toggle);
        return;
      }
      if (a.mode === 'reform') {
        if (a.inv) a.inv--;
        if (++a.t >= 12) a.set('idle');
        return;
      }
      if (toggle && this.startFlight(a, b, input)) return;
      if (toggle) input = { ...input, press: '' };
      if (a.veil) {
        const real = a.veil;
        const cast =
          this.revealCast && (input.press === 'barrage' || (real.ttl && real.queue === 'barrage'));
        real.ttl = 0;
        // With E held, only a paid cast should expose the real body. A
        // deliberate release still reveals even if the cast is unavailable.
        const ready = cast && real.energy >= costOf(3, 'barrage', this) && !real.eyeCD;
        if (!input.guard || a.pendingReveal || real.energy < 0.025 || ready) {
          this.reveal(a, b);
          a.guardLatch = !!input.guard;
          if (cast) input = { ...input, press: 'barrage' };
        }
      }
    }
    if (a.id === 1 && !a.suppressed && a.energy < 0.02 && input.guard) a.guardLatch = true;
    if (a.guardLatch) input = { ...input, guard: false };
    if (
      input.guard &&
      input.walk &&
      input.press !== 'step' &&
      input.press !== 'groundWarp' &&
      input.press !== 'guardDash' &&
      !(
        a.id === 2 &&
        this.gravityKit &&
        ['selfSwap', 'rivalSwap', 'kirin'].includes(input.press)
      ) &&
      !(a.id === 1 && input.press === 'nova') &&
      !(!a.id && input.press === 'chase' && combo)
    )
      input = { ...input, press: '' };
    // The visible copy still owns the hitboxes, even when Sasuke can
    // also see where the real Itachi is moving.
    const canConceal = a.id === 3 && !a.suppressed;
    if (
      canConceal &&
      input.guard &&
      !a.veil &&
      !a.airborne &&
      !a.stun &&
      ['run', 'idle', 'charge'].includes(a.mode)
    ) {
      if (a.energy >= 0.025) this.conceal(a);
      else a.guardLatch = true;
    }
    const drivingDouble = this.duelUpdate && !!a.veil;
    if (a.veil) {
      this.spend(a.veil, 1.5);
      this.walkHidden(a, b, input);
      input = drivingDouble
        ? this.doubleInput(a, b)
        : { dir: 0, depth: 0, press: '', walk: true, guard: true };
    }
    const m = a.mode,
      move = a.move;
    for (const k of [
      'eyeCD',
      'flash',
      'inv',
      'cd',
      'link',
      'ttl',
      'lastHit',
      'hidden',
      'assistCD',
      'barrier',
      'barrierCD',
      'swapCD',
      'storm',
      'dodge',
      'noticeTime',
    ])
      if (a[k] > 0) a[k]--;
    if (!a.lastHit) {
      a.red = lerp(a.red, a.hp, 0.08);
      if (a.illusionDamage) a.illusionRed = lerp(a.illusionRed, apparentHP(a), 0.08);
    }
    if (!a.link) a.combo = 0;
    // A CPU attack is not the player's release of E. Only human inputs
    // (including releases buffered during hit-stop) control the reveal.
    if (drivingDouble) this.queueMove(a, input);
    else this.buffer(a, input, combo);
    a.t++;
    // Recheck commands buffered before contact, too. No failed ground
    // warp can turn into a marked chase on the first frame out of stun.
    if (combo && a.ttl && (a.queue === 'step' || (!a.id && a.queue === 'chase'))) {
      if (!a.id && this.escapeKit && a.cancelDir === null) a.sealFallback = a.queue === 'step';
      a.cancelDir ??= a.queuedDir;
      a.ttl = 0;
    }
    if (combo && a.ttl && a.queue === 'shot' && b.mark && canTag(a, b, this.geometry)) {
      this.refuse(a, 'USE A PLANTED KUNAI');
    }
    if (a.cancelDir !== null && this.comboCancel(a, b)) return;
    // Ultra Instinct is an exclusive stance, including support calls.
    if (a.id === 1 && input.guard && a.queue === 'assist') a.ttl = 0;
    if (a.ttl && a.queue === 'assist' && !a.stun && !a.assistCD) {
      a.ttl = 0;
      this.shoot(a, b, 'assist');
    }
    if (a.stun > 0) {
      if (--a.stun === 0) {
        if (m === 'down') a.inv = 19;
        if (this.kind === 3 && a.id === 3 && m === 'hit' && !a.veil)
          a.counterUntil = this.time + ONLINE_INPUT_DELAY;
        if (!(this.guardKit && input.guard && guarding(a))) a.set(a.airborne ? 'jump' : 'idle');
      }
      return;
    }
    if (m === 'grab') {
      if (a.t === 6) Sound.play(a.id === 0 ? 'kunai' : 'swing', this.pan(a.x));
      if (a.t < GRAB_END) return;
      a.set('idle');
    }
    if (m === 'guardDash') {
      // S can start a guard dash one tick before U while previewing a warp.
      const cancel =
        a.ttl && (a.queue === 'grab' || (this.escapeKit && !a.id && a.queue === 'step'));
      const ticks = a.stepLane?.arc ? ARC_TICKS : GUARD_DASH_TICKS;
      if (a.t < ticks && !cancel && !(a.id === 1 && this.timeKit && a.energy < 0.02)) {
        this.glide(a, b);
        return;
      }
      a.vx = a.vz = 0;
      a.set('idle');
    }
    let key = a.ttl ? a.queue : '';
    if (this.stormKit && a.id === 2) key = sasukeButtons[key] ?? key;
    if (!this.chakraDash && rushCommands.includes(key)) key = 'jump';
    if (a.id === 4 && key === 'barrage') key = 'absorb';
    if (a.id === 4 && key === 'absorb' && a.kamuiCD) {
      this.refuse(a, 'KAMUI RECOVERING');
      key = '';
    }
    if (a.id === 4 && key === 'fan' && vanished(b)) {
      this.refuse(a, 'NO TARGET');
      key = '';
    }
    if (
      b.riftAxis &&
      (specials.includes(key) ||
        ['amaterasu', 'pull', 'chakraDash'].includes(key) ||
        (a.id === 2 && key === 'fan'))
    ) {
      this.refuse(a, 'NO TARGET');
      key = '';
    }
    if (this.timeKit && a.id === 1 && key === 'fan' && (this.prism || this.realm || vanished(b))) {
      this.refuse(a, this.prism ? 'PRISM ACTIVE' : 'NO TARGET');
      key = '';
    }
    if (a.id === 5 && key === 'fan' && (a.limbo.length || a.limboCD || this.realm)) {
      this.refuse(
        a,
        this.realm ? 'OUTSIDE KAMUI' : a.limbo.length ? 'LIMBO ACTIVE' : 'LIMBO RECHARGING',
      );
      key = '';
    }
    if (a.id === 2 && key === 'fan') {
      if (this.gravityKit) key = 'pull';
      else if (a.storm) key = 'kirin';
    }
    if (key === 'kirin' && !a.storm && (m !== 'fireball' || a.t >= move[2])) {
      this.refuse(a, 'LAND GREAT FIRE ASSAULT');
      key = '';
    }
    const quickSlash =
      !a.suppressed && !b.riftAxis && key === 'shot' && b.mark && canTag(a, b, this.geometry);
    if (quickSlash) key = 'step';
    if (key === 'chase' && (a.id || (this.raijinRoutes && !b.mark))) key = 'dash';
    const dashCooling = key !== 'chase' && a.cd > 0;
    if (a.id === 3 && key === 'barrage' && (!canConceal || a.eyeCD)) {
      this.refuse(a, a.suppressed ? 'SUPPRESSED' : 'EYE RECOVERING');
      key = '';
    }
    if (
      !a.id &&
      vanished(b) &&
      (key === 'chase' || key === 'nova' || key === 'barrage' || quickSlash)
    ) {
      this.refuse(a, 'NO TARGET');
      key = '';
    }
    // The exhibition is timed to the original four-hit Yellow Flash.
    const dance =
      this.flashDance &&
      !this.film &&
      !a.id &&
      key === 'barrage' &&
      this.anchors.some((p) => p.owner === a && !p.shuriken && !p.decoy);
    if (this.flashDance && !a.id && key === 'barrage' && !dance && !b.mark) {
      this.refuse(a, 'PLANT A KUNAI FIRST');
      key = '';
    }
    const cost = rushCommands.includes(key)
      ? RUSH_COST
      : dance
        ? DANCE_COST
        : costOf(a.id, key, this);
    if (cost && a.energy < cost) {
      const legacyChakra = a.id === 4 || (a.id === 3 && this.revealCast);
      this.refuse(a, this.needMeter(a, cost, legacyChakra));
      if (a.falseSecurity && cost <= a.energy + 20) this.releaseSecurity(a);
      key = '';
    }
    // Confirmed melee pressure can be spent on an immediate forward
    // cancel, even during ordinary dash cooldown or the last recovery tick.
    // Keep damage scaling, the hit counter and the opponent's stun intact.
    if (key === 'chakraDash' && this.canRestart(a)) {
      delete a.pressure;
      delete a.pressureGap;
      a.hidden = 0;
      this.dash(a, b, key);
      a.comboRush = true;
      return;
    }
    if (m === 'dash') {
      // Buffer the next warp even mid-flash, then execute it on arrival.
      const nextWarp = key === 'chase' || key === 'step';
      const duration = a.tagged ? (nextWarp ? BLINK_TICKS : key ? 5 : 7) : DASH_TICKS;
      const inReach = drivingDouble && this.distance(a, b) <= DOUBLE_CONTACT;
      if (a.chakraRush ? this.advanceRush(a, b) : a.t < duration && !inReach) {
        // A full-arena chase can outlast the ordinary 16-frame buffer.
        if (a.comboRush && a.ttl && ['jab', 'rise', 'heavy'].includes(key)) a.ttl = 16;
        return;
      }
      if (a.retreatPath) a.vz = 0;
      a.vx = 0;
      a.set(a.airborne ? 'jump' : 'idle');
    }
    if (this.guardKit && !move && !a.airborne && !a.veil && !a.flight && !a.riftAxis) {
      if (key === 'grab') {
        a.set('grab');
        a.ttl = a.followUps.length = a.vx = a.vz = a.dodge = a.inv = a.barrier = 0;
        a.face = this.direction(a, b);
        if (a.id === 4) a.phaseTicks = 0;
        return;
      }
      if (key === 'guardDash') {
        a.ttl = 0;
        if (
          !dashCooling &&
          guardDashFighter(a.id, this.timeKit) &&
          (a.id !== 1 || (!a.guardLatch && !a.suppressed)) &&
          (a.queuedDir || a.queuedDepth)
        )
          return this.guardStep(a, b, { dir: a.queuedDir, depth: a.queuedDepth });
        key = '';
      }
    }
    // Whis uses the same tap cadence for all three routes. Keep a direction
    // through the opener, allowing a later directional tap to change it
    // until the first portal. Never rewrite the buffered/network command.
    let staffRoute;
    if (this.timeKit && a.id === 1 && ['jab', 'rise', 'heavy'].includes(key)) {
      const continuing = move && a.t < move[2] && (lightFollow[m] || m === 'finish');
      staffRoute =
        key === 'rise' ? 'up' : key === 'heavy' ? 'down' : (continuing && a.route) || 'neutral';
      key = 'jab';
    }
    let follow = key;
    let comboWarp = false;
    if (move && a.t < move[2]) {
      this.advanceAttack(a, b);
      if (
        m === 'dance' &&
        !a.broken &&
        a.t === DANCE_RELINK &&
        a.slice !== 3 &&
        !a.dance.released &&
        !key &&
        this.startDancePass(a, b, true)
      )
        return;
      const linked = (a.connected || a.feint) && !a.broken && a.t > move[1];
      // Only J can continue an unconfirmed sequence. Keep the actual hit
      // flag separate for warps, branches, cancels, and hit accounting.
      const swing =
        linked || (this.stormKit && !this.film && key === 'jab' && !a.broken && a.t > move[1]);
      const pick = { jab: 'neutral', rise: 'up', heavy: 'down' }[key];
      if (swing && pick && (m === 'finish' || (m === 'cross' && a.id === 3))) {
        return this.beginLink(a, b, staffRoute || pick, 0, !linked);
      }
      if (swing && m === 'chain' && !a.finisher) {
        // Let the chop carry the target away even when the next tap was
        // buffered early. Keep that tap alive until the end of the flight.
        if (this.spatialRecall && a.id === 1 && a.recallPoint && pick && linked && a.t < 18) {
          a.ttl = 16;
          return;
        }
        if (key === 'jump' && a.route === 'up' && a.stage === 0) {
          a.set('jump');
          a.vy = 15;
          a.jumps = 1;
          a.y = Math.max(a.y, 1);
          a.ttl = 0;
          Sound.play('jump');
          return;
        }
        if (a.id === 3 && key === 'shot' && a.route === 'air' && a.stage === 2)
          return this.beginLink(a, b, 'flame', 3);
        if (pick && (linked || a.stage < 2)) {
          if (a.id === 2 && a.stage === 1 && a.route !== 'air') {
            if (!linked) return;
            const next = { neutral: 'brand', up: 'lift', down: 'snare' }[a.route];
            a.set(next);
            a.ttl = 0;
            a.vx = a.face * a.move[5];
            return;
          }
          return this.beginLink(a, b, a.route, a.stage + 1, !linked);
        }
      }
      if (swing && m === 'air' && a.id !== 2 && a.id !== 4 && key === 'jab')
        return this.beginLink(a, b, 'air', 1, !linked);
      const basic = ['jab', 'kick', 'cross'].includes(m);
      const pursuit = a.id === 2 && m === 'step' && a.t >= 7 && (key === 'jab' || key === 'heavy');
      const route =
        (a.id === 2 || a.id === 4) &&
        (linked || (swing && a.airborne && (m === 'air' || m === 'arc'))) &&
        (['jab', 'heavy', 'rise'].includes(key)
          ? enders[m] || airRoute[m] || (m === 'rise' ? 'air' : null)
          : null);
      // Pull can catch a launch or a sword confirm. Queue the next cut
      // during the draw, then start it as the rival enters sword range.
      const intoPull =
        key === 'pull' &&
        linked &&
        !a.finisher &&
        (basic ||
          ['chain', 'finish', 'rise', 'air', 'arc', 'wheel', 'brand', 'lift', 'snare'].includes(m));
      const outOfPull =
        m === 'pull' &&
        linked &&
        a.t >= 21 &&
        (pick || specials.includes(key) || key === 'amaterasu' || key === 'shot');
      const cancel =
        (m === 'dance' &&
          !a.broken &&
          (a.t > move[1] || a.used) &&
          (key === 'jab' || key === 'super' || (a.dance.released && (input.guard || key)))) ||
        (a.id === 4 &&
          ((m === 'fan' && a.t >= 7 && pick) ||
            (linked &&
              !a.finisher &&
              ['jab', 'kick', 'cross', 'finish', 'chain'].includes(m) &&
              ['fan', 'absorb', 'super', 'nova'].includes(key)))) ||
        (m === 'riposte' &&
          a.t >= 10 &&
          ((linked && key === 'jab') || (this.instinctEvades && input.guard && !key))) ||
        intoPull ||
        outOfPull ||
        pursuit ||
        (basic && swing && key === 'jab') ||
        (m === 'chain' && linked && !a.finisher && specials.includes(key)) ||
        route ||
        (a.id === 2 && linked && basic && key === 'amaterasu') ||
        (basic &&
          linked &&
          (['heavy', 'rise', 'shot', 'fan', 'step'].includes(key) || specials.includes(key))) ||
        (linked && dashCommands.includes(key) && !dashCooling && !specials.includes(m)) ||
        (m === 'tag' &&
          linked &&
          (['jab', 'step', 'rise', 'heavy'].includes(key) || specials.includes(key))) ||
        (m === 'rise' && linked && key === 'jump') ||
        (!a.id && m === 'step' && linked && ['jab', 'rise', 'heavy'].includes(key)) ||
        (!a.id && ranged.includes(m) && key === 'step' && a.t >= move[0]) ||
        (!a.id && ranged.includes(m) && a.t >= move[0] && key === 'chase' && b.mark) ||
        (m === 'air' && linked && ['jump', 'step', 'super'].includes(key));
      if (!cancel) return;
      if (outOfPull) this.drawRival(a, b);
      if (pursuit) {
        follow = key = 'jab';
        a.inv = 5;
        Sound.play('swordrush', this.pan(b.x));
        const trail = this.effect('lightning', a.x, a.y + 127, a.face, colors[2], 1, 15, a.z);
        trail.attackerId = 2;
        trail.axis = this.axis;
      }
      if (route) {
        follow = route;
        if (m === 'rise') {
          a.y = Math.max(1, a.y);
          a.vy = 14;
          Sound.play('jump', this.pan(a.x));
        }
      }
      if (basic && key === 'jab') {
        follow = lightFollow[m];
        comboWarp = linked && !a.id && (follow === 'cross' || follow === 'finish');
      }
    }
    if (
      this.guardKit &&
      move &&
      !a.veil &&
      !a.broken &&
      !this.film &&
      // Allow one full string to recover normally. Continuous pressure
      // can still force a rest even when the next cancel is buffered.
      a.pressure >= (this.longStamina ? 14 : 7) &&
      (a.t >= move[2] || a.pressure >= (this.longStamina ? 24 : 12))
    )
      return this.rest(a);
    if (move) a.set(a.airborne ? 'jump' : 'idle');
    a.face = this.direction(a, b);
    // Resolve destinations here, after startup and buffered confirms.
    // Failed inputs never debit meter, erase an existing mark, or auto-fire.
    // U picks its move at startup. A missed palm never turns into a projectile.
    if (a.id === 4 && follow === 'absorb' && this.realm) {
      a.ttl = 0;
      this.shiftRealm(a, b, false);
      return;
    }
    if (follow === 'shot' && !b.riftAxis && canTag(a, b, this.geometry)) follow = 'tag';
    if (!a.id && follow === 'step') {
      const blade = quickSlash ? null : this.bladeTarget(a);
      if (blade?.decoy) {
        a.ttl = 0;
        return this.releaseSecurity(a);
      }
      if (blade) return this.flyToBlade(a, b, blade);
      if (this.escapeKit && !quickSlash) {
        if (this.canEscapeTag(a, b)) follow = 'tag';
        else return this.placeEscapeSeal(a, b);
      } else if (!b.mark || vanished(b)) {
        this.refuse(a, 'NO KUNAI OR MARK');
        key = follow = '';
      }
    }
    if (dance && follow === 'barrage') {
      this.startDancePass(a, b, !!input.dance);
      return;
    }
    // I out of a slash is a close-range finisher. Leave the other blades
    // available for an escape instead of sending Minato back across the map.
    const danceFinish = m === 'dance' && follow === 'super';
    let raijinRoute;
    if (
      this.raijinRoutes &&
      !danceFinish &&
      !a.id &&
      !a.suppressed &&
      (follow === 'super' || (follow === 'barrage' && !b.mark))
    ) {
      raijinRoute = this.rasenganRoute(a, b, follow === 'barrage');
      if (raijinRoute) follow = 'super';
      else if (follow === 'barrage') {
        this.refuse(a, 'PLANT A KUNAI FIRST');
        key = follow = '';
      }
    }
    if (!a.id && !b.mark && ['chase', 'barrage', 'nova'].includes(follow)) {
      this.refuse(a, 'MARK ' + names[b.id].toUpperCase() + ' FIRST');
      key = follow = '';
    }
    if (a.id === 1 && follow === 'step' && a.barrierCD) {
      this.refuse(a, 'BARRIER RECHARGING');
      key = follow = '';
    }
    if (
      input.guard &&
      (!canConceal || (drivingDouble && this.illusoryDouble)) &&
      ((a.id === 1 && !a.suppressed) || !a.airborne) &&
      (!key || (dashCommands.includes(key) && dashCooling) || key === 'assist')
    ) {
      if (a.mode !== 'guard') a.set('guard');
      const instinct = a.id === 1 && !a.suppressed;
      this.locomotion(a, input, instinct ? 1 : 0.75);
      if (instinct) {
        this.spend(a, 1.2);
        a.guard = 0;
        if (a.dodge >= 8) a.vz = a.dodgeSide * 10;
      } else if (!this.guardKit) a.guard = Math.min(60, a.guard + 0.19);
      return;
    }
    a.guard = Math.max(0, a.guard - 0.6);
    if (dashCommands.includes(key) && !dashCooling) {
      this.dash(a, b, key, a.queuedDir || input.dir, input.walk);
      return;
    }
    if (key === 'jump' && (!a.airborne || a.jumps < 2)) {
      a.jumps = a.airborne ? 2 : 1;
      a.vy = a.airborne ? Math.min(14, Math.sqrt(Math.max(0, 1.86 * (195 - a.y)))) : 15.5;
      a.y = Math.max(1, a.y);
      a.ttl = 0;
      a.set('jump');
      this.effect('dust', a.x, a.y, a.face, '#a2c9ed', 1, 24, a.z).actorId = a.id;
      Sound.play('jump');
    } else if (kits[a.id][follow]) {
      a.ttl = 0;
      if (
        a.airborne &&
        ['jab', 'heavy', 'rise'].includes(follow) &&
        !(a.id === 2 && m === 'step' && key === 'jab')
      )
        follow = 'air';
      a.vz = 0;
      a.set(follow);
      if (staffRoute && (lightFollow[follow] || follow === 'finish')) a.route = staffRoute;
      if (this.sixPaths && a.id === 5 && follow === 'barrage') a.cleave = true;
      a.pursuit = a.id === 2 && m === 'step' && key === 'jab';
      a.aim = this.attackAxis(a);
      a.noticeTime = 0;
      if (!a.id) {
        // A confirmed melee cross-up is local to its animation. A palm
        // seal grants targeted warps until a rewind or round reset.
        if (raijinRoute) a.raijinRoute = raijinRoute;
        a.tagged =
          !a.suppressed &&
          !danceFinish &&
          (!!raijinRoute ||
            comboWarp ||
            (!vanished(b) && b.mark && ['step', 'super', 'barrage', 'nova'].includes(follow)));
        if (follow === 'step') a.inv = 9;
      } else if (a.id === 1 && follow === 'step') {
        this.raiseBarrier(a);
      } else if (a.id === 1 && follow === 'barrage') {
        a.focusPoint = { x: b.x, z: b.z };
      }
      if (follow === 'pull') {
        a.energy -= KI_COST.pull;
        a.focusPoint = null;
        Sound.play('charge', this.pan(a.x));
      }
      if (follow === 'kirin') {
        a.storm = 0;
        a.focusPoint = { x: b.x, y: b.y, z: b.z };
      }
      if (a.id === 2 && ['amaterasu', 'planet', 'fireball', 'burial', 'prison'].includes(follow)) {
        const span = this.distance(a, b);
        const reach = follow === 'amaterasu' ? 980 : a.move[3];
        const u = Math.min(1, reach / Math.max(span, 1));
        a.focusPoint = { x: lerp(a.x, b.x, u), z: lerp(a.z, b.z, u), y: b.y };
        if (follow === 'amaterasu') {
          a.energy -= KI_COST[follow];
          Sound.play('charge', this.pan(b.x));
        }
      }
      if (this.timeKit && a.id === 1 && follow === 'fan') {
        a.energy -= PRISM_COST;
        Sound.play('charge', this.pan(a.x));
      }
      if (a.id === 5 && follow === 'fan') {
        a.energy -= LIMBO_COST.fan;
        Sound.play('charge', this.pan(a.x));
      }
      if (a.id === 5 && follow === 'nova') {
        a.focusPoint = { x: b.x, y: 0, z: b.z };
        if (this.sixPaths) {
          // Lock three overlapping circles at cast time. The player can
          // escape the later impacts, even after stepping into the first.
          const { x, z } = a.aim;
          a.meteors = [
            a.focusPoint,
            ...[-410, 410].map((offset) => ({
              x: onStage(b.x + a.face * (x * 140 - z * offset)),
              y: 0,
              z: depthLimit(b.z + a.face * (z * 140 + x * offset)),
            })),
          ];
        }
      }
      if (a.id === 4) {
        a.energy -= costOf(4, follow, this);
        if (follow === 'nova') {
          if (this.forestLine) {
            a.focusPoint = { x: b.x, y: 0, z: b.z, line: a.aim };
          } else {
            // Older rooms still resolve the short, stationary thicket.
            if (!this.mirror && !b.tsuku && !b.phantom && !move && !a.link) {
              this.cut = 38;
              this.action = a;
            }
            a.focusPoint = {
              x: onStage(a.x + 255 * a.face * a.aim.x),
              y: 0,
              z: depthLimit(a.z + 255 * a.face * a.aim.z),
            };
          }
          Sound.play('charge', this.pan(a.x));
        }
      } else if (specials.includes(follow)) {
        a.energy -= costOf(a.id, follow, this);
        a.inv = a.id === 3 ? 0 : SPECIAL_STARTUP_INV;
        // A confirmed cancel keeps both combatants in view. The standalone
        // version retains the full charge close-up.
        this.cut =
          this.mirror ||
          follow === 'inferno' ||
          follow === 'prison' ||
          a.id === 3 ||
          b.tsuku ||
          b.phantom ||
          m === 'pull' ||
          danceFinish ||
          (a.link && a.combo)
            ? 0
            : 38;
        this.action = a;
        Sound.play('charge');
      }
      a.vx = a.move[5] * a.face;
      // A short return step compensates for the knockback Whis kept
      // while his opponent rewound. A distant retreat still needs a dash.
      if (a.id === 1 && b.rewound && follow === 'jab' && this.distance(a, b) <= 300) {
        const speed = clamp((this.distance(a, b) - 120) / (a.contactTick + 1), 4, 30);
        a.approach = { speed, hit: a.contactTick };
        a.vx = a.face * speed;
      }
      return;
    }
    const moving = input.dir || input.depth;
    const chargingDouble = this.doubleCharge && drivingDouble && this.illusoryDouble;
    if (
      input.charge &&
      (!a.veil || chargingDouble) &&
      !input.guard &&
      !key &&
      !a.airborne &&
      (this.mirrorUpdate || !moving) &&
      (chargingDouble || a.energy < 100) &&
      !combo
    ) {
      // Keep the held lane and momentum when M is pressed mid-stride.
      // Changes of direction don't restart the charge windup.
      if (a.mode !== 'charge') a.set('charge', this.mirrorUpdate);
      if (this.mirrorUpdate) this.locomotion(a, input);
      else a.vx = a.vz = 0;
      if (this.kamuiUpdate && a.id === 4 && (a.riftEscape || this.realm)) {
        if (a.t >= 6) this.spend(a, -100);
      } else if (a.t >= 15) {
        this.spend(a, -CHARGE_RATE);
        // The illusion fills at normal speed. Keep feeding the hidden body
        // even if the projected meter has already reached its cap.
        if (chargingDouble) this.spend(a.veil, -CHARGE_RATE / 2);
      }
      if (!chargingDouble && a.energy >= 100) a.set(moving ? 'run' : 'idle');
      return;
    }
    this.locomotion(a, input);
    const state = a.airborne ? 'jump' : moving ? 'run' : 'idle';
    if (a.mode !== state) a.set(state);
  }
  trackTravel(f) {
    const running =
      f.mode === 'run' || f.mode === 'guard' || (this.mirrorUpdate && f.mode === 'charge');
    if (!running && (f.mode !== 'dash' || f.tagged)) {
      f.travelYaw = null;
      return;
    }
    // Use displacement after wall and fighter collision, including rotation
    // around the opponent. A blocked runner shouldn't pedal in place.
    const dx = f.x - f.lastX,
      dz = f.z - f.lastZ;
    const distance = this.geometry.hypot(dx, dz);
    if (distance > 0.2) f.travelYaw = this.geometry.atan2(dx, dz);
    if (!running) return;
    const step = distance / (f.id === 1 ? 210 : 184);
    f.strideStep = step;
    const landing = Math.floor((f.stride + step) * 2) !== Math.floor(f.stride * 2);
    f.stride = (f.stride + step) % 1;
    if (!this.guardSpacing && landing && distance > 3)
      this.effect('dust', f.x, 0, sign(f.vx), '#98b8da', 0.45, 14, f.z).actorId = f.id;
  }
  drawRival(a, b) {
    if (a.mode !== 'pull' || !a.connected || a.broken || b.mode !== 'hit' || a.t > 21) return;
    const p = a.focusPoint;
    const u = easeUnit((a.t - 9) / 12);
    b.x = onStage(lerp(p.x, p.endX, u));
    b.z = depthLimit(lerp(p.z, p.endZ, u));
    b.y = clamp(lerp(p.y, a.y, u) + 64 * u * (1 - u), 0, 201);
    b.vx = b.vy = b.vz = 0;
  }
  physics(a) {
    if (a.tsuku || a.phantom) return;
    if (a.flight) a.y = Math.max(0, a.y - 9);
    // A phased stride crosses bodies. Punches stay at arm’s length so
    // a three-hit feint doesn't walk the fourth strike past its target.
    if (a.id === 4 && a.move && a.vx * a.face > 0) {
      const gap = this.distance(a, this.targetFor(a, this.p[a === this.p[0] ? 1 : 0]));
      a.vx = a.face * Math.min(Math.abs(a.vx), Math.max(0, gap - 103));
    }
    if (
      a.mode === 'down' &&
      a.reaction?.attacker === 4 &&
      a.reaction.attack === 'heavy' &&
      a.t === 10
    ) {
      a.vx = 0;
      a.vy = -24;
    }
    const mirror = this.mirror;
    const attackingCopy = mirror?.target === a && (a.move || a.mode === 'dash');
    const { x, z } = attackingCopy || mirror?.copy === a ? mirror.axis : this.axis;
    if (attackingCopy && !a.steering && a.vx * a.face > 0 && !outOfReach(a)) {
      const reach = a.mode === 'dash' ? 103 : 85;
      a.vx = a.face * clamp(this.distance(a, mirror.copy) - reach, 0, Math.abs(a.vx));
    }
    if (a.mode === 'dash' && a.steering) {
      a.x = onStage(a.x - a.steering.z * a.vx);
      a.z = depthLimit(a.z + a.steering.x * a.vx);
    } else {
      a.x = onStage(a.x + x * a.vx - z * a.vz);
      a.z = depthLimit(a.z + z * a.vx + x * a.vz);
    }
    a.vz *= 0.81;
    if (!a.flight && (a.airborne || a.vy)) {
      a.y += a.vy;
      if (a.y > 201) {
        a.y = 201;
        a.vy = Math.min(a.vy, 0);
      }
      a.vy -= 0.96;
      if (a.y <= 0) {
        const slam = a.mode === 'down' && a.vy < -7;
        if (slam) this.markFloor(a, clamp(-a.vy / 8, 1.19, 1.86));
        if (slam && a.reaction?.staffRoute === 'down' && a.reaction.staffStage === 3)
          this.effect('whisSlam', a.x, 7, a.face, colors[1], 1, 16, a.z);
        a.y = a.vy = a.jumps = 0;
        Sound.play('land', this.pan(a.x));
        const cloud = this.effect('dust', a.x, 0, a.face, '#c7d8fb', 1.3, 24, a.z);
        cloud.actorId = a.id;
        if (slam) cloud.slam = true;
        // A confirmed aerial cut retains its follow-up window on landing.
        if (a.mode === 'jump' || (a.mode === 'air' && !a.connected && !a.feint)) a.set('idle');
      }
    }
    if (a.mode !== 'dash') a.vx *= a.mode === 'down' ? 0.939 : 0.81;
    if (a.mode === 'dash' || (a.mode === 'super' && a.t < 15) || Math.abs(a.vx) > 9) {
      a.trail.unshift({ pose: a.pose, x: a.x, y: a.y, dir: a.dir, age: 0 });
    }
    a.trail = a.trail.filter((g) => ++g.age < 7);
  }
  contact(a, b, margin = 0) {
    const m = a.move;
    if (
      !m ||
      a.broken ||
      a.mode === 'repulse' ||
      a.tsuku ||
      vanished(b) ||
      a.used ||
      a.t < m[0] ||
      a.t > m[1] ||
      this.hasFlashPriority(b) ||
      (b.inv && !(margin && b.mode === 'dash') && !this.flashClash(a, b)) ||
      b.mode === 'down'
    )
      return false;
    if (
      ranged.includes(a.mode) ||
      a.mode === 'inferno' ||
      a.mode === 'amaterasu' ||
      a.hidden ||
      (a.id && a.mode === 'step') ||
      (a.id === 1 && a.mode === 'nova')
    )
      return false;
    if (a.id === 3 && (a.mode === 'super' || (a.mode === 'nova' && a.t > 20 && a.t < 31)))
      return false;
    if ((a.id === 4 || a.id === 5) && a.mode === 'super') return false;
    if (a.cleave) {
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const along = (dx * a.aim.x + dz * a.aim.z) * a.face;
      const side = Math.abs(dx * a.aim.z - dz * a.aim.x);
      return along >= -30 - margin && along <= m[3] + margin && side <= 310 + margin && b.y <= 300;
    }
    if (a.meteors) return this.distance(a.meteors[a.slice], b) <= m[3] + margin && b.y < 480;
    if (a.id === 5 && a.mode === 'nova')
      return this.distance(a.focusPoint, b) <= m[3] + margin && b.y < 480;
    if (isForestMove(m)) return inForest(a.focusPoint, b, margin);
    if (a.id === 4 && a.mode === 'nova')
      return this.distance(a.focusPoint, b) <= 295 + margin && b.y < 265 + margin;
    if (a.mode === 'chain' && !a.finisher && a.t > 7 && !a.slice) return false;
    if (
      a.mode === 'chain' &&
      a.finisher &&
      (a.route === 'flame' || (a.id === 3 && a.route === 'neutral'))
    )
      return this.distance(a, b) < 550 + margin;
    if (a.mode === 'barrage' && (a.t < a.contactTick || a.t > a.contactTick + 2)) return false;
    if (a.mode === 'susanoo' && a.t > 24 && a.t < 31) return false;
    if (a.mode === 'riposte') {
      // Use the same length calculation for opposite corners and the range.
      const range = this.stablePhysics ? this.geometry.hypot(STAGE_HALF, STAGE_DEPTH) * 2 : m[3];
      return this.distance(a, b) <= range;
    }
    if (a.mode === 'prison')
      return b.y < 410 + margin && this.distance(a.focusPoint, b) <= PRISON_RADIUS + margin;
    if (a.mode === 'kirin') return this.distance(a.focusPoint, b) <= KIRIN_RADIUS + margin;
    if (a.mode === 'planet' || a.mode === 'burial')
      return this.distance(a.focusPoint, b) < 161 + margin;
    if (a.id === 1 && a.mode === 'barrage') return this.distance(a.focusPoint, b) <= PILLAR_RADIUS;
    const distance = this.distance(a, b);
    if (a.mode === 'pull') {
      const cross = (b.x - a.x) * a.aim.z - (b.z - a.z) * a.aim.x;
      return (
        distance <= m[3] &&
        Math.abs(cross) <= 54 &&
        b.mode !== 'dash' &&
        this.direction(a, b) === a.face
      );
    }
    // Eye contact and the first Totsuka sweep aim where the cast started.
    // Circling out of that lane during the windup should beat both moves.
    if (a.id === 3 && a.aim && (a.mode === 'barrage' || a.mode === 'nova')) {
      const lateral = Math.abs((b.x - a.x) * a.aim.z - (b.z - a.z) * a.aim.x);
      if (lateral > (a.mode === 'barrage' ? 65 : 105) + margin) return false;
    }
    if (a.mode === 'super' && a.id === 1 && a.aim) {
      const dx = b.x - a.x,
        dz = b.z - a.z;
      return (
        (dx * a.aim.x + dz * a.aim.z) * a.face >= -36 &&
        Math.abs(dx * a.aim.z - dz * a.aim.x) < 85 &&
        Math.abs(a.y - b.y) < 114
      );
    }
    return (
      (distance <= 36 + margin || this.direction(a, b) === a.face) &&
      distance <= m[3] + margin &&
      Math.abs(a.y - b.y) <
        margin +
          (['chain', 'air', 'arc', 'wheel', 'dive', 'fireball', 'susanoo', 'rise', 'nova'].includes(
            a.mode,
          )
            ? 220
            : 114)
    );
  }
  instinctSlip(b) {
    let side = -b.dodgeSide;
    if (
      Math.abs(b.z + this.axis.x * side * 80) > STAGE_DEPTH ||
      Math.abs(b.x - this.axis.z * side * 80) > STAGE_HALF
    )
      side = -side;
    b.dodgeSide = side;
    b.dodge = 14;
    this.effect('dodge', b.x, b.y + 125, side, colors[1], 1, 15, b.z);
    Sound.play('dash', this.pan(b.x));
  }
  // Previous online builds counted close passes and dodges. Only simulate
  // those extra contact windows when both clients negotiated that rule.
  get countEvades() {
    return !this.duelUpdate && this.instinctEvades;
  }
  // The threshold contact is intercepted before any damage is applied.
  instinctContact(attacker, whis, damage) {
    return (
      this.instinctCounter &&
      !this.film &&
      whis.id === 1 &&
      whis.hp > 0 &&
      attacker.hp > 0 &&
      !whis.tsuku &&
      !whis.mindPause &&
      !whis.suppressed &&
      (guarding(whis) ? this.countEvades : !whis.barrier) &&
      (!whis.inv || (this.countEvades && whis.mode === 'dash')) &&
      whis.mode !== 'down' &&
      whis.exposure < 22 &&
      damage > 0
    );
  }
  recordInstinct(attacker, whis, damage, direct, shot = null) {
    if (shot?.instinctPassed || !this.instinctContact(attacker, whis, damage)) return false;
    // A spread is one throw. All its blades can still hit, fly on or land.
    if (shot && this.instinctEvades) {
      shot.instinctPassed = true;
      if (shot.volley !== undefined) {
        for (const blade of this.shots)
          if (blade.volley === shot.volley && blade.owner === attacker) blade.instinctPassed = true;
      }
    }
    if (!this.instinctReady(whis)) {
      if (whis.falseSecurity && (whis.instinctHits ?? 0) === this.instinctLimit(whis) - 2)
        this.releaseSecurity(whis);
      whis.instinctHits = (whis.instinctHits ?? 0) + 1;
      return false;
    }
    // Interrupt even the protected opening of a melee barrage. A shooter
    // can still time a separate dash to evade the returning pressure wave.
    if (direct) attacker.inv = 0;
    this.autoCounter(whis, attacker);
    return true;
  }
  instinctMiss(a, b) {
    const m = a.move;
    if (this.genjutsuKit && a.id === 2 && a.mode === 'nova') return;
    if (outOfReach(a) || this.prismWall(a, b)) return;
    if (!m || a.used || a.broken || !m[4] || a.t < m[0] || a.t > m[1]) return;
    // Resolve on the last active frame of each swing, even if Whis has
    // already dashed away. A late hit always takes priority over a miss.
    let end = m[1];
    if (a.mode === 'barrage' && !a.cleave) end = a.contactTick + 2;
    else if (!a.slice) {
      if (a.mode === 'chain' && !a.finisher) end = 7;
      if (a.mode === 'susanoo') end = 24;
      if (a.id === 3 && a.mode === 'nova') end = 20;
    }
    if (this.contact(a, b, INSTINCT_MARGIN) && this.instinctContact(a, b, m[4])) a.nearUntil = end;
    if (a.t === end && a.nearUntil === end) {
      delete a.nearUntil;
      this.recordInstinct(a, b, m[4], true);
    }
  }
  instinctLimit(whis) {
    if (this.balance318) return 7;
    return !this.duelUpdate && whis.instinctDown ? 3 : 5;
  }
  instinctReady(whis) {
    return (whis.instinctHits ?? 0) >= this.instinctLimit(whis) - 1;
  }
  autoCounter(whis, attacker) {
    this.breakCombo(attacker);
    whis.instinctHits = 0;
    whis.set('riposte');
    whis.inv = 10;
    whis.face = this.direction(whis, attacker);
    whis.stun = whis.flash = whis.vx = whis.vy = whis.vz = 0;
    whis.ttl = whis.followUps.length = 0;
    whis.cancelDir = whis.reaction = null;
    whis.noticeTime = 0;
    this.instinctSlip(whis);
  }
  defendWhis(a, b, shot, dir) {
    if (guarding(b) && !b.suppressed) {
      if (b.dodge < 9) {
        this.instinctSlip(b);
        if (this.balance318) b.energy = Math.max(0, b.energy - 8);
      }
      return 'dodge';
    }
    if (!b.barrier) return null;
    // Only older rooms spend the entire shield on contact. The live
    // countdown continues across melee strings, zones and reflected shots.
    if (!this.fullBarrier) b.barrier = 0;
    const impact = this.effect('shield', b.x, b.y + 125, dir, colors[1], 1.2, 22, b.z);
    if (this.fullBarrier) impact.barrierHit = true;
    Sound.play('block', this.pan(b.x));
    if (!shot) {
      a.vx = -dir * 13;
      return 'blocked';
    }
    // A returned blade becomes Whis's orb. Sasuke can still exchange
    // it in flight, but it won't leave a blade behind on landing.
    if (shot.type === 'majestic' || shot.type === 'dragon') {
      this.breakWave(shot);
      delete shot.type;
      // Return the orb from the point of contact, even on a distant wing.
      shot.x = b.x;
      shot.z = b.z;
      shot.y = b.y + 125;
    }
    const range = Math.max(1, this.distance(a, shot));
    const speed = this.geometry.hypot(shot.vx, shot.vz);
    delete shot.shuriken;
    Object.assign(shot, {
      owner: b,
      id: 1,
      mode: 'shot',
      assist: false,
      age: 0,
      plantAt: Infinity,
      vx: ((a.x - shot.x) * speed) / range,
      vz: ((a.z - shot.z) * speed) / range,
      vy: clamp(((a.y + 137 - shot.y) * speed) / range, -18, 18),
    });
    return 'reflected';
  }
  strike(a, b, move, mode, shot = null, hazard = null) {
    // A shot or flame belongs to the body that created it, even if its
    // owner has split or a barrier has reflected it since then.
    // Reflections hitting the double already use its disposable HP.
    const reflected = this.mirror?.copy === b;
    const axis = reflected ? this.mirror.axis : this.axis;
    const source = shot || hazard,
      projected = this.illusoryDouble && !b.veil && (source ? source.illusory : a.veil),
      lingering = mode === 'blaze' && hazard?.age > 1,
      illusion = a.id === 2 && mode === 'nova',
      zone = mode === 'rift' || mode === 'blaze' || mode === 'limbo',
      smash =
        mode === 'throw' ||
        (mode === 'chain' && a.finisher) ||
        (mode === 'dance' && a.slice === 3) ||
        ['heavy', 'dive', 'fireball', 'planet', 'burial'].includes(mode),
      flurry =
        move === meteorMoves[0] ||
        move === meteorMoves[1] ||
        (mode === 'dance' && a.slice !== 3) ||
        (mode === 'super' && a.raijinRoute && a.raijinRoute.index < a.raijinRoute.points.length) ||
        (mode === 'nova' && a.id === 3 && !a.slice) ||
        (mode === 'barrage' && a.id !== 5 && a.slice !== 3) ||
        (mode === 'susanoo' && !a.slice),
      superHit = specials.includes(mode) && !flurry,
      dir = shot ? this.projectionSign(shot.vx * axis.x + shot.vz * axis.z) : this.direction(a, b);
    // Projectiles resolve after melee, including on the slash frame.
    // Mark a passing projectile evaded so it cannot double back on release.
    if (this.hasFlashPriority(b)) return 'dodge';
    if (!shot && !zone) a.used = true;
    if (vanished(b) || a.tsuku || shot?.feint) return 'dodge';
    if (a.phaseTicks || a.riftEscape) return 'dodge';
    // Reject a wall contact before guard, hit rewards, marks, counters,
    // pulls or cinematic capture can have any effect on Whis.
    if (b.id === 1 && (this.blockAtPrism(source || a, b) ||
        (mode === 'limbo' && this.blockAtPrism(a, b)))) return 'blocked';
    // Genjutsu targets perception. Physical hits, marks and moving
    // projectiles pass through the body before any on-contact rewards.
    if (b.phaseTicks && !(a.id === 3 && mode === 'barrage') && !illusion) {
      this.effect(
        'phase',
        b.x,
        shot?.y ?? b.y + (mode === 'kick' ? 104 : 151),
        dir,
        colors[4],
        1,
        15,
        b.z,
      );
      return 'dodge';
    }
    if (!source && this.flashClash(a, b)) b.inv = 0;
    if (b.phantom) this.clearGenjutsu(b);
    // A likeness has no passive defenses and cannot open a second dimension.
    if (reflected && mode === 'absorb') return 'blocked';
    if (!reflected && b.id === 1 && mode !== 'throw') {
      if (
        !lingering &&
        !(illusion && this.genjutsuKit) &&
        this.recordInstinct(a, b, move[4], !shot && !zone, shot)
      )
        return shot ? 'dodge' : 'counter';
      const velocity = a.vx;
      const outcome = this.defendWhis(a, b, shot, dir);
      if (zone) a.vx = velocity;
      if (outcome) return outcome;
    }
    let guard = guarding(b) && b.face === -dir;
    if (mode === 'absorb') {
      if (guard) {
        Sound.play('block', this.pan(b.x));
        return 'blocked';
      }
      this.breakCombo(b);
      a.set('idle');
      b.set('hit');
      b.stun = 14;
      b.reaction = null;
      a.vx = a.vy = a.vz = b.vx = b.vy = b.vz = 0;
      this.shiftRealm(a, b, true);
      return 'absorb';
    }
    if (mode === 'pull') {
      if (guard) {
        Sound.play('block', this.pan(b.x));
        return 'blocked';
      }
      const span = Math.max(1, this.distance(a, b));
      // Snapshot the catch, never the victim object. A real combo breaker
      // changes the mode immediately and releases the pull on the same tick.
      a.focusPoint = {
        x: b.x,
        z: b.z,
        y: b.y,
        endX: a.x + ((b.x - a.x) * 108) / span,
        endZ: a.z + ((b.z - a.z) * 108) / span,
      };
      a.connected = true;
      a.link = Math.max(a.link, 36);
      b.set('hit');
      b.stun = 26;
      b.reaction = null;
      b.vx = b.vy = b.vz = b.link = b.combo = b.ttl = b.followUps.length = 0;
      Sound.play('warp', this.pan(b.x));
      return 'pull';
    }
    if (mode === 'barrage' && a.id === 3) {
      if (guard) {
        Sound.play('block', this.pan(b.x));
        return;
      }
      if (this.rinneganBreak && b.id === 2) {
        delete b.cancelSwap;
        delete b.eyeChoice;
      }
      if (b.id === 4) b.phaseTicks = 0;
      b.tsuku = EYE_DURATION;
      b.captiveDamage = 0;
      b.set('idle');
      b.vx =
        b.vy =
        b.vz =
        b.stun =
        b.inv =
        b.ttl =
        b.followUps.length =
        b.hidden =
        b.combo =
        b.link =
          0;
      b.cancelDir = null;
      b.rewindRequest = false;
      a.set(a.airborne ? 'jump' : 'idle');
      a.eyeCD = EYE_DURATION + 360;
      a.ttl = a.followUps.length = 0;
      Sound.play('tsukuyomi', this.pan(b.x));
      return;
    }
    // Older rooms allow blocking the slow single jab even on an exhausted guard.
    const weakJab = !this.illusoryDouble && this.rinneganBreak && a.veil && mode === 'jab';
    if (guard && mode === 'limbo') return 'blocked';
    if (guard && !weakJab) {
      b.guard += this.guardKit
        ? superHit
          ? 15
          : mode === 'heavy'
            ? 12
            : smash
              ? 8
              : shot
                ? 3
                : 4.5
        : illusion
          ? 12
          : superHit
            ? 45
            : mode === 'heavy'
              ? 60
              : smash
                ? 36
                : shot
                  ? 8
                  : 14;
      if (b.guard >= 60) {
        b.guard = 0;
        guard = false;
        this.effect('break', b.x, 275, dir, '#ffe364', 1, 44, b.z);
      }
    }
    // Count physical contacts independently of HP damage. A guarded
    // string can still branch and tire its attacker without faking a hit.
    const pressure =
      this.guardKit &&
      !this.film &&
      !shot &&
      !zone &&
      !a.veil &&
      !reflected &&
      !illusion &&
      mode !== 'throw' &&
      mode !== 'tag' &&
      move[4] > 0;
    if (pressure) {
      a.pressure = (a.pressure || 0) + 1;
      a.pressureGap = 0;
    }
    if (!shot && (!guard || pressure) && !zone) a.connected = true;
    if (this.guardKit && !guard && b.pressure) {
      delete b.pressure;
      delete b.pressureGap;
    }
    if (mode === 'tag') {
      // A palm seal makes no projectile and awards no damage, meter,
      // hit count or knockback. Instinct and Barrier can deny contact.
      if (guard) return;
      b.mark = true;
      this.effect('seal', b.x, b.y + 195, dir, colors[0], 1, 24, b.z);
      this.stop = 2;
      Sound.play('kunai', this.pan(b.x));
      return;
    }
    if (illusion && this.genjutsuKit) {
      if (b.id === 4) b.phaseTicks = 0;
      if (guard) Sound.play('block', this.pan(b.x));
      else this.trapInGenjutsu(a, b);
      return guard ? 'blocked' : 'genjutsu';
    }
    if (illusion && !guard) {
      b.illusion = ILLUSION_TICKS;
      const trap = this.effect('illusion', b.x, b.y + 167, dir, colors[2], 1, 32, b.z);
      trap.attackerId = a.id;
      trap.targetId = b.id;
    }
    const power = guard
      ? illusion
        ? 0
        : superHit
          ? 5
          : smash
            ? 2
            : 0
      : mode === 'nova' && a.id === 3
        ? a.slice
          ? 26
          : 16
        : mode === 'susanoo'
          ? flurry
            ? 11
            : 23
          : mode === 'super' && flurry
            ? 7
            : mode === 'barrage' && a.id !== 5 && superHit
              ? 13
              : mode === 'step' && a.tagged
                ? 14
                : move[4];
    // Price a complete exchange, including lingering hazards and support
    // hits. Reset once a fighter actually regains control.
    const scale =
      mode === 'chain' && !a.finisher
        ? a.id === 3
          ? 0.25
          : 0.21
        : superHit || flurry
          ? 0.28
          : 0.22;
    // Flash Dance and Forest Eruption list damage in HP. Keep guard
    // chip and the shared damage limits for long strings.
    const base =
      mode === 'throw'
        ? 7
        : mode === 'dance' && !guard
          ? smash
            ? 4
            : move[4]
          : isForestMove(move) && !guard
            ? power
            : power * scale;
    let scaled =
      this.escapeKit && mode === 'dance' && !guard
        ? DANCE_DAMAGE
        : base * (a.combo >= 10 ? 0.75 : a.combo >= 6 ? 0.92 : 1);
    // Apply the shadow multiplier after normal combo scaling and before the
    // shared damage cap. Peers running 3.21 still use one HP for any strike.
    if (mode === 'limbo' && this.limboCombat && this.limboFour)
      scaled = this.limboHalfDamage ? scaled * 0.5 : 1;
    const extra = projected ? b.illusionExposure || 0 : 0;
    const limit = Math.min(22 - b.exposure - extra, b.tsuku ? 18 - b.captiveDamage - extra : 22);
    const dealt = reflected && this.balance318 ? scaled * 0.5 : scaled;
    const damage = Math.max(0, Math.min(+dealt.toFixed(2), +limit.toFixed(2)));
    if (reflected) {
      // Damage is real immediately. Keep hit reactions on the copy so the
      // attacker's input queue and timing survive until the illusion breaks.
      a.hp = Math.max(0, +(a.hp - damage).toFixed(2));
      a.lastHit = 24;
      b.hp = a.hp;
      b.exposure = +(b.exposure + damage).toFixed(2);
      if (this.kind === 2 && a === this.p[0] && damage) a.trainingRecovery = 180;
    } else if (projected) {
      // Normal reactions and combo timing, with a separate loss and red
      // trace for the HUD. Never spend real HP, meter or the real damage cap.
      if (damage) {
        b.illusionRed ??= b.red;
        b.illusionExposure = +(extra + damage).toFixed(2);
        b.illusionDamage = +((b.illusionDamage || 0) + damage).toFixed(2);
      }
    } else {
      if (this.kind === 2 && b === this.p[0] && damage && !b.veil) b.trainingRecovery = 180;
      b.exposure = +(b.exposure + damage).toFixed(2);
      if (b.tsuku) b.captiveDamage = +(b.captiveDamage + damage).toFixed(2);
      b.hp = Math.max(b.veil ? Math.min(1, b.hp) : 0, +(b.hp - damage).toFixed(2));
      b.energy = Math.min(100, +(b.energy + damage * 1.3).toFixed(4));
    }
    b.lastHit = 24;
    const gain =
      reflected ||
      zone ||
      superHit ||
      flurry ||
      mode === 'dance' ||
      b.tsuku ||
      (a.veil && !this.duelUpdate)
        ? 0
        : Math.min(15 - a.gained, guard || shot ? 1.5 : 3.5);
    a.gained += gain;
    a.energy = Math.min(100, a.energy + gain);
    if (!guard) {
      a.combo++;
      a.link = 41;
      b.combo = b.link = 0;
    }
    const launch = (!guard && (smash || (superHit && !illusion))) || b.hp <= 0;
    b.followUps.length = 0;
    b.set(launch ? 'down' : guard ? 'guard' : 'hit');
    b.stun = launch ? 42 : guard ? 9 : mode === 'kick' ? 21 : mode === 'jab' ? 20 : 16;
    b.vz = 0;
    b.vx = dir * (launch ? (superHit ? 26 : 17) : illusion ? 0 : guard ? 8 : 6);
    b.vy = launch ? 9 : 0;
    const branch = !guard && !source && this.staffBranch(a);
    if (this.guardKit && guard) b.vx = dir * (superHit ? 9 : smash ? 4 : 2);
    if (!launch && !guard) {
      if (mode === 'riposte') {
        b.stun = 19;
        b.vx = dir * 3;
      }
      if (mode === 'finish') {
        b.vx = dir * 7;
        b.stun = 24;
        b.vy = 4;
      }
      if (mode === 'chain') {
        b.stun = 21;
        b.vx = dir * (a.slice ? 2 : 1);
        if (a.route === 'up' || a.route === 'air') {
          b.vy = a.stage === 0 && a.slice ? 15 : 5;
          if (a.stage > 0) a.vy = 4;
          b.stun = 28;
        }
        if (this.timeKit && a.id === 1 && a.route !== 'air' && !a.suppressed) {
          if (a.slice && (a.stage === 0 || a.stage === 2)) {
            a.recallPoint = { x: b.x, y: b.y, z: b.z };
            if (this.spatialRecall) {
              // Record distinct paths. W gains height while S skips
              // off the floor across the arena.
              const outward = branch === 'up' ? 17 : branch === 'down' ? 79 : a.stage ? 61 : 55;
              b.vx = dir * outward;
              b.vy = branch === 'up' ? 21 : branch === 'down' ? 8 :
                a.route === 'up' ? 19 : a.route === 'down' ? 9 : 12;
              a.vx = a.vy = 0;
            } else {
              b.vx = dir * 23;
              b.vy = a.route === 'up' ? 14 : a.route === 'down' ? -16 : 0;
            }
          } else if (branch === 'down') {
            // Spike the falling rival on beat one and catch them at floor
            // level on beat two. The middle pair drive them along the ground.
            b.vy = a.stage === 1 ? 0 : -40;
            if (a.stage === 1) b.vx = dir * (a.slice ? 20 : 5);
          } else if (branch === 'up') {
            b.vy = a.stage === 1 && a.slice ? 15 : 11;
            a.vy = 0;
          } else if (a.route === 'down') {
            // Pop the rival up to set up the descending portal strike.
            b.vy = a.stage === 1 && a.slice ? 16 : 9;
          }
        }
      }
      if (mode === 'air' && a.id !== 2) {
        b.vy = 6;
        a.vy = 4;
        b.vx = dir * 2;
        b.stun = 25;
      }
      if (mode === 'rise') {
        b.vy = 15;
        b.vx = dir * 3;
        b.stun = 30;
      }
      if (mode === 'step' || mode === 'cross' || flurry) {
        b.stun = mode === 'cross' ? 21 : 19;
        b.vx = flurry && a.id ? 0 : dir * 4;
        if (this.escapeKit && mode === 'dance') b.vx = dir * 2;
      }
      if (branch && (mode === 'kick' || mode === 'cross' || mode === 'finish')) {
        if (branch === 'up') {
          b.vy = mode === 'kick' ? 14 : 9;
          a.vy = mode === 'finish' ? -10 : 0;
        } else {
          b.vx = dir * (mode === 'finish' ? 24 : 20);
          b.vy = -Math.min(20, b.y);
          a.vy = -Math.min(15, a.y);
        }
      }
      if (a.id === 2) {
        if (mode === 'finish' || enders[mode]) {
          b.stun = mode === 'snare' ? 43 : 25;
          b.vx = mode === 'lift' ? dir * 10 : dir * 2;
          b.vy = mode === 'lift' ? 17 : mode === 'snare' ? 19 : 0;
        }
        if (airRoute[mode]) {
          b.vy = 7;
          a.vy = 6;
          b.stun = 22;
          b.vx = dir * 2;
        }
        if (mode === 'rift') {
          b.stun = 21;
          b.vx = 0;
        }
        if (mode === 'blaze') {
          b.stun = 12;
          b.vx = dir * 4;
        }
      }
    }
    if (a.id === 4 && mode === 'heavy' && !guard) {
      // Reel the opponent towards the hand before the downward slam.
      b.vx = -dir * clamp((this.distance(a, b) - 98) / 11, 0, 24);
      b.vy = 6;
    }
    if (!guard && (mode === 'dive' || mode === 'planet')) {
      b.vy = -26;
      b.vx = dir * 10;
    }
    if (!guard && mode === 'burial') {
      this.blackFire(b);
      Sound.play('blackfire', this.pan(b.x));
    }
    if (!guard && (mode === 'fireball' || mode === 'inferno')) a.storm = KIRIN_TICKS;
    if (!guard && (mode === 'planet' || mode === 'kirin')) Sound.play('meteor', this.pan(b.x));
    if (
      !guard &&
      a.id === 2 &&
      (['finish', 'heavy', 'dive'].includes(mode) || (mode === 'susanoo' && a.slice === 1))
    )
      Sound.play('susanoo', this.pan(b.x));
    if (
      !guard &&
      ['fireball', 'planet', 'burial', 'dive', 'blaze', 'rift', 'susanoo'].includes(mode)
    ) {
      this.effect(mode + 'Burst', b.x, b.y + 106, dir, colors[2], 1, 29, b.z);
    }
    if (!a.id && !shot && !guard) {
      if (flurry && a.slice === 2) b.vy = 10.6;
      if (launch && superHit) {
        b.vy = mode === 'nova' ? 10 : 14.4;
        if (mode === 'barrage') a.vy = -6;
      }
      if (mode === 'finish') b.vy = 4;
    }
    if (mode === 'chain' && a.finisher && !guard) {
      if (a.route === 'up' || a.route === 'air' || a.route === 'down') b.vy = -19;
      if (this.timeKit && a.id === 1) {
        if (a.route === 'up') {
          b.vy = branch ? 21 : 17;
          b.vx = dir * (branch ? 3 : 9);
        } else if (a.route === 'down') {
          b.vy = branch ? -36 : -28;
          b.vx = dir * (branch ? 1 : 4);
          if (branch) a.vy = -12;
        } else if (a.route === 'neutral') b.vx = dir * 25;
      }
      if (a.id === 3 && ['flame', 'neutral'].includes(a.route)) {
        this.effect('fireballBurst', b.x, b.y + 90, dir, colors[3], 1, 27, b.z);
        Sound.play('fireball', this.pan(b.x));
      }
      if (!a.id && a.route === 'neutral')
        this.effect('shockwave', b.x, 0, dir, '#6ceaff', 1, 37, b.z);
    }
    if (a.id === 3 && mode === 'nova' && !a.slice && !guard) {
      b.vx = -dir * 3;
      b.stun = 24;
    }
    if (b.tsuku && b.hp > 0) {
      Sound.play('swordrush', this.pan(b.x));
      b.set('idle');
      b.stun = b.vx = b.vy = b.vz = 0;
    }
    if (mode === 'limbo' && !launch) {
      b.stun = this.limboCombat && this.limboFour ? 4 : 6;
      b.vx = dir * 2;
    }
    b.flash = guard ? 2 : 5;
    this.stop = shot ? 2 : guard ? 3 : superHit ? 11 : smash ? 8 : flurry ? 3 : 5;
    if (!a.id && !guard && !shot && !superHit && !smash) this.stop = flurry ? 2 : 3;
    if (mode === 'limbo') this.stop = 2;
    this.shake = guard ? 3 : launch ? 12 : flurry ? 4 : 5;
    if (launch) this.impact = 23;
    if (superHit && !guard && !illusion) {
      if (!a.id && mode === 'super') {
        this.impactSide = dir;
        this.stop = 26;
      }
      if (b.y < 42 || mode === 'kirin' || (a.id === 1 && mode === 'barrage'))
        this.markFloor(b, mode === 'nova' || mode === 'kirin' ? 2.58 : 1.87);
      this.effect('shockwave', b.x, 0, dir, '#6ceaff', mode === 'nova' ? 1.17 : 1, 36, b.z);
    }
    if (mode === 'chain' && !a.finisher) this.stop = a.slice ? 2 : 1;
    if (b.tsuku) this.stop = 0;
    // Keep the incoming direction independent of the moving fight axis.
    // This also lets the camera and the defender play through hit-stop.
    this.beat = {
      attacker: a.id,
      attack: mode,
      at: this.time,
      slice: a.slice,
      dir,
      x: axis.x * dir,
      z: axis.z * dir,
      stop: this.stop,
      guard,
      launch,
    };
    // Only the collision that actually closed the exchange can direct the
    // camera. "finish" is the fourth tap of the opener, still cancellable.
    // Throws and Planetary Devastation already have their own choreography.
    const ender = smash && mode !== 'heavy' && (mode !== 'dance' || a.combo > 1);
    const specialFinish = superHit && !illusion && a.combo > 1;
    if (
      this.finaleKit && !this.film && !guard && damage > 0 && !projected && !reflected &&
      !this.mirror && !a.veil && !b.veil && !b.tsuku && !this.cut && !this.rewind &&
      mode !== 'throw' && mode !== 'prison' && mode !== 'limbo' && !lingering &&
      (!b.hp || ender || specialFinish)
    ) {
      const branch = mode === 'fireball' ? 'up' : mode === 'planet' ? 'down'
        : mode === 'burial' ? 'neutral' : null;
      this.beat.finale = branch || a.route || mode;
    }
    b.reaction = this.beat;
    if (reflected && damage) {
      this.mirror.recoil = {
        mode: b.mode,
        stun: b.stun,
        vy: b.vy,
        x: -b.vx * axis.x,
        z: -b.vx * axis.z,
        reaction: { ...this.beat, dir: -dir, x: -axis.x * dir, z: -axis.z * dir },
      };
    }
    this.flash = launch ? 0.135 : 0.035;
    const hue = guard
      ? '#80cdff'
      : a.id === 2
        ? colors[2]
        : superHit || (a.id && flurry)
          ? '#5affff'
          : '#ffb03e';
    const impact = this.effect(
      'hit',
      b.x - axis.x * dir * (superHit ? 19 : 36),
      shot ? shot.y : b.y + (superHit ? 199 : smash ? 96 : 158),
      dir,
      hue,
      launch ? 1.65 : guard ? 0.65 : 1,
      launch ? 26 : 16,
      b.z - axis.z * dir * (superHit ? 19 : 36),
    );
    impact.attackerId = a.id;
    impact.attack = mode;
    impact.slice = a.slice;
    if (branch) {
      this.beat.staffRoute = impact.staffRoute = branch;
      if (mode === 'chain') this.beat.staffStage = impact.staffStage = a.stage;
      if (branch === 'down' && !a.finisher) {
        const spike = mode === 'chain' && a.stage !== 1 && !a.slice;
        impact.y = b.y + (spike || mode === 'jab' ? 101 : 43);
      }
    }
    Sound.play(guard ? 'block' : launch ? 'heavy' : 'hit', this.pan(b.x));
    if (mode === 'limbo') return 'hit';
    if (mode === 'inferno' && guard) return 'blocked';
    if (mode === 'prison' && !guard && !this.mirror && !b.veil && damage && a.mode === mode) {
      this.planetAge = 0;
      Sound.play(prisonCues[0]);
      return 'prison';
    }
  }
  requestShot() {
    if (this.kind === 2) this.dummyShot = true;
  }
  tick(inputs) {
    if (this.done) return;
    if (this.finale) {
      // Elapse presentation ticks only. Keep the collision, cooldowns, AI,
      // history and both players' hit reactions frozen for rollback.
      const shot = this.finale, age = shot.age + 1;
      // Accept a last-moment cancel just as in normal hit-stop. Earlier
      // mashing during the close-up must not spend meter on the way out.
      if (!shot.ko && age > shot.duration - 6) {
        const combo = inCombo(...this.p);
        inputs.forEach((input, i) => {
          if (input.press && !(i === 1 && (this.kind === 0 || this.kind === 2)))
            this.buffer(this.p[i], input, combo);
        });
      }
      if (age < shot.duration) {
        this.finale = { ...shot, age };
        if (age === 12) Sound.play(['warp', 'swing', 'swordrush', 'flock', 'warp', 'swing'][shot.attacker]);
        if (age === 22) Sound.play(['blast', 'heavy', 'blackfire', 'reveal', 'heavy', 'meteor'][shot.attacker]);
      } else {
        this.finale = null;
        this.stop = this.impactSide = 0;
      }
      return;
    }
    // Hold the confirmed contact, including timeouts and lethal blows, on
    // both machines. No AI, queued attacks or live hazards advance in film.
    if (this.planetAge != null) {
      const age = ++this.planetAge;
      if (prisonCues[age]) Sound.play(prisonCues[age]);
      if (age < PRISON_TICKS) return;
      this.planetAge = null;
      const victim = this.p.find((f) => f.id !== 2);
      victim.y = 425;
      victim.lastY = victim.y;
      victim.vy = -14;
      victim.vx *= 0.35;
      this.stop = 0;
      this.finishRound();
      return;
    }
    // Resolve one fresh press on the combat tick, even in a cut or hit-stop.
    // A tap sent just as captivity expires must never queue a later move.
    const captive = this.p.find((f) => f.tsuku);
    for (let i = 0; i < 2; i++) {
      const f = this.p[i],
        tap = inputs[i]?.press === 'breakTsuku';
      // The aura follows the input window, even at full meter or on key-up.
      if (this.zigzagRetreat && inputs[i]?.chargeReady && !f.tsuku && !f.mindPause && f.hp > 0)
        f.chargeReady = Math.min(25, (f.chargeReady || 0) + 1);
      else if (f.chargeReady) delete f.chargeReady;
      // Resolve W+L before hit-stop buffering so it cannot spend a
      // ground blade as an escape when the opponent is unmarked.
      if (
        this.raijinRoutes &&
        !f.id &&
        inputs[i]?.press === 'chase' &&
        !this.targetFor(f, this.p[1 - i]).mark
      )
        inputs[i] = { ...inputs[i], press: 'dash' };
      if (tap) inputs[i] = { ...inputs[i], press: '' };
      if (f !== captive || !this.canBreakTsuku(f)) continue;
      const escape =
        i === 1 && this.kind === 0
          ? EYE_DURATION - f.tsuku >= [120, 75, 36][this.level]
          : tap && (i === 0 || this.kind !== 2);
      if (!escape) continue;
      this.releaseTsuku(f);
      f.notice = 'TSUKUYOMI BROKEN';
      f.noticeTime = 40;
      const ring = this.effect('illusion', f.x, f.y + 167, f.face, colors[2], 1, 16, f.z);
      ring.targetId = ring.attackerId = 2;
      Sound.play('warp', this.pan(f.x));
    }
    const paused = this.p.find((f) => f.mindPause);
    const inCut = !!this.cut;
    this.simulateFrame(inputs);
    if (this.mirror && !inCut && --this.mirror.left === 0) this.endMirror();
    // Count real duel ticks, including hit-stop. Do not erase the reactions
    // of any independent strikes landed while the illusion was visible.
    if (paused?.mindPause) paused.mindPause--;
    if (captive && captive.tsuku && --captive.tsuku === 0) this.releaseTsuku(captive);
    // Wait for both fighters and projectiles to resolve. A simultaneous
    // trade can replace the hit or knock out the would-be finisher.
    const beat = this.beat;
    if (beat?.finale && beat.at === this.time && !this.cut && this.planetAge == null) {
      const [a, b] = this.p[0].id === beat.attacker ? this.p : [this.p[1], this.p[0]];
      if (a.hp && b.reaction === beat && !this.mirror && !this.staffRecall) {
        this.finale = {
          attacker: a.id, target: b.id, attack: beat.attack, route: beat.finale,
          age: 0, duration: 44, ko: !b.hp, dir: beat.dir, x: beat.x, z: beat.z,
        };
      }
    }
  }
  simulateFrame(inputs) {
    this.time++;
    for (const f of this.p) {
      f.lastX = f.x;
      f.lastY = f.y;
      f.lastZ = f.z;
    }
    this.shake *= 0.84;
    this.flash *= 0.76;
    if (this.staffRecall) return this.advanceStaffRecall(inputs);
    if (this.rewind) {
      if (this.rewind.mini && this.rewind.t >= this.rewind.duration - 8) {
        const counter = inputs[this.p.indexOf(this.action)];
        if (['jab', 'rise', 'heavy'].includes(counter.press)) this.queueMove(this.action, counter);
      }
      if (this.cut) this.cut--;
      else this.advanceRewind();
      this.frameFighters();
      return;
    }
    // Keep quick button taps during hit-stop or a cinematic cut-in.
    if (this.intro || this.cut || this.stop) {
      if (this.intro) {
        if (--this.intro > 6) return;
      } else if (this.cut) this.cut--;
      else {
        this.stop--;
        if (this.impactSide && this.stop === 8) Sound.play('blast');
        if (!this.stop) this.impactSide = 0;
      }
      const combo = inCombo(...this.p);
      inputs.forEach((input, i) => {
        // The unused second keyboard must not release CPU Itachi's E
        // during his own hit-stop. His AI resumes on the next live tick.
        const f = this.p[i];
        if (this.kind === 0 && i === 1 && f.veil) return;
        // Preserve a short E press across impact freeze. Charge for the
        // first playable tick only, even if several frozen inputs arrived.
        if (
          f.id === 4 &&
          input.guard &&
          this.canPhaseHit(f) &&
          !f.suppressed &&
          !(this.kind === 0 && i === 1)
        )
          f.phaseTap = true;
        this.buffer(f, input, combo);
      });
      this.frameFighters();
      return;
    }
    this.fx = this.fx.filter((e) => ++e.t < e.life);
    const thrower = this.p.find((f) => f.mode === 'throw');
    if (thrower) {
      this.advanceThrow(thrower, this.p[thrower === this.p[0] ? 1 : 0]);
      this.frameFighters();
      return;
    }
    if ((this.timedKunai || this.gravityKit) && this.anchors.length)
      this.anchors = this.anchors.filter((p) => {
        if ((!this.timedKunai && !p.shuriken) || --p.life > 0) return true;
        this.rememberBlade(p);
        return false;
      });
    const [a, b] = this.p;
    if (this.ending) {
      this.ending++;
      // Hold the winning contact through hit-stop, then let both bodies land.
      for (const f of this.p) {
        f.t++;
        f.hidden = 0;
        if (f.flash) f.flash--;
        if (f.lastHit) f.lastHit--;
        else f.red = lerp(f.red, f.hp, 0.08);
        if (f.stun) f.stun--;
        if (
          f.hp &&
          !f.stun &&
          (!f.move || f.t >= f.move[2]) &&
          f.mode !== 'jump' &&
          f.mode !== 'idle'
        ) {
          f.set(f.airborne ? 'jump' : 'idle');
        }
        this.physics(f);
      }
      this.frameFighters();
      if (this.ending === 112) {
        if (Math.max(...this.score) >= 2) this.done = true;
        else this.reset();
      }
      return;
    }
    this.orient();
    if (this.kind === 0) inputs[1] = this.ai(b, this.targetFor(b, a));
    if (this.kind === 2) {
      inputs[1] = { dir: 0, press: this.dummyShot ? 'shot' : '' };
      this.dummyShot = false;
      if (!this.finiteTraining) (a.veil || a).energy = 100;
      if (!a.veil && ((a.trainingRecovery && --a.trainingRecovery === 0) || (!a.hp && !a.stun))) {
        a.hp = a.red = 100;
        a.trainingRecovery = 0;
      }
      if ((b.hp <= 0 && !b.stun) || (!b.lastHit && !b.stun && a.link === 0)) {
        b.hp = b.red = 100;
      }
    }
    const obito = a.id === 4 ? a : b.id === 4 ? b : null;
    const madara = a.id === 5 ? a : b.id === 5 ? b : null;
    if (madara?.limboCD) madara.limboCD--;
    if (madara?.shiftCD) madara.shiftCD--;
    if (madara?.pushCD) madara.pushCD--;
    if (obito?.kamuiCD) obito.kamuiCD--;
    if (obito?.riftAxis && --obito.riftEscape === 0) this.endSolo(obito);
    if (this.realm && --this.realm === 0) this.shiftRealm(obito, obito === a ? b : a, false);
    // Rewind has priority in either seat, including during knockdown.
    const whisIndex = this.p.findIndex((f) => f.id === 1);
    const whis = this.p[whisIndex],
      opponent = this.p[1 - whisIndex];
    if (
      whis &&
      !whis.tsuku &&
      whis.mode !== 'tired' &&
      !whis.mindPause &&
      (whis.rewindRequest || inputs[whisIndex].press === 'nova')
    ) {
      whis.rewindRequest = false;
      inputs[whisIndex] = { ...inputs[whisIndex], press: '' };
      if (whis.hp > 0 && opponent.hp > 0) {
        const cost = costOf(1, 'nova', this);
        if (whis.energy >= cost) {
          this.temporalDoOver(whis, opponent);
          this.frameFighters();
          return;
        }
        whis.notice = 'NEED ' + cost + ' KI';
        whis.noticeTime = 58;
        if (whis.falseSecurity && whis.energy + 20 >= cost) this.releaseSecurity(whis);
      }
    }
    if (this.timeKit && whis && (whis.repriseRequest || inputs[whisIndex].press === 'step')) {
      delete whis.repriseRequest;
      inputs[whisIndex] = { ...inputs[whisIndex], press: '' };
      if (whis.hp && opponent.hp && !whis.tsuku && !whis.mindPause && whis.mode !== 'tired') {
        if (!this.recoverable(whis, true)) whis.notice = 'NO RECENT DAMAGE';
        else if (whis.energy < REPRISE_COST) whis.notice = 'NEED ' + REPRISE_COST + ' KI';
        else if (vanished(opponent) || opponent.veil) whis.notice = 'NO TARGET';
        else {
          this.temporalDoOver(whis, opponent, true);
          this.frameFighters();
          return;
        }
        whis.noticeTime = 48;
      }
    }
    const caster = this.genjutsuKit ? this.p.findIndex((f) => f.id === 2) : -1;
    const rival = caster < 0 ? null : this.p[1 - caster];
    const state = rival && genjutsuStates.find((k) => rival[k]);
    if (state === 'genjutsu') this.resolveGenjutsu(caster, inputs);
    // Resolve a buffered counter before the next strike, in either seat.
    // Only the legacy false pause discards the attacker's commands.
    for (let i = 0; i < 2; i++) {
      const f = this.p[i],
        press = inputs[i].press;
      if (
        f.eyeRequest ||
        press === 'eyeCounter' ||
        (!this.mirrorUpdate && press === 'fan' && canCounter(f))
      ) {
        f.eyeRequest = false;
        this.eyeCounter(f, this.p[1 - i]);
        inputs[i] = { dir: 0, depth: 0, walk: true, press: '' };
      }
    }
    for (let i = 0; i < 2; i++) {
      if (this.p[i].mindPause) inputs[i] = { dir: 0, depth: 0, walk: true, press: '' };
    }
    for (let i = 0; i < 2; i++) if (this.p[i].id === 4) this.updatePhase(this.p[i], inputs[i]);
    const before = whis
      ? rewindSample(opponent.veil || opponent, opponent.veil?.axis || this.axis)
      : null;
    // Staff hits move the illusion. Temporal Do-Over still needs the real body.
    if (this.spatialRecall && whis?.recallPoint && opponent.veil)
      before.doublePose = rewindSample(opponent, this.axis);
    for (const f of this.p) {
      if (!f.stun && !f.tsuku && !f.inv && f.mode !== 'hit' && f.mode !== 'down') {
        f.exposure = 0;
        if (f.illusionExposure) delete f.illusionExposure;
        this.p[f === a ? 1 : 0].gained = 0;
      }
    }
    a.strideStep = b.strideStep = 0;
    // Decide once before either fighter can recover or cancel this tick.
    const combo = inCombo(a, b);
    // A defensive warp wins over a scripted swap on the same tick in
    // either seat. Whis's time reversal still resolves before both.
    const escapeFirst =
      (b.id === 5 &&
        (b.mode === 'hit' || this.pushWindow(b)) &&
        (b.cancelDir !== null || inputs[1].press === 'step')) ||
      (b.id === 4 && (b.riftEscape || b.cancelDir !== null || inputs[1].press === 'step')) ||
      (b.mode === 'hit' &&
        ((!b.id &&
          (b.groundSeal || this.anchors.some((obj) => obj.owner === b)) &&
          (b.cancelDir !== null || ['step', 'chase', 'groundWarp'].includes(inputs[1].press))) ||
          (b.id === 2 &&
            this.gravityKit &&
            (b.cancelDir !== null ||
              ['step', 'selfSwap', 'rivalSwap'].includes(inputs[1].press)))));
    // An instantaneous swap targets the visible body after an E press
    // or release on this same tick, independent of which player hosts.
    const maskFirst =
      this.rinneganBreak &&
      this.piercesGenjutsu(a) &&
      b.id === 3 &&
      (b.veil || inputs[1].guard) &&
      (a.cancelDir !== null || ['step', 'rivalSwap'].includes(inputs[0].press));
    const existingPrism = this.prism;
    const first = escapeFirst || maskFirst ? 1 : 0,
      second = 1 - first;
    this.control(
      this.p[first],
      this.targetFor(this.p[first], this.p[second]),
      inputs[first],
      combo,
    );
    if (!this.cut)
      this.control(
        this.p[second],
        this.targetFor(this.p[second], this.p[first]),
        inputs[second],
        combo,
      );
    else if (inputs[second].press) this.buffer(this.p[second], inputs[second], combo);
    if (this.cut) {
      this.frameFighters();
      return;
    }
    // Commit only ticks that advance combat. Capture before movement so
    // the first sample is exactly 180 ticks behind the next cast.
    if (before) {
      if (this.timeKit) {
        before.whisHP = whis.hp;
        this.sinceRewind = Math.min(REPRISE_TICKS, this.sinceRewind + 1);
      }
      this.history.push(before);
    }
    for (const f of this.p) if (f.illusion) f.illusion--;
    if (this.history.length > REWIND_TICKS) this.history.shift();
    if (this.prism && existingPrism && (this.prismKit || this.prism === existingPrism)) {
      const { life, age } = this.prism;
      this.prism = life > 1 ? { ...this.prism, life: life - 1, age: age + 1 } : null;
    }
    if (this.kind !== 2) this.clock--;
    // Compensate for the radial drift of discrete tangential steps.
    const radial = this.distance(a, b),
      tangent = (a.drift ? 0 : a.vz) - (b.drift ? 0 : b.vz);
    if (
      !a.tsuku &&
      !b.tsuku &&
      !a.phantom &&
      !b.phantom &&
      !a.flight &&
      !b.flight &&
      !outOfReach(a) &&
      !outOfReach(b) &&
      radial > 48 &&
      tangent
    ) {
      const pull = this.direction(a, b) * (radial - Math.sqrt(radial * radial - tangent * tangent));
      const share = a.drift ? 0 : b.drift ? 1 : Math.abs(a.vz) / (Math.abs(a.vz) + Math.abs(b.vz));
      a.x += this.axis.x * share * pull;
      a.z += this.axis.z * share * pull;
      b.x -= this.axis.x * (1 - share) * pull;
      b.z -= this.axis.z * (1 - share) * pull;
    }
    // Two head-on dashes cover more than one body width per tick. Resolve
    // the overlap from their entry sides, after any paid warp has landed.
    const headOn = a.mode === 'dash' && b.mode === 'dash' && Math.abs(a.y - b.y) < 86;
    const entrySide = this.direction(a, b);
    this.physics(a);
    this.physics(b);
    if (this.mirror) this.advanceCopy();
    this.drawRival(a, this.targetFor(a, b));
    this.drawRival(b, this.targetFor(b, a));
    if (this.prism) this.confine(opponent);
    this.orient();
    const d = this.distance(a, b);
    if (
      !vanished(a) &&
      !vanished(b) &&
      !a.phaseTicks &&
      !b.phaseTicks &&
      d < 85 &&
      Math.abs(a.y - b.y) < 86
    ) {
      const side = this.direction(a, b);
      const push = ((headOn ? entrySide : side) * 85 - side * d) * 0.5;
      const fixedA = a.tsuku || a.phantom,
        fixedB = b.tsuku || b.phantom;
      const leftPush = fixedA ? 0 : fixedB ? push * 2 : push,
        rightPush = fixedB ? 0 : fixedA ? push * 2 : push;
      a.x = onStage(a.x - this.axis.x * leftPush);
      b.x = onStage(b.x + this.axis.x * rightPush);
      a.z = depthLimit(a.z - this.axis.z * leftPush);
      b.z = depthLimit(b.z + this.axis.z * rightPush);
    }
    for (const f of this.p) {
      const foe = this.targetFor(f, f === a ? b : a);
      if (f.veil) this.faceHidden(f.veil, foe);
      if (!f.move && !f.stun && f.mode !== 'dash') f.face = this.direction(f, foe);
    }
    if (this.prism) this.confine(opponent);
    const flashing = !a.id ? a : !b.id ? b : null;
    if (flashing?.stepLane?.arc && flashing.t < 16) {
      // Sample the resolved path even on skipped display frames. The
      // shallow snapshots of each effect must not share a mutable trail.
      const wake = this.fx.findLast((e) => e.guarded && e.t === flashing.t);
      if (wake) wake.path = [...wake.path, { x: flashing.x, z: flashing.z }];
    }
    for (const f of this.p) {
      if (f.retreatPath) {
        const wake = this.fx.findLast((e) => e.zigzag && e.actorId === f.id && e.t === f.t);
        if (wake) wake.path = [...wake.path, { x: f.x, y: f.y + 125, z: f.z }];
      }
      this.trackTravel(f);
    }
    this.updateMoveAxis();
    for (const f of this.p) {
      travelSample(f, f === a ? b : a, this.geometry);
      const gait = f[footwork];
      if (this.guardSpacing && gait?.run > 0.32 && gait.phase % 0.5 < gait.step) {
        const side = gait.phase < 0.5 ? 1 : -1;
        const front = 0.146 * gait.length;
        const x =
          f.x + front * this.geometry.sin(gait.yaw) + side * 15 * this.geometry.cos(gait.yaw);
        const z =
          f.z + front * this.geometry.cos(gait.yaw) - side * 15 * this.geometry.sin(gait.yaw);
        this.effect('dust', x, 0, sign(f.vx), '#ceb596', 0.36, 13, z).actorId = f.id;
      }
    }
    // Aim after both seats have moved, including same-tick warps. Replace
    // the point for rollback, then leave the roots fixed once they erupt.
    if (isForestMove(obito?.move) && !obito.broken && obito.t <= forestMove[0]) {
      const victim = this.targetFor(obito, obito === a ? b : a);
      obito.face = this.direction(obito, victim);
      obito.aim = this.attackAxis(obito);
      obito.focusPoint = { x: victim.x, y: 0, z: victim.z, line: obito.aim };
    }
    // Lock the sword before the downswing to keep late sidesteps meaningful.
    if (madara?.cleave && !madara.broken && madara.t <= 14) {
      const victim = this.targetFor(madara, madara === a ? b : a);
      madara.aim = this.attackAxis(madara);
      madara.face = this.direction(madara, victim);
    }
    // Resolve simultaneous contacts from one snapshot. Heavy trades keep their knockback.
    const hits = this.p.map((f, i) => {
      const victim = this.targetFor(f, this.p[1 - i]);
      return this.contact(f, victim) ? [f, victim, f.move, f.mode] : null;
    });
    // Capture suppresses a strike on exactly the same tick, in either seat.
    // If the threshold hit and Whis's own strike coincide, replace his
    // old action with the dodge. Neither seat can get two attacks for one.
    if (
      hits[1] &&
      ((b.id === 3 && b.mode === 'barrage') ||
        b.mode === 'pull' ||
        b.mode === 'absorb' ||
        (hits[0] &&
          !(this.genjutsuKit && b.id === 2 && b.mode === 'nova') &&
          this.instinctContact(b, a, b.move[4]) &&
          this.instinctReady(a)))
    )
      hits.reverse();
    for (const pair of hits) {
      if (!pair || pair[0].tsuku) continue;
      const outcome = this.strike(...pair);
      if (outcome === 'prison') return;
      if (this.balance318 && pair[3] === 'dance')
        this.resolveDanceDefense(pair[0], pair[1], outcome);
      if (outcome === 'pull' || outcome === 'absorb' || outcome === 'counter') break;
    }
    if (this.countEvades && this.instinctCounter && whis) this.instinctMiss(opponent, whis);
    this.projectiles();
    this.hazards();
    if (madara) this.advanceLimbo(madara, madara === a ? b : a);
    if (this.prism) this.confine(opponent);
    if (this.spatialRecall && whis?.recallPoint && !whis.t && whis.mode === 'chain' &&
        (whis.stage === 1 || whis.stage === 3) && whis.hp && opponent.hp && this.clock)
      this.beginStaffRecall(whis, opponent);
    if (state) this.advanceGenjutsu(rival, state);
    if (this.guardKit && !this.stop && this.clock && !this.ending) {
      this.tryThrow(a, b);
      this.tryThrow(b, a);
    }
    this.finishRound();
    this.frameFighters();
  }
  finishRound() {
    const [a, b] = this.p;
    const obito = a.id === 4 ? a : b.id === 4 ? b : null;
    if (this.kind !== 2 && (!this.clock || !a.hp || !b.hp)) {
      if (this.mirror) this.endMirror();
      if (obito?.riftAxis) this.endSolo(obito);
      if (a.veil) this.reveal(a, b);
      if (b.veil) this.reveal(b, a);
      if (this.genjutsuKit) for (const f of this.p) this.clearGenjutsu(f);
      a.tsuku = b.tsuku = a.flight = b.flight = 0;
      for (const f of this.p) if (f.id === 4) f.phaseTicks = f.riftEscape = 0;
      a.mindPause = b.mindPause = 0;
      a.eyeRequest = b.eyeRequest = false;
      this.win = a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1;
      if (this.win !== -1) this.score[this.win]++;
      this.ending = 1;
      this.prism = null;
      for (const f of this.p) if (f.limbo) f.limbo = [];
      this.shots = [];
      for (const f of this.p) delete f.groundSeal;
      if (this.timedKunai) this.anchors = [];
      else if (this.gravityKit) this.anchors = this.anchors.filter((p) => !p.shuriken);
      this.zones = [];
      Sound.play('finish');
    }
  }
}
