'use strict';
// Profiles, bezier guides and painting coordinates use millimetres.
// The generated mesh is in metres. All face marks use the skull's own UVs.
(() => {
  const heads = new Map();
  const pi = Math.PI,
    tau = 2 * pi;
  const { sin, cos, abs, exp, sqrt, pow, max, min } = Math;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sq = (x) => x * x;
  const smooth = (v) => ((v = max(0, min(1, v))), v * v * (3 - 2 * v));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const unit = (a) => {
    const r = 1 / (sqrt(dot(a, a)) || 1);
    return a.map((x) => x * r);
  };
  const add = (a, b, f = 1) => a.map((x, i) => x + b[i] * f);
  const bez = (a, b, c, t) =>
    a.map((x, i) => x * sq(1 - t) + 2 * b[i] * t * (1 - t) + c[i] * t * t);
  const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
  const color = (hex) => new THREE.Color(hex).toArray();
  const white = [1, 1, 1];

  // Cubic Hermite splines through irregularly spaced horizontal sections.
  function section(rows, y) {
    let k = 0;
    while (k < rows.length - 2 && rows[k + 1][0] < y) k++;
    const p = rows[max(0, k - 1)],
      a = rows[k],
      b = rows[k + 1],
      q = rows[min(rows.length - 1, k + 2)];
    const h = b[0] - a[0],
      t = max(0, min(1, (y - a[0]) / h));
    return a.map(
      (v, i) =>
        lerp(v, b[i], smooth(t)) +
        (t * sq(1 - t) * h * (b[i] - p[i])) / (b[0] - p[0]) -
        (sq(t) * (1 - t) * h * (q[i] - a[i])) / (q[0] - a[0]),
    );
  }
  function canvasTexture(w, h, paint) {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    paint(el.getContext('2d'));
    const map = new THREE.CanvasTexture(el);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }

  // Keep the neutral pose at full resolution. Each additional column
  // stores two short-lived expressions at half scale.
  const expressions = ['neutral', 'blink', 'hurt', 'shout', 'smile', 'lower', 'brace'];
  const swordExpressions = [...expressions, 'focus', 'exhale'];
  const faceFrames = new Map();
  function features(whis, sasuke, itachi, madara) {
    const frames = sasuke ? swordExpressions : expressions;
    const columns = (frames.length - 1) / 2;
    return canvasTexture(1024 + columns * 512, 1280, (c) => {
      frames.forEach((pose, index) => {
        const scale = index ? 0.5 : 1;
        c.save();
        c.translate(index ? 1024 + ((index - 1) % columns) * 512 : 0, index > columns ? 640 : 0);
        c.scale(scale, scale);
        c.beginPath();
        c.rect(0, 0, 1024, 1280);
        c.clip();
        c.translate(512, 640);
        c.scale(5.12, 5.12);
        if (madara) sixPathsFace(c, pose);
        else paintFace(c, whis, pose, sasuke, itachi);
        c.restore();
      });
    });
  }
  function brushes(c) {
    const path = (d, fill = null, stroke = null, w = 1) => {
      const p = new Path2D(d);
      if (fill) {
        c.fillStyle = fill;
        c.fill(p);
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = w;
        c.stroke(p);
      }
      return p;
    };
    const ellipse = (x, y, a, b, col) => {
      c.beginPath();
      c.ellipse(x, y, a, b, 0, 0, tau);
      c.fillStyle = col;
      c.fill();
    };
    const grad = (y0, y1, stops) => {
      const g = c.createLinearGradient(0, y0, 0, y1);
      stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v));
      return g;
    };
    return { path, ellipse, grad };
  }
  // The expression atlas holds linework, lid shadow and sclera. Mark the
  // aperture in its alpha channel, preserving opaque ink above the eye.
  function openIris(c, shape) {
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = 0.63;
    c.fillStyle = '#fff';
    c.fill(shape);
    c.restore();
  }
  // One strip per actor. Both eyes are drawn complete, so gaze can lead a
  // body turn or a weapon catch without deforming the lid or the lashes.
  const pupils = new Map();
  function irisTexture(id) {
    if (pupils.has(id)) return pupils.get(id);
    const whis = id === 1,
      sasuke = id === 2;
    const ink = sasuke ? '#191129' : whis ? '#271940' : '#122445';
    const texture = canvasTexture(768, 192, (c) => {
      const { path, ellipse, grad } = brushes(c);
      c.translate(384, 96);
      c.scale(4, 4);
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        const x = 36,
          y = 0,
          r = whis ? 8.8 : 9.64;
        if (id === 5) {
          ellipse(x, y, 32, 32, grad(-11, 10, ['#5f4d8d', '#b398eb', '#d2bff4']));
          for (const radius of [4.5, 9.1, 13.8, 18.5, 23.2, 27.9]) {
            c.beginPath();
            c.arc(x, y, radius, 0, tau);
            c.strokeStyle = '#403255';
            c.lineWidth = 0.9;
            c.stroke();
          }
          ellipse(x, y, 2.65, 2.65, '#140e25');
          ellipse(x + side * 3.6, y - 1.7, 1, 1, '#fffdfa');
        } else if (id === 3) {
          c.translate(x, y);
          ellipse(0, 0, 10.6, 10.6, ink);
          ellipse(0, 0, 9.3, 9.3, grad(-7, 9, ['#950925', '#fe1e32', '#ff5b5a']));
          for (let i = 0; i < 3; i++) {
            c.rotate(tau / 3);
            ellipse(0, -5.9, 1.6, 1.6, ink);
            path('M-1.5 -6 Q-1 -9 2.9 -8 Q1.3 -7 1.3 -6Z', ink);
          }
          ellipse(0, 0, 3, 3, '#0d0b14');
          ellipse(side * 4, -2, 1.1, 1, '#fffaff');
        } else if (sasuke) {
          const violet = side === 1;
          if (violet) {
            ellipse(x, y, 29, 29, grad(y - 13, y + 10, ['#73658d', '#ad96da', '#c5b1ed']));
            for (const r of [4.65, 9.25, 13.85, 18.45, 23]) {
              c.beginPath();
              c.arc(x, y, r, 0, tau);
              c.strokeStyle = '#39294e';
              c.lineWidth = 1;
              c.stroke();
            }
          } else {
            ellipse(x, y, 12, 12, ink);
            ellipse(x, y, 10.6, 10.6, grad(y - 12, y + 10, ['#450627', '#d8162e', '#ff6154']));
            c.beginPath();
            c.arc(x, y, 6.5, 0, tau);
            c.strokeStyle = '#590929';
            c.lineWidth = 0.65;
            c.stroke();
          }
          ellipse(x, y, 2.85, 2.85, '#0a0b11');
          for (let i = 0; i < (violet ? 6 : 3); i++) {
            c.save();
            c.translate(x, y);
            c.rotate((i * tau) / 3 + (i >= 3 ? pi / 3 : 0));
            c.translate(0, violet ? (i < 3 ? -4.65 : -9.25) : -6.5);
            if (violet) {
              ellipse(0, 0, 1.43, 1.43, ink);
              path('M-1.3 0 Q-1.1 -2.5 2.4 -2.6 Q.8 -1.7 1.2 0Z', ink);
            } else {
              // The three interlaced ellipses form the six points of the eye.
              c.translate(0, 6.5);
              c.beginPath();
              c.ellipse(0, 0, 4, 10.8, 0, 0, tau);
              c.strokeStyle = '#1a0c22';
              c.lineWidth = 1.55;
              c.stroke();
            }
            c.restore();
          }
          ellipse(x + side * 3.6, y - 1.8, 1.36, 1.32, '#fffdfa');
          ellipse(x - side * 4, y + 5, 0.77, 0.65, violet ? '#ffdefe' : '#ff987f');
        } else {
          ellipse(x, y, r + 0.55, r + 0.55, ink);
          ellipse(
            x,
            y,
            r - 0.69,
            r - 0.69,
            grad(
              y - r,
              y + r,
              whis
                ? ['#322351', '#8b65be', '#dcc4ff']
                : ['#10152d', '#142e59', '#206fa6', '#8fe9ff'],
            ),
          );
          c.globalAlpha = whis ? 0.42 : 0.22;
          for (let i = 0; i < 19; i++) {
            const a = (i * tau) / 19;
            c.beginPath();
            c.moveTo(x + 3.7 * cos(a), y + 3.7 * sin(a));
            c.lineTo(x + (r - 1.6) * cos(a), y + (r - 1.6) * sin(a));
            c.strokeStyle = i % 2 ? '#f2feff' : '#161731';
            c.lineWidth = 0.47;
            c.stroke();
          }
          c.globalAlpha = 1;
          ellipse(x, y, whis ? 2.8 : 3.75, whis ? 3.2 : 4.1, '#161b32');

          // Sharp key reflection with a smaller bounce from the ground.
          ellipse(x + side * 4, y - 0.82, whis ? 2.4 : 1.82, whis ? 1.96 : 1.76, '#ffffff');
          ellipse(x - side * 3, y + 5.45, 1.07, 0.83, '#f3ffff');
          path('M31 5Q36 9 42 4 Q38 11 31 5Z', whis ? '#ffdcffee' : '#93faffdc');
        }
        c.restore();
      }
    });
    pupils.set(id, texture);
    return texture;
  }
  // The forehead eye lives in the facial atlas. Its tomoe stay fixed as
  // the two lower eyes track the rival independently of the head turn.
  function sixPathsFace(c, pose) {
    const { path, grad, ellipse } = brushes(c);
    const ink = '#202436',
      shade = '#677b7c';
    const closed = pose === 'hurt' || pose === 'blink',
      focus = pose === 'focus';
    c.lineCap = c.lineJoin = 'round';
    c.fillStyle = grad(-90, 110, ['#93a8b3', '#c9dedc', '#e5f0e8', '#d3e1df']);
    c.fillRect(-101, -126, 202, 252);
    path(
      'M-94 -86 H94 L90 10 L68 -11 L57 -42 L36 -47 L5 -47 L-26 -44 L-43 -44 L-62 -22 L-79 31 L-98 10Z',
      '#5a697e80',
    );
    path(
      'M-64 -48 Q-40 -28 -49 13 L-33 -31 L-23 -52Z M-28 -51 L-20 -27 L-20 -14 L-14 3 L-14 -26 L-17 -53Z',
      '#4456774d',
    );
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      path('M74 -20 Q83 4 73 40 L57 67 L82 47 L92 23 V-40Z', '#52657340');
      path('M9 5 L17 -11 L60 -12 L66 -7 L56 6 L21 11Z', '#77829a55');
      path('M8 -5 L14 -4 Q40 -14 57 -14 L48 -11 L62 -11 Q43 -10 15 0 L10 -1Z', '#586470');
      path('M10 -2 L14 -2 Q35 -11 59 -13 L44 -12 L33 -9 L14 -4Z', '#eff8fa');
      path('M13 14 L23 19 L39 20 L29 21 L19 18Z M52 14 L65 6 L59 13Z', shade);
      path('M21 22 Q37 26 49 19 M58 16 L62 14 M57 18 L61 16', null, '#667778bb', 0.82);
      if (closed) {
        path('M11 9 Q31 14 61 4 Q40 17 11 9Z', ink);
        path('M18 5 Q36 -1 55 1 M45 11 L59 8', null, shade, 1.1);
      } else {
        let lid =
          pose === 'lower'
            ? 'M13 10 Q34 6 60 6 L54 10 Q36 17 13 10Z'
            : 'M12 10 Q27 -1 60 0 L54 10 Q36 19 12 10Z';
        const opening = path(lid, '#b7a5dc', ink, 1.37);
        openIris(c, opening);
        if (pose !== 'lower') {
          path('M11 11 Q25 -2 59 -1 L64 -3 L55 10 L58 1 Q28 1 11 11Z', ink);
          path('M13 5 Q24 -4 54 -5 Q30 -5 13 5Z', shade);
        }
        path('M15 12 Q35 17 53 11 Q36 19 15 12Z', ink);
      }
      c.restore();
    }
    path('M-6 8 L-7 1 L-3 10Z M9 -3 L7 5 L7 0Z', shade);
    path('M2 20 L5 36 L10 50 L3 58 L-1 59 L4 52 Z', '#91a6a5');
    path('M1 25 L3 42 L7 50 L0 58 M-10 55 L-7 57 M8 55 L10 54', null, '#455052', 1.1);
    path('M-1 34 L-2 49 L-8 51Z', '#fafffc');
    if (pose === 'exhale' || pose === 'shout' || pose === 'brace' || pose === 'hurt') {
      const open = pose === 'shout' || pose === 'exhale';
      const mouth = path(
        open
          ? 'M-19 77 Q0 62 19 75 L16 85 Q0 81 -15 86Z'
          : 'M-23 76 Q-5 67 22 74 L20 79 Q2 76 -22 80Z',
        open ? '#55243e' : '#fff8ec',
        ink,
        1.6,
      );
      if (open) {
        c.save();
        c.clip(mouth);
        path('M-20 62 H23 V77 Q0 71 -20 78Z', '#f7f9fc');
        ellipse(1, 85, 13, 5, '#bb5262');
        c.restore();
      }
    } else if (pose === 'smile') {
      path('M-27 71 Q-11 78 8 74 Q20 74 29 68 Q17 79 -8 77 Q-20 76 -27 71Z', ink);
      path('M26 69 L29 67 L30 71Z', shade);
    } else {
      path('M-25 76 Q-9 72 1 74 Q14 75 26 72 Q19 76 1 76 Q-11 74 -25 76Z', ink);
    }
    path('M-9 84 Q2 82 10 84 L-2 86Z', '#8da3a5');
    path('M-16 -30 Q-16 -51 0 -51 Q14 -51 16 -30 Q12 -17 0 -13 Q-14 -19 -16 -30Z', '#67748388');
    c.save();
    c.translate(0, -33);
    c.scale(1, 1.12);
    ellipse(0, 0, 13, 13, '#251529');
    ellipse(
      0,
      0,
      11.7,
      11.7,
      grad(-12, 10, focus ? ['#8d092b', '#ff2446', '#ff8876'] : ['#4f0828', '#cb1038', '#fb4052']),
    );
    for (let k = 0; k < 3; k++) {
      const r = 4 + k * 3.2;
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.strokeStyle = '#500d28';
      c.lineWidth = 0.85;
      c.stroke();
      c.rotate(pi / 3);
      for (let j = 0; j < 3; j++) {
        c.rotate(tau / 3);
        c.save();
        c.translate(0, -r);
        ellipse(0, 0, 1.02, 1.02, ink);
        path('M-1 0 Q-.8 -2 1.8 -2 Q.8 -1 1 0Z', ink);
        c.restore();
      }
    }
    ellipse(0, 0, 2.5, 2.5, '#18081a');
    ellipse(-4, -5, 1.4, 1.2, '#ffddd3');
    c.restore();
  }
  function paintFace(c, whis, pose, sasuke, itachi) {
    // Canvas coordinates increase toward the chin.
    const pain = pose === 'hurt',
      lower = pose === 'lower',
      yell = pose === 'shout' || pose === 'brace',
      smile = pose === 'smile';
    c.lineJoin = c.lineCap = 'round';
    const ink = sasuke ? '#171526' : whis ? '#231b3b' : '#31151d';
    const shadow = whis ? '#697dae' : '#b46a5b';
    const crease = whis ? '#5c628f' : '#935348';
    const wash = whis ? '#7a8dbc63' : '#b7554850';
    const bright = whis ? '#f2fbff' : '#fff0cd';
    const { path, ellipse, grad } = brushes(c);
    c.fillStyle = grad(
      -87,
      110,
      sasuke
        ? ['#9b747f', '#e8bfb8', '#ffe5db', '#ffded4']
        : whis
          ? ['#adbee9', '#c1d8fa', '#cbe2ff', '#c5deff']
          : ['#cc8574', '#f1b192', '#ffcaab', '#f4b292'],
    );
    c.fillRect(-101, -126, 202, 252);
    // Contact shadow under the head protector or swept-back hairline.
    if (itachi) path('M-96 -59 H96 V71 L63 28 56 -2 Q0 -11 -55 -3 L-71 48 -96 71Z', '#663e5370');
    else if (sasuke)
      path(
        'M-93 -74 H93 L86 64 68 27 59 -4 65 -3 39 -28 45 -2 17 -14 9 -16 21 10 -8 -5 -22 -26 -21 -8 -45 -22 -55 -3 -60 38 -75 68 -87 59Z',
        '#71405767',
      );
    else if (!whis) {
      path('M-94 -49 L94 -49 L89 19 Q52 0 21 0 L10 5 L4 2 Q-60 2 -89 17 Z', '#85373992');
      path(
        'M-89 -34 H87L83 79 64 38 59 -4 49 15 43 -8 28 -14 28 6 8 -12 -4 -19 -25 1 -26 -14 -46 11 -50 -6 -64 18 -66 -5 -73 46 -88 60Z',
        '#71323f83',
      );
      // Broken creases along the bridge. Keep the brow well above the
      // lower lid even at the tightest point of a shout.
      path('M-9 -6 L-4 9 -9 4Z M10 -4 L7 8 6 6Z M-4 12 L-3 22 -7 26Z', '#7b373c9b');
    } else path('M-89 -84 Q-27 -83 0 -65 Q32 -80 90 -84 L95 -122 L-95 -122Z', wash);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      if (whis) {
        path('M65 -69 Q90 -6 69 46 L74 37 L59 88 L89 79 L103 -52Z', wash);
        path('M77 25 L69 39 L75 36 L63 61 L81 42 L86 7Z', wash);
      } else {
        path('M70 -41 Q80 -4 69 34 L61 70 L78 60 L96 -45Z', '#ae5b544a');
      }
      const g = c.createRadialGradient(46, 37, 2, 46, 37, 29);
      g.addColorStop(0, whis ? '#eec5f333' : '#ee75610e');
      g.addColorStop(1, '#efa29900');
      ellipse(46, 37, 30, 22, g);
      if (!whis) {
        path('M14 4 Q28 -6 65 -7 L60 2 Q35 -3 14 7Z', '#b8786250');
      } else {
        path('M12 1 Q26 -26 55 -8 L65 2 L56 -2 Q39 -10 17 8Z', '#8478ac45');
        path('M16 3 Q31 -17 57 -5 Q38 -12 16 5Z', '#3d3656');
        path('M18 11 Q24 -2 44 0 L65 1 Q52 14 40 15Z', wash);
      }
      if (itachi) {
        // The long cheek lines start at the tear ducts, below the lid shadows.
        path('M13 17 Q19 32 44 52 Q25 42 13 25Z', '#9f5c5a51');
        path('M12 15 Q18 32 45 52 Q21 31 15 16Z', '#633d44');
        path('M16 19 Q42 28 59 13 L55 20 Q38 30 16 19Z', '#93535c66');
        if (pose === 'focus' && side < 0)
          path('M25 18 Q32 26 29 35 L32 49 Q31 54 29 50 L28 39 Q25 26 21 18Z', '#9b1432');
      }
      if (pose === 'blink' || pain || (!itachi && pose === 'focus' && side === 1)) {
        path(
          pain
            ? 'M14 12 Q41 4 62 6 Q45 7 15 16 L21 13Z'
            : 'M14 11 Q39 16 61 6 Q54 14 47 15 Q29 17 14 11Z',
          ink,
        );
        path('M19 7 Q31 0 51 4 Q34 3 19 7Z', crease);
        if (whis) {
          path('M46 13 L56 12 L63 17 L56 14 L58 18 L50 14Z', ink);
          path(
            pain
              ? 'M9 -1 Q28 -9 53 -25 L47 -18 Q23 -1 12 3Z'
              : 'M10 -8 Q30 -23 44 -25 Q50 -25 65 -11 Q49 -22 45 -22 Q32 -19 14 -5Z',
            ink,
          );
        } else {
          path(
            pain
              ? 'M8 0 L15 3 Q38 -11 59 -17 Q43 -6 16 7 L12 6Z'
              : 'M10 -2 L17 -2 Q40 -16 65 -18 L53 -14 Q34 -10 18 2 L12 2Z',
            sasuke ? '#211d2d' : '#d19527',
            ink,
            0.96,
          );
        }
        if (pain) {
          path('M23 17 Q33 13 54 15 Q38 15 23 19Z', crease);
          path('M54 11 L64 14 L56 13Z', ink);
          path('M10 3 Q14 6 15 12', null, crease, 1);
        }
        c.restore();
        continue;
      }
      if (yell) {
        // Pull the inner brow down without changing the character's gaze.
        c.translate(0, 3.6);
        c.transform(1, -0.055, 0, 1, 0, 0);
        path('M9 -6 L11 3 L16 8 L13 2Z', crease);
      } else if (smile && whis) c.translate(0, -1.5);
      if (itachi) {
        path('M10 -4 L16 -3 Q49 -18 65 -13 Q50 -13 18 1 L12 0Z', ink);
        path('M14 8 Q32 -5 58 -5 Q34 -3 14 8Z', '#73434a');
        const eye = path(
          lower
            ? 'M14 14 Q34 10 60 7 L55 14 Q38 22 14 14Z'
            : 'M14 14 Q29 2 61 2 L55 14 Q38 22 14 14Z',
          '#fff8ec',
          ink,
          1.3,
        );
        // The altered pupil is locked in a stare. In all other poses
        // the gaze moves under the lid independently for each decoy.
        if (pose === 'focus') {
          c.save();
          c.clip(eye);
          c.translate(35.4, 9);
          ellipse(0, 0, 10.6, 10.6, ink);
          ellipse(0, 0, 9.3, 9.3, grad(-1, 9, ['#950925', '#fe1e32', '#ff5b5a']));
          for (let i = 0; i < 3; i++) {
            c.rotate(tau / 3);
            path('M0 -2 Q5 -4 3 -10 Q12 1 0 3Z', '#170f1b');
          }
          ellipse(0, 0, 3, 3, '#0d0b14');
          ellipse(side * 4, -2, 1.1, 1, '#fffaff');
          c.restore();
        } else openIris(c, eye);
        if (lower) path('M13 15 Q33 9 64 4 L55 12 55 8 Q43 9 13 15Z', ink);
        else
          path(
            'M11 16 Q23 2 56 1 L65 -1 L56 13 58 4 Q31 3 11 16Z M16 16 Q36 21 54 15 Q39 23 16 16Z',
            ink,
          );
        c.restore();
        continue;
      }
      if (sasuke) {
        // A low angular lid over the right Sharingan and left Rinnegan.
        const violet = side === 1;
        const focus = pose === 'focus';
        if (focus) {
          c.translate(0, -1.9);
          c.scale(1, 1.26);
          path('M5 6 L8 -2 L7 5 L12 10Z M7 12 L21 7 L14 16 L12 21Z M8 15L4 9 5 14Z', '#ac5f64');
        }
        path('M10 3 L19 1 Q41 -10 66 -13 L57 -5 L65 -4 Q38 -3 16 12Z', '#753e4e59');
        path('M7 1 L14 1 Q34 -9 63 -13 Q39 -8 16 5 L12 4Z', '#15172a', ink, 0.52);
        path('M10 4 L15 8 L11 7Z M9 10 L5 7 L7 12Z M18 8 Q38 -4 52 -3 Q35 -1 18 8Z', '#823f46');
        if (yell) path('M13 10L5 6 7 10 4 9 7 16Z M5 4L3 0 2 -4 3 7Z', '#7f454b');
        const eye = path(
          lower
            ? 'M13 17 Q38 12 59 8 L56 13 Q44 23 13 17Z'
            : 'M13 17 Q30 4 61 0 L56 13 Q44 23 13 17Z',
          violet ? '#d7c9f8' : '#fff8f1',
          ink,
          1.16,
        );
        openIris(c, eye);
        path('M11 16 Q30 5 59 1 L56 6 Q35 7 11 16Z', '#13152a58');
        if (lower) path('M11 18 Q29 12 61 5 L57 13 L56 9 Q39 13 11 18Z', ink);
        else path('M11 19 Q20 10 38 4 Q54 -1 65 -3 L61 1 L56 13 L58 2 Q34 5 11 19Z', ink);
        path('M15 18 Q43 23 57 12 Q45 24 15 18Z', '#271a2a');
        path('M28 22 L49 19 L38 23Z M53 18 L60 13 L55 18Z', '#9e59615e');
        path('M18 21 Q22 23 30 23 M51 20 L54 19', null, '#915459', 0.59);
        if (yell)
          path(
            'M21 30 L19 34 M25 29 L20 38 M27 31 L24 36 M32 34 L28 42 M30 33 L28 36 M35 33 L32 38 M49 26 L45 33 M51 27 L48 35 M52 29 L51 33',
            null,
            '#8b585b99',
            0.72,
          );
        c.restore();
        continue;
      }
      // The upper lid clips the iris. The lower lid follows its rim.
      const aperture = lower
        ? whis
          ? 'M15 12 Q38 9 58 7 L54 12 Q38 14 15 12Z'
          : 'M18 17 Q33 10 57 10 L54 16 Q37 20 18 17Z'
        : whis
          ? 'M15 12 Q29 -1 60 3 L54 12 Q38 14 15 12Z'
          : smile
            ? 'M18 17 Q33 4 58 4 L53 15 Q38 20 18 17Z'
            : 'M15 17 Q34 4 62 1 L55 14 Q41 20 15 17Z';
      const eye = path(
        aperture,
        whis ? '#fffefa' : grad(2, 17, ['#a199ae', '#e2e3eb', '#fffef1']),
        ink,
        whis ? 1.37 : 1.04,
      );
      openIris(c, eye);
      path(
        whis ? 'M16 11 Q32 0 57 4 L55 7 Q32 4 16 11Z' : 'M17 16 Q39 2 59 2 L57 6 Q37 6 17 16Z',
        '#2c294e58',
      );
      if (whis) {
        if (lower) path('M13 13 Q26 8 59 6 L66 3 L57 10 L56 8 Q28 11 13 13Z', ink);
        else
          path(
            'M13 13 Q27 -2 55 1 Q60 1 68 -1 L62 4 L65 3 Q60 5 54 12 Q55 9 57 5 Q32 1 13 13Z',
            ink,
          );
        if (!lower) path('M44 2 Q53 3 58 -5 L55 2 Q59 1 64 -5 L61 1Z', ink);
        path('M46 13 L55 12 L60 15 L55 14 L56 17 L52 14Z', ink);
        path(
          'M10 -8 Q30 -23 44 -25 Q50 -25 65 -11 Q49 -22 45 -22 Q32 -19 14 -5Z',
          '#322a47',
          ink,
          0.62,
        );
        path('M20 15 Q31 18 45 15 Q28 20 20 15Z', '#8a90bd85');
      } else {
        if (smile) {
          path('M17 18 Q31 2 52 2 L61 1 57 10 56 5 Q32 5 17 18Z', '#281c30');
          path(
            'M11 -1 L16 -1 Q39 -13 65 -11 L49 -8 Q31 -5 17 3 L14 3Z',
            '#bf7a30',
            '#6e3b32',
            0.98,
          );
        } else {
          if (lower) path('M17 18 Q33 8 55 8 L62 6 L57 13 L56 10 Q34 11 17 18Z', ink);
          else path('M13 18 Q30 3 54 0 L66 -3 59 7 60 2 Q34 6 13 18Z', '#1f1520');
          path(
            'M9 -2L13 1 Q40 -10 66 -12 L63 -9 Q39 -6 23 2 L16 6 11 4Z',
            '#bc7825',
            '#4d2930',
            1.23,
          );
          path('M15 2Q40 -10 65 -11L48 -9 21 2Z', '#fdd05c');
          path('M10 4L15 8L19 7L15 10Z M15 11Q33 -1 51 -2Q34 0 15 11Z', '#813936');
        }
        path('M17 17Q37 19 55 14L57 11 56 15Q37 21 17 17Z', '#42212b');
        path('M22 20Q45 21 51 18L37 23Z M53 18L61 11 56 18Z', '#ac5249aa');
        path('M30 22Q38 23 47 20 M57 17L61 14', null, '#854434', 0.6);
        if (yell || pain)
          path(
            'M17 26L13 31 M22 24L18 30 M55 41L46 54 M59 40L53 49 M57 46L55 50 M49 48L42 57',
            null,
            '#8d4846b5',
            0.73,
          );
      }
      c.restore();
    }
    if (whis) {
      path('M1 26 L-7 44 L0 51 L4 46Z', '#899fc9');
      path('M1 27 L0 49 L-6 44Z', '#7582aa');
      path('M0 31 L-6 44 L0 50', null, ink, 0.91);
    } else if (sasuke) {
      path('M-2 19 L1 21 L5 39 L10 53 L4 59 L1 61 L3 55 L1 49Z', '#c78784');
      path('M-1 23 L1 44 L6 53 L2 57 L-2 61 M-10 58 L-6 60 M8 56 L10 55', null, '#86494a', 0.94);
      path('M-2 40 L-1 51 L-7 55Z', '#fff5f0');
      path('M-5 27 L-9 18 L-5 21Z', '#a567685e');
    } else {
      // A single tapered bridge and a fine turn at the tip.
      path('M1 18 L4 36 L11 53 L5 59 L-1 62 L4 54 L1 46 Z', '#b86955');
      path('M1 29L7 53 2 59 -1 61 M-12 58 L-8 60 M9 57L12 55', null, '#643135', 1.03);
      path('M-3 43L-1 51 -7 54Z M-4 25L-4 36 -6 31Z', '#fff2cf');
      path('M-7 62L6 62 1 65Z', '#b75a4951');
    }
    c.save();
    if (!whis && !sasuke && (pain || yell)) c.translate(0, 7);
    if (pain) {
      path('M-20 73 Q-5 61 16 69 L22 76 Q10 74 0 75 L-17 78Z', '#fff4df', ink, 1.5);
      path('M-15 74 Q-6 70 11 71 L-9 73Z', crease);
      path('M-8 82 Q-1 80 9 81 L0 84Z', wash);
    } else if (pose === 'brace') {
      path('M-19 75 Q-8 70 3 70 L17 72 L20 76 L4 77 Q-9 76 -17 79Z', '#fdf2e0', ink, 1.52);
      path('M-18 76 L-10 74 L-7 75 L-16 77Z M17 74 L9 75 L19 76Z', crease);
      path('M-8 84 Q0 81 9 83 L2 85Z M20 70 L25 72 L27 78Z', wash);
    } else if (pose === 'exhale') {
      path(
        'M-16 77 Q-12 70 -5 71 L8 71 Q15 72 16 77 Q13 84 8 85 Q-14 85 -16 77Z',
        '#511f33',
        ink,
        1.15,
      );
      path('M-12 75 L-6 72 L7 72 L11 74Z', '#fff3e6');
      path('M-10 82 Q-1 77 10 83 Q-3 86 -10 82Z', '#d17880');
      path('M-22 69 L-24 79 L-25 74Z M22 69 L24 78 L24 73Z M-7 89 L7 88 L3 91Z', '#ae6b719e');
    } else if (yell && sasuke) {
      path(
        'M-26 74 L-21 69 Q-7 68 5 69 L22 68 Q26 72 26 80 L2 81 Q-9 80 -22 83Z',
        '#fff8ef',
        ink,
        1.2,
      );
      path(
        'M-25 73 L-19 74 L-17 76 L3 75 L-16 77 L-20 76 L-22 82Z M24 73 L20 75 L15 75 L22 76 L25 79Z',
        '#ad8687',
      );
      path('M-8 86 L11 85 L1 88Z M31 77 L35 80 L36 84Z M-32 72 L-29 67 L-27 67Z', '#c68481');
    } else if (yell) {
      const mouth = path(
        'M-20 73 Q-14 55 4 60 Q19 62 20 78 L19 87 Q6 83 -7 87 L-19 89Z',
        '#471c32',
        ink,
        1.5,
      );
      c.save();
      c.clip(mouth);
      ellipse(2, 89, 17, 12, '#c96272');
      path('M-23 60 L25 59 L20 75 Q3 60 -20 75Z', '#fff7ec');
      path('M-19 86 Q-1 80 19 83 L14 92 L-6 93Z', '#fceece');
      c.restore();
      path('M-9 95 Q-1 92 9 93 L3 96Z', crease);
    } else if (smile) {
      if (whis) {
        path('M-24 66 Q-4 69 24 61 Q6 85 -24 66Z', '#9365cc');
        path('M-25 64 Q-7 75 25 61 Q12 73 -4 71 Q-17 71 -25 64Z', ink);
        path('M-10 78 Q-1 80 10 76 L3 81Z', wash);
        path('M20 63 L24 59 L25 64Z', crease);
      } else {
        path('M-24 77 Q-10 83 4 81 M6 81 Q17 79 22 74', null, '#572931', 1.4);
        path('M-24 76 Q-21 78 -17 79 L-23 78Z M-7 88 Q-1 86 6 88 L-2 90Z', '#824337');
      }
    } else if (whis) {
      path('M-20 68 Q-4 65 0 67 Q6 66 20 68 Q2 79 -20 68Z', '#7052a6');
      path('M-14 70 Q1 69 15 70 Q1 84 -14 70Z', '#a681df');
      path('M-22 66 Q1 72 22 66 Q3 75 -22 66Z', ink);
      path('M-7 73 Q-1 75 3 73', null, bright, 1.23);
      path('M-7 81 Q1 79 8 81 L-2 84Z', '#8e9bc3');
    } else if (sasuke) {
      path('M-24 78 Q-4 72 20 76 L24 78 L19 77 Q-4 74 -24 78Z', ink);
      path('M-23 78 Q-4 74 19 77 M-25 79 L-24 78', null, ink, 0.87);
      path('M-8 86 L7 85 L-2 88Z', '#b67675a9');
    } else {
      path('M-23 81 Q-1 76 22 80 Q3 80 -23 81Z', ink);
      path('M-23 81 Q-3 78 19 80', null, ink, 1.13);
      path('M-10 90 Q-1 86 8 90 L-3 92Z', '#b46a5bc7');
    }
    c.restore();
  }

  function cacheExpressions(id, base) {
    const { position, normal, uv } = base.attributes;
    const entries = id >= 2 ? swordExpressions : expressions;
    const columns = (entries.length - 1) / 2;
    const frames = {};
    entries.forEach((key, index) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', position);
      g.setAttribute('normal', normal);
      g.setIndex(base.index);
      const coords = uv.clone();
      const ox = index ? 2 + ((index - 1) % columns) : 0;
      const oy = index && index <= columns ? 0.5 : 0;
      for (let j = 0; j < coords.count; j++)
        coords.setXY(
          j,
          (ox + uv.getX(j) * (index ? 1 : 2)) / (2 + columns),
          oy + uv.getY(j) * (index ? 0.5 : 1),
        );
      g.setAttribute('uv', coords);
      g.morphAttributes.position = base.morphAttributes.position;
      g.morphTargetsRelative = true;
      g.computeBoundingSphere();
      frames[key] = g;
    });
    faceFrames.set(id, frames);
    return frames.neutral;
  }

  // Changing the eye aperture takes two drawings on either side of a
  // blink. The iris stays round, clipped by the travelling lid.
  function blink(phase, rest) {
    return phase < 1.55 ? 'lower' : phase < 4.7 ? 'blink' : phase < 7 ? 'lower' : rest;
  }
  function expressionFor(id, f, time, b) {
    if (b?.portrait) {
      if (b.victory) {
        const age = time - b.arrived;
        if (id === 1 && age > 9 && age < 42) return age < 12 || age > 39 ? 'lower' : 'blink';
        if (id === 3)
          return age < 13
            ? 'blink'
            : age < 16
              ? 'lower'
              : age < 44
                ? 'focus'
                : blink((age + 7) % 249, 'neutral');
        if (id === 2 && age < 36) return age < 33 ? 'blink' : 'lower';
        if (!id && age < 26) return age < 20 ? 'neutral' : age < 23 ? 'blink' : 'lower';
        return blink((age + 43) % 223, id === 2 ? 'neutral' : 'smile');
      }
      const rest = id === 1 ? 'smile' : 'neutral';
      return blink((time + [27, 100, 153, 114, 88, 70][id]) % (205 + id * 8), rest);
    }
    if (b?.intro && b.kind !== 2 && b.round === 1) {
      const cue = time - (f.side === 1 ? 0 : ENTRANCE_TICKS);
      return cue < 4 ? 'blink' : cue < 6.4 ? 'lower' : id === 1 && cue < 25 ? 'smile' : 'neutral';
    }
    if (b?.ending && b.win >= 0 && b.p?.[b.win] === f) return 'smile';
    if (f.mode === 'hit' || f.mode === 'down') return 'hurt';
    if (id === 5) {
      if (f.mode === 'fan' || f.mode === 'step' || f.mode === 'barrage') return 'focus';
      if (f.mode === 'super' && f.t >= 9 && f.t < 25) return 'exhale';
      if (f.mode === 'nova') return f.t < 24 ? 'focus' : 'brace';
    }
    if (id === 3) {
      if (f.mode === 'super' || f.mode === 'barrage') return f.t < 3 && !b?.cut ? 'blink' : 'focus';
      if (f.mode === 'nova') return f.t < 18 ? 'focus' : 'shout';
      if (f.mode === 'chain' && f.finisher && ['neutral', 'flame'].includes(f.route))
        return f.t >= (f.contactTick ?? f.move?.[0] ?? 8) - 2 ? 'exhale' : 'neutral';
    }
    if (id === 2) {
      if (f.mode === 'amaterasu' || f.mode === 'burial')
        return f.t < 4 ? 'blink' : f.t < 6 ? 'lower' : f.t < 23 ? 'focus' : 'neutral';
      if (f.mode === 'fireball') return f.t >= 5 && f.t < 22 ? 'exhale' : 'neutral';
      if (f.mode === 'susanoo')
        return b?.cut ? (b.cut < 14 ? 'shout' : 'neutral') : f.t < 37 ? 'shout' : 'neutral';
      if (f.mode === 'planet') return f.t > 10 && f.t < 25 ? 'shout' : 'neutral';
      if (f.mode === 'nova') return 'neutral';
    }
    if (f.mode === 'super' || f.mode === 'barrage' || f.mode === 'nova') {
      if (b?.cut && b.action === f) return b.cut < 12 ? 'shout' : b.cut < 19 ? 'brace' : 'neutral';
      return f.t <= (f.move?.[1] ?? 25) + 3 ? 'shout' : 'neutral';
    }
    if (f.move && ['heavy', 'rise', 'finish', 'dive'].includes(f.mode)) {
      const at = f.t - f.contactTick;
      if (at >= -4 && at <= 5) return id === 1 ? 'smile' : at >= -1 && at <= 2 ? 'shout' : 'brace';
    }
    if (f.mode === 'idle') return blink((time + (id ? 101 : 42)) % (id ? 241 : 193), 'neutral');
    return 'neutral';
  }

  function leafPlate(slashed) {
    return canvasTexture(1024, 320, (c) => {
      c.setTransform(8, 0, 0, 8, 512, 160);
      const box = (x, y, w, h, rad, fill) => {
        c.beginPath();
        c.roundRect(x, y, w, h, rad);
        c.fillStyle = fill;
        c.fill();
      };
      let g = c.createLinearGradient(-50, -22, 42, 45);
      ['#8e9ebe', '#b4c1d9', '#bccadf', '#afbed4', '#bac9de', '#8c9cb8'].forEach((v, i) =>
        g.addColorStop(i / 5, v),
      );
      box(-64, -20, 128, 40, 4, '#171f37');
      box(-63.1, -19, 126, 38, 3, '#646f8f');
      box(-62.6, -18.7, 125, 36.3, 3, g);
      c.fillStyle = '#ffffff1a';
      c.fill(
        new Path2D(
          'M-49 17L-25 -18L-14 -18L-38 17ZM-35 17L-12 -18L-10 -18L-32 17ZM25 17L44 -18L48 -18L29 17Z',
        ),
      );
      c.lineCap = c.lineJoin = 'round';
      const logo = new Path2D(
        'M-9 -4 L-19 11 L-2 11 C12 11 12 -5 4 -5 C-3 -5 -3 3 2 3 M-1 11 C-19 8 -11 -10 0 -10 C8 -10 12 -11 16 -15 Q15 -10 9 -8',
      );
      c.translate(0, 0.8);
      c.strokeStyle = '#f5f7ff';
      c.lineWidth = 2.8;
      c.stroke(logo);
      c.translate(0, -0.85);
      c.strokeStyle = '#263048';
      c.lineWidth = 2.65;
      c.stroke(logo);
      c.lineWidth = 0.55;
      c.strokeStyle = '#0d1323';
      c.stroke(logo);
      if (slashed) {
        const cut = new Path2D('M-54 1 L-18 0 L53 -1 L35 1 L-42 3Z');
        c.fillStyle = '#f8faff';
        c.fill(cut);
        c.translate(0, -1.4);
        c.fillStyle = '#192039';
        c.fill(cut);
        c.translate(0, 1.4);
      }
      for (const x of [-58, 58])
        for (const y of [-12, 0, 12]) {
          const g = c.createRadialGradient(x - 0.9, y - 0.9, 0.2, x, y, 2.4);
          g.addColorStop(0, 'white');
          g.addColorStop(0.48, '#8f9eb8');
          g.addColorStop(1, '#29304c');
          c.fillStyle = g;
          c.beginPath();
          c.arc(x, y, 1.7, 0, tau);
          c.fill();
        }
    });
  }

  // One continuous groove winds out from the aperture. The colour bands
  // and the shallow relief share polar coordinates on the mask surface.
  const turns = 6.3;
  function spiralLacquer() {
    return canvasTexture(1024, 2048, (c) => {
      const coat = c.createLinearGradient(0, 0, 0, 2048);
      for (const [v, tone] of [
        [0, '#9c421f'],
        [0.05, '#df6529'],
        [0.25, '#f28031'],
        [0.73, '#ff913b'],
        [0.96, '#ed7226'],
        [1, '#ba4f1d'],
      ])
        coat.addColorStop(v, tone);
      c.fillStyle = coat;
      c.fillRect(0, 0, 1024, 2048);
      c.scale(1024, 2048);
      for (let i = -1; i < turns; i++) {
        const line = (offset, width, tint) => {
          c.beginPath();
          c.moveTo(-0.1, 1 - (i - 0.1 + offset) / turns);
          c.lineTo(1.1, 1 - (i + 1.1 + offset) / turns);
          c.strokeStyle = tint;
          c.lineWidth = width;
          c.stroke();
        };
        line(-0.2, 0.053, '#ffbb5938');
        line(0.11, 0.037, '#b93e1833');
        line(0.05, 0.021, '#93321c60');
        line(0, 0.011, '#602313');
        line(0, 0.005, '#2e191d');
      }
    });
  }

  function insetEye() {
    return canvasTexture(384, 384, (c) => {
      c.setTransform(10, 0, 0, 10, 192, 192);
      c.fillStyle = '#080613';
      c.fillRect(-20, -20, 40, 40);
      const dot = (x, y, r, color) => {
        c.beginPath();
        c.arc(x, y, r, 0, tau);
        c.fillStyle = color;
        c.fill();
      };
      c.save();
      c.clip(new Path2D('M-16 -4 Q-1 -13 16 -2 Q0 14 -16 -4Z'));
      c.fillStyle = '#885664';
      c.fillRect(-20, -20, 40, 40);
      dot(0, -1, 10.4, '#1b0916');
      dot(0, -1, 9.1, '#b71628');
      dot(0, -1, 5.8, '#620c22');
      dot(0, -1, 5, '#ec2632');
      dot(0, -1, 2.3, '#190318');
      for (let i = 0; i < 3; i++) {
        const a = (tau * i) / 3 + 0.28;
        dot(5.4 * sin(a), -1 - 5.4 * cos(a), 1.32, '#200819');
      }
      dot(-3, -3.2, 1.13, '#ffd6af');
      c.restore();
    });
  }

  function make(id) {
    const T = THREE,
      whis = id === 1,
      itachi = id === 3,
      masked = id === 4,
      madara = id === 5,
      sasuke = id === 2,
      uchiha = sasuke || itachi,
      darkHair = uchiha || masked;
    const group = new T.Group();
    group.name = ['Minato', 'Whis', 'Sasuke', 'Itachi', 'Obito', 'Madara'][id] + ' head';
    const ramp = new T.DataTexture(
      new Uint8Array([35, 60, 86, 178, 191, 208, 236, 248]),
      8,
      1,
      T.RedFormat,
    );
    ramp.minFilter = ramp.magFilter = T.NearestFilter;
    ramp.needsUpdate = true;
    const toon = (options) => new T.MeshToonMaterial({ gradientMap: ramp, ...options });
    const paint = toon({ vertexColors: true });
    const hair = toon({ vertexColors: true });
    hair.name = 'Hair';
    const flat = new T.MeshBasicMaterial({ vertexColors: true });
    const ink = new T.MeshBasicMaterial({
      color: madara ? '#283246' : darkHair ? '#0a0d1d' : whis ? '#312c48' : '#321d25',
      side: T.BackSide,
    });
    const textures = masked
      ? null
      : toon({ map: features(whis, uchiha || madara, itachi, madara) });
    if (madara) {
      // Use cool cel shadows on both the pale skin and white locks.
      hair.defines.ANGEL_HAIR = 1;
    }
    // Merge the many sculpted pieces by material, including their ink shells.
    const buffers = new Map();
    function bucket(mat) {
      if (!buffers.has(mat)) buffers.set(mat, { pos: [], uv: [], col: [], idx: [] });
      return buffers.get(mat);
    }
    function patch(mat, nu, nv, fn, outline = 0, closed = false, flip = false) {
      const dst = bucket(mat),
        first = dst.pos.length / 3;
      const shell = outline ? bucket(ink) : null,
        off = shell ? shell.pos.length / 3 : 0;
      const stride = closed ? nu : nu + 1;
      const indices = [];
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i < stride; i++) {
          const u = i / nu,
            v = j / nv;
          const [p, col = white, uv = [u, v], n] = fn(u, v);
          dst.pos.push(...p);
          dst.col.push(...col);
          dst.uv.push(...uv);
          if (shell) shell.pos.push(...add(p, n, outline));
          if (j < nv && i < nu) {
            const a = j * stride + i,
              b = j * stride + ((i + 1) % stride),
              d = a + stride,
              e = b + stride;
            if (flip) indices.push(a, d, b, b, d, e);
            else indices.push(a, b, d, b, e, d);
          }
        }
      for (const i of indices) {
        dst.idx.push(i + first);
        if (shell) shell.idx.push(i + off);
      }
    }
    function oval(o, r, col, outline = 0, mat = paint) {
      patch(
        mat,
        11,
        7,
        (u, v) => {
          const a = u * tau,
            b = (v - 0.5) * pi;
          const n = [sin(a) * cos(b), sin(b), cos(a) * cos(b)];
          return [o.map((x, i) => x + n[i] * r[i]), col, nullUV, n];
        },
        outline,
        true,
      );
    }
    const nullUV = [0, 0];
    const skin = color(madara ? '#dceae4' : sasuke ? '#ffd9c0' : whis ? '#b8d5fa' : '#ffc4a2'),
      shadow = color(whis ? '#7a8fbe' : '#bf6c58');
    const dark = color(madara ? '#425260' : whis ? '#3e405d' : '#823f36');
    // Ear-to-ear radius, forward and rear profile, lateral offset.
    const head = whis
      ? [
          [-119, 1.7, 73, 72, 72],
          [-117, 12, 77, 54, 67],
          [-108, 29, 79, 22, 48],
          [-89, 53, 82, -13, 24],
          [-71, 68, 83, -48, 6],
          [-46, 77, 85, -87, 0],
          [-21, 84, 84, -102, -3],
          [-4, 86, 84, -107, -3],
          [25, 87, 89, -105, -5],
          [49, 88, 90, -98, -6],
          [79, 80, 79, -84, -4],
          [103, 62, 58, -68, -3],
          [119, 33, 26, -38, -4],
          [125, 0.2, -4, -4, -4],
        ]
      : [
          [-119, 1.7, 67, 64, 66],
          [-118, 9.5, 73, 48, 59],
          [-114, 17, 76, 32, 53],
          [-105, 29, 79, 10, 42],
          [-94, 43, 80, -11, 27],
          [-83, 56, 82, -33, 15],
          [-72, 65, 84, -52, 8],
          [-50, 74, 86, -80, 2],
          [-25, 81, 87, -100, -2],
          [0, 84, 86, -107, -4],
          [25, 86, 89, -105, -5],
          [49, 88, 90, -98, -6],
          [79, 80, 79, -84, -4],
          [103, 62, 58, -68, -3],
          [119, 33, 26, -38, -4],
          [125, 0.2, -4, -4, -4],
        ];
    if (sasuke) {
      // The jaw angles away from the cheekbone into a short pointed chin.
      head.splice(
        0,
        10,
        [-119, 2, 66, 64, 65],
        [-117, 12, 73, 47, 58],
        [-112, 21, 78, 34, 52],
        [-102, 34, 80, 12, 40],
        [-86, 52, 83, -22, 19],
        [-69, 65, 86, -52, 9],
        [-49, 73, 88, -78, 4],
        [-26, 82, 89, -96, -1],
        [0, 86, 88, -106, -4],
      );
    }
    const faceProfile = (x, y) => {
      // Supratarsal crease, orbital depression, cheek, nasal ridge and lips.
      x = abs(x);
      const g = (u, v, w, h) => exp(-sq((x - u) / w) - sq((y - v) / h));
      if (uchiha)
        return (
          2.7 * g(40, 11, 19, 15) -
          1.4 * g(35, -6, 30, 9) +
          1.6 * g(43, -26, 31, 15) +
          4 * g(0, -20, 9, 23) +
          10 * g(0, -48, 8, 9) +
          6.8 * g(0, -40, 6, 16) +
          1.8 * g(0, -75, 18, 5)
        );
      if (!whis)
        return (
          3.8 * g(41, 13, 23, 16) -
          3.8 * g(37, -4, 27, 11) +
          2.7 * g(44, -28, 32, 20) +
          4 * g(0, -22, 10, 29) +
          15 * g(0, -55, 8.3, 9) +
          8.7 * g(0, -44, 5.7, 22) +
          1.4 * g(0, -81, 18, 6)
        );
      const tip = 13.9;
      return (
        3.5 * g(42, 13, 25, 8) -
        3.8 * g(37, -5, 28, 15) +
        4.1 * g(34, -9, 19, 8) +
        3.4 * g(45, -31, 26, 14) +
        4.5 * g(0, -20, 8, 25) +
        tip * max(0, 1 - x / 12) * smooth((y + 52) / 10) * smooth((-y + 9) / 49) +
        1.7 * g(0, -67, 20, 3) +
        1.82 * g(0, -75, 15, 3.1) -
        0.72 * g(0, -81, 15, 4) +
        1.2 * g(0, -101, 18, 8)
      );
    };
    // Spend the majority of samples over the eyes, nose and mouth.
    const skullSections = Array.from({ length: 97 }, (_, i) =>
      section(
        head,
        i < 16
          ? -119 + 35 * sq(i / 16)
          : i < 78
            ? -84 + (i - 16) * 1.5
            : i < 87
              ? 9 + (i - 78) * 5
              : 54 + ((i - 87) * 71) / 9,
      ),
    );
    const jawStart = bucket(ink).pos.length / 3;
    if (!masked)
      patch(
        textures,
        136,
        96,
        (u, v) => {
          const [y, w, f, b, m] = skullSections[Math.round(96 * v)];
          const mirror = u > 0.5 ? -1 : 1;
          const i = 68 * min(u, 1 - u);
          const a =
            mirror *
            (i < 18
              ? i * 0.059
              : i < 25
                ? lerp(1.062, pi / 2, (i - 18) / 7)
                : lerp(pi / 2, pi, (i - 25) / 9));
          const co = cos(a),
            x = w * sin(a),
            front = co > 0;
          const z = front
            ? m + (f - m) * pow(co, whis ? 0.76 : 0.655) + faceProfile(x, y) * smooth(co * 4)
            : m + (m - b) * co;
          const uv = [0.5 + x / 200, co >= -0.05 ? 0.5 + y / 250 : 0.64];
          return [[x, y, z], white, uv, unit([sin(a), (whis ? 0.72 : 1.75) * (v - 0.5), co])];
        },
        whis ? 1.36 : 1.62,
        true,
      );
    const jawEnd = bucket(ink).pos.length / 3;
    for (const d of masked ? [] : [-1, 1]) {
      // Build the ear in a plane turned toward profile. A raised outer
      // helix, separate inner ridge and shadow well read from both sides.
      const lobe = whis ? 1.12 : 1;
      const contour = [
        [-1, -54],
        [-10, -49],
        [-17, -36],
        [-21, -18],
        [-18, -6],
        [-12, 0],
        [1, -1],
        [10, -8],
        [13, -18],
        [11, -27],
        [12, -35],
        [9, -46],
        [5, -52],
        [-1, -54],
      ];
      const inside = madara
        ? color('#8ca5aa')
        : whis
          ? color('#6a76a7')
          : color(sasuke ? '#cf8477' : '#bd6756');
      const center = [-2, -26];
      const ear = (z, y, raise) => [
        d * (85 + 0.26 * (y + 43) - 0.21 * z + raise),
        y * lobe - 1,
        z * lobe - 3,
      ];
      const silhouette = (u) => {
        const i = u * (contour.length - 1);
        const k = Math.floor(i);
        const point = (j) => contour[(j + contour.length - 1) % (contour.length - 1)];
        const t = i - k;
        return point(k).map(
          (v, a) =>
            lerp(v, point(k + 1)[a], smooth(t)) +
            0.5 * t * sq(1 - t) * (point(k + 1)[a] - point(k - 1)[a]) -
            0.5 * sq(t) * (1 - t) * (point(k + 2)[a] - v),
        );
      };
      patch(
        paint,
        36,
        11,
        (u, v) => {
          const [z, y] = silhouette(u);
          const radius = v < 0.32 ? 0.67 + v * 0.98 : 1 - sq((v - 0.32) / 0.68);
          const lift =
            -19 * (1 - smooth(v / 0.32)) + 7 * sin(pi * v) - 4 * smooth((v - 0.63) / 0.26);
          const tint = mix(skin, inside, smooth((v - 0.6) / 0.19) * 0.96);
          const pos = ear(lerp(center[0], z, radius), lerp(center[1], y, radius), lift);
          return [pos, tint, nullUV, unit([d * (v - 0.32) * 3, (y + 26) * 0.04, (z + 2) * 0.067])];
        },
        1.17,
        true,
        d < 0,
      );
      // Offset the tapering ink ridges above the hollow, following its curve.
      const mark = (start, bend, end, r, tone) => {
        patch(
          paint,
          8,
          12,
          (u, v) => {
            const [z, y] = bez(start, bend, end, v);
            const w = (0.14 + 0.86 * Math.pow(sin(pi * v), 0.63)) * r;
            const delta = unit(
              add(bez(start, bend, end, v + 0.01), bez(start, bend, end, v - 0.01), -1),
            );
            const a = u * tau;
            return [
              ear(z + w * delta[1] * sin(a), y - w * delta[0] * sin(a), 6.6 + w * cos(a)),
              tone,
              nullUV,
              [d * cos(a), -sin(a) * delta[0], sin(a) * delta[1]],
            ];
          },
          0,
          true,
          d < 0,
        );
      };
      mark([-13, -31], [-18, -4], [-1, -7], 1.51, dark);
      mark([-1, -7], [6, -8], [7, -16], 1.62, dark);
      mark([-9, -33], [-12, -20], [3, -16], 1.7, dark);
      mark([-8, -31], [-10, -22], [3, -19], 2.07, skin);
      mark([2, -23], [-7, -31], [3, -39], 2.82, inside);
      mark([8, -24], [3, -31], [9, -35], 3.6, skin);
      mark([-7, -41], [-4, -48], [4, -42], 1.06, inside);
    }
    const blonde = color('#ffd13e'),
      honey = color('#a75116');
    const lightGold = color('#ffef9f'),
      darkGold = color('#81451b');
    const raven = color('#121426'),
      sheen = color('#576586'),
      jet = color('#2b3552');
    const platinum = color('#f8f8ff'),
      silver = color('#b8bfdb'),
      graphite = color('#68708d');
    const navy = color('#1a284c'),
      blue = color('#3d5182');
    // Tapered, arched hair masses. Width and crest height are independent.
    function lock(root, guide, tip, normal, w, h, tone, accent = true) {
      const vdir = unit(add(tip, root, -1));
      const across = unit(cross(vdir, normal));
      const out = unit(cross(across, vdir));
      const low = darkHair ? raven : whis || madara ? silver : honey;
      const lockAt = (u, t) => {
        const a = tau * u,
          sa = sin(a),
          ca = cos(a);
        const f = madara
          ? (1 - t) * (0.94 + 0.35 * t)
          : darkHair || whis
            ? pow(1 - t, darkHair ? 1.03 : 0.87) * (0.82 + 1.1 * t)
            : pow(1 - t, 0.937) * (0.99 + 0.28 * t);
        const n = out.map((l) => l * ca);
        const point = add(
          add(bez(root, guide, tip, t), across, w * f * sa),
          out,
          h * f * ca * (ca > 0 ? 1 - 0.72 * abs(sa) : 0.77),
        );
        // Large connected planes of colour survive the transition from
        // a face close-up to a long shot. Darken the roots and undersides.
        const under = smooth((0.46 - ca + 0.24 * sa) * 2.6);
        const occlusion = (darkHair || whis || madara ? 0.18 : 0.36) * (1 - smooth(t * 3.5));
        let tint = mix(tone, low, under * (darkHair || whis || madara ? 0.53 : 0.68) + occlusion);
        // A tapered lighter plane and a second, narrower brush stroke.
        const plane = smooth((ca - 0.68 - 0.21 * sa) * 5) * smooth(t * 4);
        tint = mix(tint, darkHair ? sheen : white, plane * (darkHair ? 0.16 : 0.074));
        return [point, tint, nullUV, add(n, across, sa)];
      };
      patch(hair, 14, 10, lockAt, darkHair ? 0.86 : whis ? 1.05 : 0.97, true);
      if (accent) {
        patch(flat, 1, 6, (u, v) => {
          const a = 0.24 + 0.64 * v;
          const p = lockAt(0.865 + 0.054 * v + u * 0.013 * sin(pi * v), a)[0];
          return [add(p, out, 0.35), darkHair ? sheen : whis || madara ? graphite : darkGold];
        });
      }
      if (!whis && !darkHair && !madara) {
        // Brush strokes run along each lock's ridge. The highlight
        // narrows towards the point and breaks across the hairline.
        for (const k of [0, 1])
          patch(flat, 1, 8, (u, v) => {
            const t = (k ? 0.16 : 0.21) + v * (k ? 0.57 : 0.49);
            const a = k ? 0.124 - 0.049 * v : 0.957 + 0.032 * v;
            const pos = lockAt(a + u * (k ? 0.011 : 0.019) * sin(pi * v), t)[0];
            return [add(pos, out, 0.36), k ? honey : lightGold];
          });
      }
    }
    const ovalStack = (rows, tint, stroke = 1) => {
      patch(
        paint,
        32,
        12,
        (u, v) => {
          const [y, r, front, rear] = section(rows, lerp(rows[0][0], rows[rows.length - 1][0], v));
          const a = tau * u;
          return [
            [r * sin(a), y, (front + rear) / 2 + ((front - rear) * cos(a)) / 2],
            tint,
            nullUV,
            [sin(a), v - 0.5, cos(a)],
          ];
        },
        stroke,
        true,
      );
    };
    let hairOutlineStart = bucket(ink).pos.length / 3;
    const ribbonStarts = new Map();
    if (masked) {
      // A dark undersuit continues beneath the jaw and behind the opening.
      ovalStack(
        [
          [-118, 8, 37, 19],
          [-99, 42, 53, 2],
          [-75, 64, 66, -48],
          [-34, 83, 86, -94],
          [11, 91, 86, -104],
          [58, 85, 75, -103],
          [91, 67, 54, -74],
          [132, 5, 6, -9],
        ],
        raven,
      );
      const plate = toon({ map: spiralLacquer() });
      plate.name = 'Spiral mask';
      const socket = (u, v) => {
        const a = tau * u - pi / 2;
        const sa = sin(a),
          ca = cos(a);
        const x = lerp(-44 + 15 * sa, (93 + 11 * ca) * sa, v);
        const y = lerp(5 + 15 * ca, 134 * ca - 2, v);
        const h = (y + 2) / 134;
        const r2 = sq(x / (94 + 11 * h)) + h * h;
        const arch = sqrt(max(0, 1 - r2));
        const phase = v * turns - u;
        const groove = 0.84 * pow(0.5 + 0.5 * cos(tau * phase), 7);
        const z = 3 + 120 * arch - 4 * exp(-v * 54) - groove;
        return [[x, y, z], white, [u, v], [x / 96, h * 0.82, arch]];
      };
      patch(plate, 108, 124, socket, 1.4);
      // A short wall connects the lip to a recessed eye. The aperture
      // occludes the pupil naturally in profile as the head turns.
      const lining = color('#120617'),
        bevel = color('#833113');
      const rim = new T.MeshBasicMaterial({ vertexColors: true });
      const eyeDepth = (x) => 98 + 0.58 * (x + 44);
      patch(rim, 108, 6, (u, v) => {
        const [p] = socket(u, 0);
        p[2] = lerp(eyeDepth(p[0]), p[2], v);
        return [p, mix(lining, bevel, pow(v, 5))];
      });
      const eye = new T.MeshBasicMaterial({ map: insetEye() });
      eye.name = 'Recessed eye';
      patch(eye, 108, 5, (u, v) => {
        const a = tau * u - pi / 2;
        const x = 15 * v * sin(a),
          y = 15 * v * cos(a);
        return [
          [x - 44, y + 5, eyeDepth(x - 44) + 2.6 * (1 - v * v)],
          white,
          [0.5 + x / 38, 0.5 + y / 38],
        ];
      });
      // The rolled edge closes the shell where it overlaps the temples.
      patch(rim, 108, 4, (u, v) => {
        const [p] = socket(u, 1);
        p[0] *= 1 - 0.13 * v * v;
        p[1] *= 1 - 0.11 * v * v;
        p[2] -= 23 * v;
        return [p, mix(bevel, raven, smooth(v * 1.6))];
      });
      hairOutlineStart = bucket(ink).pos.length / 3;
      // Short, broken points above the forehead and close to the nape.
      patch(
        hair,
        52,
        21,
        (u, v) => {
          const a = tau * u,
            ca = cos(a),
            sa = sin(a);
          const phi = lerp(-1.35 + 2.54 * smooth((ca + 0.21) / 1.02), pi / 2, v);
          const w = cos(phi) * (1 + 0.013 * sin(a * 13 + 2 * v));
          return [
            [98 * sa * w, 31 + 112 * sin(phi), -9 + 106 * ca * w],
            mix(raven, jet, 0.18 + 0.13 * sin(phi)),
            nullUV,
            [sa * w, sin(phi), ca * w],
          ];
        },
        1.2,
        true,
      );
      const crown = color('#1b2434');
      for (const d of [-1, 1]) {
        const spike = (x, y, z, dx, dy, dz, size, height) => {
          const root = [x * d, y, z];
          const tip = [dx * d, dy - d * 5, dz];
          const n = unit([x, y - 19, z]);
          n[0] *= d;
          lock(root, add(mix(root, tip, 0.47), n, 7), tip, n, size, height, crown, false);
        };
        spike(78, 22, -36, 101, -13, -48, 21, 13);
        spike(66, 35, -54, 108, 31, -89, 26, 17);
        spike(54, 13, -73, 79, -43, -92, 23, 13);
        spike(31, -3, -77, 41, -66, -99, 22, 18);
        spike(30, 44, -87, 51, 44, -137, 32, 22);
        spike(44, 73, -66, 65, 97, -127, 31, 22);
        spike(70, 68, -33, 107, 83, -69, 29, 19);
        spike(79, 50, -3, 115, 31, -16, 23, 15);
        spike(74, 64, 12, 115, 62, 25, 23, 15);
        spike(59, 84, 31, 106, 108, 12, 26, 17);
        spike(47, 106, 25, 88, 146, 32, 24, 18);
        spike(58, 98, -19, 89, 132, -73, 27, 20);
        spike(36, 107, -42, 50, 146, -100, 28, 18);
        spike(13, 118, 14, 44, 171, 16, 26, 21);
      }
      lock([0, 20, -92], [4, 2, -122], [4, -61, -112], [0, 0, -1], 28, 16, crown, false);
      lock([5, 97, -54], [-5, 117, -100], [-9, 111, -144], [0, 1, -0.26], 33, 23, crown, false);
      lock([16, 123, 15], [1, 149, 33], [-18, 178, 27], [0, 0.35, 1], 28, 17, crown, false);
      lock([-17, 117, -24], [3, 134, -44], [19, 170, -67], [0, 1, -0.36], 33, 20, crown, false);
    } else if (madara) {
      const frost = color('#f5faff'),
        pearl = color('#dbe9f6'),
        ice = color('#aabbd8');
      const ivory = color('#fffce6');
      // The bone crest curves clear of the forehead eye. The two pointed
      // temples continue upwards as broad, slightly hooked horns.
      const crest = (u, v) => {
        const a = (u - 0.5) * 2.84;
        const temple = pow(max(0, (abs(a) - 0.64) / 0.78), 2.55);
        const y = 51 - 17 * sq(sin(a)) + v * (24 + 9 * sq(sin(a)) + temple * 53);
        const r = 1 + 0.035 * sin(pi * v) + 0.06 * temple * v;
        return [
          [sin(a) * 98 * r, y, cos(a) * 107 * r + 5 + temple * 15 * v],
          mix(color('#a9bbbe'), ivory, smooth(v * 3)),
          nullUV,
          [sin(a), 0.19, cos(a)],
        ];
      };
      patch(paint, 48, 7, crest, 1.6);
      for (const v of [0, 0.28, 1]) {
        patch(flat, 48, 1, (u, t) => {
          const [p, , , n] = crest(u, v);
          const edge = add(p, n, 1.4);
          edge[1] += (t - (v ? 1 : 0)) * 1.15;
          return [edge, color(v === 0.28 ? '#c1beb1' : '#536173')];
        });
      }
      // A narrow return along the upper horn edge keeps the outline intact
      // as the head turns from front view through profile.
      patch(
        paint,
        48,
        2,
        (u, v) => {
          const [p, , , n] = crest(u, 1);
          return [add(p, n, -v * 6), ivory, nullUV, [0, 1, 0]];
        },
        0.95,
      );
      // Only the locks past the crest take wind, keeping the bone rim rigid.
      hairOutlineStart = bucket(ink).pos.length / 3;
      patch(
        hair,
        56,
        24,
        (u, v) => {
          const a = tau * u,
            c = cos(a),
            s = sin(a);
          const theta = lerp(-1.15 + 1.27 * smooth((c + 0.5) / 1.46), pi / 2, v);
          const f = cos(theta),
            h = sin(theta);
          return [
            [s * 107 * f, 43 + 112 * h, -21 + c * (c < 0 ? 136 : 117) * f],
            mix(ice, frost, smooth(0.53 + h)),
            nullUV,
            [s * f, h, c * f],
          ];
        },
        1.3,
        true,
      );
      // A curved nape connects the two tiers of feathered locks. Its centre
      // recedes behind the collar before the tips fan out over the back.
      const mane = [
        [-546, 16, -269, -290],
        [-455, 149, -217, -343],
        [-312, 194, -189, -373],
        [-192, 177, -124, -329],
        [-95, 148, -61, -271],
        [5, 113, -28, -187],
        [77, 74, -18, -150],
        [107, 30, -40, -100],
        [117, 2, -59, -69],
      ];
      patch(
        hair,
        36,
        29,
        (u, v) => {
          const [y, w, front, rear] = section(mane, lerp(-546, 117, v));
          const a = tau * u,
            c = cos(a),
            s = sin(a);
          const furrow = 0.04 * cos(10 * a + v * 5);
          const z = (front + rear) / 2 + (front - rear) * 0.5 * c * (1 + furrow);
          return [
            [s * w * (1 + furrow), y, z],
            mix(ice, pearl, smooth(0.57 - c)),
            nullUV,
            [s, v - 0.62, c],
          ];
        },
        1.05,
        true,
      );
      for (const d of [-1, 1]) {
        const tuft = (root, guide, tip, w, h, normal, tone = frost, inked = false) => {
          const mirror = ([x, y, z]) => [d * x, y, z];
          lock(mirror(root), mirror(guide), mirror(tip), mirror(normal), w, h, tone, inked);
        };
        const off = d < 0 ? -9 : 11;
        // Short backward sweeps above the ear and long cheek-framing locks.
        tuft([35, 87, 7], [97, 138, -23], [136, 158 + off, -88], 32, 20, [0.84, 0.62, 0.45]);
        tuft([57, 83, -14], [123, 120, -57], [182, 80 + off, -155], 35, 23, [0.8, 0.4, 0.5]);
        tuft([66, 58, -22], [122, 80, -73], [162, 1 + off, -175], 39, 22, [0.89, 0.22, 0.41]);
        tuft(
          [80, 35, -17],
          [136, 31, -84],
          [156, -27 + off, -181],
          32,
          20,
          [0.89, 0.05, 0.34],
          pearl,
        );
        tuft([65, 44, -33], [156, 15, -54], [183, -132 + off, -114], 39, 34, [0.72, 0.3, 0.8]);
        tuft(
          [98, -31, -75],
          [178, -64, -87],
          [215, -224 + off, -162],
          40,
          36,
          [0.69, 0.26, 0.79],
          pearl,
          true,
        );
        tuft(
          [103, -115, -124],
          [204, -162, -156],
          [271, -328 + off, -221],
          47,
          32,
          [0.55, 0.26, 0.91],
          frost,
        );
        tuft(
          [141, -220, -173],
          [232, -246, -182],
          [271, -453 + off, -274],
          54,
          37,
          [0.47, 0.26, 1],
          pearl,
        );
        tuft([48, 109, 14], [105, 75, 59], [106, 11 + off, 10], 22, 13, [0.74, 0.3, 0.93]);
        tuft([78, 46, 17], [105, 15, 18], [99, -75 + off, -29], 16, 12, [0.84, 0, 0.51], pearl);
        // Three overlapping layers graduate to waist-length sweeps.
        for (const [j, y] of [31, -22, -83, -153, -213, -287].entries()) {
          const x = [70, 91, 106, 132, 143, 134][j];
          const z = [-92, -113, -147, -188, -218, -251][j];
          const tx = [175, 215, 237, 259, 263, 254][j];
          const ty = y - 148 - j * 14 + off;
          tuft(
            [x, y, z],
            [tx - 28, y - 42, z - 48],
            [tx, ty, z - 109],
            50 + 2 * j,
            38,
            [0.76, 0, 0.69],
            j % 3 === 0 ? pearl : frost,
            j % 2 === 1,
          );
          tuft(
            [x - 27, y, z - 34],
            [x + 67, y - 23, z - 109],
            [tx - 27, ty + 22, z - 152],
            51,
            38,
            [0.54, 0.2, -0.65],
            j % 2 ? pearl : frost,
          );
        }
        tuft([13, 70, -98], [43, 104, -168], [63, 140 + off, -223], 37, 25, [0.2, 0.94, -0.53]);
        tuft([35, 61, -93], [67, 77, -187], [118, 63 + off, -225], 42, 23, [0.49, 0.82, -0.53]);
        tuft([39, 29, -102], [72, 10, -211], [114, -42 + off, -267], 47, 32, [0.4, 0.41, -0.73]);
        tuft([25, -38, -150], [57, -83, -290], [96, -135 + off, -315], 54, 36, [0.22, 0.45, -0.92]);
        tuft(
          [28, -127, -220],
          [70, -148, -318],
          [113, -258 + off, -381],
          57,
          39,
          [0.31, 0.5, -0.93],
          frost,
          true,
        );
        tuft([36, -215, -280], [99, -245, -348], [139, -376 + off, -405], 51, 41, [0.15, 0.2, -1]);
        tuft(
          [109, -266, -267],
          [204, -406, -327],
          [218, -559 + off, -356],
          66,
          43,
          [0.62, 0.4, -0.85],
        );
        tuft([64, -299, -312], [102, -423, -391], [108, -622 + off, -389], 65, 43, [0.2, 0.1, -1]);
        tuft(
          [35, -301, -236],
          [133, -421, -262],
          [159, -586 + off, -278],
          66,
          41,
          [0.42, 0, 0.71],
          pearl,
        );
        tuft([20, 100, 31], [63, 154, -31], [92, 173 + off, -163], 36, 27, [0.29, 0.94, 0.36]);
      }
      lock([12, 92, 58], [53, 146, 62], [69, 156, -24], [0.43, 0.74, 0.52], 25, 14, frost, false);
      lock(
        [-20, 81, 45],
        [-62, 146, 77],
        [-107, 132, -6],
        [-0.61, 0.7, 0.63],
        25,
        15,
        frost,
        false,
      );
      lock([0, 98, 14], [-17, 155, 45], [-16, 184, -19], [0, 0.4, 1], 30, 22, frost);
      lock([0, 111, 8], [25, 175, -67], [38, 165, -170], [0, 1, 0], 40, 24, frost, false);
      lock([-6, 59, -95], [0, 48, -201], [-7, -47, -273], [0, 0.68, -1], 39, 27, pearl, false);
      lock([12, -88, -209], [-15, -173, -349], [-34, -238, -386], [0, 0.42, -1], 58, 38, frost);
      lock([12, -197, -289], [-15, -301, -392], [-12, -430, -414], [0, 0.37, -1], 54, 36, pearl);
      lock([-6, -317, -312], [23, -457, -387], [-16, -653, -373], [0, 0.2, -1], 87, 54, frost);
      // One forelock falls across the crest, passing between the iris
      // and third eye. Keep the opposite temple exposed at three-quarter.
      lock([-12, 114, 36], [-83, 72, 96], [-79, -108, 61], [-0.48, 0.02, 1], 25, 16, frost);
      lock([-9, 121, 39], [-82, 98, 123], [-66, -47, 71], [-0.38, 0, 1], 22, 14, pearl, false);
      lock([-12, 127, 66], [-31, 83, 175], [-11, -53, 101], [0, 0, 1], 16, 10, frost);
    } else if (sasuke) {
      // Continuous cap, with a receding front hairline and a full nape.
      patch(
        hair,
        52,
        26,
        (u, v) => {
          const a = tau * u,
            co = cos(a);
          const angle = lerp(-1.13 + 1.15 * smooth((co + 0.36) / 1.36), pi / 2, v);
          const w = cos(angle),
            h = sin(angle);
          const ripple = 1 + 0.011 * cos(a * 11 + v * 2) * w;
          return [
            [sin(a) * 99 * w * ripple, 43 + 106 * h, -14 + co * (co < 0 ? 117 : 109) * w * ripple],
            mix(raven, jet, smooth(h + 0.55)),
            nullUV,
            [sin(a) * w, h, co * w],
          ];
        },
        1.45,
        true,
      );
      // The crown changes direction above the ears. Fewer, wider sweeps
      // read as a connected silhouette from the fight camera. The two sides
      // of the part fan back at different angles.
      for (const d of [-1, 1]) {
        const side = (root, bend, tip, normal, w, h, line = false) => {
          const mirror = ([x, y, z]) => [x * d, y, z];
          lock(mirror(root), mirror(bend), mirror(tip), mirror(normal), w, h, jet, line);
        };
        const off = d > 0 ? 0 : 9;
        side([14, 91, -31], [37, 118, -114], [55, 166 - off, -172], [0.28, 0.8, -0.6], 39, 27);
        side([39, 86, -24], [81, 109, -86], [99, 151 - off, -160], [0.56, 0.79, -0.65], 36, 24);
        side([57, 59, -18], [109, 91, -88], [123, 102 + off, -148], [0.84, 0.65, -0.44], 36, 23);
        side([60, 38, -11], [115, 55, -83], [137 - off, 64, -134], [0.95, 0.35, -0.45], 31, 25);
        side([53, 34, -10], [95, 39, -73], [114, 14 + off, -121], [0.87, 0.18, -0.65], 24, 22);
        side([18, 36, -80], [36, 57, -134], [22, 80, -164], [0.16, 0.15, -1], 31, 18);
        side([39, 50, -73], [47, 47, -132], [72, 76 + off, -164], [0.2, 0.21, -1], 32, 23);
        side([42, 30, -73], [69, 30, -119], [110, 49 - off, -148], [0.54, 0.25, -1], 34, 21);
        side([14, 39, -72], [11, 11, -126], [21, -61, -104], [0.1, 0, -1], 30, 16);
        side([27, 43, -57], [47, 4, -124], [56, -58 + off, -81], [0.41, 0, -1], 31, 19);
        side([40, 34, -52], [78, -1, -89], [86, -53 + off, -53], [0.74, 0, -1], 29, 19);
        side([55, 95, -4], [119, 59, -8], [111, -26, -51], [1, 0, 0.1], 34, 20);
        side([30, 98, 19], [114, 76, 53], [102, -38, -1], [1, 0, 0.33], 31, 21, true);
        side([31, 98, 21], [115, 52, 57], [81, -82 + off, 17], [1, 0, 0.45], 27, 16);
        side([20, 109, 32], [100, 47, 71], [94, -98 + off, 39], [0.64, 0, 1], 26, 16);
        side([36, 87, 51], [94, 22, 81], [71, -115 + off, 56], [0.52, 0, 1], 23, 13, true);
        side([37, 112, 16], [104, 103, -22], [115, 118 + off, -95], [0.7, 0.86, 0.15], 23, 13);
        side([20, 105, 32], [75, 129, -6], [68, 145 + off, -105], [0.16, 1, 0.27], 27, 17);
        side([29, 105, 36], [98, 113, 10], [107, 48 + off, -83], [0.87, 0.57, 0.14], 32, 17);
      }
      lock([0, 77, -44], [-3, 108, -140], [-12, 165, -195], [0, 0.74, -0.65], 44, 26, jet, false);
      lock([4, 112, 35], [-4, 161, 13], [-22, 155, -110], [0, 1, 0], 37, 17, jet, false);
      lock([11, 119, 32], [53, 131, -41], [69, 126, -179], [0.4, 0.95, 0], 30, 27, jet, false);
      lock([-4, 109, 30], [-68, 127, -34], [-81, 118, -143], [-0.4, 0.95, 0], 30, 27, jet, false);
      // Asymmetrical fringe. Deliberately overlap the brows and cut the
      // temple locks at the jaw so the iris remains visible at quarter turn.
      for (const [root, guide, tip, w, h, line] of [
        [[-4, 106, 28], [-98, 89, 94], [-92, -67, 41], 28, 17, true],
        [[18, 119, 22], [-96, 79, 122], [-72, -58, 67], 21, 15, true],
        [[4, 122, 37], [-70, 63, 118], [-65, -8, 76], 26, 17, false],
        [[22, 119, 18], [-69, 74, 128], [-28, 10, 107], 26, 18, false],
        [[42, 118, 21], [-48, 67, 145], [9, -14, 109], 27, 16, true],
        [[42, 117, 37], [1, 64, 143], [44, 3, 102], 25, 17, true],
        [[6, 117, 22], [54, 78, 119], [69, -13, 76], 25, 14, false],
        [[21, 117, 21], [69, 83, 123], [96, -42, 63], 24, 18, true],
        [[32, 110, 20], [88, 44, 93], [70, -89, 66], 18, 11, false],
      ])
        lock(root, guide, tip, [tip[0] * 0.005, 0, 1], w, h, jet, line);
    } else if (!whis) {
      // Band wraps behind the ears. Its front panel is a separate curved mesh.
      patch(
        paint,
        48,
        5,
        (u, v) => {
          const a = u * tau,
            co = cos(a),
            sa = sin(a),
            r = 97 + 1.6 * sin(v * pi) - 3 * pow(sa, 4);
          return [
            [r * sa, -5 + 53 * v + (itachi ? 12 : 18) * co, (r + 1) * co - 4],
            itachi ? mix(raven, jet, 0.84) : mix(navy, blue, 0.57 + v * 0.36),
            nullUV,
            [sa, (v - 0.5) * 2, co],
          ];
        },
        1.37,
        true,
      );
      const metal = toon({ map: leafPlate(itachi) });
      patch(
        metal,
        24,
        4,
        (u, v) => {
          const a = (u - 0.5) * 1.35,
            soft = max(0, (0.11 - min(v, 1 - v)) / 0.11);
          const r = 101;
          return [
            [
              (r - soft * 0.6) * sin(a),
              (itachi ? 18.5 : 24.5) + 41 * v - 15 * (1 - cos(a)),
              r * cos(a) - 4,
            ],
            [1, 1, 1],
            [u, v],
            [sin(a), 0, cos(a)],
          ];
        },
        1,
      );
      if (itachi) {
        // Long parted hair, swept back into a loose tie below the collar.
        const silk = color('#252639'),
          gloss = color('#3c4059');
        patch(
          hair,
          64,
          28,
          (u, v) => {
            const a = u * tau,
              c = cos(a),
              s = sin(a);
            const phi = lerp(-1.34 + 1.59 * smooth((c - 0.25) / 0.75), pi / 2, v);
            const h = sin(phi),
              w = cos(phi);
            const ridge = cos(a * 19 + 1.8 * s * v);
            const r = w * (1 + 0.012 * ridge);
            const y = 33 + 114 * h;
            const tint = mix(raven, silk, 0.53 + 0.37 * h + 0.08 * ridge);
            const glint =
              smooth(1 - abs(y - 88 - 13 * c - 3 * ridge) / 10) * smooth((ridge + 0.5) * 1.2);
            return [
              [s * 105 * r, y, -12 + c * r * (c < 0 ? 118 : 112)],
              mix(tint, gloss, 0.65 * glint),
              nullUV,
              [s * w, h, c * w],
            ];
          },
          1.55,
          true,
        );
        for (const d of [-1, 1]) {
          const strand = (root, bend, end, w, h, side, tone = silk, line = false) => {
            const flip = ([x, y, z]) => [x * d, y, z];
            lock(flip(root), flip(bend), flip(end), flip(side), w, h, tone, line);
          };
          const off = d > 0 ? 7 : 0;
          strand([16, 122, 35], [107, 100, 42], [101, -78, -38], 42, 23, [1, 0, 0.2]);
          strand([47, 101, 13], [114, 28, 45], [93, -116, 9], 39, 19, [1, 0, 0.3]);
          strand([48, 91, 27], [97, 32, 82], [74, -138 + off, 68], 31, 17, [0.83, 0, 0.55]);
          strand([28, 107, 59], [81, 48, 96], [81, -111, 75], 24, 11, [0.53, 0, 1]);
          strand(
            [9, 112, 52],
            [61, 74, 101],
            [74, -135 + off, 81],
            20,
            11,
            [0.25, 0, 1],
            silk,
            true,
          );
          strand([4, 113, 57], [37, 78, 111], [67, -54 - off, 84], 12, 8, [0.18, 0, 1]);
          strand([4, 110, 61], [18, 89, 109], [46, 21 + off, 100], 9, 6, [0.22, 0, 1], raven);
          strand([59, 72, -33], [115, -17, -90], [28, -116, -103], 34, 15, [0.8, 0, -0.5]);
          strand([42, 55, -68], [65, -44, -124], [4, -113, -104], 30, 16, [0.2, 0, -1], silk, true);
          strand([9, 4, -94], [34, -72, -113], [8, -143, -105], 25, 13, [0, 0, -1]);
        }
        oval([0, -101, -93], [29, 18, 24], raven, 1.1);
        lock([0, -95, -93], [-10, -143, -81], [18, -231, -62], [0, 0, -1], 32, 18, silk);
      } else {
        hairOutlineStart = bucket(ink).pos.length / 3;
        // A shallow undercut keeps the protector visible between the bangs.
        // The roots of the three tiers overlap inside it. Curved guides give
        // the ends a swept profile from both the front and the chase camera.
        patch(
          hair,
          56,
          21,
          (u, v) => {
            const a = u * tau,
              front = cos(a);
            const lat = lerp(-1.22 + 1.34 * smooth((front + 0.19) / 0.95), pi / 2, v);
            return [
              [100 * sin(a) * cos(lat), 45 + 109 * sin(lat), -10 + 112 * front * cos(lat)],
              mix(honey, blonde, smooth(v * 1.7)),
              nullUV,
              [sin(a) * cos(lat), sin(lat), front * cos(lat)],
            ];
          },
          1.05,
          true,
        );
        const goldLock = (root, bend, tip, width, depth, normal, stroke = false) =>
          lock(root, bend, tip, normal, width, depth, blonde, stroke);
        for (const [root, guide, tip, width, depth] of [
          [[-16, 112, 22], [-96, 92, 63], [-121, 10, 22], 35, 17],
          [[-3, 121, 33], [-71, 83, 109], [-69, 10, 78], 31, 16],
          [[-11, 126, 44], [-49, 86, 126], [-44, 21, 108], 26, 14],
          [[-31, 130, 23], [-16, 83, 121], [14, 1, 108], 30, 17],
          [[-19, 129, 35], [34, 82, 121], [52, 18, 95], 31, 15],
          [[18, 118, 25], [76, 72, 99], [87, 13, 65], 28, 17],
          // Sweep the longer strands around the temple instead of putting
          // their tips in front of the eyes and jaw in the profile view.
          [[-23, 117, 11], [-100, 24, 92], [-87, -125, 40], 33, 17],
          [[-47, 107, 21], [-119, 37, 44], [-101, -102, 14], 35, 16],
          [[-31, 107, 30], [-92, 32, 108], [-75, -97, 62], 18, 13],
          [[29, 119, 17], [94, 29, 93], [86, -128, 36], 36, 18],
          [[58, 105, 6], [124, 22, 45], [98, -103, 12], 30, 15],
          [[34, 98, 17], [98, 63, 120], [73, -81, 60], 19, 11],
        ])
          goldLock(
            root,
            guide,
            tip,
            width,
            depth,
            [tip[0] * (tip[1] < -35 ? 0.012 : 0.006), 0.03, 1],
            true,
          );
        // Break the silhouette into long, short and split points. Avoid a
        // ring of equal-height spikes around the part.
        for (const [root, bend, tip, width, depth] of [
          [[-6, 89, -4], [-21, 151, -14], [-60, 202, -96], 45, 36],
          [[-19, 107, 9], [-53, 149, 11], [-122, 192, -34], 38, 33],
          [[-12, 112, 41], [-66, 152, 71], [-141, 147, 56], 39, 27],
          [[-41, 87, 38], [-107, 102, 58], [-172, 86, 43], 33, 29],
          [[-53, 66, 21], [-113, 78, 32], [-160, 45, -14], 30, 31],
          [[-5, 98, 31], [42, 161, 39], [43, 214, -39], 42, 32],
          [[36, 91, 4], [82, 145, 4], [128, 198, -97], 44, 36],
          [[30, 96, 47], [71, 128, 66], [161, 143, 23], 36, 28],
          [[56, 69, 7], [119, 81, 37], [165, 68, 9], 35, 29],
          [[27, 101, 36], [65, 150, 65], [100, 165, 48], 32, 23],
          [[-22, 111, 48], [-13, 155, 69], [-29, 193, 29], 40, 27],
          [[-26, 115, 0], [-57, 139, 71], [-89, 175, 37], 32, 22],
        ])
          goldLock(root, bend, tip, width, depth, [0, 0.16, 1]);
        for (const d of [-1, 1]) {
          const mirror = ([x, y, z]) => [x * d, y, z];
          const offset = d * 7;
          for (const [root, bend, tip, width, depth] of [
            [[42, 65, 2], [94, 55, 21], [139, 13 + offset, 21], 24, 26],
            [[65, 64, 6], [103, 37, -5], [118, -19, -3], 22, 21],
            [[59, 72, 5], [127, 65, -25], [172, 104 + offset, -90], 36, 33],
            [[67, 28, -4], [114, 40, -44], [145, 19, -106], 32, 24],
            [[34, 102, -18], [83, 135, -55], [142, 146 + offset, -142], 34, 27],
            [[22, 109, -22], [47, 169, -73], [73, 184 - offset, -168], 38, 30],
            [[7, 108, -40], [21, 130, -106], [42, 162 + offset, -199], 41, 32],
            [[24, 84, -64], [60, 120, -110], [97, 133 - offset, -191], 42, 32],
            [[11, 72, -76], [33, 80, -146], [27, 81 + offset, -213], 42, 28],
            [[52, 48, -49], [87, 78, -111], [125, 56 - offset, -166], 33, 26],
            [[26, 31, -74], [50, 32, -127], [68, -7 + offset, -167], 39, 30],
            [[51, 14, -44], [91, -4, -78], [94, -57 + offset, -101], 28, 24],
            [[13, 13, -76], [46, -19, -112], [58, -62 + offset, -96], 32, 22],
            [[10, 14, -70], [20, -13, -122], [12, -54 - offset, -113], 26, 19],
          ])
            goldLock(mirror(root), mirror(bend), mirror(tip), width, depth, [d * 0.73, 0.52, -0.5]);
        }
        // Two fabric tails turn over as they leave the knot at the back.
        ribbonStarts.set(ink, bucket(ink).pos.length / 3);
        ribbonStarts.set(paint, bucket(paint).pos.length / 3);
        oval([0, 4, -131], [18, 14, 16], navy, 1.1);
        for (const d of [-1, 1]) {
          patch(
            paint,
            8,
            16,
            (u, v) => {
              const angle = 0.18 + sin(v * 7 + d) * 0.62;
              const w = 12 - 4 * v;
              const normal = [cos(angle), sin(angle), 0],
                across = [-sin(angle), cos(angle), 0];
              const p = [
                d * (14 + 37 * v) + 15 * sin(6 * v),
                6 - 68 * v + 10 * sin(11 * v + d) + 80 * sin(pi * Math.pow(v, 0.81)),
                -127 - v * (d > 0 ? 204 : 232),
              ];
              const a = tau * u;
              const co = cos(a),
                sa = sin(a);
              return [
                add(add(p, normal, co * 1.5), across, -sa * w),
                co < 0 ? navy : blue,
                nullUV,
                add(
                  normal.map((x) => x * co),
                  across,
                  -sa,
                ),
              ];
            },
            0.85,
            true,
          );
        }
      }
    } else {
      // Sweep a single tapering section around the bend of the crest.
      // The frame follows the guide even where the tip turns down.
      const crest = [
        [0, 53, 26, 43, 34],
        [0.09, 81, 33, 68, 59],
        [0.21, 128, 19, 76, 69],
        [0.39, 201, -3, 69, 63],
        [0.57, 276, -36, 59, 54],
        [0.72, 332, -80, 43, 38],
        [0.82, 360, -114, 30, 24],
        [0.9, 367, -145, 19, 14],
        [0.957, 359, -169, 10, 7],
        [1, 337, -182, 0.12, 0.18],
      ];
      const crestAt = (u, v) => {
        const [, y, z, w, h] = section(crest, v);
        const [, dy, dz] = unit(
          add(section(crest, v + 0.001).slice(0, 3), section(crest, v - 0.001).slice(0, 3), -1),
        );
        const a = u * tau,
          ca = cos(a),
          sa = sin(a);
        const wind = sin(a * 3 + v * 3) * 1.34 + cos(a * 2 - v * 2) * 0.88;
        const phi = a * 9 + wind + v * 3.9;
        const part = pow(0.5 + 0.5 * cos(phi), 12);
        const plane = pow(0.5 + 0.5 * sin(phi - 0.17), 3);
        const easeOut = 1 - smooth((v - 0.52) / 0.41);
        const contour = 1 + 0.012 * easeOut * sin(5 * a + v * 5) - 0.012 * part * easeOut;
        const point = [w * sa * contour, y - dz * h * ca * contour, z + dy * h * ca * contour];
        const shade = easeOut * (0.1 * plane + 0.35 * part) + 0.16 * smooth(-0.4 - ca);
        const tone = mix(platinum, graphite, shade);
        return [point, tone, nullUV, [sa, -dz * ca, dy * ca]];
      };
      patch(hair, 112, 39, crestAt, 1.03, true);
      // A pair of interrupted silver ink strokes on each swept plane.
      // Keep angular spacing uneven so the strands collect into locks.
      for (const [offset, start, end, width] of [
        [0.018, 0.21, 0.54, 0.0032],
        [0.081, 0.12, 0.72, 0.0048],
        [0.09, 0.22, 0.58, 0.0023],
        [0.174, 0.19, 0.69, 0.004],
        [0.294, 0.08, 0.61, 0.006],
        [0.31, 0.14, 0.38, 0.003],
        [0.394, 0.21, 0.82, 0.005],
        [0.497, 0.35, 0.76, 0.003],
        [0.595, 0.14, 0.73, 0.004],
        [0.671, 0.08, 0.43, 0.003],
        [0.706, 0.22, 0.84, 0.0036],
        [0.793, 0.12, 0.52, 0.005],
        [0.838, 0.23, 0.62, 0.003],
        [0.963, 0.21, 0.49, 0.004],
      ]) {
        patch(flat, 1, 19, (u, v) => {
          const t = lerp(start, end, v);
          const angle =
            offset - 0.059 * t + 0.021 * sin(5 * t + 6 * offset) + u * width * sin(pi * v);
          const [p, , , n] = crestAt(angle, t);
          return [add(p, n, 0.52), width < 0.004 ? silver : mix(silver, graphite, 0.21)];
        });
      }
      ovalStack(
        [
          [-80, 0.2, -66, -66],
          [-59, 42, -30, -93],
          [-28, 67, -19, -104],
          [32, 83, 30, -96],
          [65, 86, 55, -84],
          [93, 75, 56, -74],
          [110, 40, 20, -69],
          [122, 0.2, -25, -25],
        ],
        platinum,
      );
      // Swept side rolls wrap continuously from the temples down to the nape.
      const style = [
        [-80, 37, -29, -73],
        [-59, 64, -22, -106],
        [-32, 84, 18, -117],
        [-7, 94, 55, -121],
        [26, 100, 74, -120],
        [58, 105, 83, -105],
        [78, 100, 93, -97],
        [96, 83, 82, -85],
        [113, 61, 67, -53],
        [125, 32, 39, -34],
      ];
      for (const d of [-1, 1]) {
        patch(
          hair,
          22,
          68,
          (u, v) => {
            const start = 1.26 - 0.61 * v;
            const a = lerp(start, pi, u);
            const y = lerp(-7 - 77 * u, 77 + 28 * u, v) + sin(pi * u) * (0.41 + 0.78 * v) * 29;
            const [_, w, f, b] = section(style, y);
            const phi =
              (6 * v + 0.089 * sin(3 * tau * v - 0.9) + 0.064 * cos(tau * v + u * 3)) * tau +
              sin(5.4 * u) * 1.31 +
              v * u * 6;
            const valley = pow(0.5 + 0.5 * cos(phi), 7) * (1 - 0.55 * u);
            const fac = 1.002 - 0.019 * valley + 0.012 * sin(phi - 0.41);
            const x = sin(a) * w * fac,
              z = cos(a) * (a < pi / 2 ? f : -b) * fac;
            const tone = mix(
              platinum,
              graphite,
              0.49 * valley + 0.13 * pow(0.5 + 0.5 * sin(phi), 3) + 0.17 * u,
            );
            return [[d * x, y, z], tone, nullUV, [d * sin(a), 0.31, cos(a)]];
          },
          0.95,
          false,
          d < 0,
        );
      }
    }
    for (const [material, b] of buffers) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      if (material.map) g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      if (material.vertexColors) g.setAttribute('color', new T.Float32BufferAttribute(b.col, 3));
      g.setIndex(b.idx);
      if (!material.isMeshBasicMaterial) g.computeVertexNormals();
      g.scale(0.001, 0.001, 0.001);
      if (
        !whis &&
        (material === hair || material === ink || material === flat || material === paint)
      ) {
        // Bake matching displacements for the colour, glints and ink.
        // Only the loose temple locks, bangs and rear tips catch the wind.
        const p = g.attributes.position;
        const lift = new Float32Array(p.count * 3),
          sway = new Float32Array(p.count * 3);
        for (let i = material === ink ? hairOutlineStart : 0; i < p.count; i++) {
          const x = p.getX(i),
            y = p.getY(i),
            z = p.getZ(i);
          if (z < -0.146 && i >= ribbonStarts.get(material)) {
            const ribbon = smooth((-z - 0.146) / 0.207);
            sway[3 * i] = ribbon * 0.078;
            lift[3 * i + 1] = ribbon * 0.129;
            sway[3 * i + 1] = ribbon * 0.036 * Math.sign(x);
            lift[3 * i + 2] = -ribbon * 0.02;
            continue;
          }
          if (madara && z < -0.05 && y < -0.048) {
            const tail = smooth((-y - 0.048) / 0.52) * smooth((-z - 0.05) / 0.15);
            lift[i * 3 + 1] = tail * 0.192;
            lift[i * 3 + 2] = -tail * 0.18;
            sway[i * 3] = tail * 0.104;
            sway[i * 3 + 1] = tail * 0.035 * Math.sign(x);
            continue;
          }
          if (material === paint) continue;
          const temple = smooth(-y / 0.126) * smooth((z + 0.108) / 0.15);
          const fringe = smooth((0.057 - y) / 0.08) * smooth((z - 0.03) / 0.062);
          const spike = smooth((-0.093 - z) / 0.09);
          const sign = Math.tanh(x * 38);
          lift[3 * i] = sign * 0.028 * temple;
          lift[3 * i + 1] = 0.027 * temple + 0.011 * fringe + 0.017 * spike;
          lift[3 * i + 2] = -0.058 * temple + 0.004 * fringe - 0.008 * spike;
          sway[3 * i] = 0.016 * temple + 0.009 * fringe - 0.014 * spike;
          sway[3 * i + 1] = sign * (0.008 * temple + 0.004 * fringe - 0.004 * spike);
          sway[3 * i + 2] = sign * 0.009 * temple;
        }
        g.morphTargetsRelative = true;
        g.morphAttributes.position = [
          new T.BufferAttribute(lift, 3),
          new T.BufferAttribute(sway, 3),
        ];
      }
      if (!masked && (material === textures || material === ink)) {
        // Hinge the chin down and slightly back. Use the same weights on
        // the face and its ink shell, with no motion above the upper lip.
        const points = g.attributes.position;
        const delta = new T.BufferAttribute(new Float32Array(3 * points.count), 3);
        delta.name = 'jaw';
        const start = material === ink ? jawStart : 0;
        const end = material === ink ? jawEnd : points.count;
        for (let i = start; i < end; i++) {
          const chin =
            smooth((-points.getY(i) - 0.062) / 0.043) * smooth((points.getZ(i) - 0.002) / 0.076);
          delta.setXYZ(i, 0, -0.0117 * chin, -0.0043 * chin);
        }
        g.morphTargetsRelative = true;
        (g.morphAttributes.position ??= []).push(delta);
      }
      const m = new T.Mesh(material === textures ? cacheExpressions(id, g) : g, material);
      m.castShadow = material !== ink;
      m.name =
        material === ink
          ? 'Head contours'
          : material === textures
            ? 'Face'
            : material.name === 'Spiral mask' || material.name === 'Recessed eye'
              ? material.name
              : 'Head detail';
      group.add(m);
    }
    return group;
  }
  window.makeHead3D = (id) => {
    if (!heads.has(id)) heads.set(id, make(id));
    const head = heads.get(id).clone();
    head.scale.set(id === 1 ? 1.07 : 1.053, id === 1 ? 1.034 : 1.052, 1.018);
    const face = head.getObjectByName('Face');
    // A decoy and its owner can look in different directions.
    if (face) {
      face.material = face.material.clone();
      if (id === 5) face.material.defines.ANGEL_FACE = 1;
    }
    const variants = faceFrames.get(id);
    const hairParts = head.children.filter((m) => m.morphTargetInfluences?.length >= 2);
    const jawParts = head.children.filter((m) => m.morphTargetDictionary?.jaw !== undefined);
    const aim = new THREE.Vector3();
    const gaze = new THREE.Vector4(0, 0, 1, 0);
    if (face) head.eyes = { map: irisTexture(id), gaze };
    head.lookAtPoint = (target, dt, reset, attend = 1) => {
      head.worldToLocal(aim.copy(target));
      aim.z -= 0.087;
      // Saccades finish in a few frames. Clamp the iris inside the lid
      // when a rival crosses behind the neck or leaps directly overhead.
      const amount = reset ? 1 : 1 - exp(-0.86 * dt);
      const dx = Math.atan2(aim.x, max(0.1, aim.z)) * 13.5 * attend;
      const dy = Math.atan2(aim.y, max(0.14, Math.hypot(aim.x, aim.z))) * 9.4 * attend;
      gaze.x = lerp(gaze.x, max(-6.1, min(6.1, dx)), amount);
      gaze.y = lerp(gaze.y, max(-2.6, min(2.6, dy)), amount);
      if (!face) head.rotation.set(-gaze.y * 0.018, gaze.x * 0.015, 0);
    };
    let jaw = 0;
    let wind = 0,
      previous,
      lastTime;
    head.emote = (f, time, b) => {
      const expression = face ? expressionFor(id, f, time, b) : 'neutral';
      if (face) face.geometry = variants[expression];
      gaze.z = expression === 'focus' ? 1.09 : expression === 'shout' ? 0.91 : 1;
      gaze.w =
        expression === 'brace' || expression === 'shout'
          ? 1.6
          : expression === 'smile' && id === 1
            ? -1.5
            : expression === 'focus'
              ? 0.7
              : 0;
      const dt = previous === f ? time - lastTime : -1;
      previous = f;
      lastTime = time;
      const opening =
        expression === 'shout'
          ? id === 2
            ? 0.33
            : 1
          : expression === 'exhale'
            ? 0.67
            : expression === 'hurt'
              ? 0.34
              : expression === 'brace'
                ? 0.19
                : 0;
      jaw = dt < 0 || dt > 8 ? opening : lerp(jaw, opening, 1 - exp(-0.61 * dt));
      for (const m of jawParts) m.morphTargetInfluences[m.morphTargetDictionary.jaw] = jaw;
      if (id === 1) return;
      const drive =
        f.mode === 'dash'
          ? 1
          : f.mode === 'run'
            ? 0.71 * (f[footwork]?.speed ?? 0)
            : f.mode === 'super' || f.mode === 'susanoo'
              ? 0.76
              : min(0.74, abs(f.vx || 0) / 35);
      wind = dt < 0 || dt > 8 ? drive : lerp(wind, drive, 1 - exp(-0.29 * dt));
      const flutter = sin(time * 0.21) * 0.64 + sin(time * 0.39) * 0.36;
      const swing = sin(time * 0.125) * 0.33 + sin(time * 0.31) * 0.67;
      for (const m of hairParts) {
        m.morphTargetInfluences[0] = 0.048 + 0.029 * flutter + wind * (0.76 + 0.18 * flutter);
        m.morphTargetInfluences[1] = swing * (0.17 + wind * 0.66);
      }
    };
    return head;
  };
})();
