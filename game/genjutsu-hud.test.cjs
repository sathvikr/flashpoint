'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

// Paint each seat against the very same fighters. Record both the lettering
// and the lengths of the colored ribbons, so one cannot give away the other.
function match(caster, id) {
  const labels = [];
  const pen = new Proxy(
    { fillText: (s) => labels.push(s) },
    {
      get: (target, key) => target[key] ?? (() => pen),
    },
  );
  const canvas = () => ({ getContext: () => pen });
  const page = vm.createContext({
    document: { querySelector: canvas, createElement: canvas },
    Path2D: class {},
    Sound: { play() {} },
    pads: { active: [false, false] },
  });
  for (const file of ['battle.js', 'paint.js', 'gauges.js'])
    vm.runInContext(readFileSync(join(__dirname, file), 'utf8'), page, { filename: file });
  const b = new (vm.runInContext('Battle', page))(3, caster ? id : 2, 1, true, caster ? 2 : id);
  b.intro = 0;
  const opponent = 1 - caster;
  const sasuke = b.p[caster],
    victim = b.p[opponent];
  let hp, red, ki, guard;
  const ribbon = page.duelRibbon;
  page.duelRibbon = (x, y, width, ...rest) => {
    if (x === 94 && y === 40) [red, hp] = [hp, width];
    if (x === 94 && y === 60) ki = width;
    if (x === 86 && y === 73) guard = width;
    ribbon(x, y, width, ...rest);
  };
  const view = (viewer, fighter = opponent, kind = 3, pad = false) => {
    page.pads.active = [pad, pad];
    const before = structuredClone(b.p);
    const game = Object.assign(Object.create(b), { localSeat: viewer, kind });
    labels.length = 0;
    guard = undefined;
    page.duelSide(game, b.p[fighter], fighter, 0.5);
    assert.deepEqual(structuredClone(b.p), before);
    return { text: labels.join(' '), hp, red, ki, guard };
  };
  const clock = () => {
    labels.length = 0;
    page.duelClock(b, 0.5);
    return labels.join(' ');
  };
  return { b, sasuke, victim, view, opponent, clock };
}

for (const caster of [0, 1]) {
  const side = 'P' + (caster + 1) + ' Sasuke ';
  test(side + 'has a private choice row using the local player’s keys', () => {
    const { sasuke, victim, view, opponent } = match(caster, 3);
    victim.genjutsu = 319;
    sasuke.energy = 0;
    assert.match(
      view(caster, caster).text,
      /GENJUTSU +5.4s J PHANTOM CHIDORI S\+I FALSE SECURITY U SUPPRESSION/,
    );
    assert.doesNotMatch(view(opponent, caster).text, /5.4s|PHANTOM|SECURITY|SUPPRESSION/);
    assert.match(
      view(caster, caster, 1).text,
      caster
        ? /1 PHANTOM CHIDORI ↓\+5 FALSE SECURITY 4 SUPPRESSION/
        : /J PHANTOM CHIDORI S\+I FALSE SECURITY U SUPPRESSION/,
    );
    assert.match(
      view(caster, caster, 3, true).text,
      /B PHANTOM CHIDORI ↓\+Y FALSE SECURITY X SUPPRESSION/,
    );
    sasuke.set('hit');
    sasuke.stun = 8;
    sasuke.energy = 5;
    assert.doesNotMatch(view(caster, caster).text, /PHANTOM/);
    assert.match(view(caster, caster).text, /S\+U ESCAPE/);
  });

  test(
    side + 'can break Tsukuyomi on a pad, even at zero Chakra, without a competing choice prompt',
    () => {
      const { b, sasuke, victim, view } = match(caster, 3);
      sasuke.tsuku = 90;
      sasuke.energy = 0;
      sasuke.swapCD = 75;
      victim.genjutsu = 240;
      for (const kind of [3, 1]) {
        const text = view(caster, caster, kind, true).text;
        assert.match(text, /R3 BREAK TSUKUYOMI +1.5s/);
        assert.doesNotMatch(text, /PHANTOM CHIDORI|SECURITY|SUPPRESSION/);
      }
      delete victim.genjutsu;
      victim.falseSecurity = 90;
      assert.doesNotMatch(view(caster, caster).text, /FALSE SECURITY/);
      sasuke.tsuku = 0;
      assert.match(view(caster, caster).text, /FALSE SECURITY/);
      b.rinneganSight = false;
      sasuke.tsuku = 120;
      assert.doesNotMatch(view(caster, caster).text, /BREAK/);
    },
  );

  test(side + 'only drains the victim’s apparent HP after the phantom connects', () => {
    const { b, victim, view, opponent } = match(caster, 0);
    victim.hp = victim.red = 80;
    const normal = view(opponent);
    assert.match(normal.text, /S\+U SET SEAL/);
    victim.phantom = 72;
    const full = view(opponent);
    assert.match(full.text, /80 HP/);
    assert.doesNotMatch(full.text, /S\+U/);
    assert.equal(full.hp, normal.hp);
    victim.phantom -= 23;
    const hit = view(opponent);
    assert.ok(hit.hp < full.hp && hit.hp > 0 && hit.red === full.red);
    victim.phantom = 18;
    const down = view(opponent);
    assert.match(down.text, /\b1 HP/);
    assert.equal(down.hp, down.red);
    assert.match(view(caster, caster).text, /PHANTOM +0.3s/);
    assert.doesNotMatch(view(opponent, caster).text, /PHANTOM/);
    assert.equal(view(caster).hp, full.hp);
    assert.equal(view(caster, opponent, 1).hp, down.hp);
    assert.equal(view(caster, opponent, 2).hp, down.hp);
    b.clearGenjutsu(victim);
    assert.deepEqual(view(opponent), normal);
  });

  test(
    side + 'fools Whis’s star, Rewind prompt and Ki bar without changing either resource',
    () => {
      const { b, victim, view, opponent } = match(caster, 1);
      victim.instinctHits = 5;
      victim.energy = 31;
      victim.falseSecurity = 360;
      const tricked = view(opponent);
      assert.match(tricked.text, /S\+I REWIND +50 KI .*COUNTER +6\/7 .*KI 51/);
      assert.equal(tricked.ki, 357 * 0.51);
      assert.match(view(caster).text, /REWIND +31\/50 .*COUNTER +5\/7 .*KI 31/);
      assert.doesNotMatch(view(opponent, caster).text, /SECURITY/);
      assert.doesNotMatch(view(opponent, caster, 1).text, /SECURITY/);
      assert.match(view(caster, caster).text, /FALSE SECURITY +6.0s/);
      victim.instinctDown = true;
      victim.instinctHits = 1;
      victim.energy = 97;
      assert.match(view(opponent).text, /COUNTER +2\/7 .*KI 100/);
      b.clearGenjutsu(victim);
      assert.match(view(opponent).text, /COUNTER +1\/7 .*KI 97/);
      b.balance318 = false;
      assert.match(view(opponent).text, /COUNTER +1\/5 .*KI 97/);
      b.duelUpdate = false;
      assert.match(view(opponent).text, /COUNTER +1\/3 .*KI 97/);
    },
  );
}

test('the HUD keeps the correct resource name on both seats while charging', () => {
  for (const id of [0, 1, 2, 3, 4]) {
    for (const side of [0, 1]) {
      const { b, view } = match(id === 2 ? side : 1 - side, id === 2 ? 0 : id);
      const f = b.p[side];
      f.energy = 63;
      for (const mode of ['idle', 'charge']) {
        f.set(mode);
        for (const viewer of [0, 1]) {
          const { text } = view(viewer, side);
          assert.match(text, id === 1 ? /\bKI 63/ : /CHAKRA 63/);
          assert.doesNotMatch(text, id === 1 ? /CHAKRA/ : /\bKI\b/);
        }
      }
    }
  }
});

test('fatigue is visible to both players and the close grab cue uses local bindings', () => {
  for (const side of [0, 1]) {
    const { b, view, sasuke, victim, opponent } = match(side, 0);
    b.guardKit = true;
    victim.set('tired');
    sasuke.set('guard');
    for (const viewer of [0, 1]) assert.match(view(viewer, opponent).text, /TIRED/);
    assert.doesNotMatch(view(side, side).text, /GRAB/);
    victim.x = sasuke.x + 145;
    assert.match(view(side, side).text, /E\+J GRAB/);
    assert.doesNotMatch(view(opponent, side).text, /GRAB/);
    assert.match(view(side, side, 1).text, side ? /0\+1 GRAB/ : /E\+J GRAB/);
    assert.match(view(side, side, 3, true).text, /RT\+B GRAB/);
    victim.set('idle');
    assert.doesNotMatch(view(side, side).text, /GRAB/);
    assert.doesNotMatch(view(side, opponent).text, /TIRED/);
  }
});

test('the guard dash cue follows each grab’s reach and closes on a missed window', () => {
  const { b, view, sasuke, victim: minato } = match(1, 0);
  b.guardKit = true;
  for (const [guard, tired, seat, reach] of [
    [minato, sasuke, 0, 295],
    [sasuke, minato, 1, 204],
  ]) {
    guard.set('guardDash');
    tired.set('tired');
    guard.x = 0;
    tired.x = reach;
    assert.match(view(seat, seat).text, /E\+J GRAB/);
    tired.x++;
    assert.doesNotMatch(view(seat, seat).text, /GRAB/);
    tired.x = reach;
    guard.set('grab');
    assert.doesNotMatch(view(seat, seat).text, /GRAB/);
  }
});

test('False Security counts genuine and apparent landing sites only for Minato', () => {
  const { b, victim, view } = match(1, 0);
  victim.falseSecurity = 310;
  victim.falseBlades = [{ x: 30, z: 40 }];
  b.anchors = [{ owner: victim, x: 510, z: 100 }];
  b.shots = [{ owner: victim, id: 0 }];
  assert.match(view(0).text, /×3/);
  assert.match(view(1).text, /×2/);
  victim.set('hit');
  victim.stun = 8;
  b.anchors = [];
  assert.match(view(0).text, /×1 .*ESCAPE/);
  assert.match(view(1).text, /×0/);
  b.clearGenjutsu(victim);
  assert.doesNotMatch(view(0).text, /ESCAPE/);
});

test('Itachi sees phantom chakra and the associated crow escape prompt', () => {
  const { victim, view } = match(0, 3);
  victim.falseSecurity = 128;
  victim.energy = 4;
  victim.set('hit');
  victim.stun = 10;
  assert.match(view(1).text, /S\+U ESCAPE .*CHAKRA 24/);
  assert.match(view(0).text, /CHAKRA 4/);
});

test('Suppression identifies the sealed power for both seats and preserves normal guards', () => {
  for (const id of [0, 1, 3]) {
    const { b, victim, view } = match(0, id);
    b.anchors = [{ owner: victim, x: 510, z: 100 }];
    victim.suppressed = 240;
    victim.energy = 96;
    victim.guard = 15;
    victim.set('guard');
    for (const seat of [0, 1]) {
      const guarded = view(seat);
      assert.equal(guarded.guard, 96);
      assert.ok(guarded.text.includes(['WARP', 'INSTINCT', '', 'JUTSU'][id] + ' SEALED  4.0s'));
      assert.doesNotMatch(guarded.text, /COUNTER/);
      if (id === 1) assert.match(guarded.text, /REWIND +50 KI GUARD/);
    }
    victim.set('hit');
    victim.stun = 10;
    if (id === 1) {
      assert.doesNotMatch(view(1).text, /BARRIER|S\+U REPRISE/);
      b.history.push({ whisHP: 100 });
      b.sinceRewind = 1;
      victim.hp = 97;
      assert.match(view(1).text, /S\+U REPRISE/);
    } else assert.doesNotMatch(view(1).text, /ESCAPE/);
    b.clearGenjutsu(victim);
    assert.doesNotMatch(view(1).text, /SEALED/);
    assert.match(view(1).text, id === 1 ? /S\+U REPRISE/ : /ESCAPE/);
  }
});

test('the ground seal and usable S+U route stay separate from the planted weapon count', () => {
  for (const seat of [0, 1]) {
    const { b, view, sasuke, victim: m } = match(1 - seat, 0);
    const own = () => view(seat).text;
    const other = () => view(1 - seat).text;
    assert.match(own(), /S\+U SET SEAL/);
    assert.doesNotMatch(other(), /S\+U/);
    b.shots.push({ id: 0, owner: m, mode: 'shot', x: 20, z: 0, y: 125, vx: 20, vz: 0 });
    assert.match(own(), /S\+U CATCH/);
    m.x = sasuke.x - 128;
    assert.match(own(), /S\+U MARK/);
    b.shots.length = 0;
    m.set('hit');
    m.stun = 7;
    assert.match(own(), /S\+U MARK/);
    assert.doesNotMatch(own(), /ESCAPE/);
    sasuke.mark = true;
    assert.match(own(), /S\+U SET SEAL/);
    m.groundSeal = { x: m.x, z: m.z, seal: true, born: 0 };
    assert.match(own(), /×0 MARKED GROUND SEAL/);
    assert.doesNotMatch(own(), /S\+U/);
    m.groundSeal = { ...m.groundSeal, x: -1020 };
    assert.match(own(), /×0 MARKED GROUND SEAL S\+U ESCAPE/);
    assert.match(view(seat, seat, 1).text, seat ? /↓\+4 ESCAPE/ : /S\+U ESCAPE/);
    assert.match(view(seat, seat, 3, true).text, /↓\+X ESCAPE/);
    assert.doesNotMatch(other(), /ESCAPE/);
    m.set('idle');
    m.stun = 0;
    assert.match(own(), /S\+U RETURN/);
    m.suppressed = 100;
    assert.doesNotMatch(own(), /GROUND SEAL|S\+U/);
    m.suppressed = 0;
    b.escapeKit = false;
    assert.doesNotMatch(own(), /GROUND SEAL|S\+U/);
  }
});

test('Minato keeps his mark without a disabled slash prompt under suppression', () => {
  const { b, sasuke, victim, view } = match(0, 0);
  sasuke.mark = true;
  sasuke.x = 0;
  victim.x = 118;
  victim.suppressed = 240;
  const { text } = view(1);
  assert.match(text, /MARKED/);
  assert.doesNotMatch(text, /SLASH/);
  b.clearGenjutsu(victim);
  assert.match(view(1).text, /U SLASH/);
});

for (const seat of [0, 1]) {
  test(
    'P' + (seat + 1) + ' sees the same HP bar, number and delayed trace as a genuine hit',
    () => {
      const fake = match(seat, 3);
      const real = match(seat, 3);
      const view = (g, viewer, kind) => g.view(viewer, seat, kind);
      const full = view(fake, seat, 3);
      fake.b.conceal(fake.victim);
      for (const g of [fake, real]) {
        g.victim.set('heavy');
        g.b.strike(g.victim, g.sasuke, g.victim.move, 'heavy');
      }
      assert.equal(fake.sasuke.hp, 100);
      assert.equal(real.sasuke.hp, 96.7);
      for (const kind of [0, 1, 2, 3]) {
        for (const viewer of [0, 1]) {
          const hit = view(fake, viewer, kind);
          assert.match(hit.text, /97 HP/);
          assert.equal(hit.hp, view(real, viewer, kind).hp);
          assert.equal(hit.red, full.red);
        }
      }
      for (let t = 0; t < 32; t++) {
        for (const g of [fake, real]) g.b.control(g.sasuke, g.victim, { dir: 0 }, false);
      }
      const delayed = view(fake, seat, 3);
      assert.ok(delayed.red < full.red && delayed.red > delayed.hp);
      assert.equal(delayed.red, view(real, seat, 3).red);
      fake.b.reveal(fake.victim, fake.sasuke);
      const restored = view(fake, seat, 3);
      assert.match(restored.text, /100 HP/);
      assert.equal(restored.hp, full.hp);
      assert.equal(restored.red, full.red);
      fake.sasuke.hp = 2;
      fake.b.conceal(fake.victim);
      fake.b.strike(fake.victim, fake.sasuke, [0, 0, 0, 0, 15], 'heavy');
      assert.match(view(fake, seat, 3).text, /\b1 HP/);
      assert.equal(fake.sasuke.hp, 2);
    },
  );
}

for (const side of [0, 1]) {
  test('Almighty Push uses the owner’s controls and independent timer in seat ' + side, () => {
    const { b, view, victim: f } = match(1 - side, 5);
    assert.doesNotMatch(view(side).text, /S\+U PUSH/);
    f.set('hit');
    f.stun = 15;
    f.limboCD = 220;
    assert.match(view(side).text, /S\+U PUSH/);
    assert.match(view(side, side, 3, true).text, /↓\+X PUSH/);
    assert.match(view(side, side, 1).text, side ? /↓\+4 PUSH/ : /S\+U PUSH/);
    f.set('guard');
    assert.match(view(side).text, /S\+U PUSH/);
    f.energy = 14;
    assert.match(view(side).text, /PUSH +14\/15/);
    f.energy = 15;
    f.pushCD = 60;
    assert.match(view(side).text, /PUSH +1\.0s/);
    assert.doesNotMatch(view(1 - side).text, /PUSH/);
    assert.doesNotMatch(view(side).text, /S\+U PUSH/);
    b.limboPressure = false;
    assert.doesNotMatch(view(side).text, /PUSH/);
  });

  test('Limbo count, timers and escape prompts stay on the owner’s HUD in seat ' + side, () => {
    const { b, view, victim: f } = match(1 - side, 5);
    const baseline = view(1 - side);
    assert.match(view(side).text, /W\+U +LIMBO/);
    assert.match(view(1 - side, 1 - side).text, /RINNEGAN/);
    f.limbo = [{ life: 720 }, { life: 720 }];
    assert.match(view(side).text, /LIMBO ×2 +12\.0s S\+U +SHIFT/);
    f.limbo.push({ life: 720 }, { life: 720 });
    assert.match(view(side).text, /LIMBO ×4 +12\.0s S\+U +SHIFT/);
    assert.deepEqual(view(1 - side), baseline);
    f.shiftCD = 90;
    assert.match(view(side).text, /SHIFT +1\.5s/);
    f.set('hit');
    f.stun = 8;
    assert.doesNotMatch(view(side).text, /ESCAPE/);
    f.shiftCD = 0;
    f.energy = 4;
    assert.match(view(side).text, /SHIFT +4\/5/);
    assert.doesNotMatch(view(side).text, /ESCAPE/);
    f.energy = 5;
    assert.match(view(side).text, /S\+U ESCAPE/);
    assert.match(view(side, side, 3, true).text, /↓\+X ESCAPE/);
    assert.match(view(side, side, 1).text, side ? /↓\+4 ESCAPE/ : /S\+U ESCAPE/);
    b.realm = 240;
    assert.doesNotMatch(view(side).text, /ESCAPE|SHIFT/);
    b.realm = 0;
    f.suppressed = 200;
    assert.match(view(side).text, /LIMBO SEALED/);
    assert.doesNotMatch(view(side).text, /ESCAPE|SHIFT/);
    f.suppressed = 0;
    f.limbo.length = 0;
    f.limboCD = 360;
    assert.match(view(side).text, /LIMBO +6\.0s/);
    assert.doesNotMatch(view(1 - side).text, /6\.0s|SHIFT|ESCAPE/);
    f.limboCD = 0;
    assert.match(view(side).text, /LIMBO +5\/25/);
  });

  test('only trips have a timer and cooldown, no E meter on seat ' + side, () => {
    const { b, view, clock, victim: f } = match(1 - side, 4);
    const baseline = view(1 - side);
    f.phaseTicks = 450;
    assert.equal(view(side).guard, undefined);
    assert.equal(baseline.guard, undefined);
    assert.match(view(side).text, /PHASED/);
    assert.deepEqual(view(1 - side), baseline);
    f.phaseTicks = 0;
    f.riftAxis = { x: 1, z: 0, face: f.side };
    f.riftEscape = 300;
    assert.match(view(side).text, /S\+U +EXIT/);
    assert.match(clock(), /SOLO KAMUI +5\.0s/);
    delete f.riftAxis;
    f.riftEscape = 0;
    b.realm = 900;
    assert.match(clock(), /KAMUI DIMENSION +15\.0s/);
    assert.match(view(side).text, /W\+I +RETURN/);
    f.set('hit');
    f.stun = 14;
    assert.doesNotMatch(view(side).text, /S\+U ESCAPE/);
    b.realm = 0;
    f.kamuiCD = 145;
    assert.match(view(side).text, /RIFT +2\.5s/);
    assert.doesNotMatch(view(side).text, /S\+U ESCAPE/);
    f.kamuiCD = 0;
    assert.match(view(side).text, /S\+U ESCAPE/);
    f.suppressed = 60;
    assert.equal(view(side).guard, 128);
  });
  test('legacy phase timer and meter stay private on seat ' + side, () => {
    const { b, view, victim: f } = match(1 - side, 4);
    b.kamuiUpdate = false;
    const baseline = view(1 - side);
    assert.doesNotMatch(baseline.text, /undefined|NaN|CHAKRA .*KI/);
    assert.match(baseline.text, /CHAKRA 50/);
    f.phaseTicks = 150;
    const own = view(side);
    assert.match(own.text, /KAMUI +2.5s/);
    assert.equal(own.guard, 64);
    assert.deepEqual(view(1 - side), baseline);
    const shared = view(0, side, 1);
    assert.doesNotMatch(shared.text, /2.5s/);
    assert.equal(shared.guard, 128);
    f.phaseTicks = 0;
    b.realm = 250;
    assert.match(view(side).text, /W\+I +RETURN/);
    assert.match(view(side, side, 3, true).text, /↑\+Y +RETURN/);
    f.set('hit');
    f.stun = 14;
    f.energy = 10;
    assert.match(view(side).text, /S\+U ESCAPE/);
    b.realm = 0;
    assert.doesNotMatch(view(side).text, /S\+U ESCAPE/);
    f.suppressed = 60;
    assert.match(view(side).text, /KAMUI SEALED/);
  });
}
