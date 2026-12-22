'use strict';
const root = document.querySelector('main');
const modes = ['Single Battle', 'Local Versus', 'Online Versus', 'Training', 'Cinema', 'Controls'];
const modeIndex = [0, 1, 3, 2];
const arenas = ['Cypress Falls', 'Fire Court'];
let arenaIndex = 0;
const difficulties = ['Easy', 'Normal', 'Hard'];
const pages = ['Controls', ...names, 'Routes', 'Escapes', 'Gamepad'];
function nextFighter(id, dir, excluded, count = names.length) {
  do {
    id = (id + dir + count) % count;
  } while (id === excluded);
  return id;
}
let screenName = 'main',
  slot = 0,
  kind = 0,
  choice = 0,
  rival = 1,
  level = 1,
  battle,
  t = 0,
  muted = false,
  ready = false,
  regions = [],
  last = 'main',
  menuTicks = 0,
  fightSubframe = 0;
const menuOptions = (name = screenName) =>
  ({
    main: modes,
    select:
      kind === 0
        ? ['Fighter', 'Rival', 'Difficulty', 'Arena', 'Start Battle']
        : ['Fighter', 'Rival', 'Arena', kind === 1 ? 'Start Battle' : 'Start Training'],
    pause: ['Resume', 'Restart', 'Controls', 'Main Menu'],
    results: ['Rematch', 'Change Fighter', 'Main Menu'],
    help: pages,
  })[name] || [];
function openScreen(name, sel = 0) {
  menuTicks = screenName === 'pause' && name === 'fight' ? 20 : 0;
  screenName = name;
  practice.dirty = true;
  slot = sel;
  regions = [];
  clearControls();
  surface.style.cursor = 'default';
  if (name === 'main') Sound.music('menu');
  if (name === 'movie') {
    Film.start();
    Sound.music('battle');
  }
}
function begin() {
  practice.reset();
  battle = new Battle(kind, choice, level, false, rival);
  openScreen('fight');
  Sound.music('battle');
}
// This menu exists only on the victim's display. Real connection and
// leave prompts always take precedence. Local versus has a shared display.
function pauseIllusion() {
  if (screenName !== 'fight' || battle.ending || kind === 1) return 0;
  if (kind === 3 && (Online.leaving || Online.session?.match?.stalled)) return 0;
  return battle.p[battle.localSeat ?? 0].mindPause;
}
function back() {
  if (pauseIllusion()) return;
  Sound.play('back');
  if (screenName === 'online' || (screenName === 'fight' && kind === 3)) return Online.back();
  switch (screenName) {
    case 'fight':
      openScreen('pause');
      break;
    case 'movie':
      Film.stop();
      openScreen('main', 4);
      break;
    case 'pause':
      openScreen('fight');
      break;
    case 'results':
    case 'select':
      openScreen('main', modeIndex[kind]);
      break;
    case 'help':
      openScreen(last, last === 'pause' ? 2 : 5);
      break;
  }
}
function confirm() {
  Sound.play('select');
  if (screenName === 'main') {
    if (slot === 2) return Online.enter();
    if (slot < 4) {
      kind = modeIndex.indexOf(slot);
      if (rival === choice) rival = choice === 0 ? 1 : 0;
      openScreen('select', menuOptionsForStart());
    } else if (slot === 4) openScreen('movie');
    else {
      last = 'main';
      openScreen('help');
    }
  } else if (screenName === 'select') {
    if (slot === menuOptionsForStart()) begin();
    else change(1);
  } else if (screenName === 'pause') {
    if (!slot) openScreen('fight');
    else if (slot === 1) begin();
    else if (slot === 2) {
      last = 'pause';
      openScreen('help');
    } else openScreen('main', modeIndex[kind]);
  } else if (screenName === 'results') {
    if (!slot) begin();
    else if (slot === 1) openScreen('select', menuOptionsForStart());
    else openScreen('main', modeIndex[kind]);
  } else if (screenName === 'movie') Film.toggle();
  else if (screenName === 'help') slot = (slot + 1) % pages.length;
}
function menuOptionsForStart() {
  return menuOptions('select').length - 1;
}
function change(dir) {
  if (screenName === 'help') {
    slot = (slot + pages.length + dir) % pages.length;
    Sound.play('move');
  } else if (screenName === 'select') {
    if (slot === menuOptionsForStart() - 1)
      arenaIndex = (arenaIndex + dir + arenas.length) % arenas.length;
    else if (slot === 2 && kind === 0) level = (level + dir + 3) % 3;
    else if (slot === 1) rival = nextFighter(rival, dir, choice);
    else {
      const next = nextFighter(choice, dir);
      if (next === rival) rival = choice;
      choice = next;
    }
    Sound.play('move');
  }
}
function full() {
  if (document.fullscreenElement) document.exitFullscreen();
  else root.requestFullscreen?.().catch(() => {});
}
function toggleMute() {
  muted = !muted;
  Sound.mute(muted);
}
function input(k, source = k) {
  if (!ready) return;
  if (screenName === 'online') return Online.input(k);
  if (k === 'KeyN') return toggleMute();
  if (kind === 3 && screenName === 'fight' && Online.leaving) {
    if (k === 'Enter') Online.leave();
    else if (k === 'Escape' || k === 'KeyP') Online.back();
    return;
  }
  if (k === 'KeyF') {
    full();
    return;
  }
  if (pauseIllusion()) {
    // A single step can land precisely on the false pause.
    if (kind === 2 && practice.frozen && (k === 'Space' || k === 'Period')) practice.input(k);
    else controls[0].down(k, battle.p[battle.localSeat ?? 0], source, t);
    return;
  }
  if (k === 'Escape' || k === 'Backspace' || k === 'KeyP') {
    back();
    return;
  }
  if (screenName === 'fight') {
    if (kind === 2 && practice.input(k)) return;
    for (let i = 0; i < (kind === 1 ? 2 : 1); i++) {
      const f = battle.p[kind === 3 ? battle.localSeat : i];
      controls[i].down(
        k,
        f,
        source,
        t,
        heading(i),
        battle.gravityKit,
        battle.mirrorUpdate,
        battle.guardKit,
        battle.comboDash,
      );
    }
    return;
  }
  const n = menuOptions().length;
  if (['Enter', 'Space', 'KeyJ'].includes(k)) confirm();
  else if (n && ['KeyS', 'ArrowDown', 'KeyW', 'ArrowUp'].includes(k)) {
    slot = (slot + n + (['KeyW', 'ArrowUp'].includes(k) ? -1 : 1)) % n;
    Sound.play('move');
  } else if (['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(k))
    change(['KeyA', 'ArrowLeft'].includes(k) ? -1 : 1);
}
function code(e) {
  if (e.code.startsWith('Numpad'))
    return e.code === 'NumpadEnter' ? 'Enter' : e.code.replace('Numpad', 'Digit');
  if (kind !== 1 && screenName === 'fight' && e.code.startsWith('Arrow'))
    return keys[0][keys[1].indexOf(e.code)];
  return e.code;
}
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  Sound.unlock();
  if (e.repeat) return;
  const key = code(e);
  const seat = kind === 1 && screenName === 'fight' && keys[1].includes(key) ? 1 : 0;
  pads.active[seat] = false;
  input(key, e.code);
});
window.addEventListener('keyup', (e) => {
  for (const control of controls) control.up(e.code);
});
window.addEventListener('paste', (e) => {
  if (screenName === 'online') {
    e.preventDefault();
    Online.paste(e.clipboardData.getData('text/plain'));
  }
});
window.addEventListener('copy', (e) => {
  const invite = Online.copyText();
  if (invite) {
    e.preventDefault();
    e.clipboardData.setData('text/plain', invite);
    Online.copied();
  }
});
window.addEventListener('pagehide', () => Online.session?.close());
window.addEventListener('blur', () => {
  clearControls();
  if (screenName === 'fight' && kind !== 3) openScreen('pause');
  if (screenName === 'movie') Film.pause();
});
function point(e) {
  const r = surface.getBoundingClientRect();
  return [((e.clientX - r.left) * 1280) / r.width, ((e.clientY - r.top) * 720) / r.height];
}
function at(e) {
  const [x, y] = point(e);
  return regions.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y < r.y + r.h);
}
surface.onpointermove = (e) => {
  const r = at(e);
  surface.style.cursor = r ? 'pointer' : 'default';
  if (r && r.i >= 0 && r.i !== slot) {
    slot = r.i;
    Sound.play('move');
  }
};
surface.onpointerdown = (e) => {
  if (!ready) return;
  Sound.unlock();
  pads.active[0] = false;
  const r = at(e);
  if (r) {
    if (r.i >= 0) slot = r.i;
    r.fn ? r.fn() : screenName === 'online' ? Online.input('Enter') : confirm();
  }
};
function region(x, y, w, h, i, fn) {
  regions.push({ x, y, w, h, i, fn });
}
function hints(list) {
  rect(0, 632, 1280, 88, shade(0, 632, 0, 720, ['#02091800', '#030713e6', '#030713ff']));
  let x = 57;
  for (const [binding, label, fn] of list) {
    const key = pads.active[0]
      ? { Enter: 'A', Space: 'A', Esc: 'B', P: 'Menu' }[binding] || binding
      : binding;
    const w = 12 + Math.max(14, key.length * 9);
    poly('#ffffff40', x - 2, 668, x + w + 4, 668, x + w, 693, x - 6, 693);
    poly(paper, x, 669, x + w + 2, 669, x + w - 2, 691, x - 4, 691);
    txt(key, x + w / 2 - 1, 681, 14, black, 'center', plain);
    txt(label, x + w + 10, 681, 16, paper, 'left', plain, 2);
    const width = w + label.length * 8.7 + 27;
    if (fn) region(x - 8, 659, width, 45, -1, fn);
    x += width + 15;
  }
}
function menuList(x, y, items, w = 360, gap = 58, interactive = true) {
  items.forEach((s, i) => {
    const hot = i === (interactive ? slot : 0),
      yy = y + i * gap;
    if (hot) {
      c.save();
      c.translate(x, yy);
      c.rotate(-0.023);
      brush(-45, -23, w + 21, 50, '#bc3112');
      brush(
        -58,
        -26,
        w + 35,
        49,
        shade(0, 0, 1, 0, ['#ff7626', '#ffca36', '#f7980ee6', '#ff8d1000']),
      );
      const xx = -39 + Math.sin(t / 10) * 4;
      poly(black, xx, -9, xx + 21, 0, xx, 9, xx + 5, 0);
      poly(black, xx - 7, -6, xx - 2, 0, xx - 7, 6, xx - 11, 0);
      c.restore();
    }
    txt(
      s,
      x + (hot ? 14 : 0),
      yy,
      hot ? 36 : 30,
      hot ? black : paper,
      'left',
      brushTitle,
      hot ? 0 : 5,
      0.015,
    );
    if (interactive) region(x - 40, yy - gap * 0.48, w + 20, gap * 0.96, i);
  });
}
function title() {
  const z = 1.018 + 0.009 * Math.sin(t / 140);
  c.drawImage(image.cover, 865 * (1 - z), 348 * (1 - z), 1280 * z, 720 * z);
  rect(0, 0, 665, 720, shade(0, 0, 665, 0, ['#020713bb', '#040a18ab', '#00061500']));
  glow(875, 476, 162, '#37acff', 0.17 + 0.12 * Math.sin(t * 0.11));
  mote(t, 82, '#f9ac47', 3);
  c.save();
  c.translate(48, 78);
  c.rotate(-0.045);
  c.drawImage(image.logo, -16, -5, 526, 176);
  c.restore();
  txt(names.join('  /  ').toUpperCase(), 287, 252, 16, paper, 'center', plain, 3);
  menuList(90, 314, modes, 361, 55);
  hints([
    ['↑↓', 'Select'],
    ['Enter', 'Confirm', confirm],
    ['F', 'Fullscreen', full],
    ['N', muted ? 'Unmute' : 'Mute', toggleMute],
  ]);
}
// Keep the two choices visible while the full rig previews the active row.
function selectScreen() {
  const featured = slot === 1 ? rival : choice;
  const time = t + carry * 0.06;
  const beat = 0.5 + 0.5 * Math.sin(time * 0.077);
  const hue = colors[featured];
  Stage.portrait(featured, time);
  mote(time, 47, hue, 8);
  rect(
    0,
    0,
    734,
    720,
    shade(0, 0, 711, 120, ['#030613ff', '#08102afc', '#0b1023ed', '#0911279e', '#0b101b00']),
  );
  // The title and footer bracket the menu in two matching nib strokes.
  c.save();
  c.translate(67, 84);
  c.rotate(-0.038);
  brush(-70, -23, 500, 77, shade(0, 0, 1, 0, ['#060712e0', '#0910259d', '#06071200']));
  brush(-72, 46, 503, 7, shade(0, 0, 1, 0, ['#9f1a21', '#ff8731', '#ffcd5a']), 11);
  ribbon(-38, 44, -0.005, 493, 2, paper);
  txt(modes[modeIndex[kind]], 0, -1, 53, paper, 'left', brushTitle, 7, 0.035);
  c.restore();
  const labels = [
    'PLAYER 1',
    kind === 0 ? 'CPU RIVAL' : kind === 1 ? 'PLAYER 2' : 'TRAINING DUMMY',
    'DIFFICULTY',
  ];
  const opts = menuOptions();
  const go = opts.length - 1;
  for (let i = 0; i < go; i++) {
    const hot = i === slot,
      fighter = i < 2;
    const id = i ? rival : choice;
    const location = i === go - 1;
    const y = go === 4 ? 180 + i * 90 : 205 + i * 110;
    const x = 74 + (hot ? 9 : 0);
    const accent = fighter ? colors[id] : gold;
    c.save();
    c.translate(x, y);
    if (hot) {
      brush(-66, -38, 497, 84, '#a22c18', 9);
      brush(-68, -42, 499, 84, shade(0, 0, 1, 0, ['#ff6c26', '#ffd761', '#ffb32c', '#fa5e0c']), 12);
      ribbon(-65, -38, -0.008, 412 + beat * 55, 1.7, paper);
      poly(paper, -62, -16, -43, 0, -62, 16, -54, 0);
    } else {
      brush(-60, -41, 492, 84, shade(0, 0, 1, 0, ['#1d2748d9', '#202940dd', '#0e162e6f']), i + 21);
      ribbon(-29, 43, -0.009, 432, 1.25, accent + '99');
    }
    if (fighter) {
      c.save();
      c.translate(-33, -53);
      duelMedallion({ id, assistCD: 0 }, 1, hot ? beat : 0);
      c.restore();
    } else if (location) {
      c.save();
      c.beginPath();
      c.arc(24, 0, 32, 0, 2 * pi);
      c.clip();
      const scene = arenaIndex ? image.arena : image.summits;
      c.drawImage(scene, scene.width * 0.16, 0, scene.height, scene.height, -9, -33, 66, 66);
      c.lineWidth = 5;
      c.strokeStyle = hot ? black : gold;
      c.stroke();
      c.restore();
    } else {
      // Three ascending lacquered stripes show the CPU setting.
      for (let j = 0; j < 3; j++) {
        const u = 6 + j * 14,
          h = 16 + j * 9;
        const active = j <= level;
        poly(
          active ? (hot ? black : gold) : hot ? '#91451a77' : '#3f516c',
          u - 4,
          18,
          u + 6,
          18,
          u + 10,
          18 - h,
          u,
          18 - h,
        );
      }
    }
    txt(location ? 'ARENA' : labels[i], 93, -19, 14, hot ? '#672513' : accent, 'left', plain);
    txt(
      fighter ? names[id] : location ? arenas[arenaIndex] : difficulties[level],
      91,
      11,
      location ? 26 : 32,
      hot ? black : paper,
      'left',
      brushTitle,
      hot ? 0 : 4,
      0.04,
    );
    for (const side of [-1, 1]) {
      const a = 341 + side * (35 + (hot ? beat * 3 : 0));
      c.save();
      c.translate(a, 0);
      c.scale(side, 1);
      poly(hot ? black : paper, -10, -14, 11, 0, -10, 14, -4, 0);
      c.restore();
      region(x + a - 31, y - 39, 62, 78, i, () => change(side));
    }
    region(x - 60, y - 44, 480, 88, i);
    c.restore();
  }
  const ready = slot === go;
  c.save();
  c.translate(245, 548);
  c.rotate(-0.031);
  brush(-236, -36, 492, 81, ready ? '#9c121d' : '#080b1d', 44);
  brush(
    -240,
    -41,
    498,
    82,
    ready
      ? shade(0, 0, 1, 0, ['#ff7227', '#ffd342', '#ffad22', '#ff6124'])
      : shade(0, 0, 1, 0, ['#284566', '#1d3156', '#122543']),
    38,
  );
  if (ready) {
    ribbon(-201, -36, -0.006, 390 + beat * 52, 2, '#fffaaf');
    glow(-191 + beat * 4, 0, 49, '#fff08f', 0.31);
  }
  for (let i = 0; i < 2; i++) {
    const x = -188 + 16 * i + (ready ? 6 * beat : 0);
    poly(ready ? black : gold, x, -14, x + 18, 0, x, 14, x + 6, 0);
  }
  txt(
    opts[go],
    15,
    -5,
    ready ? 42 : 38,
    ready ? black : paper,
    'center',
    brushTitle,
    ready ? 0 : 4,
    0.04,
  );
  c.restore();
  region(24, 501, 493, 92, go, confirm);
  txt(
    kind === 2 ? 'Unlimited ' + meterName(choice) : 'First to two rounds',
    244,
    608,
    17,
    '#bccce2',
    'center',
    plain,
    3,
  );

  c.save();
  c.translate(901, 571);
  c.rotate(-0.055);
  const label = fighterNames[featured];
  brush(
    -316,
    -38,
    635,
    85,
    shade(0, 0, 1, 0, ['#0809181c', '#040718fa', '#050719', '#040718fb', '#04071824']),
    51,
  );
  brush(-279, 38, 531, 7, hue, 10);
  ribbon(-241, 42, -0.027, 568, 2, paper);
  txt(label, 0, -4, 49, paper, 'center', brushName, 6, 0.04);
  txt(
    [
      'Flying Raijin   /   Rasengan',
      'Ultra Instinct   /   Divine Light',
      'Rinnegan   /   Amenotejikara',
      'Genjutsu   /   Tsukuyomi',
      'Kamui   /   Wood Style',
      'Limbo   /   Heavenfall',
    ][featured],
    0,
    67,
    24,
    hue,
    'center',
    display,
    5,
    0.09,
  );
  c.restore();
  hints([
    ['↑↓', 'Select'],
    ['← →', 'Change'],
    ['Enter', 'Confirm', confirm],
    ['Esc', 'Back', back],
  ]);
}
const guides = [
  {
    heading: 'Action',
    rows: [
      ['Approach / back away', 'W / S', '↑ / ↓'],
      ['Sidestep left / right', 'A / D', '← / →'],
      ['Defend  ·  hold while moving', 'E', '0'],
      ['Guard dash  ·  Minato, Sasuke or ' + names[5], 'E then WASD', '0 then Arrows'],
      ['Grab  ·  beats normal guards up close', 'E+J', '0+1'],
      ['Charge  ·  double-tap for a brighter aura', 'M', '7'],
      ['Attack  ·  tap as each strike lands', 'J', '1'],
      ['Launcher / heavy strike', 'W+J / S+J', '↑+1 / ↓+1'],
      ['Jump  ·  tap again in the air', 'K', '2'],
      ['Dash / Retreat  ·  aim with left or right', 'L / S+L', '3 / ↓+3'],
      ['Homing dash / combo reset  ·  10 Chakra or Ki', 'M+K', '7+2'],
      ['Zigzag retreat  ·  10 Chakra or Ki', 'M+S+K', '7+↓+2'],
      ['Technique  ·  varies by fighter', 'U', '4'],
      ['Special  ·  hold W or S for other moves', 'I', '5'],
      ['Echo assist  ·  recharges in 6 seconds', 'O', '6'],
    ],
    tip: 'Use M+K during a combo to chase an escape and reset fatigue. Tap J to start a new string. Online uses Player 1 keys.',
  },
  {
    heading: 'Minato Namikaze',
    rows: [
      ['Palm seal  ·  close', 'U', '4', 'Mark a rival without damage. Temporal Do-Over clears it.'],
      ['Warp slash  ·  close', 'U', '4', 'Tap twice to seal and slash. Once marked, tap once.'],
      [
        'Throw kunai  ·  far',
        'U',
        '4',
        'Tap S+U to catch a safe throw in flight. Misses plant a blade.',
      ],
      ['Kunai spread', 'W+U', '↑+4', 'Plant five blades for 30s. Recover on frame 32.'],
      [
        'Flying Raijin  ·  escape',
        'S+U',
        '↓+4',
        'Warp to the farthest safe blade or ground seal. Hold E to preview.',
      ],
      [
        'Flying Raijin  ·  no destination',
        'S+U',
        '↓+4',
        'Mark a nearby rival or set a reusable seal at your feet.',
      ],
      ['Dash / Warp', 'W+L', '↑+3', 'Dash normally or warp behind a marked rival.'],
      [
        'Rasengan  ·  50 Chakra',
        'I',
        '5',
        'Flash to the planted kunai closest to your rival and strike.',
      ],
      [
        'Flash Dance  ·  3 Chakra per slash',
        'W+I',
        '↑+5',
        'Hold for 3 HP per cut. Dodges and Itachi’s E return a blade once.',
      ],
      [
        'Yellow Flash  ·  50 Chakra',
        'W+I',
        '↑+5',
        'With a mark and no planted blades, chain four strikes.',
      ],
      ['Rasengan Drop  ·  50 Chakra', 'S+I', '↓+5', 'Warp above the mark and strike downward.'],
    ],
    tip: 'W+I wins clashes. Instinct, Kamui and Itachi’s E lose 12 extra energy per slash. Release to stop or tap J to follow.',
  },
  {
    heading: 'Whis',
    rows: [
      ['Ultra Instinct', 'E', '0', 'Hold for 1.2 Ki/s. Pay 8 Ki per fresh dodge. E+J grabs.'],
      [
        'Seventh-hit counter',
        'Auto',
        'Auto',
        'Counter the seventh hit for 1.54 HP. Only clean hits count.',
      ],
      ['Light orb', 'U', '4', 'Send a single orb at your rival.'],
      ['Orb spread', 'W+U', '↑+4', 'Fire three orbs to cover a sidestep.'],
      ['Angel Barrier', 'S+U', '↓+4', 'Block one hit or reflect a shot for 2s. Recharges in 6s.'],
      ['Divine Light  ·  50 Ki', 'I', '5', 'Fire a long-range beam.'],
      [
        'Pillar of Light  ·  50 Ki',
        'W+I',
        '↑+5',
        'Place a stationary four-hit column at your rival’s feet.',
      ],
      [
        `Temporal Do-Over  ·  ${REWIND_COST} Ki`,
        'S+I',
        '↓+5',
        'Return a rival to their position 3 seconds ago, even from knockdown.',
      ],
    ],
    tip: `Rewind dispels illusions, crows, seals and enemy shots. Whis stays put. Wait for Tsukuyomi to end before rewinding.`,
  },
  {
    heading: 'Sasuke Uchiha',
    rows: [
      ['Susanoo Crush  ·  grab', 'E+J', '0+1', 'Lift your rival in a skeletal hand and squeeze.'],
      ['Lightning Shuriken', 'U', '4', 'Hit or miss, the blade stays down for 7 seconds.'],
      [
        `Universal Pull  ·  ${KI_COST.pull} Chakra`,
        'W+U',
        '↑+4',
        'Draw in a rival at midrange. Tap attack as they slide in.',
      ],
      [
        `Amenotejikara  ·  ${SWAP_COST} Chakra`,
        'S+U',
        '↓+4',
        'Swap, then tap attack to chase. The delayed cut deals 2.09 HP.',
      ],
      [
        `Object swap  ·  self / rival  ·  ${SWAP_COST} Chakra`,
        'E+U / E+I',
        '0+4 / 0+5',
        'Trade places with a blade or orb, even during a combo.',
      ],
      [
        'Amaterasu  ·  25 Chakra',
        'S+O',
        '↓+6',
        'Set the ground under your rival ablaze for five seconds.',
      ],
      [
        'Chidori  ·  50 Chakra',
        'I',
        '5',
        'Drive through the gap with lightning in your left hand.',
      ],
      [
        'Rinnegan Barrage  ·  50 Chakra',
        'W+I',
        '↑+5',
        'Trade places between four successive strikes.',
      ],
      [
        'Genjutsu  ·  50 Chakra',
        'S+I',
        '↓+5',
        'Land the gaze, then pick one illusion within six seconds.',
      ],
      [
        'Susanoo  ·  75 Chakra',
        'W+O',
        '↑+6',
        'Summon the armored guardian for two crushing blows.',
      ],
      [
        'Kirin  ·  50 Chakra',
        'E+O',
        '0+6',
        'Land Great Fire Assault first. Call lightning within six seconds.',
      ],
      [
        'Break Tsukuyomi  ·  free',
        'Q',
        '8',
        'Tap once after Itachi traps you. On a controller, click R3.',
      ],
    ],
    tip: 'Rinnegan reveals Limbo. After Genjutsu, use J for Phantom Chidori, S+I for False Security or U for Suppression.',
  },
  {
    heading: 'Itachi Uchiha',
    rows: [
      [
        'Crow Ambush  ·  grab',
        'E+J',
        '0+1',
        'Vanish into crows and strike from behind if there’s room.',
      ],
      [
        'Genjutsu  ·  hold  ·  1.5 Chakra per second',
        'E',
        '0',
        'Steer Itachi. At range, the double restores 10 Chakra per second.',
      ],
      ['Jab and kick', 'J J', '1 1', 'Deal 1.76 HP, then 2.2 HP. Tap attack again for a kunai cut.'],
      ['Shuriken', 'U', '4', 'Throw a single blade.'],
      ['Shuriken spread', 'W+O', '↑+6', 'Cover a sidestep with ricocheting blades.'],
      [
        'Mirror Genjutsu  ·  15 Chakra',
        'W+U',
        '↑+4',
        'Vanish for 0.8s. Hits on the copy reflect half damage.',
      ],
      [
        'Crow flight  ·  20 Chakra',
        'S+U',
        '↓+4',
        'Escape a combo. Fly with movement keys. Repeat to land.',
      ],
      ['Amaterasu  ·  25 Chakra', 'I', '5', 'Track briefly, then ignite the last aimed spot.'],
      [
        'Tsukuyomi  ·  50 Chakra',
        'W+I',
        '↑+5',
        'Freeze a nearby rival for up to 3s. You can cast while holding E.',
      ],
      ['Susanoo  ·  75 Chakra', 'S+I', '↓+5', 'Line up the Totsuka Blade’s sweep and thrust.'],
      [
        'Air Fireball  ·  airborne',
        'J J J U',
        '1 1 1 4',
        'Replace the diving kick with a Fireball at no chakra cost.',
      ],
    ],
    tip: 'Use W+U mid-combo or against incoming shots. A 3 HP hit costs your rival 1.5 HP and leaves Itachi unharmed.',
  },
  {
    heading: 'Obito Uchiha',
    rows: [
      ['Chain Bind  ·  grab', 'E+J', '0+1', 'Reel in a rival from midrange and slam them down.'],
      [
        'Kamui  ·  hold  ·  1.5 Chakra per second',
        'E',
        '0',
        'Pay 3 Chakra to phase or 8 to escape hit stun. Release to hit.',
      ],
      [
        'Feint into a combo',
        'J then E',
        '1 then 0',
        'Phase mid-combo. Release to hit. E+J exits Kamui to grab.',
      ],
      ['Launcher', 'W+J', '↑+1', 'Lift your rival and follow with aerial strikes.'],
      ['Chain Snare', 'S+J', '↓+1', 'Catch your rival and slam them down.'],
      ['Wood Lance', 'U', '4', 'Fire a piercing branch.'],
      ['Kamui Warp  ·  15 Chakra', 'W+U', '↑+4', 'Slip behind your rival.'],
      [
        'Kamui Escape  ·  20 Chakra',
        'S+U',
        '↓+4',
        'Escape alone for 5s. Move or charge. Repeat to return.',
      ],
      ['Vortex Fireball  ·  25 Chakra', 'I', '5', 'Launch a spiraling blast.'],
      [
        'Kamui Absorption  ·  50 Chakra',
        'W+I',
        '↑+5',
        'Grab a rival for 15s in Kamui. Repeat to return.',
      ],
      [
        'Forest Eruption  ·  75 Chakra',
        'S+I',
        '↓+5',
        'Track your rival, then raise spikes across the arena for 10 HP.',
      ],
    ],
    tip: 'Only Obito charges 5× faster inside Kamui. Both trips share a cooldown equal to time inside. E only costs chakra.',
  },
  {
    heading: 'Madara Uchiha  ·  Six Paths',
    rows: [
      [
        'Universal Pull  ·  grab',
        'E+J',
        '0+1',
        'Drag a guarding rival into a point-blank palm blast.',
      ],
      [
        'Limbo  ·  25 Chakra',
        'W+U',
        '↑+4',
        'Three dash after your rival for half damage. One stays back.',
      ],
      [
        'Limbo Shift  ·  5 Chakra',
        'S+U',
        '↓+4',
        'With shadows, swap to escape or close a gap every 1.5s.',
      ],
      [
        'Almighty Push  ·  15 Chakra',
        'S+U',
        '↓+4',
        'No shadows? Repel a combo during hit or block stun. 1s cooldown.',
      ],
      ['Truth-Seeking Orb', 'U', '4', 'Fire a black orb to interrupt an approach.'],
      [
        'Majestic Destroyer Flame  ·  50 Chakra',
        'I',
        '5',
        'Sweep the arena with a widening wall of fire.',
      ],
      [
        'Susanoo Cleave  ·  50 Chakra',
        'W+I',
        '↑+5',
        'Bring down a giant blade. Aim locks before the swing.',
      ],
      [
        'Triple Heavenfall  ·  50 Chakra',
        'S+I',
        '↓+5',
        'Drop three meteors. Each ring marks a separate impact.',
      ],
    ],
    tip: 'You and Sasuke can see the shadows. In Local Versus, both players see them only when Sasuke faces Madara.',
  },
  {
    heading: 'Combo routes',
    rows: [
      [
        'All except Itachi  ·  start',
        'J J J J',
        '1 1 1 1',
        'After four taps, pick one of the three endings below.',
      ],
      ['Itachi  ·  start', 'J J J', '1 1 1', 'Choose your ending one strike earlier.'],
      [
        'Straight  ·  no direction',
        'J J J J',
        '1 1 1 1',
        'Minato finishes with a Rasengan. Itachi uses Fireball.',
      ],
      [
        'High  ·  release up after the first tap',
        'W+J J J J',
        '↑+1 1 1 1',
        'Great Fire Assault unlocks Kirin (E+O or 0+6) for 6 seconds.',
      ],
      [
        'Low  ·  release down after the first tap',
        'S+J J J J',
        '↓+1 1 1 1',
        'Crush with Planetary Devastation or slash from behind.',
      ],
      [
        'High  ·  jump chase',
        'W+J K J J J J',
        '↑+1 2 1 1 1 1',
        'Jump as the launcher connects. Finish in the air.',
      ],
      ['Early launcher', 'J J W+J', '1 1 ↑+1', 'Launch on strike three. Jump to follow.'],
      [
        'Sasuke  ·  Universal Pull',
        'J J W+U J J',
        '1 1 ↑+4 1 1',
        'Pull after the kick. Release up and attack as they slide in.',
      ],
      [
        'Minato  ·  Yellow Flash',
        'U J J J W+I',
        '4 1 1 1 ↑+5',
        'Seal with no blades on the ground. Hit three costs 50 Chakra.',
      ],
    ],
    tip: `Long combos leave attackers tired for ${TIRED_TICKS / 60}s. Block the combo, then grab with E+J or 0+1 before they recover.`,
  },
  {
    heading: 'Combo escapes',
    rows: [
      [
        'Minato  ·  Flying Raijin',
        'S+U',
        '↓+4',
        'Mark a close rival mid-combo. Only a warp breaks the combo.',
      ],
      [
        'Whis  ·  Angel Barrier',
        'S+U',
        '↓+4',
        'Break hit stun or keep attacking under your shield.',
      ],
      [
        `Whis  ·  Temporal Do-Over  ·  ${REWIND_COST} Ki`,
        'S+I',
        '↓+5',
        'Stop both attacks. Works even after knockdown.',
      ],
      [
        `Sasuke  ·  swap  ·  ${SWAP_COST} Chakra`,
        'S+U',
        '↓+4',
        'Trade places. Tap attack to pursue the delayed slash.',
      ],
      [
        `Sasuke  ·  move yourself  ·  ${SWAP_COST} Chakra`,
        'E+U',
        '0+4',
        'Escape to a blade or orb. Look for the pale inner ring.',
      ],
      [
        `Sasuke  ·  move rival  ·  ${SWAP_COST} Chakra`,
        'E+I',
        '0+5',
        'Send an attacker away or bring a distant rival closer.',
      ],
      [
        'Sasuke  ·  break Tsukuyomi',
        'Q',
        '8',
        'Tap after capture to escape for free. Holding early has no effect.',
      ],
      [
        'Itachi  ·  Mirror Genjutsu  ·  15 Chakra',
        'W+U',
        '↑+4',
        'Reflect half damage for 0.8s. The last hit knocks them back.',
      ],
      [
        'Itachi  ·  crow flight  ·  20 Chakra',
        'S+U',
        '↓+4',
        'Break free or cancel your own strikes. Repeat to land.',
      ],
      [
        names[4] + '  ·  Phase  ·  8 Chakra',
        'E',
        '0',
        'Break hit stun. Keep holding for 1.5 Chakra per second.',
      ],
      [
        names[4] + '  ·  Kamui Escape  ·  20 Chakra',
        'S+U',
        '↓+4',
        'Escape alone for up to 5s. Repeat to reappear early.',
      ],
      [
        names[5] + '  ·  Limbo Shift  ·  5 Chakra',
        'S+U',
        '↓+4',
        'Swap to the farthest shadow while taking hits.',
      ],
      [
        names[5] + '  ·  Almighty Push  ·  15 Chakra',
        'S+U',
        '↓+4',
        'Without shadows, push an attacker away on hit or block.',
      ],
    ],
    tip: 'Escape before knockdown. Whis can still rewind when down. Only Sasuke can escape Tsukuyomi.',
  },
  {
    heading: 'Standard controller',
    columns: ['Keyboard', 'Gamepad'],
    rows: [
      ['Move or circle', 'WASD', 'Stick / D-pad'],
      ['Guard / Charge', 'E / M', 'RT / LB'],
      ['Grab  ·  Instinct and Kamui can evade it', 'E+J', 'RT+B'],
      ['Basic combo', 'J J J J', 'B B B B'],
      ['Launcher / Heavy strike', 'W+J / S+J', '↑+B / ↓+B'],
      ['Jump or double jump', 'K', 'A'],
      ['Dash / Retreat', 'L / S+L', 'LT / ↓+LT'],
      ['Homing dash / combo reset  ·  10 Chakra or Ki', 'M+K', 'LB+A'],
      ['Zigzag retreat  ·  10 Chakra or Ki', 'M+S+K', 'LB+↓+A'],
      ['Seal or projectile', 'U', 'X'],
      ['Swap, warp or barrier', 'S+U', '↓+X'],
      ['Special', 'I', 'Y'],
      ['Assist', 'O', 'RB'],
      ['Break Tsukuyomi as Sasuke', 'Q', 'R3'],
      ['Pause', 'P', 'Menu'],
    ],
    tip: 'Minato, Sasuke and Madara dash with RT and a stick flick. Sasuke uses RT+X for self, RT+Y for rival and RT+RB for Kirin.',
  },
];
function keySequence(seq, x, y, color, gap) {
  const height = gap < 28 ? 11 : gap < 34 ? 13 : 15;
  const tokens = seq.split(' ');
  const widths = tokens.map((key) =>
    key === '/' ? 14 : key === 'then' ? 38 : key.length > 1 ? Math.max(61, key.length * 13) : 36,
  );
  let left = x - (widths.reduce((a, b) => a + b, 0) + 9 * (tokens.length - 1)) / 2;
  tokens.forEach((key, i) => {
    const width = widths[i];
    if (key !== '/' && key !== 'then') {
      poly(
        color,
        left + 3,
        y - height,
        left + width + 3,
        y - height,
        left + width - 3,
        y + height,
        left - 3,
        y + height,
      );
      poly(
        '#112038',
        left + 4,
        y - height + 1,
        left + width + 2,
        y - height + 1,
        left + width - 4,
        y + height - 3,
        left - 2,
        y + height - 3,
      );
    }
    txt(key, left + width / 2, y - 1, key === 'then' ? 15 : 18, color, 'center', plain);
    left += width + 9;
  });
}
function help() {
  c.drawImage(image.arena, 0, 0, 1280, 720);
  rect(0, 0, 1280, 720, '#030a1ae8');
  txt('Battle Guide', 68, 75, 42, paper, 'left', brushTitle, 5, 0.04);
  pages.forEach((page, i) => {
    const width = 900 / pages.length;
    const x = 320 + (i + 0.5) * width,
      active = i === slot;
    brush(x - width / 2 + 2, 50, width - 4, 51, active ? gold : '#273952c9');
    txt(page, x, 76, 17, active ? black : paper, 'center', brushTitle, active ? 0 : 3, 0.03);
    region(x - width / 2, 45, width, 61, -1, () => {
      slot = i;
      Sound.play('move');
    });
  });
  const guide = guides[slot];
  txt(guide.heading, 76, 146, 26, paper, 'left', display, 0, 0.1);
  txt(guide.columns?.[0] ?? 'Player 1', 715, 146, 26, gold, 'center', display, 0, 0.1);
  txt(guide.columns?.[1] ?? 'Player 2', 1050, 146, 26, colors[1], 'center', display, 0, 0.1);
  rect(68, 166, 1144, 1, '#8bbcff66');
  const gap = 396 / guide.rows.length;
  guide.rows.forEach(([name, p1, p2, note], i) => {
    const y = 170 + gap * (i + 0.5);
    if (i % 2 === 0) brush(52, y - gap * 0.49, 1167, gap, '#47639540');
    const dense = note && gap < 40;
    const offset = dense ? 9 : 10;
    txt(name, 76, y - (note ? offset : 0), dense ? 18 : 20, paper, 'left', plain);
    if (note) txt(note, 76, y + (dense ? 9 : 11), dense ? 15 : 16, '#b9d9fc', 'left', plain);
    keySequence(p1, 715, y, gold, gap);
    keySequence(p2, 1050, y, colors[1], gap);
  });
  txt(guide.tip, 640, 608, 17, '#b9d9fc', 'center', plain);
  hints([
    ['← →', 'Change page'],
    ['Enter', 'Next page', confirm],
    ['Esc', 'Return', back],
    ['P', 'Pause in battle'],
    ['F', 'Fullscreen', full],
    ['N', muted ? 'Unmute' : 'Mute', toggleMute],
  ]);
}
function play() {
  if (screenName === 'results') return victory();
  if (screenName === 'fight') fightSubframe = carry * 0.06;
  const clean = kind === 2 && practice.clean && screenName === 'fight';
  arena(battle, fightSubframe, clean);
  if (screenName === 'fight') {
    const remaining = pauseIllusion();
    if (remaining) return roundMenu(remaining);
    if (clean) return;
    if (kind === 3) return Online.hud();
    if (openingSeat(battle) >= 0) return;
    if (kind === 1 && !battle.ending) {
      const side = battle.p.findIndex((f) => f.mindPause);
      if (side >= 0) roundMenu(battle.p[side].mindPause, side);
    }
    brush(1220, 664, 48, 35, '#050c18ae');
    rect(1238, 672, 4, 17, paper);
    rect(1246, 672, 4, 17, paper);
    region(1211, 649, 65, 62, -1, back);
    if (kind === 2) return practice.draw();
    if (!battle.cut && !battle.impactSide && !battle.ending && battle.time < 357) {
      const fighter = battle.p[0].id;
      const sealed = battle.p[0].suppressed;
      const defense = sealed
        ? 'Guard'
        : ['Guard', 'Instinct', 'Guard', 'Genjutsu', 'Kamui', 'Guard'][fighter];
      let technique;
      if (sealed && !fighter) technique = 'U  Seal / Kunai    W+U  Spread';
      else if (sealed && fighter === 3) technique = 'U  Shuriken    S+I  Susanoo';
      else if (fighter === 5) {
        const push = battle.limboPressure && !battle.p[0].limbo.length;
        technique =
          sealed || (battle.realm && !push)
            ? 'U  Orb    S+I  Heavenfall'
            : (battle.realm ? 'U  Orb' : 'W+U  Limbo') +
              (push ? '    S+U  Push on hit' : '    S+U  Shift');
      } else if (fighter === 4)
        technique = sealed
          ? 'U  Lance    S+I  Forest'
          : 'S+U  Escape    W+I  ' + (battle.realm ? 'Return' : 'Absorb');
      else if (fighter === 3) technique = 'W+U  Mirror    S+U  Crows    W+I  Tsukuyomi';
      else if (fighter === 2)
        technique = battle.gravityKit
          ? 'W+U  Pull    S+U  Swap    E+U/I  Objects'
          : 'S+U  Swap    S+I  Genjutsu';
      else if (fighter === 1) technique = 'U  Orb    S+U  Barrier';
      else if (battle.escapeKit) {
        // S+U has its own live prompt beneath the meter, including in Training.
        const minato = battle.p[0];
        if (minato.dance && !minato.broken)
          technique = 'J  Melee    I  Rasengan    Release to stop';
        else if (battle.anchors.some((blade) => blade.owner === minato))
          technique = 'U  Technique    Hold W+I  Flash Dance';
        else
          technique = battle.targetFor(minato, battle.p[1]).mark
            ? 'W+L  Chase    W+U  Spread'
            : 'U  Seal / Kunai    W+U  Spread';
      } else if (battle.p[0].dance && !battle.p[0].broken)
        technique = 'J  Melee    I  Rasengan    S+U  Escape';
      else if (inCombo(battle.p[0], battle.p[1]))
        technique =
          battle.p[0].falseBlades?.length ||
          battle.anchors.some((blade) => blade.owner === battle.p[0])
            ? battle.raijinRoutes && !battle.p[1].mark
              ? 'S+U  Planted kunai'
              : 'W+L / S+U  Planted kunai'
            : 'No planted kunai';
      else
        technique = battle.p[1].mark
          ? 'U  Slash / Kunai    W+L  Warp'
          : 'U  Seal / Kunai    S+U  Warp';
      rect(0, 607, 1280, 113, shade(0, 607, 0, 720, ['#070a1500', '#070a15a6']));
      txt(
        pads.active[0] || (kind === 1 && pads.active[1])
          ? 'Stick  Move    RT  Defend    LB  Charge    B  Attack    RT+B  Grab    A  Jump    LT  Dash    X  Technique    Y  Special    RB  Assist    Menu  Pause'
          : kind === 1
            ? 'P1   WASD   E  Defend   E+J  Grab   M  Charge   J K L   U I O       P2   Arrows   0  Defend   0+1  Grab   7  Charge   1 2 3   4 5 6       P  Pause'
            : `WASD Move   E ${defense}   E+J Grab   M Charge   J Attack   K Jump   L Dash   ${technique}   I Special   O Assist`,
        620,
        681,
        17,
        paper,
        'center',
        plain,
        4,
      );
    }
  } else roundMenu();
}

function victory() {
  const seat = battle.win;
  const id = battle.p[seat].id;
  const age = menuTicks + carry * 0.06;
  const ease = (start, length) => 1 - (1 - clamp((age - start) / length, 0, 1)) ** 3;
  const stamp = ease(1, 22);
  const rise = ease(14, 23);
  const lost = kind === 0 && seat === 1;
  const accent = lost ? '#ff684d' : gold;
  const title = kind === 1 ? 'P' + (seat + 1) + ' Wins' : lost ? 'Defeat' : 'Victory';
  Stage.portrait(id, age, true);
  mote(age, 54, colors[id], 37);
  rect(
    0,
    0,
    786,
    720,
    shade(0, 0, 726, 80, ['#020514', '#061023f7', '#070b20eb', '#080c20a8', '#10082700']),
  );
  rect(0, 386, 1280, 334, shade(0, 386, 0, 715, ['#04061700', '#04071941', '#040513dc']));
  // A sweeping dry-brush mark settles before the winner catches their prop.
  c.save();
  c.translate(83 - 170 * (1 - stamp), 160);
  c.rotate(-0.072);
  c.globalAlpha = stamp;
  brush(-117, -69, 650, 163, '#090811de', 11);
  brush(-103, 44, 622, 24, shade(0, 0, 1, 0, ['#be2114', '#f4501a', accent, '#ffbd3200']), 19);
  ribbon(-63, 68, -0.036, 575, 3, paper);
  c.scale(1 + 0.53 * (1 - stamp), 1 + 0.47 * (1 - stamp));
  txt(title, 4, 1, 101, '#731c1d', 'left', brushTitle, 10, 0.057);
  txt(
    title,
    0,
    -6,
    101,
    shade(0, -56, 0, 45, [paper, accent, lost ? '#de3440' : '#ff8022']),
    'left',
    brushTitle,
    6,
    0.057,
  );
  c.restore();
  c.save();
  c.globalAlpha = ease(6, 18);
  c.translate(0, 20 * (1 - stamp));
  for (let i = 0; i < 2; i++) {
    const hero = battle.p[i];
    const x = i ? 388 : 118;
    c.save();
    c.translate(x - 62, 253);
    duelMedallion({ id: hero.id, assistCD: 0 }, i ? -1 : 1, 0.5 + 0.5 * Math.sin(age * 0.08));
    c.restore();
    txt(
      i ? (kind === 1 ? 'P2' : 'CPU') : 'P1',
      x,
      361,
      16,
      i === seat ? accent : paper,
      'center',
      plain,
      3,
    );
    txt(
      battle.score[i],
      i ? 309 : 196,
      308,
      64,
      i === seat ? accent : paper,
      'center',
      brushTitle,
      6,
    );
  }
  brush(229, 303, 46, 9, paper, 43);
  c.restore();
  c.save();
  c.translate(885 + 323 * (1 - rise), 582 + 23 * (1 - rise));
  c.rotate(-0.061);
  c.globalAlpha = rise;
  brush(
    -350,
    -53,
    706,
    113,
    shade(0, 0, 1, 0, ['#03041400', '#050717f7', '#060819', '#040719f1', '#04071b15']),
    41,
  );
  brush(-272, 44, 571, 7, colors[id], 31);
  ribbon(-304, 52, -0.02, 605, 2, paper);
  txt(fighterNames[id], 0, -4, 55, paper, 'center', brushName, 5, 0.036);
  c.restore();
  menuList(112, 435, menuOptions(), 404, 65);
  hints([
    ['↑↓', 'Select'],
    ['Enter', 'Confirm', confirm],
    ['Esc', 'Main Menu', back],
  ]);
}

function roundMenu(remaining = 0, side = -1) {
  const fake = remaining > 0;
  c.save();
  // The illusion uses the same paint and lettering, without creating any
  // clickable actions or changing the real screen, selection or match clock.
  if (side !== -1) {
    c.translate(side ? 1100 : 180, 285);
    c.scale(0.45, 0.45);
    c.translate(-640, -350);
  }
  if (side === -1) rect(0, 0, 1280, 720, '#050913aa');
  brush(305, 93, 670, 501, '#050916d9');
  txt('Paused', 640, 180, 60, gold, 'center', display, 6, 0.14);
  menuList(515, 278, menuOptions('pause'), 368, 62, !fake);
  if (side === -1)
    hints([
      ['↑↓', 'Select'],
      ['Enter', 'Confirm', fake ? null : confirm],
      ['Esc', 'Resume', fake ? null : back],
    ]);
  c.restore();
}
// Preview from live local controls only. Never change simulation state during rendering.
function kunaiPreview(b) {
  if (b.film || b.cut || b.phantomAge != null) return null;
  const seat = b.p.findIndex((f) => f.id === 0);
  // During solo Kamui, even couch players have separate views.
  if (seat < 0 || ((b.kind !== 1 || b.solo) && seat !== (b.localSeat ?? 0))) return null;
  const i = b.kind === 1 ? seat : 0;
  const control = controls[i];
  if (!control.guarded()) return null;
  // A split Kamui view substitutes a placeholder for the absent rival.
  // Resolve from live positions. Only older rooms use A/D to steer a warp.
  const live = b.solo ? battle : b;
  const dir = live.escapeKit ? 0 : control.axis(0, false);
  return live.raijinPreview(live.p[seat], dir && dir * heading(i));
}
function swapPreview(b) {
  if (!b.gravityKit || b.film || b.intro || b.ending || b.rewind) return null;
  const a = b.p.find((f) => f.id === 2);
  if (!a || (b.kind !== 1 && a !== b.p[b.localSeat ?? 0])) return null;
  const control = controls[b.kind === 1 ? b.p.indexOf(a) : 0];
  if (!control?.guarded() || a.swapCD || a.energy < b.swapCost() || a.mode === 'down') return null;
  const foe = b.targetFor(
    a,
    b.p.find((f) => f !== a),
  );
  const dir = control.axis(0, false);
  return {
    self: b.swapTarget(a, foe, 'selfSwap', dir),
    rival: b.swapTarget(a, foe, 'rivalSwap', dir),
  };
}
function heading(i) {
  return Stage.strafeSign(battle, controls[i].guarded(), i);
}
function readControls(map, i) {
  const control = controls[i];
  if (battle.p[kind === 3 ? battle.localSeat : i].mindPause) {
    control.discardActions();
    return { dir: 0, depth: 0, walk: true, press: '' };
  }
  return control.read(heading(i), t);
}
function tick() {
  t++;
  menuTicks++;
  if (screenName === 'movie') {
    Film.tick();
    return;
  }
  if (screenName !== 'fight') return;
  if (kind === 3) return Online.tick(() => readControls(keys[0], 0));
  battle.tick(keys.map(readControls));
  if (battle.done) openScreen('results');
}
// Paint type and strokes at the output resolution too. All interaction
// remains in the same 1280 × 720 design coordinate system.
function scaleHUD() {
  const width =
    window.flashpointWidth ||
    Math.max(1920, Math.min(3840, Math.round((surface.clientWidth * devicePixelRatio) / 16) * 16));
  if (surface.width !== width) {
    surface.width = width;
    surface.height = (width * 9) / 16;
    practice.dirty = true;
  }
}
scaleHUD();
window.addEventListener('resize', scaleHUD);
let prev = 0,
  carry = 0;
let gamepadsAvailable =
  typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
function pollPads() {
  if (!gamepadsAvailable || !document.hasFocus()) return;
  let devices;
  try {
    devices = navigator.getGamepads();
  } catch {
    // The embedding page can disable access to gamepads.
    gamepadsAvailable = false;
    return;
  }
  if (!devices.length && pads.devices[0] === null && pads.devices[1] === null) return;
  const fighting = screenName === 'fight' && !(kind === 3 && Online.leaving);
  const menu = screenName;
  pads.poll(devices, fighting, kind === 1, (k, source) => {
    if (screenName !== menu) return;
    Sound.unlock();
    input(k, source);
  });
}
function loop(ms) {
  // A failed effect must not cancel the next simulation tick or strand the
  // other client. Report the original exception and discard partial paint.
  requestAnimationFrame(loop);
  try {
    drawFrame(ms);
  } catch (error) {
    carry = 0;
    regions = [];
    if (c.reset) c.reset();
    else surface.width = surface.width;
    Stage.view.renderer?.setRenderTarget(null);
    throw error;
  }
}
function drawFrame(ms) {
  pollPads();
  const delta = Math.min(72, ms - (prev || ms));
  prev = ms;
  if (screenName === 'fight' && battle?.kind === 2) {
    if (practice.frozen && !practice.dirty) return;
    if (!practice.frozen) carry += delta * practice.speed;
    practice.dirty = false;
  } else carry += delta;
  while (carry >= 1000 / 60) {
    tick();
    carry -= 1000 / 60;
  }
  regions = [];
  const pixelScale = surface.width / 1280;
  c.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
  c.imageSmoothingQuality = 'high';
  Sound.charge?.(
    screenName === 'fight' &&
      !(battle.kind === 2 && practice.frozen) &&
      !battle.cut &&
      !battle.rewind &&
      !battle.stop &&
      !battle.ending
      ? battle.p
      : undefined,
  );
  if (['main', 'help'].includes(screenName)) Stage.hide();
  if (screenName === 'movie') Film.draw(carry * 0.06);
  else if (screenName === 'main') title();
  else if (screenName === 'online') Online.draw();
  else if (screenName === 'select') selectScreen();
  else if (screenName === 'help') help();
  else play();
  if (
    menuTicks < 15 &&
    screenName !== 'pause' &&
    screenName !== 'results' &&
    !(screenName === 'fight' && battle.kind === 2 && practice.frozen)
  ) {
    const u = menuTicks / 15,
      x = 1330 * Math.pow(1 - u, 3);
    if (x > 4) {
      rect(0, 0, x - 1, 720, black);
      brush(x - 125, -28, 135, 772, black, 4);
    }
  }
}
const lettering = Object.entries(fontData).map(async ([family, data]) => {
  const src = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
  const font = new FontFace(family, src);
  document.fonts.add(await font.load());
});
Promise.all([
  ...lettering,
  ...Object.entries({
    cover: 'cover.png',
    arena: 'arena.png',
    valley: scenery.valley,
    summits: scenery.summits,
    meadow: scenery.meadow,
    turf: scenery.turf,
    logo: 'logo.png',
    faces: 'art/1.png',
  }).map(async ([k, path]) => {
    const img = new Image();
    img.src = path;
    await img.decode();
    image[k] = img;
  }),
])
  .then(() => {
    document.getElementById('boot').remove();
    ready = true;
    openScreen('main');
    requestAnimationFrame(loop);
  })
  .catch((e) => {
    console.error(e);
    document.getElementById('boot').textContent =
      'Could not load artwork. Keep the game folder together.';
  });
