'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function training(fighter = 0, dummy = fighter === 3 ? 0 : 3) {
  const source = (name) => readFileSync(join(__dirname, name + '.js'), 'utf8');
  const script = source('game');
  const runtime = vm.createContext({
    document: { querySelector: () => ({}) },
    window: { flashpointWidth: 2560, addEventListener() {} },
    surface: { style: {} },
    c: { setTransform() {}, save() {}, translate() {}, restore() {} },
    Sound: { music() {}, play() {} },
    Stage: { strafeSign: () => 1 },
    fighter,
    dummy,
  });
  for (const name of ['battle', 'controls', 'training']) {
    vm.runInContext(source(name), runtime, { filename: name + '.js' });
  }
  const app =
    script.slice(0, script.indexOf('function code(')) +
    script.slice(script.indexOf('const guides ='), script.indexOf('function keySequence(')) +
    script.slice(script.indexOf('function heading('), script.indexOf('const lettering'));
  return vm.runInContext(
    app +
      `
    let paints=0;
    function play(){paints++;}
    const labels=[];
    function txt(s){labels.push(s);}
    function shade(){}
    function poly(){}
    function region(){}
    function rect(){}
    function brush(){}
    const black='', gold='', plain='', paper='', display='';
    ready=true;
    choice=fighter;
    rival=dummy;
    kind=2;
    begin();
    let now=100;
    drawFrame(now);
    function wait(n,hz=60){
      for(let i=0;i<n;i++)drawFrame(now+=1000/hz);
    }
    function tap(key){
      input(key);
      controls[0].up(key);
    }
    ({wait,tap,back,practice,battle,controls,labels,guides,pages,nextFighter,state:()=>({t,carry,paints,screenName})})
  `,
    runtime,
  );
}

test('slow playback respects real time at 60 and 120 Hz, including the fractional remainder', () => {
  for (const hz of [60, 120]) {
    const { tap, wait, practice, state } = training();
    for (const speed of [1, 0.5, 0.25, 1]) {
      if (practice.speed !== speed) tap('KeyG');
      const start = state();
      wait(hz, hz);
      const { t, carry } = state();
      assert.equal(practice.speed, speed);
      assert.ok(Math.abs(t - start.t + (carry - start.carry) * 0.06 - 60 * speed) < 1e-6);
    }
  }
});

test('freeze holds pose and inputs, single-step consumes one tick, reset clears the queued move', () => {
  const { tap, wait, practice, battle, controls, state } = training();
  tap('KeyV');
  tap('Space');
  wait(1);
  const start = state();
  tap('KeyJ');
  wait(90);
  assert.equal(practice.frozen, true);
  assert.deepEqual(state(), start);
  assert.equal(battle.time, 0);
  tap('Period');
  assert.equal(state().t, start.t + 1);
  assert.equal(battle.time, 1);
  assert.equal(battle.p[0].mode, 'jab');
  wait(60);
  assert.equal(state().paints, start.paints + 1);
  tap('KeyJ');
  tap('KeyR');
  tap('KeyG');
  tap('KeyH');
  tap('KeyV');
  assert.equal(controls[0].queue.length, 0);
  assert.equal(practice.speed, 0.5);
  assert.equal(practice.clean, true);
  assert.equal(practice.frozen, true);
  assert.equal(battle.p[0].energy, 50);
  assert.equal(battle.time, 0);
  tap('Space');
  wait(3);
  assert.equal(battle.p[0].mode, 'idle');
  assert.equal(battle.time, 1);
});

test('a frozen illusion can be stepped or resumed, with no actionable pause menu', () => {
  const { tap, back, wait, battle, state, practice } = training();
  tap('KeyV');
  tap('Period');
  battle.p[0].mindPause = 9;
  back();
  tap('KeyP');
  tap('KeyV');
  assert.equal(state().screenName, 'fight');
  assert.equal(battle.time, 1);
  tap('Period');
  assert.equal(battle.time, 2);
  tap('Space');
  assert.equal(practice.frozen, false);
  wait(15);
  assert.equal(battle.p[0].mindPause, 0);
  tap('KeyP');
  assert.equal(state().screenName, 'pause');
});

test('Whis training follows the room’s counter limit and remembers off across resets', () => {
  const { practice, labels, battle, tap } = training(0, 1);
  const label = () => {
    labels.length = 0;
    practice.draw();
    return labels.find((text) => text.startsWith('Counter '));
  };
  assert.equal(label(), 'Counter 7');
  battle.p[1].instinctHits = 6;
  tap('KeyC');
  assert.equal(label(), 'Counter off');
  assert.equal(battle.p[1].instinctHits, 0);
  tap('KeyV');
  assert.equal(label(), 'Counter off');
  tap('KeyC');
  assert.equal(label(), 'Counter 7');
  battle.balance318 = false;
  assert.equal(label(), 'Counter 5');
});

test('training labels Ki and Chakra consistently with the fight HUD', () => {
  for (const fighter of [0, 1, 2, 3, 4, 5]) {
    const { practice, labels, tap } = training(fighter);
    const meter = fighter === 1 ? 'Ki' : 'Chakra';
    practice.draw();
    assert.ok(labels.includes('Unlimited ' + meter));
    tap('KeyR');
    practice.draw();
    assert.ok(labels.includes('Normal ' + meter));
  }
});

test('the guide teaches the guard chords, recovery and each fighter’s meter', () => {
  const { guides } = training();
  const [keys, minato, whis, sasuke, itachi, obito, madara, routes] = guides;
  const pad = guides.at(-1);
  assert.ok(
    keys.rows.some(([label, p1, p2]) => /grab/i.test(label) && p1 === 'E+J' && p2 === '0+1'),
  );
  assert.ok(keys.rows.some(([label]) => /guard dash/i.test(label) && /Minato.*Sasuke/.test(label)));
  assert.ok(pad.rows.some(([label, , chord]) => /grab/i.test(label) && chord === 'RT+B'));
  assert.match(routes.tip, /tired/i);
  assert.match(JSON.stringify(whis), /\bKi\b/);
  for (const page of [minato, sasuke, itachi, obito, madara]) {
    assert.match(JSON.stringify(page), /\bChakra\b/);
    assert.doesNotMatch(JSON.stringify(page), /\bKi\b/);
  }
});

test('the guide and training timeline distinguish a lock-on dash from retreat', () => {
  const { guides, practice, labels, battle } = training();
  const pad = guides.at(-1);
  for (const [press, p1, p2, controller, title] of [
    ['chakraDash', 'M M K', '7 7 2', 'LB LB A', 'HOMING DASH'],
    ['chakraRetreat', 'M M S+K', '7 7 ↓+2', 'LB LB ↓+A', 'RETREAT'],
  ]) {
    assert.ok(guides[0].rows.some(([, one, two]) => one === p1 && two === p2));
    assert.ok(pad.rows.some(([, one, two]) => one === p1 && two === controller));
    battle.intro = 0;
    battle.p[0].set('idle');
    battle.p[0].cd = 0;
    battle.tick([{ press, dir: 0 }, { dir: 0 }]);
    labels.length = 0;
    practice.timeline();
    assert.equal(labels[1], title);
  }
});

test('selection, guide tabs and training names agree on Madara’s moves', () => {
  const { guides, pages, nextFighter, battle, practice, labels } = training(5);
  assert.equal(nextFighter(4, 1, 0), 5);
  assert.equal(nextFighter(0, -1, 1), 5);
  assert.equal(nextFighter(4, 1, 5), 0);
  assert.equal(guides.length, pages.length);
  const guide = guides[pages.indexOf('Madara')];
  assert.match(guide.heading, /Madara/);
  assert.match(guide.tip, /You and Sasuke/);
  for (const [mode, key, key2] of [
    ['fan', 'W+U', '↑+4'],
    ['step', 'S+U', '↓+4'],
    ['shot', 'U', '4'],
    ['super', 'I', '5'],
    ['barrage', 'W+I', '↑+5'],
    ['nova', 'S+I', '↓+5'],
  ]) {
    const [label] = guide.rows.find(([, left, right]) => left === key && right === key2);
    battle.p[0].set(mode);
    labels.length = 0;
    practice.timeline();
    assert.ok(label.toUpperCase().includes(labels[1]));
  }
  battle.p[0].set('repulse');
  labels.length = 0;
  practice.timeline();
  assert.equal(labels[1], 'ALMIGHTY PUSH');
  assert.ok(guide.rows.some(([name, key]) => name.includes('Almighty Push') && key === 'S+U'));
  assert.match(JSON.stringify(guides[pages.indexOf('Escapes')]), /Limbo Shift/);
});

test('training shows each meteor separately and marks recovery after the last impact', () => {
  const { practice, labels, battle } = training(5, 0);
  battle.intro = 0;
  battle.tick([{ press: 'nova', walk: true }, {}]);
  const caster = battle.p[0];
  assert.equal(caster.meteors.length, 3);
  for (const [tick, text] of [
    [25, 'Startup'],
    [28, 'Impact 1/3'],
    [36, 'Falling'],
    [41, 'Impact 2/3'],
    [54, 'Impact 3/3'],
    [60, 'Recovery'],
  ]) {
    for (let i = 0; i < 100 && (caster.t < tick || battle.stop); i++) battle.tick([{}, {}]);
    labels.length = 0;
    practice.timeline();
    assert.equal(labels.at(-1), text);
  }
});

test('training timeline distinguishes grab startup, misses, contact and recovery', () => {
  const { practice, labels, battle } = training();
  const [f] = battle.p;
  for (const [mode, tick, span, phase] of [
    ['grab', 9, 27, 'Startup'],
    ['grab', 10, 27, 'Active'],
    ['grab', 11, 27, 'Recovery'],
    ['caught', 22, 46, 'Grab connected'],
    ['throw', 40, 46, 'Grab connected'],
    ['guardDash', 8, 22, 'Guarded'],
    ['tired', 18, 42, 'Recovery'],
  ]) {
    labels.length = 0;
    f.set(mode);
    f.t = tick;
    practice.timeline();
    assert.ok(labels.includes(tick + ' / ' + span));
    assert.equal(labels.at(-1), phase);
  }
});

test('reset clears both the phase clock and the other arena in training', () => {
  const { controls, tap, wait, battle } = training(4);
  tap('KeyV');
  controls[0].down('KeyE', battle.p[0]);
  wait(12);
  assert.ok(battle.p[0].phaseTicks > 0);
  battle.realm = 287;
  tap('KeyV');
  assert.equal(battle.realm, 0);
  assert.equal(battle.p[0].phaseTicks, 0);
  wait(4);
  assert.equal(battle.p[0].phaseTicks, 0);
});

test('a phase fighter dummy can shoot and reset', () => {
  const { tap, wait, battle } = training(0, 4);
  tap('KeyV');
  tap('KeyT');
  wait(13);
  assert.ok(battle.shots.some((s) => s.type === 'lance'));
  tap('KeyV');
  assert.equal(battle.shots.length, 0);
});
