'use strict';

// The room supplies a reliable, ordered channel. Peers exchange controller
// samples only. All positions, damage, cooldowns and scores are simulated here.
class NetMatch {
  static delay = ONLINE_INPUT_DELAY;
  static prediction = 10;
  static interval = 60;
  static buttons = [
    '',
    'jab',
    'jump',
    'dash',
    'shot',
    'super',
    'assist',
    'rise',
    'chase',
    'fan',
    'barrage',
    'heavy',
    'evade',
    'step',
    'nova',
    'susanoo',
    'amaterasu',
    'groundWarp',
    'eyeCounter',
  ];

  // Keep the protocol 8 radix and first invalid code unchanged. Negotiated
  // Sasuke commands occupy their own range of 72 held states per button.
  static gravityButtons = ['selfSwap', 'rivalSwap', 'kirin'];
  static gravityStart = 72 * NetMatch.buttons.length + 1;
  // Appending to gravityButtons would renumber every existing swap packet.
  static breakStart = NetMatch.gravityStart + 72 * NetMatch.gravityButtons.length;
  // Holding W+I can overlap a fresh branch button. Give Minato a parallel
  // range of ordinary packets, without renumbering anything in older rooms.
  static danceStart = NetMatch.breakStart + 72;

  // Reserve two additional one-shot inputs after the entire 3.13 range.
  static guardStart = NetMatch.danceStart + 72 * NetMatch.buttons.length;
  static guardButtons = ['grab', 'guardDash'];

  // Leave 3.25's first invalid value unused. Preserve the W+I hold even
  // when Minato taps a dash while charging or maintaining Flash Dance.
  static chakraButtons = ['chakraDash', 'chakraRetreat'];
  static chakraStart = NetMatch.guardStart + 72 * NetMatch.guardButtons.length + 1;
  static chakraDanceStart = NetMatch.chakraStart + 72 * NetMatch.chakraButtons.length;

  // Reserve one high bit above all 3.26 inputs (0..3457). The aura can
  // outlast M itself and overlap a buffered button or held Flash Dance.
  static readyOffset = 4096;
  static pack(input) {
    const code = NetMatch.packCommand(input);
    return input.chargeReady && code >= 0 ? code + NetMatch.readyOffset : code;
  }

  // The low digit is a one-shot command. Predict only the held directions
  // and stances, never another press or an arbitrary move name from a peer.
  static packCommand({
    dir = 0,
    depth = 0,
    guard = false,
    walk = false,
    charge = false,
    dance = false,
    press = '',
  }) {
    if (![-1, 0, 1].includes(dir) || ![-1, 0, 1].includes(depth)) return -1;
    const held = dir + 1 + 3 * (depth + 1) + (guard ? 9 : 0) + (walk ? 18 : 0) + (charge ? 36 : 0);
    const button = NetMatch.buttons.indexOf(press);
    if (button >= 0)
      return (dance ? NetMatch.danceStart : 0) + held * NetMatch.buttons.length + button;
    const defense = NetMatch.guardButtons.indexOf(press);
    if (defense >= 0) return NetMatch.guardStart + held * 2 + defense;
    const dash = NetMatch.chakraButtons.indexOf(press);
    if (dash >= 0) {
      const start = dance ? NetMatch.chakraDanceStart : NetMatch.chakraStart;
      return start + held * NetMatch.chakraButtons.length + dash;
    }
    if (dance) return -1;
    if (press === 'breakTsuku') return NetMatch.breakStart + held;
    const extra = NetMatch.gravityButtons.indexOf(press);
    return extra < 0 ? -1 : NetMatch.gravityStart + held * NetMatch.gravityButtons.length + extra;
  }
  static unpack(value) {
    const chargeReady = value >= NetMatch.readyOffset;
    if (chargeReady) value -= NetMatch.readyOffset;
    const defense = value >= NetMatch.guardStart;
    let dance = !defense && value >= NetMatch.danceStart;
    if (dance) value -= NetMatch.danceStart;
    let held, press;
    if (value >= NetMatch.chakraStart) {
      dance = value >= NetMatch.chakraDanceStart;
      value -= dance ? NetMatch.chakraDanceStart : NetMatch.chakraStart;
      held = Math.floor(value / NetMatch.chakraButtons.length);
      press = NetMatch.chakraButtons[value % NetMatch.chakraButtons.length];
    } else if (defense) {
      held = Math.floor((value - NetMatch.guardStart) / 2);
      press = NetMatch.guardButtons[(value - NetMatch.guardStart) % 2];
    } else if (value >= NetMatch.breakStart) {
      held = value - NetMatch.breakStart;
      press = 'breakTsuku';
    } else {
      const extended = value >= NetMatch.gravityStart;
      const keys = extended ? NetMatch.gravityButtons : NetMatch.buttons;
      if (extended) value -= NetMatch.gravityStart;
      held = Math.floor(value / keys.length);
      press = keys[value % keys.length];
    }
    return {
      dir: (held % 3) - 1,
      depth: (Math.floor(held / 3) % 3) - 1,
      guard: !!(Math.floor(held / 9) & 1),
      walk: !!(Math.floor(held / 18) & 1),
      charge: held >= 36,
      ...(chargeReady && { chargeReady: true }),
      ...(dance && { dance: true }),
      press,
    };
  }

  // Arrival order can differ from combat order. Validate the matchup
  // here and let the simulation check captivity on the command's frame.
  supportsBreak(seat) {
    return (
      this.battle.rinneganBreak && this.battle.p[seat].id === 2 && this.battle.p[1 - seat].id === 3
    );
  }

  validInput(v, seat) {
    if (!Number.isInteger(v) || v < 0) return false;
    if (v >= NetMatch.readyOffset) {
      if (!this.battle.zigzagRetreat) return false;
      v -= NetMatch.readyOffset;
    }
    if (v < NetMatch.buttons.length * 72) return true;
    if (v >= NetMatch.chakraStart)
      return (
        this.battle.chakraDash === true &&
        v < NetMatch.chakraDanceStart + 72 * NetMatch.chakraButtons.length &&
        (v < NetMatch.chakraDanceStart ||
          (this.battle.flashDance === true && this.battle.p[seat].id === 0))
      );
    if (v >= NetMatch.guardStart)
      return (
        this.battle.guardKit === true &&
        v < NetMatch.guardStart + 144 &&
        ((v - NetMatch.guardStart) % 2 === 0 ||
          guardDashFighter(this.battle.p[seat].id, this.battle.timeKit))
      );
    if (v >= NetMatch.danceStart)
      return (
        this.battle.flashDance === true &&
        this.battle.p[seat].id === 0 &&
        v < NetMatch.danceStart + NetMatch.buttons.length * 72
      );
    if (v >= NetMatch.breakStart) return v < NetMatch.breakStart + 72 && this.supportsBreak(seat);
    return this.battle.gravityKit && this.battle.p[seat].id === 2 && v >= NetMatch.gravityStart;
  }

  constructor({ battle, seat, seed, send, fail }) {
    if (battle.kind !== 3 || (seat !== 0 && seat !== 1) || seed !== seed >>> 0)
      throw new Error('Invalid private match settings');
    this.battle = battle;
    battle.netSeed = seed;
    this.seat = seat;
    this.send = send;
    this.fail = fail;
    this.frame = this.confirmed = this.rollbacks = 0;
    this.stalled = this.failed = this.done = false;
    this.dirty = Infinity;
    this.local = new Map();
    this.remote = new Map();
    this.frames = new Map();
    this.ours = new Map();
    this.theirs = new Map();
    this.lastCheck = 0;
    this.nextRemote = NetMatch.delay;
    this.held = NetMatch.pack({});
    for (let i = 0; i < NetMatch.delay; i++) {
      this.local.set(i, this.held);
      this.remote.set(i, this.held);
    }
  }

  // Copy the mutable parts of Battle. Snapshots can share immutable history,
  // aim axes, rewind paths and the current frame of a finisher.
  snapshot() {
    const b = this.battle;
    const copy = (item) => ({ ...item });
    // Limbo bodies are simulated locally on both peers. Give every predicted
    // frame its own positions and attack timers without adding legacy keys.
    const shadows = (f) => f.limbo && { limbo: f.limbo.map(copy) };
    const copyActor = (f) =>
      Object.assign(Object.create(Object.getPrototypeOf(f)), f, {
        ...shadows(f),
        followUps: f.followUps.slice(),
        trail: f.trail.map(copy),
      });
    const actors = b.p.map((f) => ({
      ...f,
      ...shadows(f),
      // A blade in flight during Flash Dance has left b.anchors. A late
      // dodge can put it back, so preserve its retry state independently.
      ...(f.dance?.anchor && { dance: { ...f.dance, anchor: copy(f.dance.anchor) } }),
      veil: f.veil && copyActor(f.veil),
      followUps: f.followUps.slice(),
      trail: f.trail.map(copy),
    }));
    const state = {
      ...b,
      score: b.score.slice(),
      history: b.history.slice(),
      anchors: b.anchors.map(copy),
      zones: b.zones.map(copy),
      shots: b.shots.map(copy),
      fx: b.fx.map(copy),
    };
    // Caster and target reference the permanent roster. The temporary body
    // and its remaining lifetime belong to this predicted frame alone.
    if (b.mirror) state.mirror = { ...b.mirror, copy: copyActor(b.mirror.copy) };
    if (b.rewind) {
      const pose = b.rewind.pose;
      state.rewind = {
        ...b.rewind,
        pose: Object.assign(Object.create(Object.getPrototypeOf(pose)), pose),
      };
    }
    return { actors, state };
  }
  restore({ state, actors }) {
    // Keep the renderer attached to the same roster. Shot owners and the
    // current cut-in actor also point to those exact two Actor instances.
    Object.assign(this.battle, state);
    state.p.forEach((f, i) => {
      // JSON checkpoints also depend on insertion order. A predicted
      // Kamui return deletes riftAxis and riftOrigin, so simply assigning
      // the old values would move them behind later combat properties.
      const keys = Object.keys(f);
      const saved = Object.keys(actors[i]);
      let j = 0;
      while (j < keys.length && keys[j] === saved[j]) j++;
      for (; j < keys.length; j++) delete f[keys[j]];
      Object.assign(f, actors[i]);
    });
  }

  // A periodic comparison catches disagreement about combat or the final
  // result. Ignore sub-millimetre differences in browser trigonometry.
  checksum() {
    const b = this.battle;
    const state = [
      b.netSeed,
      b.round,
      b.moveAxis,
      b.settle,
      b.score,
      b.clock,
      b.time,
      b.stop,
      b.cut,
      b.ending,
      b.win,
      b.done,
      b.p,
      b.shots,
      b.anchors,
      b.zones,
      b.rewind?.t,
      b.history[0],
    ];
    // Keep earlier four-fighter rooms byte-compatible. The suspended
    // field is immutable during the visit and shared by rollback states.
    if (b.p.some((f) => f.id === 4)) state.push(b.realm, b.outside);
    if (b.planetAge != null) state.push(b.planetAge);
    if (b.finale) state.push(b.finale);
    if (b.staffRecall) state.push(b.staffRecall);
    if (b.timeKit && b.p.some((f) => f.id === 1)) state.push(b.sinceRewind, b.prism);
    if (b.mirror) {
      const { caster, target, ...mirror } = b.mirror;
      state.push(caster.id, target.id, mirror);
    }
    const text = JSON.stringify(state, (key, value) => {
      if (key === 'owner') return value.id;
      return typeof value === 'number' ? Math.round(value * 1000) : value;
    });
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return hash >>> 0;
  }

  stop(message) {
    if (this.failed) return;
    this.failed = true;
    this.stalled = false;
    this.fail(message);
  }
  compare(n) {
    const a = this.ours.get(n),
      b = this.theirs.get(n);
    if (!a || !b) return;
    this.ours.delete(n);
    this.theirs.delete(n);
    if (a.hash !== b.hash || a.end !== b.end) {
      this.stop('The two games fell out of sync. Start a new match.');
    } else if (a.end) {
      this.done = true;
      this.stalled = false;
    }
  }
  receive(packet) {
    if (this.done || this.failed) return;
    const invalid = () => this.stop('The other player sent invalid match data.');
    if (!packet || packet.t !== 'input' || this.peerEnded) return invalid();
    if (packet.check !== undefined) {
      const { check, hash, end } = packet;
      const next = this.lastCheck + NetMatch.interval;
      if (
        !Number.isSafeInteger(check) ||
        check <= this.lastCheck ||
        check > this.nextRemote - NetMatch.delay ||
        check > next ||
        typeof end !== 'boolean' ||
        (!end && check !== next) ||
        !Number.isInteger(hash) ||
        hash < 0 ||
        hash > 0xffffffff
      )
        return invalid();
      if (
        end &&
        (check !== this.nextRemote - NetMatch.delay ||
          check < this.confirmed ||
          (check === this.confirmed && !this.battle.done))
      )
        return invalid();
      this.peerEnded = end;
      this.lastCheck = check;
      this.theirs.set(check, { hash, end });
      this.compare(check);
      return;
    }
    const { n, v } = packet;
    // Even a fast peer must stall within one prediction window of the last
    // input we sent. Bound both the lead and unacknowledged checkpoints.
    const lead = NetMatch.prediction + 2 * NetMatch.delay;
    if (
      !Number.isSafeInteger(n) ||
      n !== this.nextRemote ||
      n > this.frame + lead ||
      n > this.lastCheck + NetMatch.interval + lead ||
      !this.validInput(v, 1 - this.seat)
    )
      return invalid();
    this.remote.set(n, v);
    this.nextRemote++;
    this.held =
      v >= NetMatch.gravityStart
        ? NetMatch.pack({ ...NetMatch.unpack(v), press: '' })
        : v - (v % NetMatch.buttons.length);
    const predicted = this.frames.get(n);
    if (predicted?.before && predicted.used !== v) this.dirty = Math.min(this.dirty, n);
  }

  simulate() {
    const n = this.frame;
    const known = this.remote.get(n);
    const used = known ?? this.held;
    const local = NetMatch.unpack(this.local.get(n));
    const remote = NetMatch.unpack(used);
    // Round-end animation ignores both controllers. Replaying it would
    // re-create the next roster and reset the camera during the intro.
    const ignoresInput = this.battle.ending && !this.battle.stop;
    const before = known === undefined && !ignoresInput ? this.snapshot() : null;
    // Battle ticks synchronously. Release the sounds only when the corresponding
    // inputs are final, so a replay never doubles a strike or announces a false KO.
    const sounds = [];
    const play = Sound.play;
    Sound.play = (...args) => sounds.push(args);
    try {
      this.battle.tick(this.seat ? [remote, local] : [local, remote]);
    } finally {
      Sound.play = play;
    }
    this.frame++;
    const end = this.battle.done;
    const hash = end || this.frame % NetMatch.interval === 0 ? this.checksum() : null;
    this.frames.set(n, { before, used, sounds, hash, end });
  }

  confirm() {
    while (!this.failed && this.confirmed < this.frame && this.confirmed < this.nextRemote) {
      const n = this.confirmed++;
      const { sounds, hash, end } = this.frames.get(n);
      this.local.delete(n);
      this.remote.delete(n);
      this.frames.delete(n);
      for (const args of sounds) Sound.play(...args);
      if (
        (end && this.nextRemote > this.confirmed + NetMatch.delay) ||
        (!end && this.theirs.get(this.confirmed)?.end)
      ) {
        return this.stop('The two games disagree on the last frame. Start a new match.');
      }
      if (hash !== null) {
        this.ours.set(this.confirmed, { hash, end });
        this.send({ t: 'input', check: this.confirmed, hash, end });
        this.compare(this.confirmed);
      }
    }
  }

  tick(readLocal) {
    if (this.done || this.failed) return false;
    // Many packets may arrive in a single display frame. Restore once at
    // the first wrong guess, then replay without reading or sending twice.
    if (this.dirty < this.frame) {
      const target = this.frame;
      this.restore(this.frames.get(this.dirty).before);
      this.frame = this.dirty;
      this.dirty = Infinity;
      this.rollbacks++;
      while (this.frame < target) this.simulate();
    }
    this.confirm();
    if (this.done || this.failed) return false;
    this.stalled = this.battle.done || this.frame >= this.nextRemote + NetMatch.prediction;
    if (this.stalled) return false;
    const n = this.frame + NetMatch.delay;
    let input = readLocal();
    // Preserve movement and the original W+I edge in mixed rooms.
    if (input.dance && !this.battle.flashDance) input = { ...input, dance: false };
    if (input.chargeReady && !this.battle.zigzagRetreat) input = { ...input, chargeReady: false };
    if (!this.battle.chakraDash && NetMatch.chakraButtons.includes(input.press))
      input = { ...input, press: 'jump' };
    if (!this.battle.guardKit && NetMatch.guardButtons.includes(input.press))
      input = { ...input, press: '' };
    if (input.press === 'breakTsuku' && !this.supportsBreak(this.seat))
      input = { ...input, press: '' };
    const v = NetMatch.pack(input);
    if (!this.validInput(v, this.seat)) {
      this.stop('Could not read the local controls.');
      return false;
    }
    this.local.set(n, v);
    this.send({ t: 'input', n, v });
    this.simulate();
    this.confirm();
    return true;
  }
}
