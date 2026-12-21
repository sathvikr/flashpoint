'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function setup() {
  const page = vm.createContext({});
  const script = readFileSync(join(__dirname, 'controls.js'), 'utf8');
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

function pad(index, buttons = [], x = 0, y = 0) {
  return {
    index,
    mapping: 'standard',
    axes: [x, y],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: buttons.includes(i) })),
  };
}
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
  check(p, { dir: -1, guard: true });
  check(q, { dir: 1, press: 'jab' });
  pads.poll([null, pad(7, [15, 1])], true, true, press);
  check(p, { guard: true });
  check(q, { dir: 1 });
  pads.poll([{ ...pad(2, [0]), mapping: '' }], true, true, press);
  check(p, { guard: true });
  check(q);
});
