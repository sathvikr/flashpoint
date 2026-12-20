'use strict';
const root = document.querySelector('main');
const modes = ['Single Battle', 'Local Versus', 'Online Versus', 'Training', 'Cinema', 'Controls'];
const modeIndex = [0, 1, 3, 2];
const difficulties = ['Easy', 'Normal', 'Hard'];
const keys = [
  ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyI', 'KeyO'],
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
  ],
];
// Each column is an action button in keys, starting at J / 1.
const actions = [
  ['jab', 'jump', 'dash', 'shot', 'super', 'assist'],
  ['rise', 'jump', 'chase', 'fan', 'barrage', 'assist'],
  ['heavy', 'jump', 'evade', 'step', 'nova', 'assist'],
];
const held = new Set(),
  request = [[], []];
const pages = ['Controls', 'Minato', 'Whis', 'Sasuke', 'Routes', 'Combos'];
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
const menuOptions = () =>
  ({
    main: modes,
    select:
      kind === 0
        ? ['Fighter', 'Rival', 'Difficulty', 'Start Battle']
        : ['Fighter', 'Rival', kind === 1 ? 'Start Battle' : 'Start Training'],
    pause: ['Resume', 'Restart', 'Controls', 'Main Menu'],
    results: ['Rematch', 'Change Fighter', 'Main Menu'],
    help: pages,
  })[screenName] || [];
function openScreen(name, sel = 0) {
  menuTicks = screenName === 'pause' && name === 'fight' ? 20 : 0;
  screenName = name;
  slot = sel;
  regions = [];
  held.clear();
  for (const queue of request) queue.length = 0;
  surface.style.cursor = 'default';
  if (name === 'main') Sound.music('menu');
  if (name === 'movie') {
    Film.start();
    Sound.music('battle');
  }
}
function begin() {
  battle = new Battle(kind, choice, level, false, rival);
  openScreen('fight');
  Sound.music('battle');
}
function back() {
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
  return kind === 0 ? 3 : 2;
}
function change(dir) {
  if (screenName === 'help') {
    slot = (slot + pages.length + dir) % pages.length;
    Sound.play('move');
  } else if (screenName === 'select') {
    if (slot === 2 && kind === 0) level = (level + dir + 3) % 3;
    else if (slot === 1) rival = 3 - choice - rival;
    else {
      const next = (choice + dir + 3) % 3;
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
function horizontal(map) {
  return Number(held.has(map[1])) - Number(held.has(map[0]));
}
function input(k) {
  if (!ready) return;
  if (screenName === 'online') return Online.input(k);
  if (kind === 3 && screenName === 'fight' && Online.leaving) {
    if (k === 'Enter') Online.leave();
    else if (k === 'Escape' || k === 'KeyP') Online.back();
    return;
  }
  if (k === 'KeyM') {
    muted = !muted;
    Sound.mute(muted);
    return;
  }
  if (k === 'KeyF') {
    full();
    return;
  }
  if (k === 'Escape' || k === 'Backspace' || k === 'KeyP') {
    back();
    return;
  }
  if (screenName === 'fight') {
    if (kind === 2 && k === 'KeyT') {
      battle.requestShot();
      return;
    }
    for (let i = 0; i < (kind === 1 ? 2 : 1); i++) {
      const map = keys[i],
        button = map.indexOf(k) - 4;
      if (button < 0) continue;
      // Snapshot the chord on keydown. Both keys can be up by the next tick.
      const row = held.has(map[3]) ? 2 : held.has(map[2]) ? 1 : 0;
      const fighter = battle.p[kind === 3 ? battle.localSeat : i].id;
      const action =
        fighter === 2 && button === 5 && row
          ? row === 1
            ? 'susanoo'
            : 'amaterasu'
          : actions[row][button];
      const whis = fighter === 1;
      const press = whis && action === 'chase' ? 'dash' : action;
      // Keep a tapped dash heading through keyup, but allow late steering on a bare L.
      // Warps also distinguish a deliberately neutral cast from a steered one.
      let dir;
      if (press === 'dash') dir = horizontal(map) || undefined;
      else if (!whis && (press === 'step' || press === 'chase')) dir = horizontal(map);
      if (request[i].length < 20) request[i].push({ press, dir });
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
  const k = code(e);
  held.add(k);
  input(k);
});
window.addEventListener('keyup', (e) => {
  held.delete(code(e));
  held.delete(e.code);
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
  held.clear();
  if (screenName === 'fight' && kind !== 3) openScreen('pause');
  if (kind === 3) request[0].length = 0;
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
  for (const [key, label, fn] of list) {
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
function menuList(x, y, items, w = 360, gap = 58) {
  items.forEach((s, i) => {
    const hot = i === slot,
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
        shade(-35, 0, w, 0, ['#ff7626', '#ffca36', '#f7980ee6', '#ff8d1000']),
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
    region(x - 40, yy - gap * 0.48, w + 20, gap * 0.96, i);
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
  txt('MINATO    /    WHIS    /    SASUKE', 264, 252, 18, paper, 'center', plain, 3);
  menuList(90, 314, modes, 361, 55);
  hints([
    ['↑↓', 'Select'],
    ['Enter', 'Confirm', confirm],
    ['F', 'Fullscreen', full],
    ['M', muted ? 'Unmute' : 'Mute', () => input('KeyM')],
  ]);
}
function selectScreen() {
  const featured = slot === 1 ? rival : choice;
  Stage.portrait(featured, t + carry * 0.06);
  const fadeWidth = 618;
  rect(
    0,
    0,
    fadeWidth,
    720,
    shade(0, 0, fadeWidth, 0, ['#030919f7', '#081127df', '#0c19249d', '#00061500']),
  );
  txt(modes[modeIndex[kind]], 68, 101, 52, paper, 'left', brushTitle, 6, 0.035);
  brush(46, 148, 421, 5, gold);
  const opts = menuOptions();
  for (let i = 0; i < opts.length - 1; i++) {
    const y = 222 + i * 73;
    if (slot === i) brush(34, y - 27, 513, 56, '#141a30');
    txt(opts[i], 72, y, 26, slot === i ? gold : paper, 'left', display, 3, 0.08);
    txt(
      i === 0 ? names[choice] : i === 1 ? names[rival] : difficulties[level],
      376,
      y,
      31,
      paper,
      'center',
      display,
      3,
      0.08,
    );
    for (let side of [-1, 1]) {
      const a = 378 + side * 116;
      poly(slot === i ? gold : paper, a + 9 * side, y, a - 5 * side, y - 10, a - 5 * side, y + 10);
      region(a - 29, y - 31, 58, 62, i, () => change(side));
    }
    region(45, y - 30, 476, 60, i);
  }
  const save = slot,
    go = opts.length - 1;
  slot = save === go ? 0 : -1;
  menuList(78, 465, [opts[go]], 421);
  slot = save;
  regions.at(-1).i = go;
  const label = ['Minato Namikaze', 'Whis', 'Sasuke Uchiha'][featured];
  brush(600, 546, 532, 72, '#04091dec');
  txt(label, 855, 581, 41, paper, 'center', brushName, 5, 0.05);
  txt(
    ['Flying Raijin  •  Rasengan', 'Ultra Instinct  •  Divine Light', 'Rinnegan  •  Amenotejikara'][
      featured
    ],
    855,
    634,
    24,
    colors[featured],
    'center',
    display,
    4,
    0.09,
  );
  txt(
    (kind === 0 ? 'CPU' : kind === 1 ? 'PLAYER 2' : 'DUMMY') +
      '    /    ' +
      names[rival].toUpperCase(),
    71,
    562,
    19,
    '#c7defd',
    'left',
    plain,
    3,
  );
  hints([
    ['← →', 'Change'],
    ['Enter', 'Confirm', confirm],
    ['Esc', 'Back', back],
  ]);
}
const guides = [
  {
    heading: 'Action',
    rows: [
      ['Move left / right', 'A / D', '← / →'],
      ['Circle the opponent', 'Q / E', ', / .'],
      ['Guard  /  Ultra Instinct  ·  hold', 'S', '↓'],
      ['Attack  ·  tap to chain strikes', 'J', '1'],
      ['Launcher', 'W+J', '↑+1'],
      ['Heavy strike', 'S+J', '↓+1'],
      ['Jump  ·  tap again in the air', 'K', '2'],
      ['Dash  ·  hold left or right to aim', 'L', '3'],
      ['Retreat', 'S+L', '↓+3'],
      ['Kunai, light orb or lightning bolt', 'U', '4'],
      ['Special  ·  50 Ki', 'I', '5'],
      ['Echo assist  ·  recharges in 6 seconds', 'O', '6'],
    ],
    tip: 'Training gives you unlimited Ki. Press T for a dummy shot. HP resets after 3 seconds without taking damage.',
  },
  {
    heading: 'Minato Namikaze',
    rows: [
      ['Palm seal  ·  close', 'U', '4', 'Mark a rival without damage. Temporal Do-Over clears it.'],
      ['Warp slash  ·  close', 'U', '4', 'Tap twice to seal and slash. Once marked, tap once.'],
      ['Throw kunai  ·  far', 'U', '4', 'A hit deals damage. A miss leaves a warp point.'],
      ['Kunai spread', 'W+U', '↑+4', 'Throw five blades. Up to eight stay planted for 7 seconds.'],
      ['Warp to a blade', 'S+U', '↓+4', 'Aim left or right. With no blade, slash a marked rival.'],
      ['Warp behind a mark', 'W+L', '↑+3', 'Mark a rival, then warp behind them at any range.'],
      ['Rasengan', 'I', '5', 'Lunge a short distance or warp straight to the mark.'],
      ['Yellow Flash', 'W+I', '↑+5', 'Chain four strikes once the target is marked.'],
      ['Rasengan Drop', 'S+I', '↓+5', 'Warp above the mark and strike downward.'],
    ],
    tip: 'During combos, both warps use planted kunai only. The counter shows how many remain. Warp slash is disabled.',
  },
  {
    heading: 'Whis',
    rows: [
      ['Ultra Instinct', 'S', '↓', 'Hold to dodge without damage. Release to attack.'],
      ['Light orb', 'U', '4', 'Send a single orb at your rival.'],
      ['Orb spread', 'W+U', '↑+4', 'Fire three orbs to cover a sidestep.'],
      ['Angel Barrier', 'S+U', '↓+4', 'Block one hit or reflect a shot for 2s. Recharges in 6s.'],
      ['Divine Light', 'I', '5', 'Fire a long-range beam.'],
      ['Pillar of Light', 'W+I', '↑+5', 'Place a stationary four-hit column at your rival’s feet.'],
      [
        `Temporal Do-Over  ·  ${REWIND_COST} Ki`,
        'S+I',
        '↓+5',
        'Return a rival to their position 3 seconds ago, even from knockdown.',
      ],
    ],
    tip: `Rewind whenever you have ${REWIND_COST} Ki. Whis stays put. Clear Genjutsu, seals and enemy shots. HP stays the same.`,
  },
  {
    heading: 'Sasuke Uchiha',
    rows: [
      ['Lightning Bolt', 'U', '4', 'Fire straight down the line between fighters.'],
      ['Three-Bolt Spread', 'W+U', '↑+4', 'Catch a sidestep. Kirin takes this slot while charged.'],
      [
        'Amenotejikara  ·  20 Ki',
        'S+U',
        '↓+4',
        'Swap positions and leave a delayed slash. Tap J to pursue.',
      ],
      [
        'Amaterasu  ·  25 Ki',
        'S+O',
        '↓+6',
        'Set the ground under your rival ablaze for five seconds.',
      ],
      ['Chidori  ·  50 Ki', 'I', '5', 'Drive through the gap with lightning in your left hand.'],
      ['Rinnegan Barrage  ·  50 Ki', 'W+I', '↑+5', 'Trade places between four successive strikes.'],
      ['Genjutsu  ·  50 Ki', 'S+I', '↓+5', 'Distort your opponent’s vision for three seconds.'],
      ['Susanoo  ·  75 Ki', 'W+O', '↑+6', 'Summon the armored guardian for two crushing blows.'],
      [
        'Kirin  ·  50 Ki',
        'W+U',
        '↑+4',
        'Land Great Fire Assault first. Call lightning within six seconds.',
      ],
    ],
    tip: 'Swap during an incoming strike to interrupt it. You can stand in your own flames and swap your rival into them.',
  },
  {
    heading: 'Sasuke  /  Attack routes',
    rows: [
      ['Skeletal hand', 'J J J J', '1 1 1 1', 'The third and fourth hits summon Susanoo’s arm.'],
      [
        'Gaol Flame Burial',
        'J J J J J J',
        '1 1 1 1 1 1',
        'Bind your rival with black fire and leave a burning patch.',
      ],
      [
        'Great Fire Assault',
        'J J J J W+J J',
        '1 1 1 1 ↑+1 1',
        'Launch and breathe fire. The hit primes Kirin.',
      ],
      [
        'Planetary Devastation',
        'J J J J S+J J',
        '1 1 1 1 ↓+1 1',
        'Pull stone into orbit and crush your target from above.',
      ],
      [
        'Flame Control Drop',
        'W+J J J J J',
        '↑+1 1 1 1 1',
        'Launch, pursue in the air, then drive them into the floor.',
      ],
      [
        'Swap pursuit',
        'S+U J J',
        '↓+4 1 1',
        'Chase the delayed cut. Continue into any ground route.',
      ],
      ['Kirin', 'W+U', '↑+4', 'After Great Fire Assault, wait for them to stand before casting.'],
    ],
    tip: 'Start within sword range. Tap as hits connect. On the fifth tap, hold up or down to choose a different ending.',
  },
  {
    heading: 'Combo',
    rows: [
      [
        'Minato  ·  Four-hit chain',
        'J J J J',
        '1 1 1 1',
        'Clean hits warp you behind your rival for free. No mark needed.',
      ],
      [
        'Whis  ·  Four-hit chain',
        'J J J J',
        '1 1 1 1',
        'Palm, kick, staff sweep, then staff finisher.',
      ],
      [
        'Air juggle',
        'J J W+J K J',
        '1 1 ↑+1 2 1',
        'Launch on hit three. Jump after them and strike.',
      ],
      ['Special finish', 'J J I', '1 1 5', 'Spend 50 Ki as the kick connects.'],
      [
        'Minato  ·  Five hits',
        'U U J J J J',
        '4 4 1 1 1 1',
        'Seal up close, warp slash, then finish the four-hit chain.',
      ],
      [
        'Minato  ·  Seven hits',
        'U J J J W+I',
        '4 1 1 1 ↑+5',
        'Seal up close. Use Yellow Flash as the third hit lands.',
      ],
      [
        'Minato  ·  Combo escape',
        'W+L / S+U',
        '↑+3 / ↓+4',
        'Use one planted kunai. Aim left or right, or warp at random.',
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
        'Stop both attacks and rewind a rival, even when knocked down.',
      ],
    ],
    tip: 'Whis can rewind a knockdown while he still has HP. Swap, warp and barrier escapes end at knockdown.',
  },
];
function keySequence(seq, x, y, color) {
  const tokens = seq.split(' ');
  const widths = tokens.map((key) => (key === '/' ? 14 : key.length > 1 ? 61 : 36));
  let left = x - (widths.reduce((a, b) => a + b, 0) + 9 * (tokens.length - 1)) / 2;
  tokens.forEach((key, i) => {
    const width = widths[i];
    if (key !== '/') {
      poly(
        color,
        left + 3,
        y - 15,
        left + width + 3,
        y - 15,
        left + width - 3,
        y + 15,
        left - 3,
        y + 15,
      );
      poly(
        '#112038',
        left + 4,
        y - 14,
        left + width + 2,
        y - 14,
        left + width - 4,
        y + 12,
        left - 2,
        y + 12,
      );
    }
    txt(key, left + width / 2, y - 1, 18, color, 'center', plain);
    left += width + 9;
  });
}
function help() {
  c.drawImage(image.arena, 0, 0, 1280, 720);
  rect(0, 0, 1280, 720, '#030a1ae8');
  txt('Battle Guide', 68, 75, 42, paper, 'left', brushTitle, 5, 0.04);
  pages.forEach((page, i) => {
    const x = 410 + 146 * i,
      active = i === slot;
    brush(x - 69, 50, 140, 51, active ? gold : '#273952c9');
    txt(page, x, 76, 24, active ? black : paper, 'center', brushTitle, active ? 0 : 3, 0.03);
    region(x - 72, 45, 144, 61, -1, () => {
      slot = i;
      Sound.play('move');
    });
  });
  const guide = guides[slot];
  txt(guide.heading, 76, 146, 26, paper, 'left', display, 0, 0.1);
  txt('Player 1', 715, 146, 26, gold, 'center', display, 0, 0.1);
  txt('Player 2', 1050, 146, 26, colors[1], 'center', display, 0, 0.1);
  rect(68, 166, 1144, 1, '#8bbcff66');
  const gap = 396 / guide.rows.length;
  guide.rows.forEach(([name, p1, p2, note], i) => {
    const y = 170 + gap * (i + 0.5);
    if (i % 2 === 0) brush(52, y - gap * 0.49, 1167, gap, '#47639540');
    txt(name, 76, y - (note ? 10 : 0), 20, paper, 'left', plain);
    if (note) txt(note, 76, y + 11, 16, '#b9d9fc', 'left', plain);
    keySequence(p1, 715, y, gold);
    keySequence(p2, 1050, y, colors[1]);
  });
  txt(guide.tip, 640, 608, 17, '#b9d9fc', 'center', plain);
  hints([
    ['← →', 'Change page'],
    ['Enter', 'Next page', confirm],
    ['Esc', 'Return', back],
    ['P', 'Pause in battle'],
    ['F', 'Fullscreen', full],
    ['M', muted ? 'Unmute' : 'Mute', () => input('KeyM')],
  ]);
}
function play() {
  if (screenName === 'fight') fightSubframe = carry * 0.06;
  arena(battle, fightSubframe);
  if (screenName === 'fight') {
    if (kind === 3) return Online.hud();
    brush(1220, 664, 48, 35, '#050c18ae');
    rect(1238, 672, 4, 17, paper);
    rect(1246, 672, 4, 17, paper);
    region(1211, 649, 65, 62, -1, back);
    if (!battle.cut && !battle.impactSide && !battle.ending && (kind === 2 || battle.time < 357)) {
      const fighter = battle.p[0].id;
      const defense = fighter === 1 ? 'S  Ultra Instinct' : 'S  Guard';
      let technique;
      if (fighter === 2) technique = 'S+U  Swap    S+I  Genjutsu';
      else if (fighter === 1) technique = 'U  Orb    S+U  Barrier';
      else if (inCombo(battle.p[0], battle.p[1]))
        technique = battle.anchors.length ? 'W+L / S+U  Planted kunai' : 'No planted kunai';
      else
        technique = battle.p[1].mark
          ? 'U  Slash / Kunai    W+L  Warp'
          : 'U  Seal / Kunai    S+U  Warp';
      const training = kind === 2 ? '    T  Dummy shot' : '';
      txt(
        kind === 1
          ? 'P1   WASD   /   Q E  Circle   /   J K L   U I O           P2   Arrows   /   , .  Circle   /   1 2 3   4 5 6           P   Pause'
          : `A D  Move    Q E  Circle    ${defense}    J  Attack    K  Jump    L  Dash    ${technique}    I  Special    O  Assist${training}    P  Pause`,
        640,
        681,
        kind === 2 ? 16 : 17,
        paper,
        'center',
        plain,
        4,
      );
    }
  } else {
    rect(0, 0, 1280, 720, '#050913aa');
    brush(305, 93, 670, 501, '#050916d9');
    const pause = screenName === 'pause';
    txt(
      pause ? 'Paused' : names[battle.p[battle.win].id] + ' wins!',
      640,
      180,
      60,
      gold,
      'center',
      display,
      6,
      0.14,
    );
    if (!pause) txt(battle.score.join('    —    '), 640, 247, 32, paper, 'center', display, 3);
    menuList(515, pause ? 278 : 328, menuOptions(), 368, 62);
    hints([
      ['↑↓', 'Select'],
      ['Enter', 'Confirm', confirm],
      ['Esc', pause ? 'Resume' : 'Main Menu', back],
    ]);
  }
}
function readControls(a, i) {
  const command = request[i].shift();
  return {
    dir: command?.dir ?? horizontal(a),
    depth: Number(held.has(i ? 'Period' : 'KeyE')) - Number(held.has(i ? 'Comma' : 'KeyQ')),
    guard: held.has(a[3]),
    press: command?.press || '',
  };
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
let prev = 0,
  carry = 0;
function loop(ms) {
  carry += Math.min(72, ms - (prev || ms));
  prev = ms;
  while (carry >= 1000 / 60) {
    tick();
    carry -= 1000 / 60;
  }
  regions = [];
  c.setTransform(1.5, 0, 0, 1.5, 0, 0);
  c.imageSmoothingQuality = 'high';
  if (['main', 'help'].includes(screenName)) Stage.hide();
  if (screenName === 'movie') Film.draw(carry * 0.06);
  else if (screenName === 'main') title();
  else if (screenName === 'online') Online.draw();
  else if (screenName === 'select') selectScreen();
  else if (screenName === 'help') help();
  else play();
  if (menuTicks < 15 && screenName !== 'pause' && screenName !== 'results') {
    const u = menuTicks / 15,
      x = 1330 * Math.pow(1 - u, 3);
    if (x > 4) {
      rect(0, 0, x - 1, 720, black);
      brush(x - 125, -28, 135, 772, black, 4);
    }
  }
  requestAnimationFrame(loop);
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
