'use strict';

// The same command stream feeds training, local play and netcode. Keep
// device state outside the simulated battle, including during rollback.
const keys = [
  [
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyS',
    'KeyJ',
    'KeyK',
    'KeyL',
    'KeyU',
    'KeyI',
    'KeyO',
    'KeyE',
    'KeyM',
    'KeyQ',
  ],
  [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Digit1',
    'Digit2',
    'Digit3',
    'Digit4',
    'Digit5',
    'Digit6',
    'Digit0',
    'Digit7',
    'Digit8',
  ],
];
const actions = [
  ['jab', 'jump', 'dash', 'shot', 'super', 'assist'],
  ['rise', 'jump', 'chase', 'fan', 'barrage', 'assist'],
  ['heavy', 'jump', 'evade', 'step', 'nova', 'assist'],
];
const chargeTapWindow = 24; // 0.4 seconds at 60 Hz for a released charge tap.

class FightControls {
  constructor(bindings) {
    this.bindings = bindings;
    this.sources = new Map();
    this.queue = [];
    this.clear();
  }
  clear() {
    this.sources.clear();
    this.fighter = null;
    this.held = 0;
    this.discardActions();
  }
  discardActions() {
    this.guardStep = false;
    this.chargeAt = -Infinity;
    this.doubleCharge = false;
    this.techniqueAt = -Infinity;
    this.swapButton = -1;
    this.taps = this.queue.length = 0;
  }
  // Prefer a live heading. If a direction was pressed and released
  // entirely between simulation ticks, give it one tick of movement.
  axis(first, includeTaps = true) {
    const pair = 3 << first;
    const mask = this.held & pair || (includeTaps ? this.taps & pair : 0);
    return ((mask >> (first + 1)) & 1) - ((mask >> first) & 1);
  }
  guarded() {
    return !!((this.held | this.taps) & 1024);
  }
  down(
    code,
    actor,
    source = code,
    tick = 0,
    heading = 1,
    gravityKit = true,
    mirrorUpdate = true,
    guardKit = true,
    comboDash = true,
    chronos = true,
  ) {
    const index = this.bindings.indexOf(code);
    if (index < 0) return;
    const edge = !(this.held & (1 << index));
    // A simultaneous chord may arrive K first. Only convert an unsampled
    // jump, never a key still held from a previous jump.
    const jumpFirst =
      comboDash &&
      index === 11 &&
      edge &&
      !actor.tsuku &&
      this.taps & this.held & 32 &&
      this.queue.at(-1)?.press === 'jump';
    // Current rooms accept a held charge or one recent tap. Older rooms
    // require both charge taps even if the shoulder button stays down.
    const timely = tick - this.chargeAt <= chargeTapWindow;
    const armed = comboDash ? timely || this.held & 2048 : this.doubleCharge && timely;
    const chakraJump = jumpFirst || (index === 5 && edge && armed);
    if (actor.mindPause || actor.tsuku || jumpFirst || (index >= 4 && index !== 11)) {
      this.chargeAt = -Infinity;
      this.doubleCharge = false;
    } else if (index === 11 && edge) {
      this.doubleCharge = timely;
      this.chargeAt = tick;
    }
    // Held movement, guard and charge resume when the false pause ends.
    // Button edges during the illusion must never queue a move or a tap.
    if (actor.mindPause && index >= 4 && index < 10) return;
    const fighter = typeof actor === 'number' ? actor : actor.id;
    // Rinnegan is a response to an active capture. Ignore a button
    // held before it lands and give a fresh tap priority over stale attacks.
    if (index === 12) {
      if (fighter === 2 && actor.tsuku > 0) {
        this.discardActions();
        this.queue.push({ press: 'breakTsuku' });
      }
      return;
    }
    if (actor.tsuku && index >= 4 && index < 10) return;
    // A virtual key may be held by a pad, arrow alias, or keyboard.
    this.fighter = fighter;
    this.sources.set(source, 1 << index);
    this.held |= 1 << index;
    if (actor.mindPause || (comboDash && index === 5 && !edge)) return;
    if (index < 4 || index >= 10) this.taps |= 1 << index;
    // A new direction while blocking is distinct from blocking mid-walk.
    // The direction can still be the modifier for a same-frame swap or grab.
    if (guardKit && edge && this.held & 1024) {
      if (index < 4 && guardDashFighter(fighter, chronos) && actor.mode !== 'hit')
        this.guardStep = true;
      // Obito can start with J, then hold E to phase the ongoing string.
      if (index === 4 && !(fighter === 4 && actor.move)) {
        this.queue.length = 0;
        this.queue.push({ press: 'grab' });
        return;
      }
    }
    const lateral = () => this.axis(0, false) * heading;
    if (fighter === 2 && gravityKit) {
      // During hit stun allow U/I just before guard, like other breakers.
      // A held attack from before the hit must never arm a swap.
      if (index === 7 || index === 8) {
        this.swapButton = actor.mode === 'hit' && !(this.held & 12) ? index : -1;
        this.techniqueAt = tick;
      }
      const reverse =
        index === 10 &&
        actor.mode === 'hit' &&
        this.swapButton >= 0 &&
        this.held & (1 << this.swapButton) &&
        tick - this.techniqueAt <= 4;
      const key = reverse ? this.swapButton : index;
      // Down + U keeps its direct fighter swap even with guard held.
      if (this.held & 1024 && key >= 7 && key <= 9 && !(key === 7 && this.held & 8)) {
        this.swapButton = -1;
        const press = key === 7 ? 'selfSwap' : key === 8 ? 'rivalSwap' : 'kirin';
        // A/D choose objects in screen space, independent of strafe heading.
        if (key !== 9 && actor.mode === 'hit') this.queue.length = 0;
        if (this.queue.length < 20)
          this.queue.push({ press, dir: key === 9 ? undefined : this.axis(0, false) });
        return;
      }
    }
    if (
      typeof actor === 'object' &&
      (((!fighter || (chronos && fighter === 1) || fighter === 4 || fighter === 5) &&
        actor.mode === 'hit' &&
        actor.hp > 0 &&
        !actor.tsuku) ||
        canCounter(actor))
    ) {
      const modifier = fighter === 3 ? 2 : 3;
      if (index === 7) this.techniqueAt = tick;
      if (
        (index === 7 && this.held & (1 << modifier)) ||
        (index === modifier && this.held & 128 && tick - this.techniqueAt <= 4)
      ) {
        this.techniqueAt = -Infinity;
        this.queue.length = 0;
        const press = fighter === 3 ? 'eyeCounter' : fighter ? 'step' : 'groundWarp';
        this.queue.push({ press, dir: lateral() });
        return;
      }
    }
    if (jumpFirst) this.queue.pop();
    else if (index < 4 || index >= 10) return;
    // Capture the modifier on the button edge. Do not replay a released
    // modifier as movement on the first tick after the action.
    const row = this.held & 8 ? 2 : this.held & 4 ? 1 : 0;
    if (row) this.taps &= ~12;
    const button = jumpFirst ? 1 : index - 4;
    let press = actions[row][button];
    if (chakraJump) press = row === 2 ? 'chakraRetreat' : 'chakraDash';
    if (fighter === 3 && mirrorUpdate && row === 1) {
      if (button === 3) press = 'eyeCounter';
      if (button === 5) press = 'fan';
    }
    if (fighter === 2 && button === 5 && row) press = row === 1 ? 'susanoo' : 'amaterasu';
    if (fighter === 1 && press === 'chase') press = 'dash';
    if (
      this.held & 1024 &&
      fighter !== 4 &&
      press !== 'step' &&
      !(fighter === 0 && press === 'chase') &&
      !(fighter === 1 && press === 'nova') &&
      !(fighter === 3 && actor.veil && press === 'barrage')
    )
      return;
    let dir;
    if (press === 'dash') dir = lateral() || undefined;
    else if (fighter !== 1 && (press === 'step' || press === 'chase')) dir = lateral();
    if (comboDash && press === 'jump') this.taps |= 32;
    // A deliberate cancel takes priority over earlier attack taps.
    if (comboDash && chakraJump && actor.move) this.queue.length = 0;
    if (this.queue.length < 20) this.queue.push({ press, dir });
  }
  up(source) {
    if (!this.sources.delete(source)) return;
    // Keyboard aliases and a controller may hold the same direction.
    this.held = 0;
    for (const bit of this.sources.values()) this.held |= bit;
  }
  read(heading = 1, tick = this.chargeAt) {
    const command = this.queue.shift();
    const dir = command?.dir ?? this.axis(0) * heading;
    const depth = this.axis(2);
    const step = this.guardStep && (dir || depth);
    this.guardStep = false;
    const input = {
      dir,
      depth,
      walk: true,
      charge: !!((this.held | this.taps) & 2048),
      guard: this.guarded(),
      press: command?.press || (step ? 'guardDash' : ''),
    };
    // The second tap still boosts the aura until the chord fires or expires.
    if (this.doubleCharge && tick - this.chargeAt <= chargeTapWindow) input.chargeReady = true;
    // A tap can start a pass, but only physically held Up + Special
    // sustains it. A release must reach combat even during hit-stop.
    if (
      this.fighter === 0 &&
      this.held & 4 &&
      this.held & 256 &&
      !['guardDash', 'grab'].includes(input.press)
    )
      input.dance = true;
    this.taps = 0;
    return input;
  }
}
const controls = keys.map((map) => new FightControls(map));
function clearControls() {
  for (const control of controls) control.clear();
}

// Standard Gamepad layout. Use physical face positions across vendors
// and keep seat ownership stable when a cable is disconnected mid-round.
class StandardPads {
  constructor() {
    this.devices = [null, null];
    this.last = [0, 0];
    this.active = [false, false];
  }
  mask(pad, previous) {
    const b = pad.buttons;
    const axis = (i, direction, bit) =>
      (pad.axes[i] || 0) * direction > (previous & (1 << bit) ? 0.27 : 0.47);
    let mask = 0;
    // Match the control indexes, including direction modifiers before
    // action buttons. Left stick Y controls the depth of the arena.
    const bind = [14, 15, 12, 13, 1, 0, 6, 2, 3, 5, 7, 4, 11, 9, 8];
    for (let i = 0; i < bind.length; i++) if (b[bind[i]]?.pressed) mask |= 1 << i;
    if (axis(0, -1, 0)) mask |= 1;
    if (axis(0, 1, 1)) mask |= 2;
    if (axis(1, -1, 2)) mask |= 4;
    if (axis(1, 1, 3)) mask |= 8;
    return mask;
  }
  poll(pads, fighting, local, press) {
    const live = Array.from(pads).filter(
      (p) => p && p.connected !== false && p.mapping === 'standard',
    );
    for (let i = 0; i < 2; i++) {
      const index = this.devices[i];
      if (index === null || live.some((p) => p.index === index)) continue;
      for (const key of keys[i]) controls[i].up('pad:' + key);
      this.devices[i] = null;
      this.last[i] = 0;
      this.active[i] = false;
    }
    for (const pad of live) {
      let seat = this.devices.indexOf(pad.index);
      if (seat === -1) {
        seat = this.devices.indexOf(null);
        if (seat === -1) continue;
        this.devices[seat] = pad.index;
      }
      const prev = this.last[seat],
        next = this.mask(pad, prev);
      const edge = next & ~prev;
      this.last[seat] = next;
      for (let i = 0; i < keys[seat].length; i++)
        if (prev & ~next & (1 << i)) controls[seat].up('pad:' + keys[seat][i]);
      if (!edge || (fighting && seat && !local)) continue;
      this.active[seat] = true;
      if (!fighting) {
        const menu = [
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'Escape',
          'Enter',
          '',
          'KeyX',
          'KeyR',
          '',
          '',
          '',
          '',
          'Escape',
        ];
        for (const i of [5, 4, 13, 0, 1, 2, 3, 7, 8]) {
          if (edge & (1 << i)) {
            press(menu[i]);
            break;
          }
        }
      } else if (edge & (1 << 13)) press('Escape');
      else {
        for (const i of [0, 1, 2, 3, 10, 11, 12, 4, 5, 6, 7, 8, 9]) {
          if (!(edge & (1 << i))) continue;
          const key = keys[seat][i];
          press(key, 'pad:' + key);
        }
        if (!seat && edge & (1 << 14)) press('KeyT');
      }
    }
  }
}
const pads = new StandardPads();
