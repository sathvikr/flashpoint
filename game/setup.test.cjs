'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function menu() {
  const runtime = vm.createContext({
    document: { querySelector: () => ({}) },
    window: { flashpointWidth: 1920, addEventListener() {} },
    surface: { style: {} },
    Sound: { music() {}, play() {} },
    Stage: { strafeSign: () => 1 },
  });
  const load = (name) => fs.readFileSync(__dirname + '/' + name + '.js', 'utf8');
  for (const name of ['battle', 'training', 'controls', 'setup'])
    vm.runInContext(load(name), runtime);
  const game = load('game');
  return vm.runInContext(
    game.slice(0, game.indexOf('function code(')) +
      game.slice(game.indexOf('const guides ='), game.indexOf('function keySequence(')) +
      game.slice(game.indexOf('function heading('), game.indexOf('function scaleHUD(')) +
      `
    ready = true;
    ({tap:(...keys)=>keys.forEach(k=>input(k)), wait:n=>{while(n--)tick()},
      view:()=>({screenName,choice,rival,slot,level,arenaIndex,battle})})
  `,
    runtime,
  );
}

test('grid navigation wraps horizontally and vertically and does not duplicate a locked pick', () => {
  const { tap, view } = menu();
  tap('Enter', 'ArrowDown', 'ArrowRight');
  assert.equal(view().choice, 3);
  tap('ArrowRight', 'ArrowDown', 'ArrowDown');
  assert.equal(view().choice, 0);
  tap('ArrowRight');
  assert.equal(view().choice, 1);
  assert.equal(view().rival, 0);
  tap('Enter');
  assert.equal(view().slot, 1);
  for (const key of ['KeyD', 'KeyW', 'KeyS', 'KeyA', 'KeyR', 'KeyR']) {
    tap(key);
    assert.notEqual(view().rival, view().choice);
  }
  tap('Escape', 'Escape');
  assert.equal(view().screenName, 'main');
});

test('technique page absorbs directions and confirm without locking a fighter', () => {
  const { tap, view } = menu();
  tap('Enter', 'KeyX', 'ArrowRight', 'ArrowDown', 'Enter');
  assert.equal(view().choice, 0);
  assert.equal(view().slot, 0);
  tap('Enter', 'KeyX', 'Escape');
  assert.equal(view().slot, 1);
});

test('two seals lead to arena selection, difficulty, VS and a real CPU match', () => {
  const { tap, wait, view } = menu();
  tap('Enter', 'Enter', 'ArrowDown', 'Enter');
  wait(60);
  assert.equal(view().screenName, 'stage');
  tap('ArrowRight', 'ArrowUp', 'Enter');
  assert.equal(view().screenName, 'versus');
  assert.equal(view().arenaIndex, 1);
  wait(110);
  assert.equal(view().screenName, 'fight');
  assert.equal(view().battle.level, 2);
  assert.equal(view().battle.p[0].id, 0);
  assert.equal(view().battle.p[1].id, 3);
});

for (const [index, kind] of [
  [1, 1],
  [3, 2],
])
  test('local mode ' + kind + ' restores the rival and skips the VS reveal', () => {
    const { tap, view, wait } = menu();
    tap(...Array(index).fill('ArrowDown'), 'Enter', 'Enter', 'Enter');
    wait(60);
    tap('Escape');
    assert.equal(view().screenName, 'select');
    assert.equal(view().slot, 1);
    tap('Enter', 'Enter', 'KeyD', 'KeyW', 'Enter', 'Enter');
    assert.equal(view().battle.kind, kind);
    assert.equal(view().level, 1);
    assert.equal(view().arenaIndex, 1);
  });
