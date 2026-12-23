'use strict';

// Presentation uses the same 1280 by 720 coordinates as the in-fight HUD.
// A selection belongs to the menu only. No random pick advances a match RNG.
const Setup = (() => {
  const confirmKeys = ['Enter', 'KeyJ', 'Space'];
  const direction = {
    KeyA: -1,
    ArrowLeft: -1,
    KeyD: 1,
    ArrowRight: 1,
    KeyW: -2,
    ArrowUp: -2,
    KeyS: 2,
    ArrowDown: 2,
  };
  const ink = '#190f13',
    cream = '#fff7db';
  const readyTicks = 45,
    stampTicks = 19;
  const book = 'Georgia, "Times New Roman", serif';
  let moveRow = -1,
    stampTime = -90,
    stageTime = -90,
    previousStage = 0;
  let lastMode = -1,
    modeTime = -90;
  const now = () => t + carry * 0.06;
  const smooth = (v) => 1 - (1 - clamp(v, 0, 1)) ** 3;
  const cpu = () => kind === 0;
  const opponent = () => (kind === 1 ? '2P' : kind === 2 ? 'Dummy' : 'COM');
  const fighter = () => (slot === 0 ? choice : rival);
  const rows = () => guides[fighter() + 1].rows;
  function start(side = 0) {
    moveRow = -1;
    stampTime = t - 60;
    if (choice === rival) rival = nextFighter(rival, 1, choice);
    openScreen('select', side);
  }
  function pick(id) {
    if (slot > 1 || moveRow >= 0 || id === fighter() || (slot === 1 && id === choice)) return;
    if (slot === 0) {
      if (id === rival) rival = choice;
      choice = id;
    } else rival = id;
    Sound.play('move', slot ? 0.47 : -0.47);
  }
  function neighbor(id, delta, excluded) {
    // Horizontal motion wraps on the same row. When the other square
    // is already taken, continue to the next available fighter.
    const x = id % 2;
    if (Math.abs(delta) === 1) {
      const next = id + (x ? -1 : 1);
      return next === excluded ? nextFighter(id, delta, excluded) : next;
    }
    let next = (id + delta + names.length) % names.length;
    if (next === excluded) next = (next + delta + names.length) % names.length;
    return next;
  }
  function random() {
    const pool = names.map((_, i) => i).filter((i) => i !== fighter() && (!slot || i !== choice));
    pick(pool[Math.floor(Math.random() * pool.length)]);
  }
  function moveList() {
    moveRow = moveRow >= 0 ? -1 : 0;
    regions = [];
    Sound.play(moveRow < 0 ? 'back' : 'select');
  }
  function lock() {
    if (slot === 2) return showStage();
    Sound.play('select', slot ? 0.48 : -0.48);
    slot++;
    stampTime = t;
    regions = [];
  }
  function showStage() {
    stageTime = t - 30;
    openScreen('stage');
  }
  function changeStage(id) {
    if (id === arenaIndex) return;
    previousStage = arenaIndex;
    stageTime = t;
    arenaIndex = id;
    Sound.play('move');
  }
  function difficulty(dir) {
    level = (level + 3 + dir) % 3;
    Sound.play('move');
  }
  function launch() {
    Sound.play('select');
    openScreen('versus');
  }
  function backOne() {
    if (screenName === 'versus') showStage();
    else if (screenName === 'stage') start(1);
    else if (moveRow >= 0) moveRow = -1;
    else if (slot > 0) {
      slot--;
      stampTime = t - 60;
    } else openScreen('main', modeIndex[kind]);
    regions = [];
  }
  function inputKey(key) {
    const delta = direction[key],
      enter = confirmKeys.includes(key);
    if (screenName === 'versus') {
      if (enter) begin();
      return;
    }
    if (screenName === 'stage') {
      if (enter) launch();
      else if (Math.abs(delta) === 1 || key === 'KeyR') changeStage(1 - arenaIndex);
      else if (delta && cpu()) difficulty(-delta / 2);
      return;
    }
    if (slot === 2) {
      if (enter) showStage();
      return;
    }
    if (key === 'KeyX' || (moveRow >= 0 && enter)) return moveList();
    if (moveRow >= 0) {
      if (delta) {
        moveRow = (moveRow + rows().length + Math.sign(delta)) % rows().length;
        Sound.play('move');
      }
    } else if (enter) lock();
    else if (key === 'KeyR') random();
    else if (delta) pick(neighbor(fighter(), delta, slot === 1 ? choice : -1));
  }
  function advance() {
    if (screenName === 'select' && slot === 2 && t - stampTime >= readyTicks) showStage();
    if (screenName === 'versus') {
      if (menuTicks === stampTicks + 9) Sound.play('round');
      if (menuTicks >= stampTicks + 85) begin();
    }
  }

  // Type is drawn in multiple passes so the ink edge stays intact at 4K.
  function type(
    s,
    x,
    y,
    n,
    col = cream,
    max = 1200,
    outline = 0,
    border = ink,
    family = brushName,
    align = 'center',
    tilt = 0,
  ) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.font = (family === book || family === plain ? 'bold ' : '') + n + 'px ' + family;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.scale(Math.min(1, max / Math.max(1, c.measureText(s).width)), 1);
    if (outline) {
      c.strokeStyle = border;
      c.lineWidth = outline;
      c.strokeText(s, 0, 0);
    }
    c.fillStyle = col;
    c.fillText(s, 0, 0);
    c.restore();
  }
  function foil(y, h, hot = false) {
    return shade(
      0,
      y,
      0,
      y + h,
      hot
        ? ['#fffdeb', '#ffc541', '#ce6112', '#ffe69f']
        : ['#6a311e', '#ffe9a5', '#b47231', '#753418', '#ffd878'],
    );
  }
  function line(path, col, width = 2) {
    c.lineWidth = width;
    c.strokeStyle = col;
    c.stroke(new Path2D(path));
  }
  function brushTitleAt(label, x, y, w = 400) {
    c.save();
    c.translate(x, y);
    c.rotate(-0.034);
    brush(-w / 2, -25, w, 54, '#33160996', 9);
    brush(-w / 2, -29, w, 53, '#25171c', 23);
    brush(-w / 2 + 7, 21, w - 14, 4, '#ecad45', 1);
    type(label, 0, -2, 32, cream, w - 40, 3);
    c.restore();
  }
  function flecks(time, n = 65) {
    c.save();
    for (let i = 0; i < n; i++) {
      const r = noise(i + 16),
        speed = 0.17 + r * 0.41;
      const x = ((noise(i + 46) * 1500 + time * speed) % 1500) - 105;
      const y = 719 - ((noise(i + 510) * 860 + time * speed * 0.67) % 860);
      const glint = 0.5 + 0.5 * Math.sin(0.04 * time + 13 * r);
      c.globalAlpha = 0.28 + 0.7 * glint;
      const s = 1 + 2.2 * r;
      poly(i % 2 ? '#fff4b9' : '#ebaa33', x - s, y, x, y - s, x + s * 1.5, y, x, y + s * 0.8);
      if (glint > 0.97 && i % 3 === 0) glow(x, y, 14, '#ffed88', 0.7, 3);
    }
    c.restore();
  }
  function paperField(time) {
    Stage.hide();
    c.drawImage(image.washi, 0, 0, 1280, 720);
    flecks(time);
  }
  function prompt(items) {
    // Each prompt doubles as a hit target, with console face buttons when a pad is active.
    const pad = pads.active[0] || pads.active[1];
    const map = { Enter: 'A', Esc: 'B', R: 'Y', X: 'X', '← →': '↔', '↑ ↓': '↕', '↕ ↔': '✥' };
    const hues = { A: '#67bf46', B: '#f14b2e', Y: '#ffa922', X: '#3898de' };
    rect(0, 644, 1280, 76, shade(0, 644, 0, 720, ['#160d1200', '#100b11f2', '#0a0911']));
    let x = 1246;
    for (const [key, label, fn] of items.slice().reverse()) {
      const glyph = (pad && map[key]) || key;
      const circle = pad && hues[glyph];
      c.font = 'bold 18px ' + book;
      const width = Math.ceil(c.measureText(label).width);
      const kw = circle ? 28 : Math.max(29, glyph.length * 10 + 12);
      type(label, x, 687, 18, '#fffcf1', width + 3, 2, '#170b0e', book, 'right');
      const xx = x - width - kw - 8;
      if (circle) {
        c.save();
        c.translate(xx + 14, 686);
        duelDisk(15, '#241a19');
        duelDisk(13, hues[glyph]);
        duelDisk(10, '#0f0e1877');
        c.restore();
      } else {
        poly('#0e080a', xx - 3, 672, xx + kw + 5, 672, xx + kw + 1, 701, xx - 7, 701);
        poly('#fff7dd', xx - 1, 674, xx + kw + 3, 674, xx + kw - 1, 699, xx - 5, 699);
        poly('#d8b483', xx - 4, 696, xx + kw - 1, 696, xx + kw - 1, 699, xx - 5, 699);
      }
      type(glyph, xx + kw / 2 - 1, 687, 16, circle ? 'white' : ink, kw - 4, 0, ink, plain);
      if (fn) region(xx - 13, 660, x - xx + 23, 58, -1, fn);
      x = xx - 32;
    }
  }
  function chevron(x, y, angle, sz = 1) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(sz, sz);
    poly('#9b2203', -12, -11, 11, 0, -12, 11, -6, 0);
    poly('#fff5c9', -8, -8, 7, 0, -8, 8, -3, 0);
    poly('#ff971e', -6, -6, 5, 0, -6, 6, -2, 0);
    c.restore();
  }
  function titleArt(time) {
    // Keep the impact fixed during the push-in. The lights travel with the painting.
    const zoom = 1.014 + 0.012 * Math.sin(time / 107);
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.057);
    c.save();
    c.translate(890 * (1 - zoom), 390 * (1 - zoom));
    c.scale(zoom, zoom);
    c.drawImage(image.cover, 0, 0, 1280, 720);
    rect(0, 0, 615, 720, shade(0, 0, 615, 0, ['#040f25ab', '#07153485', '#03142f00']));
    glow(550, 454, 142, '#3edbff', 0.19 + (1 - pulse) * 0.23);
    glow(834, 244, 56, '#3ac8ff', 0.12 + pulse * 0.23);
    glow(890, 390, 158, '#ffa037', 0.16 + pulse * 0.26);
    glow(890, 390, 166, '#fff2b4', pulse * 0.36, 9);
    c.translate(890, 390);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 36; i++) {
      const age = (time / (32 + noise(i + 22) * 42) + noise(i + 63)) % 1;
      const d = 26 + (115 + noise(i + 98) * 286) * age;
      const length = (1 - age) * 17 + 2;
      c.save();
      c.rotate(noise(i + 205) * 2 * pi);
      c.globalAlpha = Math.sin(age * pi) * 0.8;
      poly(i % 4 ? '#ffb34a' : '#6feaff', d - length, 0, d, -1.2, d + 4, 0, d, 1.2);
      c.restore();
    }
    c.restore();
    flecks(time, 58);
  }
  function title() {
    const time = now(),
      beat = 0.5 + 0.5 * Math.sin(time * 0.08);
    titleArt(time);
    c.save();
    c.translate(14, 24 - 100 * (1 - smooth(menuTicks / 18)));
    c.rotate(-0.043);
    c.drawImage(image.logo, 0, 0, 480, 160);
    c.restore();
    if (lastMode !== slot) {
      lastMode = slot;
      modeTime = time;
    }
    const focus = smooth((time - modeTime) / 9);
    const rows = modes.map((label, i) => {
      const hot = i === slot,
        y = 231 + 61 * i + (i === slot ? 0 : i < slot ? -9 : 9),
        x = 247 + Math.sin(i * 0.94) * 32;
      region(25, y - 28, 468, 57, i);
      return { hot, x, y, label, i };
    });
    for (const { hot, x, y, label, i } of rows.sort((a, b) => a.hot - b.hot)) {
      c.save();
      c.translate(x - (1 - smooth((menuTicks - 1.2 * i) / 17)) * 430, y);
      c.rotate(-0.055 + 0.014 * i);
      if (hot) {
        c.translate((1 - focus) * -17, 0);
        c.scale(0.95 + focus * 0.05, 0.96 + 0.04 * focus);
        brush(
          -241,
          -28,
          498,
          68,
          shade(0, 0, 1, 0, ['#02142100', '#091a20e6', '#112d30de', '#0b283800']),
          32,
        );
        glow(0, 0, 220, '#d4ff37', 0.25 + 0.1 * beat, 40);
        for (const a of [-1, 1]) chevron(0, a * (38 + beat * 4), (a * pi) / 2, 0.84);
      }
      const n = hot ? 56 : 39;
      c.shadowBlur = 8;
      c.shadowOffsetY = 4;
      c.shadowColor = '#000a14';
      type(label, 0, 4, n, '#04161a', 470, 9, '#061015');
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
      const pigment = hot
        ? shade(0, -28, 0, 25, ['#fffde5', '#fff983', '#adf755', '#53cd65'])
        : shade(0, -21, 0, 20, ['#fff9e1', '#bad69a', '#64b493']);
      type(label, 0, 0, n, pigment, 470, hot ? 3 : 1.6, hot ? '#2a631d' : '#19312b');
      c.restore();
    }
    const descriptions = [
      'Face a CPU rival in a best-of-three match.',
      'Play a friend on this Mac.',
      'Create a private room or join a friend.',
      'Practice techniques against a training dummy.',
      'Watch a live exhibition battle.',
      'Learn the controls and each fighter’s techniques.',
    ];
    brush(-57, 594, 718, 59, shade(0, 0, 1, 0, ['#08091aff', '#0a0b1bf2', '#0b0d1fde', '#100b1700']), 9);
    brush(-50, 596, 614, 3, shade(0, 0, 1, 0, ['#b05015', '#ffc45c', '#dd6b1800']), 8);
    type(descriptions[slot], 35, 624, 21, cream, 528, 2, ink, book, 'left');
    prompt([
      ['↑ ↓', 'Select'],
      ['F', 'Fullscreen', full],
      ['N', muted ? 'Unmute' : 'Mute', toggleMute],
      ['Enter', 'Confirm', confirm],
    ]);
  }
  function icon(id, x, y, size) {
    c.save();
    c.translate(x, y);
    c.scale(size / 70, size / 70);
    if (id < 2) cutFrame(id, -35, -35, 70, 70, id ? 1.16 : 1.06);
    else duelPortrait(id);
    c.restore();
  }
  // Broken rings, a raised fox muzzle and a burst of dry seal ink.
  // The stamp is also used to mark the chosen stage.
  function seal(x, y, r, age, blue = false) {
    const pop = 1 - smooth(age / 10);
    const tone = blue ? '#176985' : '#bd240d';
    c.save();
    c.translate(x, y);
    c.rotate(-0.24 - 0.27 * pop);
    c.globalAlpha *= 1 - pop;
    c.scale((r / 77) * (1 + pop * 1.9), (r / 77) * (1 + pop * 1.9));
    duelDisk(78, '#fff1cfea');
    duelArc(75, -pi, pi, tone, 4);
    duelArc(68, 0.7, 5.58, tone, 2.3);
    duelArc(69, -0.6, 0.59, tone, 5);
    for (let i = 0; i < 48; i++) {
      const a = tau * noise(i + 9),
        rho = 74 + noise(i + 59) * 15;
      rect(
        Math.sin(a) * rho,
        Math.cos(a) * rho,
        noise(i + 365) * 3 + 0.35,
        noise(i + 9) * 2 + 1,
        tone,
      );
    }
    for (let i = 0; i < 13; i++) {
      c.save();
      c.rotate((i - 6) * 0.19);
      poly(tone, -4, -42, 0, -(i % 2 ? 58 : 64), 4, -42);
      c.restore();
    }
    for (const side of [1, -1]) {
      c.save();
      c.scale(side, 1);
      poly(
        tone,
        0,
        -18,
        20,
        -23,
        59,
        -38,
        47,
        -5,
        55,
        9,
        48,
        6,
        51,
        23,
        32,
        30,
        0,
        49,
        0,
        39,
        28,
        21,
        36,
        7,
        22,
        10,
        10,
        7,
        0,
        -8,
      );
      poly(tone, 48, -27, 42, -6, 29, -14);
      poly(tone, 6, 4, 28, 13, 12, 13);
      line('M8 29 Q20 17 31 18 M0 57 Q20 56 35 44', tone, 4);
      c.restore();
    }
    poly(tone, -9, 23, 0, 20, 9, 23, 0, 31);
    for (let i = 0; i < 145; i++)
      rect(
        noise(i + 20) * 126 - 63,
        noise(2 * i + 105) * 120 - 60,
        noise(i) * 3 + 0.4,
        1.1,
        '#fff4cca6',
      );
    c.restore();
  }
  // A silk backing and a slightly twisted paper layer under the portrait squares.
  function scroll(x, y, active, side) {
    c.save();
    c.translate(x, y);
    c.rotate(side * 0.073);
    c.shadowColor = '#3e130b88';
    c.shadowBlur = 14;
    c.shadowOffsetY = 9;
    rect(-109, -193, 218, 390, '#962315');
    c.shadowBlur = 0;
    c.shadowOffsetY = 0;
    rect(
      -106,
      -191,
      212,
      384,
      shade(-106, 0, 106, 28, ['#782513', '#b83e20', '#95281b', '#c65a32', '#67151b']),
    );
    for (let i = 0; i < 2; i++) {
      c.strokeStyle = i ? '#ffd06e' : '#ffdd8b8e';
      c.lineWidth = i ? 1 : 2;
      c.strokeRect(-101 + 4 * i, -186 + 4 * i, 202 - 8 * i, 374 - 8 * i);
    }
    for (const [a, b] of [
      [-105, -193],
      [105, 193],
    ]) {
      c.save();
      c.translate(a, b);
      for (let i = 0; i < 5; i++) duelArc(i * 10 + 11, 0, tau, '#ffbd572f', 3);
      c.restore();
    }
    c.rotate(-side * 0.116);
    rect(-101, -176, 202, 353, '#531c13');
    rect(
      -99,
      -174,
      198,
      349,
      shade(
        -100,
        -160,
        96,
        156,
        active
          ? ['#fffad7', '#eca139', '#ffdf75', '#82210a']
          : ['#f2dfb9', '#ac7e4b', '#eec996', '#654332'],
      ),
    );
    c.globalAlpha = 0.72;
    c.drawImage(image.washi, 70, 0, 400, 770, -94, -168, 188, 335);
    c.restore();
  }
  function grid(side, id, role, active, excluded, choose, hover, count = 6, lockAge = null) {
    const time = now(),
      pulse = (Math.sin(time * 0.13) + 1) / 2;
    const x0 = side ? 1151 : 129,
      y0 = 262;
    const slide = (1 - smooth((menuTicks - 2) / 16)) * 260 * (side ? 1 : -1);
    const exit = lockAge === null ? 0 : smooth(lockAge / 12);
    const sx = x0 + slide + exit * (side ? 1 : -1) * 290;
    const theme = side ? (role === 'COM' || role === 'Dummy' ? '#219440' : '#236fb5') : '#d64215';
    c.save();
    if (exit < 1) scroll(sx, y0, active, side ? 1 : -1);
    type(
      role,
      x0 + slide,
      56,
      45,
      theme,
      182,
      6,
      '#fff3ce',
      brushName,
      'center',
      side ? 0.055 : -0.067,
    );
    if (exit < 1) {
      const cells = [];
      for (let i = 0; i < count; i++) {
        const hot = id === i,
          blocked = excluded === i;
        const x = sx + ((i % 2) - 0.5) * 86,
          y = y0 + (Math.floor(i / 2) - 1) * 87;
        cells.push({ x, y, i, hot, blocked });
        if (active && !blocked && choose) {
          region(x - 43, y - 43, 86, 87, -1, () => choose(i), hover ? () => hover(i) : null);
        }
      }
      for (const { x, y, i, hot, blocked } of cells.sort((a, b) => a.hot - b.hot)) {
        const selected = hot && active;
        const s = selected ? 93 + 2 * pulse : 80;
        c.save();
        c.translate(x, y);
        const half = s / 2;
        c.shadowBlur = selected ? 16 : 4;
        c.shadowColor = selected ? '#fff49e' : '#230600b0';
        c.shadowOffsetY = 2;
        rect(-half - 3, -half - 3, s + 6, s + 6, '#321708');
        c.shadowBlur = c.shadowOffsetY = 0;
        rect(-half - 2, -half - 2, s + 4, s + 4, hot ? foil(-half, s, true) : foil(-half, s));
        rect(-half, -half, s, s, '#1a1115');
        icon(i, 0, 0, s - 3);
        if (!active || blocked) rect(-half, -half, s, s, blocked ? '#130d17bf' : '#25132628');
        if (blocked) {
          c.strokeStyle = '#fff7dc8a';
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(-30, 30);
          c.lineTo(30, -30);
          c.stroke();
        }
        if (hot) {
          c.lineWidth = selected ? 4 : 3;
          c.strokeStyle = selected ? '#fff996' : theme;
          c.strokeRect(-half, -half, s, s);
          if (selected) {
            c.strokeStyle = '#51e8ff';
            c.lineWidth = 3;
            c.strokeRect(-half + 3, -half + 3, s - 6, s - 6);
            for (let j = 0; j < 4; j++) {
              poly(
                '#fffdea',
                -half - 4,
                -half + 13,
                -half - 4,
                -half - 4,
                -half + 13,
                -half - 4,
                -half + 4,
                -half + 4,
              );
              c.rotate(pi / 2);
            }
            glow(half - 3, -half + 3, 20, '#ffffce', 0.8);
          }
        }
        c.restore();
      }
      if (active) {
        for (const d of [-1, 1]) chevron(sx, y0 + d * (149 + 3 * pulse), (d * pi) / 2, 0.92);
      }
    }
    if (lockAge !== null) {
      seal(x0, 329, 82, lockAge + 1);
      if (lockAge > 5)
        type('Ready', x0, 417, 27, '#fff2cb', 172, 6, '#76200e', brushName, 'center', -0.09);
    }
    c.restore();
  }
  const styles = [
    'Fourth Hokage',
    'Angel Attendant',
    'Rinnegan',
    'Mangekyo Sharingan',
    'Orange Mask',
    'Six Paths',
  ];
  const techniques = [
    ['Flying Raijin • Flash Dance', 'Rasengan'],
    ['Temporal Do-Over', 'Divine Light'],
    ['Amenotejikara', 'Chibaku Tensei'],
    ['Tsukuyomi', 'Amaterasu'],
    ['Kamui Dimension', 'Vortex Fireball'],
    ['Triple Heavenfall', 'Majestic Destroyer Flame'],
  ];
  // Curled ink ends face inward. Keep the text upright for both players.
  function banner(side, id, labelY = 545) {
    const reverse = side ? -1 : 1,
      cx = side ? 956 : 324;
    c.save();
    c.translate(side ? 1280 : 0, labelY);
    c.scale(reverse, 1);
    brush(-65, -9, 663, 92, '#1c1418', side + 5);
    for (const i of [0, 1]) {
      const y = i * 39;
      rect(
        0,
        y,
        578,
        38,
        shade(
          0,
          y,
          0,
          y + 38,
          i ? ['#091215', '#0d343b', '#061011'] : ['#1a0a0a', '#43170e', '#110c10'],
        ),
      );
      rect(
        0,
        y,
        568,
        1.5,
        shade(0, 0, 568, 0, ['#b76e3c00', i ? '#83eee6' : '#ff9353', '#fee9c357']),
      );
    }
    for (let i = 0; i < 15; i++)
      rect(0, noise(78 + i) * 85, 62 + noise(i + 11) * 156, 1, '#cbb58a3d');
    c.translate(576, 37);
    duelDisk(47, '#130e12');
    duelArc(39, 0.4, 5.94, '#704127', 2);
    duelArc(33, 0.1, 5.5, '#bb7f3b', 1);
    c.rotate(-0.09);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = i % 2 ? '#ffb837' : '#de6724';
      c.fill(new Path2D('M0 -8 Q2 -34 33 -31 Q14 -24 23 -8 Q28 5 9 10 Q17 -4 0 -8'));
      c.rotate(tau / 3);
    }
    duelDisk(10, '#ffc95c');
    duelDisk(6, '#501b0b');
    c.restore();
    type(techniques[id][0], cx, labelY + 19, 23, '#ffac73', 406, 3, '#170911', book);
    type(techniques[id][1], cx, labelY + 58, 22, '#86fff3', 401, 3, '#110d13', book);
  }
  function fighterTitle(id, side, xx = side ? 875 : 405, y = 469, size = 46) {
    const words = fighterNames[id].split(' ');
    c.save();
    c.translate(xx, y);
    c.rotate(side ? 0.044 : -0.044);
    const name = words.join(' ');
    type(name, 1, 4, size, '#000000', 422, 10, '#140e17');
    type(name, 0, 0, size, '#ffffff', 422, 7, '#140e17');
    type(styles[id], 0, 42, 18, cream, 300, 4, ink, book);
    c.restore();
  }
  function versusInk(x, y, sz, time) {
    c.save();
    c.translate(x, y);
    c.scale(sz, sz);
    c.rotate(-0.12);
    const glyph = new Path2D(
      'M-105 -61L-41 -78L-54 -65L-46 1Q-20 -60 54 -114L45 -100L67 -111Q-9 -41 -38 38L-61 51L-78 -48L-83 -43L-82 -55Z M94 -57Q92 -33 61 -6L63 -25Q39 -25 4 9Q80 -5 65 31Q54 69 -68 117L-55 103L-78 109Q-10 77 33 33Q-55 56 -26 13Q5 -30 61 -57Q82 -68 94 -57Z',
    );
    c.lineJoin = 'round';
    c.shadowColor = '#ffb024';
    c.shadowBlur = 18 * sz;
    for (const [col, w] of [
      ['#853118', 10],
      ['#ffffd1', 6],
    ]) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.stroke(glyph);
      c.shadowBlur = 0;
    }
    c.fillStyle = shade(0, -80, 0, 103, ['#ffd859', '#c3460c', '#f9a11d', '#8a2103']);
    c.fill(glyph);
    c.save();
    c.clip(glyph);
    for (let i = 0; i < 180; i++)
      rect(
        noise(i + 233) * 190 - 92,
        noise(i * 1.41) * 210 - 106,
        1 + noise(i + 8) * 3,
        1.5,
        '#fff0b366',
      );
    rect(-128, ((time * 2.4) % 380) - 190, 270, 23, '#fffac02a');
    c.restore();
    c.restore();
  }
  function techniquesPage() {
    regions = [];
    const x = slot ? 642 : 40;
    rect(0, 0, 1280, 720, '#18122650');
    rect(x - 4, 31, 606, 604, '#572413');
    rect(x - 2, 33, 602, 600, foil(20, 620));
    rect(x, 35, 598, 596, '#110e18ed');
    brush(x + 6, 40, 587, 57, '#69301c', 51);
    type(names[fighter()] + '   /   Techniques', x + 299, 67, 29, cream, 557, 3);
    const options = rows(),
      step = Math.min(44, 413 / options.length);
    for (const [i, [title, key, p2]] of options.entries()) {
      const y = 97 + step * (i + 0.5),
        active = moveRow === i;
      if (active) {
        brush(x + 15, y - step / 2, 570, step + 2, '#aa370d', 55);
        rect(x + 40, y + step * 0.38, 505, 1.5, '#ffd389');
        chevron(x + 23, y, 0, 0.68);
      }
      const binding = kind === 1 && slot ? p2 : key;
      type(title, x + 42, y, 19, active ? cream : '#a3f2ed', 382, 2, ink, book, 'left');
      type(binding, x + 565, y, 18, '#ffce6c', 124, 2, ink, plain, 'right');
      region(x + 8, y - step / 2, 582, step, -1, moveList, () => {
        moveRow = i;
      });
    }
    type(options[moveRow][3], x + 299, 540, 18, cream, 556, 1, ink, book);
    brush(x + 103, 574, 396, 41, shade(0, 0, 1, 0, ['#b5310a', '#ff9728', '#c63914']), 3);
    type('Back to Selection', x + 299, 594, 23, cream, 396, 3);
    region(x + 95, 569, 408, 54, -1, moveList);
    prompt([
      ['↑ ↓', 'Move'],
      ['Esc', 'Close', moveList],
    ]);
  }
  function select() {
    const time = now(),
      age = time - stampTime;
    paperField(time);
    Stage.lineup(choice, rival, time, slot > 0, slot === 2);
    for (let i = 0; i < 2; i++) {
      const id = i ? rival : choice;
      const locked = slot > i;
      grid(
        i,
        id,
        i ? opponent() : '1P',
        slot === i,
        i ? choice : -1,
        (id) => {
          pick(id);
          lock();
        },
        pick,
        6,
        locked ? (slot === i + 1 ? age : 80) : null,
      );
      banner(i, id);
      fighterTitle(id, i);
    }
    versusInk(640, 585, 0.39, time);
    if (moveRow >= 0) techniquesPage();
    else {
      prompt(
        slot < 2
          ? [
              ['↕ ↔', 'Move'],
              ['X', 'Techniques', moveList],
              ['R', 'Random', random],
              ['Enter', 'Confirm', lock],
              ['Esc', 'Back', back],
            ]
          : [
              ['Enter', 'Select Stage', showStage],
              ['Esc', 'Back', back],
            ],
      );
      if (slot < 2)
        type('Select Character', 33, 686, 26, cream, 328, 3, ink, brushName, 'left', -0.015);
      if (slot === 2 && age > readyTicks - 10)
        rect(
          0,
          0,
          1280,
          720,
          'rgba(255,253,234,' + clamp((age - readyTicks + 10) / 10, 0, 1) + ')',
        );
    }
  }

  // The name rail ends in a flame-shaped crest. Counter-rotate the
  // right-hand ornament while keeping the ink contour facing inward.
  function stageCrest(x, y, dir, time) {
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);
    const bend = 4 * Math.sin(time * 0.092);
    const shape = new Path2D(
      'M50 4 Q33 -39 -12 -18 Q-38 -9 -54 -16 Q-40 -3 -28 -3 Q-42 11 -85 ' +
        (4 + bend) +
        ' Q-51 30 -12 11 Q13 0 13 16 Q12 22 3 21 Q18 34 31 20 L42 12 L70 10 Z',
    );
    c.lineJoin = 'round';
    c.lineWidth = 7;
    c.strokeStyle = '#7a2309';
    c.stroke(shape);
    c.fillStyle = shade(0, -20, 0, 22, ['#ffe880', '#fffde2', '#ffc052']);
    c.fill(shape);
    line('M32 7 Q17 -18 -13 -4 Q12 -9 18 5 Q24 16 29 7 Z', '#c34010', 4);
    line('M-16 -13 Q-38 ' + (-27 + bend) + ' -70 -19 M-34 -27 Q-54 -20 -78 -24', '#ffc859', 2);
    c.restore();
  }
  function stage() {
    const time = now(),
      age = time - stageTime,
      u = smooth(age / 15);
    const shots = [image.falls, image.court];
    paperField(time);
    const zoom = 1.03 + 0.016 * Math.sin(time * 0.021);
    // Actual views from the two in-game stages, sized for the horizon.
    c.save();
    c.beginPath();
    c.rect(0, 0, 1280, 375);
    c.clip();
    const paint = (i) =>
      c.drawImage(shots[i], 640 - 640 * zoom, -56 - 95 * i, 1280 * zoom, 720 * zoom);
    if (u < 1) paint(previousStage);
    c.globalAlpha = u;
    paint(arenaIndex);
    c.restore();
    rect(0, 0, 1280, 135, shade(0, 0, 0, 135, ['#1f1624aa', '#04081400']));
    brushTitleAt('Select Stage', 159, 60, 373);
    type(modes[modeIndex[kind]], 1244, 50, 26, cream, 310, 5, ink, brushName, 'right');
    brush(-80, 320, 1490, 82, '#361a11', 14);
    brush(-80, 326, 1460, 71, '#68301d', 52);
    rect(0, 325, 1280, 2, '#ffd279');
    rect(0, 390, 1280, 3, '#ffdf94');
    for (const side of [-1, 1]) stageCrest(640 + side * 341, 357, -side, time);
    type(arenas[arenaIndex], 640, 358, 41, cream, 549, 4, ink, book);
    for (let i = 0; i < 2; i++) {
      const x = 640 + (i ? 1 : -1) * 187,
        y = 488,
        active = i === arenaIndex;
      const w = active ? 365 : 331,
        h = active ? 144 : 131;
      c.save();
      c.translate(x, y);
      c.shadowColor = '#48210abc';
      c.shadowBlur = 12;
      c.shadowOffsetY = 5;
      rect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, '#270f11');
      c.shadowBlur = c.shadowOffsetY = 0;
      rect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, active ? '#ffc641' : '#c79a62');
      c.drawImage(
        shots[i],
        0,
        shots[i].height * 0.12,
        shots[i].width,
        shots[i].height * 0.702,
        -w / 2,
        -h / 2,
        w,
        h,
      );
      if (!active) rect(-w / 2, -h / 2, w, h, '#14091a53');
      else {
        c.lineWidth = 3.5;
        c.strokeStyle = '#98f8ff';
        c.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
        glow(-w / 2, -h / 2, 25, '#fff593', 0.83);
      }
      rect(-w / 2, h / 2 - 53, w, 53, shade(0, h / 2 - 53, 0, h / 2, ['#10081500', '#060512e8']));
      type(arenas[i], 0, h / 2 - 21, 21, cream, 300, 3, ink, book);
      c.restore();
      region(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4, -1, () => {
        if (arenaIndex === i) launch();
        else changeStage(i);
      });
      const cx = i ? 1078 : 202;
      c.save();
      c.translate(cx, y);
      const id = i ? rival : choice;
      duelDisk(59, ink);
      duelDisk(56, foil(-54, 108, true));
      c.save();
      c.beginPath();
      c.arc(0, 0, 52, 0, tau);
      c.clip();
      icon(id, 0, 0, 108);
      c.restore();
      type(names[id], 0, 55, 26, '#fffbeb', 182, 6);
      c.restore();
    }
    if (cpu()) {
      brush(353, 579, 585, 60, '#25151cef', 7);
      type('CPU Difficulty', 529, 609, 20, cream, 185, 2, ink, book);
      type(difficulties[level], 736, 609, 25, '#ffdf80', 147, 3);
      for (const dir of [-1, 1]) {
        const x = 735 + dir * 98;
        chevron(x, 609, dir === 1 ? 0 : pi);
        region(x - 24, 584, 48, 50, -1, () => difficulty(dir));
      }
      region(666, 584, 141, 50, -1, () => difficulty(1));
    } else {
      type(kind === 1 ? 'First to two rounds' : 'Training', 640, 610, 28, cream, 560, 5);
    }
    prompt([
      ['← →', 'Stage'],
      ...(cpu() ? [['↑ ↓', 'Difficulty', () => difficulty(1)]] : []),
      ['Enter', kind === 2 ? 'Start Training' : 'Start Battle', launch],
      ['Esc', 'Back', back],
    ]);
  }

  function versus() {
    const age = menuTicks + carry * 0.06 - stampTicks;
    if (age < 0) {
      stage();
      regions = [];
      seal(1050, 195, 106, age + stampTicks + 1);
      if (age > -8) rect(0, 0, 1280, 720, 'rgba(255,250,229,' + clamp(1 + age / 8, 0, 1) + ')');
      region(0, 0, 1280, 720, -1, begin);
      return;
    }
    const time = now(),
      swipe = smooth(age / 15),
      drop = smooth((age - 9) / 13);
    paperField(time);
    c.save();
    c.globalAlpha = 0.82;
    for (let i = 0; i < 2; i++) {
      c.save();
      c.translate(i ? 1280 : 0, 0);
      c.scale(i ? -1 : 1, 1);
      c.rotate(-0.19);
      brush(
        -125,
        240,
        854,
        540,
        shade(0, 0, 0.96, 0, [i ? '#244d93' : '#c43c12', '#ffdc9522']),
        53 + i,
      );
      c.restore();
    }
    c.restore();
    Stage.lineup(choice, rival, time, true, true, 150 + (1 - swipe) * 430);
    const size = 1.71 + (1 - drop) * 2.2 + (0.09 * age) / 85;
    c.save();
    c.globalAlpha = drop;
    glow(640, 351, 305, '#fff8a2', 0.68);
    versusInk(640, 340, size, time);
    c.restore();
    for (let i = 0; i < 2; i++) {
      const x = (i ? 994 : 286) + (i ? 1 : -1) * 600 * (1 - swipe);
      brush(x - 310, 552, 620, 92, i ? '#183357dd' : '#7e1d0fda', 10 + i);
      fighterTitle(i ? rival : choice, i, x, 579, 44);
      type(i ? opponent() : '1P', x, 516, 40, i ? '#8bf6ff' : '#ffcf4a', 260, 7);
    }
    type(arenas[arenaIndex], 640, 673, 24, cream, 412, 5, ink, book);
    region(0, 0, 1280, 720, -1, begin);
    const flash = Math.max(0, 1 - age / 8, 1 - Math.abs(age - 18) / 8, (age - 72) / 13);
    if (flash > 0)
      rect(0, 0, 1280, 720, 'rgba(255,250,227,' + clamp(flash * (age < 65 ? 0.65 : 1), 0, 1) + ')');
  }

  function online(id, allowPick, excluded, count, choose) {
    const time = now();
    paperField(time);
    Stage.lineup(null, id, time, false, !allowPick);
    c.save();
    brush(-85, -43, 742, 810, '#211423f5', 2);
    brush(-68, -14, 688, 772, shade(0, 0, 0.9, 1, ['#261319', '#351619', '#160e1a']), 19);
    brush(-48, 126, 579, 7, foil(124, 9, true), 14);
    c.restore();
    if (allowPick) grid(1, id, '1P', true, excluded, choose, null, count);
    fighterTitle(id, 1, allowPick ? 853 : 913, 470, 42);
    banner(1, id);
  }
  return { start, backOne, inputKey, advance, select, title, stage, versus, online, prompt };
})();
