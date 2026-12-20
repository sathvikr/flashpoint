'use strict';
// World coordinates are in stage units. Combat and input buffer durations are 60 Hz ticks.
const clamp = (v, a, b) => Math.max(a, Math.min(v, b)),
  lerp = (a, b, k) => a + (b - a) * k;
const sign = (x) => (x < 0 ? -1 : 1),
  random = (n) => Math.random() * n;
const names = ['Minato', 'Whis', 'Sasuke'],
  colors = ['#ffbf38', '#70efff', '#ae92ff'];
// Stage units per tick, in roster order. Dash timing and recovery stay shared.
const movement = [
  { run: 9.25, dash: 48, retreat: 34 },
  { run: 11.1, dash: 56, retreat: 40 },
  { run: 9.25, dash: 44, retreat: 34 },
];
const STAGE_HALF = 1480,
  START_X = 417,
  BASE_ZOOM = 0.73;
const STAGE_DEPTH = 960;
const depthLimit = (z) => clamp(z, -STAGE_DEPTH, STAGE_DEPTH);
const separation = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const TAG_REACH = 177;
const canTag = (a, b) => !a.id && separation(a, b) <= TAG_REACH && Math.abs(a.y - b.y) < 114;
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
const REWIND_COST = 90,
  REWIND_TICKS = 3 * 60,
  REWIND_DURATION = 24;
const SWAP_COST = 20,
  SWAP_COOLDOWN = 90,
  ILLUSION_TICKS = 180;
const ANCHOR_TICKS = 420,
  ANCHOR_LIMIT = 8;
const PILLAR_RADIUS = 147;
const pillarHits = [12, 21, 30, 39];
const onStage = (x) => clamp(x, -STAGE_HALF, STAGE_HALF);
const specials = ['super', 'barrage', 'nova', 'susanoo', 'kirin'];
const KI_COST = { super: 50, barrage: 50, nova: 50, amaterasu: 25, susanoo: 75, kirin: 50 };
const KIRIN_TICKS = 360,
  KIRIN_RADIUS = 221;
const enders = { brand: 'burial', lift: 'fireball', snare: 'planet' };
const airRoute = { air: 'arc', arc: 'wheel', wheel: 'dive' };
const fieldRadius = 142;
const dashCommands = ['dash', 'chase', 'evade'];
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
    // Whis advances with his staff. His barrier and rewind have no hitbox.
    cross: [7, 10, 24, 236, 6, 6],
    finish: [9, 12, 32, 251, 10, 6],
    step: [1, 1, 19, 0, 0, 0],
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
    planet: [30, 33, 58, 529, 14, 0],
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
];
class Actor {
  constructor(id, x, side) {
    Object.assign(this, {
      id,
      x,
      // Combat aim stays locked to the opponent. Travel is a world-space
      // heading so the visual rig can turn freely without reversing controls.
      face: side,
      travelYaw: null,
      stride: 0,
      strideStep: 0,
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
  set(m) {
    this.mode = m;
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
    return this.id === 0 && this.mode === 'dash' && !this.tagged && this.t >= 1 && this.t < 8;
  }
  get move() {
    return kits[this.id][this.mode];
  }
  get contactTick() {
    if (this.mode === 'barrage')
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
    strideStep: f.strideStep,
    axis,
  };
}
class Battle {
  constructor(kind, choice, difficulty, silent = false, rival = choice === 0 ? 1 : 0) {
    if (choice === rival || ![choice, rival].every((id) => Number.isInteger(id) && kits[id]))
      throw new RangeError('Choose two distinct fighters.');
    this.silent = silent;
    this.kind = kind;
    this.level = difficulty;
    this.choice = choice;
    this.rival = rival;
    this.score = [0, 0];
    this.round = 0;
    this.reset();
  }
  reset() {
    this.round++;
    this.clock = 99 * 60;
    this.p = [new Actor(this.choice, -START_X, 1), new Actor(this.rival, START_X, -1)];
    this.axis = { x: 1, z: 0 };
    this.fx = [];
    this.shots = [];
    this.dummyShot = false;
    this.history = [];
    this.rewind = null;
    this.anchors = [];
    this.zones = [];
    this.focus = 0;
    this.zoom = BASE_ZOOM;
    this.impact = 0;
    this.impactSide = 0;
    this.beat = null;
    this.shake = 0;
    this.stop = 0;
    this.cut = 0;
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
  roll(n) {
    if (this.kind !== 3) return random(n);
    // The shared match seed advances only with combat, never with rendering.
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
  // The signed fight axis turns with strafing. Keep its sign through
  // cross-ups so left/right still correspond to the same sides of the view.
  direction(a, b) {
    return sign((b.x - a.x) * this.axis.x + (b.z - a.z) * this.axis.z);
  }
  orient() {
    const [a, b] = this.p,
      span = separation(a, b);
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
  ai(a, b) {
    const d = separation(a, b),
      face = this.direction(a, b),
      attack = b.move,
      lv = this.level;
    let press = '';
    if (--a.wait <= 0) {
      // Genjutsu delays only a CPU opponent's next decision. Both human
      // controllers retain their normal input timing, including online.
      a.wait = Math.floor(24 - 7 * lv + random(13 - 3 * lv)) + Math.min(12, a.illusion);
      a.intent = d >= 192 ? face : d < 124 && Math.random() < 0.3 ? -face : 0;
      const r = Math.random();
      const incoming = this.shots.some((s) => s.owner === b && !s.evaded && separation(s, a) < 550);
      const pressure =
        (attack && b.t <= attack[1] && (d < 270 || specials.includes(b.mode))) || incoming;
      const clearField = a.mark && (this.anchors.length >= 2 || incoming);
      if (
        a.id === 1 &&
        a.energy >= REWIND_COST &&
        (a.mode === 'hit' ||
          (clearField && lv > 0) ||
          (pressure && this.history.length && separation(this.history[0], a) > 450)) &&
        r < 0.31 + 0.21 * lv
      )
        press = 'nova';
      else if (pressure && a.id === 1 && !a.barrierCD && r < 0.18 + 0.09 * lv) press = 'step';
      else if (pressure && a.id === 2 && !a.swapCD && a.energy >= SWAP_COST && r < 0.17 + 0.09 * lv)
        press = 'step';
      else if (pressure && r < 0.19 + 0.23 * lv) a.defend = 14 + random(10);
      else if (a.id === 2 && a.storm && a.energy >= 50 && b.mode !== 'down' && r < 0.56)
        press = 'fan';
      else if (a.id === 2 && a.energy >= 75 && d < 520 && r < 0.23) press = 'susanoo';
      else if (a.id === 2 && a.energy >= 25 && d > 250 && d < 940 && r > 0.68 && !this.zones.length)
        press = 'amaterasu';
      else if (canTag(a, b) && !b.mark && r < 0.34 + 0.07 * lv) press = 'shot';
      else if (a.energy >= 50 && r < 0.21 + 0.096 * lv && (a.id || b.mark || d < 260)) {
        if (a.id === 1) press = Math.random() < 0.45 ? 'super' : 'barrage';
        else if (a.id === 2)
          press =
            d > 980
              ? 'dash'
              : d < kits[2].nova[3] && !b.illusion && Math.random() < 0.34
                ? 'nova'
                : Math.random() < 0.5
                  ? 'super'
                  : 'barrage';
        else press = b.mark ? ['super', 'barrage', 'nova'][Math.floor(random(3))] : 'super';
      } else if (b.mark && canTag(a, b) && (a.mode === 'tag' || r < 0.43)) press = 'shot';
      else if (d < 192) press = r < 0.49 ? 'jab' : r < 0.85 ? 'heavy' : 'jump';
      else if (!a.id && b.mark && d > 220) press = 'chase';
      else if (!a.id && this.anchors.length && d > 390 && r < 0.38) press = 'step';
      else if (d > 290 && r < 0.5) press = 'dash';
      else if (d > 230 && r < 0.84) press = r < 0.69 ? 'shot' : 'fan';
      else if (r > 0.89) press = 'jump';
    }
    if (
      a.move &&
      a.used &&
      a.t > a.move[1] &&
      ['jab', 'kick', 'cross'].includes(a.mode) &&
      Math.random() < 0.03 + 0.12 * lv
    )
      press = 'jab';
    if (a.airborne && d < 185 && a.y < 125 && a.vy < 0) press = 'jab';
    if (a.id === 2 && !a.ttl && !a.followUps.length && a.move) {
      if (a.mode === 'step' && a.t === 4) press = 'jab';
      else if (a.connected && a.t === a.move[0] + 1 && Math.random() < 0.61 + 0.17 * lv) {
        if (a.mode === 'finish') press = ['rise', 'heavy', 'jab'][Math.floor(random(3))];
        else if (
          ['jab', 'kick', 'cross', 'rise'].includes(a.mode) ||
          enders[a.mode] ||
          airRoute[a.mode]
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
      Math.random() < 0.1 + 0.26 * lv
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
    return { dir: a.intent, depth, press: guard ? '' : press, guard };
  }
  buffer(a, input, combo) {
    if (a.id === 1 && input.press === 'nova') {
      // A nonlethal launch freezes the impact with Whis already down.
      // Preserve a single tap through that pause, even before he lands.
      if (!this.intro && !this.ending && a.hp > 0) a.rewindRequest = true;
      return;
    }
    // A cancel has its own slot so a quick press during hit-stop can't be
    // buried behind buffered jabs. Keep queued strikes for an offensive shield.
    if (input.press === 'step' || (!a.id && input.press === 'chase')) {
      if (a.mode === 'down') return;
      if (combo || a.id === 2) {
        if (a.id === 2) a.ttl = a.followUps.length = 0;
        a.cancelDir = input.dir || 0;
        return;
      }
    }
    // Keep quick taps ordered across hit-stop. Movement and defense can replace a pending route.
    const linking =
      (a.id === 2 && (a.mode === 'finish' || enders[a.mode] || airRoute[a.mode])) ||
      ['jab', 'kick', 'cross', 'step', 'rise', 'tag', 'shot', 'fan', 'dash'].includes(a.mode);
    const waiting =
      a.ttl && (['jab', 'rise', 'jump'].includes(a.queue) || (a.id === 2 && a.queue === 'heavy'));
    if (input.press && linking && waiting && !dashCommands.includes(input.press) && !a.stun) {
      if (a.followUps.length < (a.id === 2 ? 4 : 2))
        a.followUps.push({ press: input.press, dir: input.dir });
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
      a.id === 2 && a.mode === 'fireball' && input.press === 'fan'
        ? 32
        : a.mode === 'shot' && !a.id && input.press === 'shot'
          ? 25
          : 16;
  }
  blink(a, x, y = a.y, z = a.z) {
    // An instant move needs a seal, a consumed blade, or a confirmed melee link.
    if (a.id || !a.tagged) return;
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
    a.hidden = BLINK_TICKS;
    a.inv = Math.max(a.inv, BLINK_TICKS + 2);
    Sound.play('warp', this.pan(a.x));
  }
  beside(a, b, behind, gap = 128, y = b.y) {
    let side = this.direction(b, a) * (behind ? -1 : 1);
    // Never squeeze a fighter offstage just to swap sides at a wall.
    const { x, z } = this.axis;
    if (Math.abs(b.x + x * side * gap) > STAGE_HALF || Math.abs(b.z + z * side * gap) > STAGE_DEPTH)
      side = -side;
    this.blink(a, b.x + x * side * gap, y, b.z + z * side * gap);
    a.face = -side;
  }
  // Pick an open sector around the target rather than alternating the same
  // two coordinates. At the edge try the reverse arc, then a shorter step.
  flashPass(a, b, pass) {
    const side = this.direction(a, b);
    const base = Math.atan2(this.axis.z, this.axis.x);
    const hand = a.side;
    const candidates = [hand * pass.angle, -hand * pass.angle, hand * 0.22, -hand * 0.22, 0];
    let best;
    for (const flip of [1, -1]) {
      for (const theta of candidates) {
        const dx = Math.cos(base + theta) * side * flip,
          dz = Math.sin(base + theta) * side * flip;
        const x = onStage(b.x + dx * pass.gap),
          z = depthLimit(b.z + dz * pass.gap);
        const space = Math.hypot(b.x - x, b.z - z);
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
    const assist = mode === 'assist',
      dir = this.direction(a, b),
      x = assist ? onStage(a.x - this.axis.x * dir * 118) : a.x,
      z = assist ? depthLimit(a.z - this.axis.z * dir * 118) : a.z,
      range = Math.max(0.01, Math.hypot(b.x - x, b.z - z)),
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
    const speed = [40, 26, 34][a.id];
    const slope = clamp((b.y + 137 - y) / Math.max(90, range), -0.55, 0.55);
    const angles = mode !== 'fan' ? [0] : a.id ? [-0.235, 0, 0.235] : [-0.76, -0.34, 0, 0.34, 0.76];
    for (const theta of angles) {
      const ux = dx * Math.cos(theta) - dz * Math.sin(theta);
      const uz = dz * Math.cos(theta) + dx * Math.sin(theta);
      const scatter = !a.id && theta !== 0;
      const reach = scatter
        ? Math.abs(theta) > 0.5
          ? clamp(range * 0.68, 340, 640)
          : clamp(range * 1.13, 530, 1190)
        : range + 315;
      const flight = Math.max(1, Math.ceil((reach - 70) / speed));
      this.shots.push({
        id: a.id,
        x: x + ux * 70,
        z: z + uz * 70,
        y,
        vx: ux * speed,
        vz: uz * speed,
        vy: scatter ? -y / flight : speed * slope,
        age: 0,
        assist,
        owner: a,
        mode,
        plantAt: !a.id && !assist ? flight : Infinity,
        damage: assist ? 6 : kits[a.id][mode][4],
      });
    }
    Sound.play(a.id ? 'swing' : 'kunai', this.pan(x));
  }
  plant(s) {
    if (s.id || s.assist || !s.owner.hp) return;
    const blade = {
      x: onStage(s.x),
      z: depthLimit(s.z),
      owner: s.owner,
      life: ANCHOR_TICKS,
      maxLife: ANCHOR_TICKS,
    };
    // A wall can catch several tips at the same point. Keep one seal there.
    this.anchors = this.anchors.filter((p) => separation(p, blade) > 55);
    this.anchors.push(blade);
    if (this.anchors.length > ANCHOR_LIMIT) this.anchors.shift();
    this.effect('dust', blade.x, 4, 1, colors[0], 0.36, 12, blade.z);
  }
  projectiles() {
    this.shots = this.shots.filter((s) => {
      const a = s.owner,
        b = this.p[a === this.p[0] ? 1 : 0];
      s.x += s.vx;
      s.z += s.vz;
      s.y += s.vy;
      s.age++;
      if (
        !s.evaded &&
        !b.inv &&
        b.mode !== 'down' &&
        b.hp > 0 &&
        separation(s, b) <= 55 &&
        s.y >= b.y + 12 &&
        s.y <= b.y + 249
      ) {
        const result = this.strike(a, b, [0, 0, 0, 0, s.damage], s.mode, s);
        if (result === 'reflected') return true;
        // A dodge lets the object pass. It cannot hit twice on the way out.
        if (result !== 'dodge') return false;
        s.evaded = true;
      }
      if (
        Math.abs(s.x) > STAGE_HALF ||
        Math.abs(s.z) > STAGE_DEPTH ||
        s.y <= 0 ||
        s.y > 550 ||
        s.age >= s.plantAt ||
        s.age > 142
      ) {
        this.plant(s);
        return false;
      }
      return true;
    });
  }
  refuse(a, text) {
    a.notice = text;
    a.noticeTime = 58;
    a.ttl = 0;
  }
  bladeTarget(a, groundOnly = false, direction = a.queuedDir) {
    const flying = groundOnly ? [] : this.shots.filter((s) => s.owner === a && !s.assist);
    const direct = flying.findLast((s) => s.mode === 'shot');
    if (direct) return direct;
    const blades = flying.concat(this.anchors.filter((p) => p.owner === a));
    if (!blades.length) return null;
    // A/D can override the random pick by selecting the leftmost or
    // rightmost usable point projected onto the current fight axis.
    if (direction) {
      const score = (p) => (p.x * this.axis.x + p.z * this.axis.z) * direction;
      return blades.reduce((best, p) => (score(p) > score(best) ? p : best));
    }
    return blades[Math.floor(this.roll(blades.length))];
  }
  flyToBlade(a, b, p) {
    this.shots = this.shots.filter((s) => s !== p);
    this.anchors = this.anchors.filter((s) => s !== p);
    a.set('dash');
    a.ttl = a.noticeTime = 0;
    a.tagged = true;
    this.blink(a, p.x, Math.max(0, (p.y || 0) - 105), p.z);
    a.face = this.direction(a, b);
    this.orient();
  }
  dash(a, b, key, dir) {
    a.vz = 0;
    a.set('dash');
    a.ttl = a.noticeTime = 0;
    // A marked warp neither starts nor resets the ground dash cooldown.
    if (key === 'chase' && !a.id && b.mark) {
      a.tagged = true;
      this.beside(a, b, true, 124);
      return;
    }
    a.cd = 28;
    a.inv = 8;
    const retreat = key === 'evade';
    const heading = retreat ? -a.face : dir || a.face;
    const speeds = movement[a.id];
    a.vx = heading * (retreat ? speeds.retreat : speeds.dash);
    if (!a.id) this.effect('flashDash', a.x, a.y + 125, heading, colors[0], 1, 16, a.z);
    this.effect('dust', a.x, a.y + 4, heading, colors[a.id], 0.9, 15, a.z);
    Sound.play('dash', this.pan(a.x));
  }
  // Exchange both positions in one tick. The sword special uses the same
  // visual endpoints but pays for all four passes when the cast starts.
  swapPlaces(a, b) {
    for (const from of [a, b]) {
      const to = from === a ? b : a;
      const fx = this.effect('swap', from.x, from.y + 125, from.face, colors[2], 1, 17, from.z);
      Object.assign(fx, {
        attackerId: a.id,
        attack: a.mode,
        slice: a.slice,
        toX: to.x,
        toY: to.y + 125,
        toZ: to.z,
      });
    }
    for (const axis of ['x', 'y', 'z']) [a[axis], b[axis]] = [b[axis], a[axis]];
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
  // Each pass in a barrage has its own contact window, recovery and damage.
  advanceAttack(a, b) {
    const m = a.mode,
      move = a.move,
      t = a.t;
    if (t < move[0]) a.vx = a.face * move[5];
    if (t === move[0] - 2)
      Sound.play(
        specials.includes(m) ? 'blast' : m === 'heavy' && !a.id ? 'kunai' : 'swing',
        this.pan(a.x),
      );
    if (ranged.includes(m) && t === move[0]) this.shoot(a, b, m);
    if (a.id === 2) {
      if (a.pursuit && t <= move[0]) {
        a.vx = (a.face * Math.max(0, separation(a, b) - 112)) / (move[0] - t + 1);
        a.vy = (b.y - a.y) / (move[0] - t + 1);
      } else if (a.pursuit && t === move[0] + 1) {
        a.vx = a.vy = 0;
      }
      if (m === 'amaterasu' && t === move[0]) {
        this.blackFire(a.focusPoint);
        Sound.play('blackfire', this.pan(a.focusPoint.x));
      }
      if (m === 'fireball' && t === 3) Sound.play('fireball', this.pan(a.x));
      if (m === 'cross' && t === 4) Sound.play('swordrush', this.pan(a.x));
      if (m === 'susanoo' && t === 31) {
        a.slice = 1;
        a.used = false;
        Sound.play('heavy', this.pan(a.x));
      }
      if (m === 'susanoo' && t >= 8 && t < 22) a.vx = a.face * clamp(separation(a, b) - 390, 0, 31);
      if (['brand', 'lift', 'arc', 'wheel', 'air', 'dive'].includes(m) && t <= move[0])
        a.vx = a.face * clamp(separation(a, b) - 127, 0, 35);
      if (['arc', 'wheel', 'air', 'dive'].includes(m) && t <= move[1] && b.mode === 'hit')
        a.vy = clamp((b.y - a.y + (m === 'dive' ? 64 : 12)) * 0.45, -19, 19);
    }
    if (m === 'super' && !a.id && t === 8 && a.tagged) this.beside(a, b, false, 161);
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
    if (!a.id && a.tagged && ['step', 'cross', 'finish'].includes(m) && t === 2) {
      // Reappear outside arm's reach and carry the exit velocity through
      // the swing. The basic route preserves the player's original axis.
      const elevation = m === 'finish' ? 76 : m === 'cross' ? 41 : 13;
      const gap = m === 'finish' ? 190 : m === 'cross' ? 164 : 176;
      this.beside(a, b, true, gap, b.y + elevation);
      a.approach = { speed: (gap - 116) / (a.contactTick - 1), hit: a.contactTick };
      a.vy = -elevation / (a.contactTick - 1) + 0.48 * (a.contactTick - 2);
    }
    if (m === 'barrage' && !a.id) {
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
      a.vx = t >= 5 && t <= 20 ? a.face * clamp(separation(a, b) - 108, 0, 49) : 0;
    }
    if (a.id === 2 && m === 'barrage') {
      const pass = flashPasses.findIndex((p) => p.blink === t);
      if (pass >= 0) {
        a.slice = pass;
        a.used = false;
        this.swapPlaces(a, b);
      }
      a.vx = t <= a.contactTick ? a.face * clamp(separation(a, b) - 128, 0, 110) : 0;
      if (t === a.contactTick - 2 && a.slice)
        Sound.play(a.slice === 3 ? 'blast' : 'swing', this.pan(a.x));
    }
    if (m === 'nova' && !a.id) {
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
  temporalDoOver(a, opponent) {
    const path = [rewindSample(opponent, this.axis), ...this.history.slice().reverse()];
    // Allocate screen time to distance as well as time. Instant kunai
    // transfers then travel visibly, while a stationary pose still reads.
    const timing = [0];
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1],
        p = path[i];
      timing.push(timing[i - 1] + 4 + Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z));
    }
    this.rewind = {
      path,
      timing,
      t: 0,
      duration: REWIND_DURATION,
      cursor: 0,
      lastCursor: 0,
      pose: Object.assign(new Actor(opponent.id, opponent.x, opponent.side), path[0]),
    };
    a.energy -= REWIND_COST;
    // Cancel both sides of the exchange, including follow-ups queued in
    // hit-stop. Replayed poses are visual only and cannot strike again.
    for (const f of this.p) {
      f.set(f === a ? 'nova' : f.airborne ? 'jump' : 'idle');
      f.illusion = 0;
      f.vx = f.vy = f.vz = 0;
      f.strideStep = f.stun = f.hidden = f.dodge = f.flash = f.inv = f.combo = f.link = f.ttl = 0;
      f.focusPoint = f.cancelDir = f.travelYaw = null;
      f.queue = '';
      f.followUps.length = f.trail.length = 0;
      f.noticeTime = 0;
    }
    this.beat = null;
    this.impact = this.impactSide = this.shake = 0;
    this.action = a;
    this.cut = 38;
    Sound.play('charge');
    const sealed = a.mark;
    // Erase the current threats at cast time. Returned bolts already belong
    // to Whis. New kunai thrown after the rewind behave normally.
    const erased = [
      ...this.anchors,
      ...this.shots.filter((s) => s.owner === opponent),
      ...this.zones,
    ];
    opponent.storm = 0;
    this.zones.length = 0;
    this.anchors.length = 0;
    this.shots = this.shots.filter((s) => s.owner !== opponent);
    this.fx = this.fx.filter(
      (e) =>
        !['seal', 'blink', 'flashDash', 'beam', 'illusion', 'swap', 'lightning'].includes(e.type) &&
        !(e.type === 'echo' && e.id === opponent.id),
    );
    for (const p of erased)
      this.effect('unseal', p.x, p.y ?? 12, a.face, colors[1], p.y == null ? 1 : 0.8, 24, p.z);
    if (sealed) this.effect('unseal', a.x, a.y + 165, a.face, colors[1], 1.35, 24, a.z);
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
    a.notice = cleared || 'TIME REWOUND';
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
    Object.assign(r.pose, r.path[Math.round(r.cursor)]);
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
  }
  raiseBarrier(a) {
    a.barrier = 120;
    a.barrierCD = 360;
    a.noticeTime = 0;
    Sound.play('charge', this.pan(a.x));
  }
  // Fixed targets stay in world space when combatants exchange positions.
  // Recasting Amaterasu replaces the earlier fire, limiting area denial.
  blackFire(point) {
    this.zones = this.zones.filter((z) => z.type !== 'fire');
    this.zones.push({ type: 'fire', x: point.x, z: point.z, y: 0, age: 0, life: 300, wait: 0 });
  }
  hazards() {
    if (!this.zones.length) return;
    const a = this.p.find((f) => f.id === 2),
      b = this.p.find((f) => f !== a);
    this.zones = this.zones.filter((zone) => {
      const rift = zone.type === 'rift';
      if (++zone.age > zone.life) return false;
      if (zone.wait > 0) zone.wait--;
      if (zone.wait || (rift && zone.age < 11) || b.inv || b.mode === 'down' || !b.hp || !a.hp)
        return true;
      if (
        separation(zone, b) > (rift ? 92 : fieldRadius) ||
        Math.abs(zone.y - b.y) > (rift ? 163 : 94)
      )
        return true;
      zone.wait = rift ? zone.life : 48;
      // An area attack can be dodged or absorbed. It has no projectile
      // velocity to reverse, and cannot mark an unrelated melee move used.
      this.strike(a, b, [0, 0, 0, 0, rift ? 7 : zone.age < 5 ? 10 : 5], rift ? 'rift' : 'blaze');
      return true;
    });
  }
  comboCancel(a, b) {
    const direction = a.cancelDir;
    a.cancelDir = null;
    if (a.mode === 'down' || !a.hp) return false;
    const hit = a.mode === 'hit';
    if (a.id === 2) {
      if (a.swapCD || a.energy < SWAP_COST) {
        a.notice = a.swapCD ? 'SWAP RECHARGING' : 'NEED 20 KI';
        a.noticeTime = 50;
        return false;
      }
      a.energy -= SWAP_COST;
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
      b.combo = b.link = 0;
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
  control(a, b, input, combo) {
    const m = a.mode,
      move = a.move;
    for (const k of [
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
    if (!a.lastHit) a.red = lerp(a.red, a.hp, 0.08);
    if (!a.link) a.combo = 0;
    this.buffer(a, input, combo);
    a.t++;
    // Recheck commands buffered before contact, too. No failed ground
    // warp can turn into a marked chase on the first frame out of stun.
    if (combo && a.ttl && (a.queue === 'step' || (!a.id && a.queue === 'chase'))) {
      a.cancelDir ??= a.queuedDir;
      a.ttl = 0;
    }
    if (combo && a.ttl && a.queue === 'shot' && b.mark && canTag(a, b)) {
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
        a.set(a.airborne ? 'jump' : 'idle');
      }
      return;
    }
    let key = a.ttl ? a.queue : '';
    if (a.id === 2 && a.storm && key === 'fan') key = 'kirin';
    const quickSlash = key === 'shot' && b.mark && canTag(a, b);
    if (quickSlash) key = 'step';
    if (a.id && key === 'chase') key = 'dash';
    const dashCooling = key !== 'chase' && a.cd > 0;
    if (KI_COST[key] && a.energy < KI_COST[key]) {
      if (a.id === 2) this.refuse(a, 'NEED ' + KI_COST[key] + ' KI');
      key = '';
    }
    if (m === 'dash') {
      // Buffer the next warp even mid-flash, then execute it on arrival.
      const nextWarp = key === 'chase' || key === 'step';
      const duration = a.tagged ? (nextWarp ? BLINK_TICKS : key ? 5 : 7) : 11;
      if (a.t < duration) return;
      a.vx = 0;
      a.set(a.airborne ? 'jump' : 'idle');
    }
    let follow = key;
    let comboWarp = false;
    if (move && a.t < move[2]) {
      this.advanceAttack(a, b);
      const linked = a.connected && a.t > move[1];
      const basic = ['jab', 'kick', 'cross'].includes(m);
      const pursuit = a.id === 2 && m === 'step' && a.t >= 7 && (key === 'jab' || key === 'heavy');
      const route =
        a.id === 2 &&
        linked &&
        (m === 'finish'
          ? { jab: 'brand', rise: 'lift', heavy: 'snare' }[key]
          : ['jab', 'heavy', 'rise'].includes(key)
            ? enders[m] || airRoute[m] || (m === 'rise' ? 'air' : null)
            : null);
      const cancel =
        pursuit ||
        route ||
        (a.id === 2 && linked && basic && key === 'amaterasu') ||
        (basic &&
          linked &&
          (key === 'jab' ||
            ['heavy', 'rise', 'shot', 'fan', 'step'].includes(key) ||
            specials.includes(key))) ||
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
        follow = { jab: 'kick', kick: 'cross', cross: 'finish' }[m];
        comboWarp = !a.id && (follow === 'cross' || follow === 'finish');
      }
    }
    if (move) a.set(a.airborne ? 'jump' : 'idle');
    a.face = this.direction(a, b);
    // Resolve destinations here, after startup and buffered confirms.
    // Failed inputs never debit meter, erase an existing mark, or auto-fire.
    // U picks its move at startup. A missed palm never turns into a projectile.
    if (follow === 'shot' && canTag(a, b)) follow = 'tag';
    if (!a.id && follow === 'step') {
      const blade = quickSlash ? null : this.bladeTarget(a);
      if (blade) return this.flyToBlade(a, b, blade);
      if (!b.mark) {
        this.refuse(a, 'NO KUNAI OR MARK');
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
      (a.id === 1 || !a.airborne) &&
      (!key || (dashCommands.includes(key) && dashCooling) || key === 'assist')
    ) {
      if (a.mode !== 'guard') a.set('guard');
      a.vx *= 0.4;
      if (a.id === 1) {
        a.guard = 0;
        a.vz = a.dodge >= 8 ? a.dodgeSide * 10 : 0;
      } else a.guard = Math.min(60, a.guard + 0.19);
      return;
    }
    a.guard = Math.max(0, a.guard - 0.6);
    if (dashCommands.includes(key) && !dashCooling) {
      this.dash(a, b, key, a.queuedDir || input.dir);
      return;
    }
    if (key === 'jump' && (!a.airborne || a.jumps < 2)) {
      a.jumps = a.airborne ? 2 : 1;
      a.vy = a.airborne ? Math.min(14, Math.sqrt(Math.max(0, 1.86 * (195 - a.y)))) : 15.5;
      a.y = Math.max(1, a.y);
      a.ttl = 0;
      a.set('jump');
      this.effect('dust', a.x, a.y, a.face, '#a2c9ed', 1, 24, a.z);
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
      a.pursuit = a.id === 2 && m === 'step' && key === 'jab';
      a.aim = this.axis;
      a.noticeTime = 0;
      if (!a.id) {
        // A confirmed melee cross-up is local to its animation. A palm
        // seal grants targeted warps until a rewind or round reset.
        a.tagged = comboWarp || (b.mark && ['step', 'super', 'barrage', 'nova'].includes(follow));
        if (follow === 'step') a.inv = 9;
      } else if (a.id === 1 && follow === 'step') {
        this.raiseBarrier(a);
      } else if (a.id === 1 && follow === 'barrage') {
        a.focusPoint = { x: b.x, z: b.z };
      }
      if (follow === 'kirin') {
        a.storm = 0;
        a.focusPoint = { x: b.x, y: b.y, z: b.z };
      }
      if (a.id === 2 && ['amaterasu', 'planet', 'fireball', 'burial'].includes(follow)) {
        const span = separation(a, b);
        const reach = follow === 'amaterasu' ? 980 : a.move[3];
        const u = Math.min(1, reach / Math.max(span, 1));
        a.focusPoint = { x: lerp(a.x, b.x, u), z: lerp(a.z, b.z, u), y: b.y };
        if (follow === 'amaterasu') {
          a.energy -= KI_COST[follow];
          Sound.play('charge', this.pan(b.x));
        }
      }
      if (specials.includes(follow)) {
        a.energy -= KI_COST[follow];
        a.inv = 14;
        // A confirmed cancel keeps both combatants in view. The standalone
        // version retains the full charge close-up.
        this.cut = !a.id && follow === 'barrage' && a.link && a.combo ? 0 : 38;
        this.action = a;
        Sound.play('charge');
      }
      a.vx = a.move[5] * a.face;
      return;
    }
    const lateral = input.depth || 0;
    const speed = movement[a.id].run / (input.dir && lateral ? Math.SQRT2 : 1);
    a.vx = lerp(a.vx, input.dir * speed, a.airborne ? 0.14 : 0.41);
    a.vz = lerp(a.vz, lateral * speed, a.airborne ? 0.14 : 0.41);
    const state = a.airborne ? 'jump' : input.dir || lateral ? 'run' : 'idle';
    if (a.mode !== state) a.set(state);
  }
  trackTravel(f) {
    const running = f.mode === 'run';
    if (!running && (f.mode !== 'dash' || f.tagged)) {
      f.travelYaw = null;
      return;
    }
    // Use displacement after wall and fighter collision, including rotation
    // around the opponent. A blocked runner shouldn't pedal in place.
    const dx = f.x - f.lastX,
      dz = f.z - f.lastZ;
    const distance = Math.hypot(dx, dz);
    if (distance > 0.2) f.travelYaw = Math.atan2(dx, dz);
    if (!running) return;
    const step = distance / (f.id === 1 ? 210 : 184);
    f.strideStep = step;
    const landing = Math.floor((f.stride + step) * 2) !== Math.floor(f.stride * 2);
    f.stride = (f.stride + step) % 1;
    if (landing && distance > 3) this.effect('dust', f.x, 0, sign(f.vx), '#98b8da', 0.45, 14, f.z);
  }
  physics(a) {
    const { x, z } = this.axis;
    a.x = onStage(a.x + x * a.vx - z * a.vz);
    a.z = depthLimit(a.z + z * a.vx + x * a.vz);
    a.vz *= 0.81;
    if (a.airborne || a.vy) {
      a.y += a.vy;
      if (a.y > 201) {
        a.y = 201;
        a.vy = Math.min(a.vy, 0);
      }
      a.vy -= 0.96;
      if (a.y <= 0) {
        a.y = a.vy = a.jumps = 0;
        Sound.play('land', this.pan(a.x));
        this.effect('dust', a.x, 0, a.face, '#c7d8fb', 1.3, 24, a.z);
        // A confirmed aerial cut retains its follow-up window on landing.
        if (a.mode === 'jump' || (a.mode === 'air' && !(a.id === 2 && a.connected))) a.set('idle');
      }
    }
    if (a.mode !== 'dash') a.vx *= a.mode === 'down' ? 0.939 : 0.81;
    if (a.mode === 'dash' || (a.mode === 'super' && a.t < 15) || Math.abs(a.vx) > 9) {
      a.trail.unshift({ pose: a.pose, x: a.x, y: a.y, dir: a.dir, age: 0 });
    }
    a.trail = a.trail.filter((g) => ++g.age < 7);
  }
  contact(a, b) {
    const m = a.move;
    if (!m || a.used || a.t < m[0] || a.t > m[1] || b.inv || b.mode === 'down') return false;
    if (
      ranged.includes(a.mode) ||
      a.mode === 'amaterasu' ||
      a.hidden ||
      (a.id && a.mode === 'step') ||
      (a.id === 1 && a.mode === 'nova')
    )
      return false;
    if (a.mode === 'barrage' && (a.t < a.contactTick || a.t > a.contactTick + 2)) return false;
    if (a.mode === 'susanoo' && a.t > 24 && a.t < 31) return false;
    if (a.mode === 'kirin') return separation(a.focusPoint, b) <= KIRIN_RADIUS;
    if (a.mode === 'planet' || a.mode === 'burial') return separation(a.focusPoint, b) < 161;
    if (a.id === 1 && a.mode === 'barrage') return separation(a.focusPoint, b) <= PILLAR_RADIUS;
    const distance = separation(a, b);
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
      (distance <= 36 || this.direction(a, b) === a.face) &&
      distance <= m[3] &&
      Math.abs(a.y - b.y) <
        (['air', 'arc', 'wheel', 'dive', 'fireball', 'susanoo', 'rise', 'nova'].includes(a.mode)
          ? 220
          : 114)
    );
  }
  defendWhis(a, b, shot, dir) {
    if (b.mode === 'guard') {
      // Slip across the incoming line with continuous lateral movement.
      // No chip, guard damage, tag, combo credit, or shared warp animation.
      if (b.dodge < 9) {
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
      return 'dodge';
    }
    if (!b.barrier) return null;
    b.barrier = 0;
    this.effect('shield', b.x, b.y + 125, dir, colors[1], 1.2, 22, b.z);
    Sound.play('block', this.pan(b.x));
    if (!shot) {
      a.vx = -dir * 13;
      return 'blocked';
    }
    // A returned blade is now Whis's energy bolt. It can be sidestepped
    // and cannot be used as a destination or mark its original owner.
    const range = Math.max(1, separation(a, shot));
    const speed = Math.hypot(shot.vx, shot.vz);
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
  strike(a, b, move, mode, shot = null) {
    const illusion = a.id === 2 && mode === 'nova',
      zone = mode === 'rift' || mode === 'blaze',
      smash =
        (mode === 'finish' && a.id !== 2) ||
        ['heavy', 'dive', 'fireball', 'planet', 'burial'].includes(mode),
      flurry = (mode === 'barrage' && a.slice !== 3) || (mode === 'susanoo' && !a.slice),
      superHit = specials.includes(mode) && !flurry,
      dir = shot ? sign(shot.vx * this.axis.x + shot.vz * this.axis.z) : this.direction(a, b);
    if (!shot && !zone) a.used = true;
    if (b.id === 1) {
      const velocity = a.vx;
      const outcome = this.defendWhis(a, b, shot, dir);
      if (zone) a.vx = velocity;
      if (outcome) return outcome;
    }
    let guard = b.mode === 'guard' && b.face === -dir;
    if (guard) {
      b.guard += illusion ? 12 : superHit ? 45 : mode === 'heavy' ? 60 : smash ? 36 : shot ? 8 : 14;
      if (b.guard >= 60) {
        b.guard = 0;
        guard = false;
        this.effect('break', b.x, 275, dir, '#ffe364', 1, 44, b.z);
      }
    }
    if (!shot && !guard && !zone) a.connected = true;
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
    if (illusion && !guard) {
      b.illusion = ILLUSION_TICKS;
      const trap = this.effect('illusion', b.x, b.y + 167, dir, colors[2], 1, 32, b.z);
      trap.attackerId = a.id;
      trap.targetId = b.id;
    }
    const damage = guard
      ? illusion
        ? 0
        : superHit
          ? 5
          : smash
            ? 2
            : 0
      : mode === 'susanoo'
        ? flurry
          ? 11
          : 23
        : mode === 'barrage' && superHit
          ? 13
          : mode === 'step' && a.tagged
            ? 14
            : move[4];
    if (this.kind === 2 && b === this.p[0] && damage) b.trainingRecovery = 180;
    b.hp = Math.max(0, b.hp - damage);
    b.lastHit = 24;
    a.energy = Math.min(
      100,
      a.energy +
        (zone || superHit || flurry ? 0 : guard || shot ? 4 : a.id === 2 && a.combo >= 3 ? 5 : 11),
    );
    b.energy = Math.min(100, b.energy + damage * 0.79);
    if (!guard) {
      a.combo++;
      a.link = 41;
      b.combo = b.link = 0;
    }
    const launch = (!guard && (smash || (superHit && !illusion))) || b.hp <= 0;
    b.followUps.length = 0;
    b.set(launch ? 'down' : guard ? 'guard' : 'hit');
    b.stun = launch ? 42 : guard ? 9 : mode === 'kick' ? 21 : 16;
    b.vz = 0;
    b.vx = dir * (launch ? (superHit ? 26 : 17) : illusion ? 0 : guard ? 8 : 6);
    b.vy = launch ? 9 : 0;
    if (!launch && !guard) {
      if (mode === 'rise') {
        b.vy = 15;
        b.vx = dir * 3;
        b.stun = 30;
      }
      if (mode === 'step' || mode === 'cross' || flurry) {
        b.stun = 19;
        b.vx = flurry && a.id ? 0 : dir * 4;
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
    if (!guard && (mode === 'dive' || mode === 'planet')) {
      b.vy = -26;
      b.vx = dir * 10;
    }
    if (!guard && mode === 'burial') {
      this.blackFire(b);
      Sound.play('blackfire', this.pan(b.x));
    }
    if (!guard && mode === 'fireball') a.storm = KIRIN_TICKS;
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
      if (mode === 'finish') b.vy = 11.7;
    }
    b.flash = guard ? 2 : 5;
    this.stop = shot ? 2 : guard ? 3 : superHit ? 11 : smash ? 8 : flurry ? 3 : 5;
    if (!a.id && !guard && !shot && !superHit && !smash) this.stop = flurry ? 2 : 3;
    this.shake = guard ? 3 : launch ? 12 : flurry ? 4 : 5;
    if (launch) this.impact = 23;
    if (superHit && !guard && !illusion) {
      if (!a.id && mode === 'super') {
        this.impactSide = dir;
        this.stop = 26;
      }
      this.effect('shockwave', b.x, 0, dir, '#6ceaff', mode === 'nova' ? 1.17 : 1, 36, b.z);
    }
    // Keep the incoming direction independent of the moving fight axis.
    // This also lets the camera and the defender play through hit-stop.
    this.beat = {
      attacker: a.id,
      attack: mode,
      at: this.time,
      slice: a.slice,
      dir,
      x: this.axis.x * dir,
      z: this.axis.z * dir,
      stop: this.stop,
      guard,
      launch,
    };
    b.reaction = this.beat;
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
      b.x - this.axis.x * dir * (superHit ? 19 : 36),
      shot ? shot.y : b.y + (superHit ? 199 : smash ? 96 : 158),
      dir,
      hue,
      launch ? 1.65 : guard ? 0.65 : 1,
      launch ? 26 : 16,
      b.z - this.axis.z * dir * (superHit ? 19 : 36),
    );
    impact.attackerId = a.id;
    impact.attack = mode;
    impact.slice = a.slice;
    Sound.play(guard ? 'block' : launch ? 'heavy' : 'hit', this.pan(b.x));
  }
  requestShot() {
    if (this.kind === 2) this.dummyShot = true;
  }
  tick(inputs) {
    if (this.done) return;
    this.time++;
    for (const f of this.p) {
      f.lastX = f.x;
      f.lastY = f.y;
      f.lastZ = f.z;
    }
    this.shake *= 0.84;
    this.flash *= 0.76;
    if (this.rewind) {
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
        this.buffer(this.p[i], input, combo);
      });
      this.frameFighters();
      return;
    }
    this.fx = this.fx.filter((e) => ++e.t < e.life);
    if (this.anchors.length) this.anchors = this.anchors.filter((p) => --p.life > 0);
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
    if (this.kind === 0) inputs[1] = this.ai(b, a);
    if (this.kind === 2) {
      inputs[1] = { dir: 0, press: this.dummyShot ? 'shot' : '' };
      this.dummyShot = false;
      a.energy = 100;
      if ((a.trainingRecovery && --a.trainingRecovery === 0) || (!a.hp && !a.stun)) {
        a.hp = a.red = 100;
        a.trainingRecovery = 0;
      }
      if ((b.hp <= 0 && !b.stun) || (!b.lastHit && !b.stun && a.link === 0)) {
        b.hp = b.red = 100;
      }
    }
    // Rewind has priority in either seat, including during knockdown.
    // The ordinary barrier and kunai cancels retain their down-state rules.
    const whisIndex = this.p.findIndex((f) => f.id === 1);
    const whis = this.p[whisIndex],
      opponent = this.p[1 - whisIndex];
    if (whis && (whis.rewindRequest || inputs[whisIndex].press === 'nova')) {
      whis.rewindRequest = false;
      inputs[whisIndex] = { ...inputs[whisIndex], press: '' };
      if (whis.hp > 0 && opponent.hp > 0) {
        if (whis.energy >= REWIND_COST) {
          this.temporalDoOver(whis, opponent);
          this.frameFighters();
          return;
        }
        whis.notice = 'NEED ' + REWIND_COST + ' KI';
        whis.noticeTime = 58;
      }
    }
    const before = whis ? rewindSample(opponent, this.axis) : null;
    a.strideStep = b.strideStep = 0;
    // Decide once before either fighter can recover or cancel this tick.
    const combo = inCombo(a, b);
    this.control(a, b, inputs[0], combo);
    if (!this.cut) this.control(b, a, inputs[1], combo);
    else if (inputs[1].press) {
      this.buffer(b, inputs[1], combo);
    }
    if (this.cut) {
      this.frameFighters();
      return;
    }
    // Commit only ticks that advance combat. Capture before movement so
    // the first sample is exactly 180 ticks behind the next cast.
    if (before) this.history.push(before);
    for (const f of this.p) if (f.illusion) f.illusion--;
    if (this.history.length > REWIND_TICKS) this.history.shift();
    if (this.kind !== 2) this.clock--;
    // Compensate for the radial drift of discrete tangential steps.
    const radial = separation(a, b),
      tangent = a.vz - b.vz;
    if (radial > 48 && tangent) {
      const pull = this.direction(a, b) * (radial - Math.sqrt(radial * radial - tangent * tangent));
      const share = Math.abs(a.vz) / (Math.abs(a.vz) + Math.abs(b.vz));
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
    this.orient();
    const d = separation(a, b);
    if (d < 85 && Math.abs(a.y - b.y) < 86) {
      const side = this.direction(a, b);
      const push = ((headOn ? entrySide : side) * 85 - side * d) * 0.5;
      a.x = onStage(a.x - this.axis.x * push);
      b.x = onStage(b.x + this.axis.x * push);
      a.z = depthLimit(a.z - this.axis.z * push);
      b.z = depthLimit(b.z + this.axis.z * push);
    }
    this.trackTravel(a);
    this.trackTravel(b);
    // Resolve simultaneous contacts from one snapshot. Heavy trades keep their knockback.
    const hits = this.p.map((f, i) =>
      this.contact(f, this.p[1 - i]) ? [f, this.p[1 - i], f.move, f.mode] : null,
    );
    for (const pair of hits) if (pair) this.strike(...pair);
    this.projectiles();
    this.hazards();
    if (this.kind !== 2 && (!this.clock || !a.hp || !b.hp)) {
      this.win = a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1;
      if (this.win !== -1) this.score[this.win]++;
      this.ending = 1;
      this.shots = [];
      this.anchors = [];
      this.zones = [];
      Sound.play('finish');
    }
    this.frameFighters();
  }
}
