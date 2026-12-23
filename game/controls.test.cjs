'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function setup() {
  const page = vm.createContext({});
  const script = ['battle.js', 'controls.js']
    .map((file) => readFileSync(join(__dirname, file), 'utf8'))
    .join('\n');
  return vm.runInContext(script + '\n;({controls,clearControls,pads})', page);
}
const neutral = { dir: 0, depth: 0, walk: true, charge: false, guard: false, press: '' };
function check(control, expected = {}) {
  assert.deepEqual({ ...control.read() }, { ...neutral, ...expected });
}
test('short movement, strafe and guard taps survive until sampled exactly once', () => {
  const {
    controls: [left, right],
  } = setup();
  for (const [control, code, expected] of [
    [left, 'KeyA', { dir: -1 }],
    [left, 'KeyS', { depth: 1 }],
    [left, 'KeyE', { guard: true }],
    [left, 'KeyM', { charge: true }],
    [right, 'ArrowRight', { dir: 1 }],
    [right, 'ArrowUp', { depth: -1 }],
    [right, 'Digit0', { guard: true }],
  ]) {
    control.down(code, 0);
    control.up(code);
    check(control, expected);
    check(control);
  }
});
test('one charge and jump chase from a combo on either keyboard unless down is held', () => {
  for (const p of setup().controls) {
    const [left, right, up, down, , jump, , , , , , charge] = p.bindings;
    for (let id = 0; id < 6; id++) {
      const actor = { id, mode: 'chain', move: [1, 2, 3] };
      for (const directions of [[], [left], [up], [right, up], [down], [left, down]]) {
        for (const release of [false, true]) {
          p.clear();
          p.down(charge, actor, charge, 10);
          if (release) p.up(charge);
          const now = release ? 34 : 100;
          assert.equal(p.read(1, now).chargeReady, undefined);
          for (const code of directions) p.down(code, actor, code, now);
          p.down(jump, actor, jump, now);
          p.up(down);
          const expected = directions.includes(down) ? 'chakraRetreat' : 'chakraDash';
          assert.equal(p.read(-1, now).press, expected);
          assert.equal(p.read(-1, now + 1).press, '');
          p.up(jump);
          p.up(charge);
          p.down(jump, actor, jump, now + 2);
          assert.equal(p.read(1, now + 2).press, 'jump');
        }
      }
    }
  }
});
test('one fresh jump edge per dash and no queued jab ahead of the cancel', () => {
  const p = setup().controls[0];
  const actor = { id: 3, mode: 'jab', move: [1, 2, 3] };
  p.down('KeyJ', actor);
  p.up('KeyJ');
  p.down('KeyM', actor);
  p.down('KeyK', actor);
  check(p, { charge: true, press: 'chakraDash' });
  p.down('KeyK', actor);
  check(p, { charge: true });
  p.up('KeyK');
  p.down('KeyK', actor);
  check(p, { charge: true, press: 'chakraDash' });
  p.up('KeyK');
  p.up('KeyM');
  check(p);
});
test('simultaneous jump and charge resolve in either key order until the first input sample', () => {
  for (const p of setup().controls) {
    const [, , , down, , jump, , , , , , charge] = p.bindings;
    for (const reverse of [false, true]) {
      p.clear();
      if (reverse) p.down(down, 5);
      p.down(jump, 5);
      p.down(charge, 5);
      assert.equal(p.read().press, reverse ? 'chakraRetreat' : 'chakraDash');
      p.up(jump);
      p.up(charge);
      p.down(jump, 5);
      assert.equal(p.read().press, 'jump');
      p.down(charge, 5);
      assert.equal(p.read().press, '');
    }
  }
});
test('expired or cancelled single charge taps leave jump alone', () => {
  const p = setup().controls[0];
  for (const stop of ['late', 'jab', 'guard', 'clear', 'discardActions']) {
    p.clear();
    p.down('KeyM', 0);
    p.up('KeyM');
    if (stop === 'jab') p.down('KeyJ', 0);
    if (stop === 'guard') {
      p.down('KeyE', 0);
      p.up('KeyE');
    }
    if (stop === 'clear' || stop === 'discardActions') p[stop]();
    p.read();
    p.down('KeyK', 0, 'KeyK', stop === 'late' ? 25 : 1);
    assert.equal(p.read().press, 'jump', stop);
  }
});
test('gamepads can dash with one shoulder button and jump on the same poll', () => {
  const { controls, pads } = setup();
  const poll = () =>
    pads.poll([pad(0, [4, 0], -0.8, -0.8), pad(1, [4, 0], 0.8, 0.8)], true, true, (k, src) => {
      for (const p of controls) p.down(k, 1, src);
    });
  poll();
  check(controls[0], { charge: true, dir: -1, depth: -1, press: 'chakraDash' });
  check(controls[1], { charge: true, dir: 1, depth: 1, press: 'chakraRetreat' });
  poll();
  for (const p of controls) assert.equal(p.read().press, '');
});
test('double charge then jump locks on for every fighter unless down is held at jump', () => {
  const { controls } = setup();
  for (const [seat, p] of controls.entries()) {
    const [left, right, up, down, , jump, , , , , , charge] = p.bindings;
    for (let id = 0; id < 6; id++) {
      for (const directions of [[], [left], [right, up], [down], [left, down], [up, down]]) {
        p.clear();
        p.down(charge, id, charge, 10);
        p.up(charge);
        check(p, { charge: true });
        p.down(charge, id, charge, 34);
        if (seat) p.up(charge);
        for (const key of directions) p.down(key, id, key, 50);
        p.down(jump, id, jump, 58);
        p.up(jump);
        p.up(down);
        const expected = directions.includes(down) ? 'chakraRetreat' : 'chakraDash';
        assert.equal(p.read(-1).press, expected);
        p.up(charge);
        p.down(jump, id, jump, 59);
        assert.equal(p.read().press, 'jump');
      }
    }
  }
});
test('only the second charge edge lights the dash window, including after key up', () => {
  for (const p of setup().controls) {
    const m = p.bindings[11];
    p.down(m, 0, m, 11);
    assert.equal(p.read(1, 11).chargeReady, undefined);
    p.up(m);
    p.down(m, 0, m, 20);
    assert.equal(p.read(1, 20).chargeReady, true);
    p.up(m);
    const armed = p.read(1, 44);
    assert.equal(armed.chargeReady, true);
    assert.equal(armed.charge, false);
    assert.equal(p.read(1, 45).chargeReady, undefined);
    p.down(m, 0, m, 60);
    p.up(m);
    p.down(m, 0, m, 61);
    assert.equal(p.read(1, 61).chargeReady, true);
    p.down(p.bindings[5], 0, p.bindings[5], 62);
    const used = p.read(1, 62);
    assert.equal(used.press, 'chakraDash');
    assert.equal(used.chargeReady, undefined);
  }
});

test('legacy rooms require two charge taps for a dash', () => {
  const p = setup().controls[0];
  const charge = (t) => p.down('KeyM', 0, 'KeyM', t);
  for (const stop of ['held', 'long', 'late', 'jab', 'guard', 'clear', 'discardActions', 'ok']) {
    p.clear();
    charge(0);
    if (stop !== 'held') p.up('KeyM');
    const second = stop === 'long' ? 25 : 10;
    charge(second);
    if (stop === 'jab') p.down('KeyJ', 0, 'KeyJ', second);
    if (stop === 'guard') {
      p.down('KeyE', 0, 'KeyE', second);
      p.up('KeyE');
    }
    if (stop === 'clear' || stop === 'discardActions') p[stop]();
    p.read();
    p.down('KeyK', 0, 'KeyK', second + (stop === 'late' ? 25 : 1), 1, true, true, true, false);
    assert.equal(p.read().press, stop === 'ok' ? 'chakraDash' : 'jump', stop);
  }
});
test('gamepad accepts a simultaneous second shoulder press and jump, including stick down', () => {
  const { controls, pads } = setup();
  const poll = (buttons, tick) =>
    pads.poll([pad(0, buttons), pad(1, buttons, 0.8, 0.8)], true, true, (k, src) => {
      for (const p of controls) p.down(k, 1, src, tick);
    });
  poll([4], 1);
  poll([], 4);
  poll([4, 0], 7);
  check(controls[0], { charge: true, press: 'chakraDash' });
  check(controls[1], { charge: true, dir: 1, depth: 1, press: 'chakraRetreat' });
});
test('W+I holds one Flash Dance per seat and releases without repeating an attack', () => {
  for (const seat of [0, 1]) {
    const p = setup().controls[seat];
    const [up, special, jab, down, blade] = seat
      ? ['ArrowUp', 'Digit5', 'Digit1', 'ArrowDown', 'Digit4']
      : ['KeyW', 'KeyI', 'KeyJ', 'KeyS', 'KeyU'];
    const held = { depth: -1, dance: true };
    p.down(up, 0);
    check(p, { depth: -1 });
    p.down(special, 0);
    check(p, { ...held, press: 'barrage' });
    check(p, held);
    p.down(jab, 0);
    check(p, { ...held, press: 'rise' });
    p.up(jab);
    p.up(special);
    check(p, { depth: -1 });
    p.down(special, 0);
    check(p, { ...held, press: 'barrage' });
    p.up(up);
    check(p);
    p.up(special);
    p.down(special, 0);
    check(p, { press: 'super' });
    p.down(down, 0);
    p.down(blade, 0);
    check(p, { depth: 1, press: 'step' });
    p.clear();
    for (const id of [1, 2, 3, 4]) {
      p.down(up, id);
      p.down(special, id);
      check(p, { depth: -1, press: 'barrage' });
      check(p, { depth: -1 });
      p.clear();
    }
    p.down(up, 0);
    p.down(special, 0);
    p.up(special);
    p.up(up);
    check(p, { press: 'barrage' });
    check(p);
  }
});
test('physical aliases release independently, with a live direction overriding a tap', () => {
  const {
    controls: [p],
  } = setup();
  p.down('KeyD', 1);
  p.up('KeyD');
  p.down('KeyA', 1);
  p.down('KeyA', 1, 'ArrowLeft');
  check(p, { dir: -1 });
  p.up('KeyA');
  check(p, { dir: -1 });
  p.up('ArrowLeft');
  check(p);
  p.down('KeyA', 1);
  p.down('KeyD', 1);
  check(p);
  p.up('KeyA');
  check(p, { dir: 1 });
});
test('charge, dash and warp snapshot their chord without delayed guarding', () => {
  const {
    controls: [p],
  } = setup();
  p.down('KeyS', 0);
  p.down('KeyJ', 0);
  p.up('KeyS');
  p.down('KeyA', 0);
  p.down('KeyL', 0);
  p.up('KeyA');
  p.down('KeyW', 0);
  p.down('KeyL', 0);
  p.up('KeyW');
  p.down('KeyD', 0);
  check(p, { dir: 1, press: 'heavy' });
  check(p, { dir: -1, press: 'dash' });
  check(p, { dir: 0, press: 'chase' });
  p.up('KeyD');
  p.down('KeyL', 0);
  p.down('KeyA', 0);
  check(p, { dir: -1, press: 'dash' });
});
test('commands remain per seat and clear on blur, pause and menu transitions', () => {
  const {
    controls: [p, q],
    clearControls,
  } = setup();
  q.down('ArrowUp', 2);
  q.down('Digit6', 2);
  p.down('KeyS', 1);
  p.down('KeyU', 1);
  check(q, { press: 'susanoo', depth: -1 });
  check(p, { press: 'step', depth: 1 });
  q.down('ArrowDown', 2);
  q.down('Digit6', 2);
  q.up('ArrowDown');
  check(q, { press: 'amaterasu', depth: -1 });
  p.down('KeyJ', 1);
  q.down('Digit2', 2);
  p.down('KeyE', 1);
  q.down('ArrowLeft', 2);
  clearControls();
  check(p);
  check(q);
});

test('Sasuke object swaps keep the screen direction of the quick tap in either seat', () => {
  for (const p of setup().controls) {
    const [left, right, up, down, , , , shot, special, assist, guard] = p.bindings;
    const tap = (...codes) => {
      for (const code of codes) p.down(code, 2, code, 56, -1);
      for (const code of codes) p.up(code);
    };
    tap(left, guard, shot);
    check(p, { press: 'selfSwap', guard: true, dir: -1 });
    tap(right, guard, special);
    check(p, { press: 'rivalSwap', guard: true, dir: 1 });
    tap(guard, assist);
    check(p, { press: 'kirin', guard: true });
    tap(right, down, guard, shot);
    check(p, { press: 'step', guard: true, dir: -1 });
    tap(up, shot);
    check(p, { press: 'fan' });
    tap(shot);
    check(p, { press: 'shot' });
    check(p);
  }
});

test('hit-stun swaps take priority over buffered jabs and tolerate either button order', () => {
  const actor = { id: 2, mode: 'hit', hp: 96, stun: 10 };
  for (const reverse of [false, true])
    for (const [key, press] of [
      ['KeyU', 'selfSwap'],
      ['KeyI', 'rivalSwap'],
    ]) {
      const {
        controls: [p],
      } = setup();
      p.down('KeyJ', actor);
      const [first, second] = reverse ? [key, 'KeyE'] : ['KeyE', key];
      p.down(first, actor, first, 43);
      p.down(second, actor, second, 45);
      check(p, { press, guard: true });
      check(p, { guard: true });
    }
});

test('a quick shot followed by a swap outside hit stun preserves the order', () => {
  const {
    controls: [p],
  } = setup();
  for (const key of ['KeyU', 'KeyE', 'KeyI']) p.down(key, 2);
  for (const key of ['KeyU', 'KeyE', 'KeyI']) p.up(key);
  check(p, { guard: true, press: 'shot' });
  check(p, { press: 'rivalSwap' });
  check(p);
});

test('holding guard cannot trigger an old action, legacy swap or another fighter’s jutsu', () => {
  const {
    controls: [p],
  } = setup();
  const actor = { id: 2, mode: 'hit', hp: 93, stun: 9 };
  p.down('KeyU', actor, 'KeyU', 10);
  check(p, { press: 'shot' });
  p.down('KeyE', actor, 'KeyE', 20);
  check(p, { guard: true });
  for (const id of [0, 1, 2, 3]) {
    p.clear();
    p.down('KeyE', id);
    for (const key of ['KeyU', 'KeyI', 'KeyO']) {
      p.down(key, id, key, 21, 1, id !== 2);
      check(p, { guard: true });
    }
  }
});

function pad(index, buttons = [], x = 0, y = 0) {
  return {
    index,
    mapping: 'standard',
    axes: [x, y],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: buttons.includes(i) })),
  };
}
test('gamepad Up+Y sustains Flash Dance until the stick or button is released', () => {
  const {
    pads,
    controls: [p],
  } = setup();
  const poll = (buttons, y) =>
    pads.poll([pad(0, buttons, 0, y)], true, false, (k, src) => p.down(k, 0, src));
  poll([3], -1);
  check(p, { depth: -1, press: 'barrage', dance: true });
  poll([3], -0.38);
  check(p, { depth: -1, dance: true });
  poll([3], 0);
  check(p);
  poll([], 0);
  poll([12, 3], 0);
  check(p, { depth: -1, press: 'barrage', dance: true });
  pads.poll([], true, false, assert.fail);
  check(p);
});
test('controller edges navigate menus once and confirm does not leak a jump into combat', () => {
  const { pads } = setup();
  const events = [];
  const press = (k) => events.push(k);
  pads.poll([pad(0, [13])], false, false, press);
  pads.poll([pad(0, [13])], false, false, press);
  pads.poll([pad(0, [0])], false, false, press);
  pads.poll([pad(0, [0])], true, false, press);
  pads.poll([pad(0, [9])], true, false, press);
  assert.deepEqual(events, ['ArrowDown', 'Enter', 'Escape']);
});
test('sticks have hysteresis, and chords resolve before attack on the same poll', () => {
  const {
    pads,
    controls: [p],
  } = setup();
  const poll = (...args) =>
    pads.poll([pad(0, ...args)], true, false, (key, src) => p.down(key, 2, src));
  poll([5], 0.6, -0.56);
  check(p, { press: 'susanoo', dir: 1, depth: -1 });
  poll([5], 0.39, -0.34);
  check(p, { dir: 1, depth: -1 });
  poll([], 0.14, -0.11);
  check(p);
  poll([7, 2, 13]);
  check(p, { guard: true, depth: 1, press: 'step' });
  poll([]);
  check(p);
  poll([1]);
  check(p, { press: 'jab' });
  poll([0]);
  check(p, { press: 'jump' });
  poll([6], -0.8);
  check(p, { press: 'dash', dir: -1 });
});
test('trigger and action on one poll select an object in each seat without repeating', () => {
  const {
    pads,
    controls: [p, q],
  } = setup();
  const poll = (one, two) =>
    pads.poll([pad(0, one, -0.75), pad(1, two, 0.9)], true, true, (key, src) => {
      p.down(key, 2, src, 1, -1);
      q.down(key, 2, src, 1, -1);
    });
  poll([7, 2], [7, 3]);
  check(p, { dir: -1, guard: true, press: 'selfSwap' });
  check(q, { dir: 1, guard: true, press: 'rivalSwap' });
  poll([7, 2], [7, 3]);
  check(p, { dir: -1, guard: true });
  check(q, { dir: 1, guard: true });
  poll([7, 5], [2, 12]);
  check(p, { dir: -1, guard: true, press: 'kirin' });
  check(q, { dir: 1, depth: -1, press: 'fan' });
});

test('disconnect releases just that device, without transferring the other player', () => {
  const {
    pads,
    controls: [p, q],
  } = setup();
  const press = (k, src) => {
    p.down(k, 0, src);
    q.down(k, 1, src);
  };
  p.down('KeyE', 0);
  pads.poll([pad(3, [14]), pad(7, [15, 1])], true, true, press);
  check(p, { dir: -1, guard: true, press: 'guardDash' });
  check(q, { dir: 1, press: 'jab' });
  pads.poll([null, pad(7, [15, 1])], true, true, press);
  check(p, { guard: true });
  check(q, { dir: 1 });
  pads.poll([{ ...pad(2, [0]), mapping: '' }], true, true, press);
  check(p, { guard: true });
  check(q);
});

const NetMatch = vm.runInNewContext(
  readFileSync(join(__dirname, 'netcode.js'), 'utf8') + '\n;NetMatch',
  { ONLINE_INPUT_DELAY: 3 },
);
test('all held states round-trip with each button and preserve protocol 8 packet values', () => {
  const legacy = [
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
  const encoded = new Set();
  for (let held = 0; held < 72; held++)
    for (const press of [...legacy, 'selfSwap', 'rivalSwap', 'kirin', 'breakTsuku']) {
      const input = {
        dir: (held % 3) - 1,
        depth: (Math.floor(held / 3) % 3) - 1,
        guard: !!(Math.floor(held / 9) & 1),
        walk: !!(Math.floor(held / 18) & 1),
        charge: held >= 36,
        press,
      };
      const v = NetMatch.pack(input);
      assert.ok(v >= 0 && !encoded.has(v));
      encoded.add(v);
      if (legacy.includes(press)) assert.equal(v, held * legacy.length + legacy.indexOf(press));
      assert.deepEqual({ ...NetMatch.unpack(v) }, input);
    }
  assert.equal(NetMatch.pack({ press: 'invented' }), -1);
});
test('Flash Dance packets carry held state plus one fresh button, only for a current Minato', () => {
  const battle = { kind: 3, flashDance: true, p: [{ id: 1 }, { id: 0 }] };
  const match = new NetMatch({ battle, seat: 0, seed: 1, fail: assert.fail });
  for (let held = 0; held < 72; held++) {
    for (const press of NetMatch.buttons) {
      const input = { ...NetMatch.unpack(held * NetMatch.buttons.length), press, dance: true };
      const value = NetMatch.pack(input);
      assert.ok(match.validInput(value, 1));
      assert.ok(!match.validInput(value, 0));
      assert.deepEqual({ ...NetMatch.unpack(value) }, input);
    }
  }
  assert.ok(!match.validInput(NetMatch.danceStart + 72 * NetMatch.buttons.length, 1));
  const held = { ...neutral, dance: true, depth: -1 };
  const v = NetMatch.pack({ ...held, press: 'barrage' });
  match.receive({ t: 'input', n: match.nextRemote, v });
  assert.deepEqual({ ...NetMatch.unpack(match.held) }, held);
  match.receive({ t: 'input', n: match.nextRemote, v: NetMatch.pack(neutral) });
  assert.deepEqual({ ...NetMatch.unpack(match.held) }, neutral);
  battle.flashDance = false;
  assert.ok(!match.validInput(v, 1));
});
test('only negotiated Sasuke seats can send new commands and prediction never repeats them', () => {
  for (const [gravityKit, id] of [
    [true, 2],
    [false, 2],
    [true, 1],
  ]) {
    const valid = gravityKit && id === 2;
    const battle = { kind: 3, gravityKit, p: [{ id: 0 }, { id }] };
    const match = new NetMatch({ battle, seat: 0, seed: 1, fail() {} });
    for (const press of ['rivalSwap', 'selfSwap', 'kirin']) {
      const held = { ...neutral, guard: true, dir: -1, charge: true };
      const v = NetMatch.pack({ ...held, press });
      match.receive({ t: 'input', n: match.nextRemote, v });
      assert.equal(match.failed, !valid);
      if (!valid) break;
      assert.deepEqual({ ...NetMatch.unpack(match.held) }, held);
    }
  }
});

test('only a fresh Q or local P2 8 during Sasuke’s captivity queues the escape', () => {
  for (const seat of [0, 1]) {
    const p = setup().controls[seat];
    const key = seat ? 'Digit8' : 'KeyQ',
      actor = { id: 2, tsuku: 0 };
    p.down(key, actor);
    actor.tsuku = 180;
    check(p);
    p.up(key);
    p.down(key, { id: 1, tsuku: 155 });
    p.up(key);
    check(p);
    p.down(seat ? 'Digit1' : 'KeyJ', 2);
    p.down(key, actor);
    p.down(seat ? 'Digit4' : 'KeyU', actor);
    p.up(key);
    check(p, { press: 'breakTsuku' });
    check(p);
  }
});
test('right stick click breaks Tsukuyomi once per press and keeps the controller in its own seat', () => {
  const {
    pads,
    controls: [p, q],
  } = setup();
  const actor = { id: 2, tsuku: 100 };
  const poll = (one, two) =>
    pads.poll([pad(0, one), pad(1, two)], true, true, (k, src) => {
      p.down(k, actor, src);
      q.down(k, actor, src);
    });
  poll([11], []);
  check(p, { press: 'breakTsuku' });
  check(q);
  poll([11], [11]);
  check(p);
  check(q, { press: 'breakTsuku' });
  poll([], []);
  poll([11], []);
  check(p, { press: 'breakTsuku' });
  check(q);
});
