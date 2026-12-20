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
  const expressions = ['neutral', 'blink', 'hurt', 'shout', 'smile'];
  const swordExpressions = [...expressions, 'focus', 'exhale'];
  const faceFrames = new Map();
  function features(whis, sasuke, itachi) {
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
        paintFace(c, whis, pose, sasuke, itachi);
        c.restore();
      });
    });
  }
  function paintFace(c, whis, pose, sasuke, itachi) {
    // Canvas coordinates increase toward the chin.
    const pain = pose === 'hurt',
      yell = pose === 'shout',
      smile = pose === 'smile';
    c.lineJoin = c.lineCap = 'round';
    const ink = sasuke ? '#171526' : whis ? '#231b3b' : '#31151d';
    const shadow = whis ? '#697dae' : '#b46a5b';
    const crease = whis ? '#5c628f' : '#935348';
    const wash = whis ? '#7a8dbc63' : '#b7554850';
    const bright = whis ? '#f2fbff' : '#fff0cd';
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
    c.fillStyle = grad(
      -87,
      110,
      sasuke
        ? ['#9b747f', '#e8bfb8', '#ffe5db', '#ffded4']
        : whis
          ? ['#adbee9', '#c1d8fa', '#cbe2ff', '#c5deff']
          : ['#e4a18e', '#f9c8b1', '#f8c8af', '#f9c4a9'],
    );
    c.fillRect(-101, -126, 202, 252);
    // Contact shadow under the head protector or swept-back hairline.
    if (itachi) path('M-96 -59 H96 V71 L63 28 56 -2 Q0 -11 -55 -3 L-71 48 -96 71Z', '#663e5370');
    else if (sasuke)
      path(
        'M-93 -74 H93 L86 64 68 27 59 -4 65 -3 39 -28 45 -2 17 -14 9 -16 21 10 -8 -5 -22 -26 -21 -8 -45 -22 -55 -3 -60 38 -75 68 -87 59Z',
        '#71405767',
      );
    else if (!whis)
      path('M-94 -49 L94 -49 L89 10 Q54 -4 21 -4 L10 1 L6 -3 Q-60 -7 -89 10 Z', '#90454774');
    else path('M-89 -84 Q-27 -83 0 -65 Q32 -80 90 -84 L95 -122 L-95 -122Z', wash);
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
        const eye = path('M14 14 Q29 2 61 2 L55 14 Q38 22 14 14Z', '#fff8ec', ink, 1.3);
        c.save();
        c.clip(eye);
        c.translate(35.4, 9);
        ellipse(0, 0, 10.6, 10.6, ink);
        ellipse(0, 0, 9.3, 9.3, grad(-1, 9, ['#950925', '#fe1e32', '#ff5b5a']));
        for (let i = 0; i < 3; i++) {
          c.rotate(tau / 3);
          if (pose === 'focus') path('M0 -2 Q5 -4 3 -10 Q12 1 0 3Z', '#170f1b');
          else {
            ellipse(0, -5.9, 1.6, 1.6, ink);
            path('M-1.5 -6 Q-1 -9 2.9 -8 Q1.3 -7 1.3 -6Z', ink);
          }
        }
        ellipse(0, 0, 3, 3, '#0d0b14');
        ellipse(side * 4, -2, 1.1, 1, '#fffaff');
        c.restore();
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
          'M13 17 Q30 4 61 0 L56 13 Q44 23 13 17Z',
          violet ? '#d7c9f8' : '#fff8f1',
          ink,
          1.16,
        );
        c.save();
        c.clip(eye);
        const x = 34.9,
          y = 10;
        if (violet) {
          ellipse(x, y, 29, 29, grad(-3, 19, ['#73658d', '#ad96da', '#c5b1ed']));
          for (const r of [4.65, 9.25, 13.85, 18.45, 23]) {
            c.beginPath();
            c.arc(x, y, r, 0, tau);
            c.strokeStyle = '#39294e';
            c.lineWidth = 1;
            c.stroke();
          }
        } else {
          ellipse(x, y, 12, 12, ink);
          ellipse(
            x,
            y,
            10.6,
            10.6,
            grad(
              -2,
              19,
              focus ? ['#ba0020', '#ff171f', '#ff6852'] : ['#510c26', '#cf1831', '#fc413a'],
            ),
          );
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
        path('M10 -12 H69 L64 4 Q41 4 12 14Z', '#13152a4a');
        ellipse(x + side * 3.2, y - 2, 1.1, 1.06, '#fffdfa');
        c.restore();
        path('M11 19 Q20 10 38 4 Q54 -1 65 -3 L61 1 L56 13 L58 2 Q34 5 11 19Z', ink);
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
      const aperture = whis
        ? 'M15 12 Q29 -1 60 3 L54 12 Q38 14 15 12Z'
        : smile
          ? 'M22 17 Q30 2 57 3 Q58 11 54 17 Q40 19 22 17Z'
          : 'M18 17 Q28 2 59 0 Q58 10 54 16 Q37 20 18 17Z';
      const eye = path(aperture, '#fffefa', ink, whis ? 1.37 : 0.77);
      c.save();
      c.clip(eye);
      const x = whis ? 35 : smile ? 39.6 - side * 4.15 : 38.5,
        y = whis ? 6 : 9.7,
        r = whis ? 8.55 : 10.35;
      ellipse(x, y, r + 0.55, r + 0.55, ink);
      ellipse(
        x,
        y,
        r - 0.69,
        r - 0.69,
        grad(
          y - r,
          y + r,
          whis ? ['#322351', '#8b65be', '#dcc4ff'] : ['#3f5182', '#6e8cb9', '#87a2c2'],
        ),
      );
      c.globalAlpha = whis ? 0.42 : 0.055;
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
      ellipse(x, y, whis ? 2.8 : 2.05, whis ? 3.2 : 2.3, '#161b32');
      path(
        whis ? 'M10 -4 L67 -9 L64 7 Q33 3 12 14Z' : 'M8 -10 L68 -12 L62 2 Q25 3 12 15Z',
        '#2c294e55',
      );
      ellipse(x + side * 4, y - 1.35, whis ? 2.27 : 1.32, whis ? 1.87 : 1.27, '#ffffff');
      ellipse(x - side * 3, y + 5.45, 0.98, 0.7, '#f3ffff');
      c.restore();
      if (whis) {
        path('M13 13 Q27 -2 55 1 Q60 1 68 -1 L62 4 L65 3 Q60 5 54 12 Q55 9 57 5 Q32 1 13 13Z', ink);
        path('M44 2 Q53 3 58 -5 L55 2 Q59 1 64 -5 L61 1Z', ink);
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
          path('M21 17 Q27 1 46 2 Q54 2 60 0 L57 10 L56 4 Q32 3 21 17Z', '#281c30');
          path('M15 2 Q31 -9 62 -10 L40 -6 Q24 -2 17 3Z', '#a56640', '#693e34', 0.54);
        } else {
          path('M17 17 Q27 0 44 0 Q58 -1 63 -4 L58 8 L57 1 Q30 3 17 17Z', '#221a2c');
          path('M9 -1 L15 0 Q35 -11 62 -13 L46 -10 Q34 -8 16 3 L11 2Z', '#c79038', '#623f32', 0.85);
        }
        path('M21 17 Q39 19 54 16 Q44 20 21 17Z', '#9c6558');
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
      path('M-1 36 Q2 33 4 36 L11 54 L12 61 L3 68 L-.3 70 L3 64 L1 57 Z', '#99554a');
      path('M1 35 Q5 42 9 55 L10 61 L2 68 L-1 70', null, '#7d4135', 0.86);
      path('M-13 66 Q-8 69 -3 70 M-16 64 L-15 65', null, '#854437', 0.84);
    }
    c.save();
    if (!whis && !sasuke && (pain || yell)) c.translate(0, 7);
    if (pain) {
      path('M-20 73 Q-5 61 16 69 L22 76 Q10 74 0 75 L-17 78Z', '#fff4df', ink, 1.5);
      path('M-15 74 Q-6 70 11 71 L-9 73Z', crease);
      path('M-8 82 Q-1 80 9 81 L0 84Z', wash);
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
        path(
          'M-26 80 Q-14 85 -6 85 M-3 85 L1 85 M8 84 Q13 83 16 81 M18 80 L19 79',
          null,
          '#8a493e',
          0.92,
        );
        path('M-25 80 Q-15 84 -8 85 L-16 84Z', '#824337');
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
    const frames = entries.map((_, index) => {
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
      g.computeBoundingSphere();
      return g;
    });
    faceFrames.set(id, frames);
    return frames[0];
  }

  function expressionFor(id, f, time, b) {
    if (!id && b?.portrait) return time % 207 > 202 ? 1 : 4;
    if (b?.ending && b.win >= 0 && b.p?.[b.win] === f) return 4;
    if (f.mode === 'hit' || f.mode === 'down') return 2;
    if (id === 3) {
      if (f.mode === 'super' || f.mode === 'barrage') return f.t < 3 && !b?.cut ? 1 : 5;
      if (f.mode === 'nova') return f.t < 18 ? 5 : 3;
      if (f.mode === 'chain' && f.finisher && ['neutral', 'flame'].includes(f.route))
        return f.t >= (f.contactTick ?? f.move?.[0] ?? 8) - 2 ? 6 : 0;
    }
    if (id === 2) {
      if (f.mode === 'amaterasu' || f.mode === 'burial') return f.t < 5 ? 1 : f.t < 23 ? 5 : 0;
      if (f.mode === 'fireball') return f.t >= 5 && f.t < 22 ? 6 : 0;
      if (f.mode === 'susanoo') return b?.cut ? (b.cut < 14 ? 3 : 0) : f.t < 37 ? 3 : 0;
      if (f.mode === 'planet') return f.t > 10 && f.t < 25 ? 3 : 0;
      if (f.mode === 'nova') return 0;
    }
    if (f.mode === 'super' || f.mode === 'barrage' || f.mode === 'nova') {
      if (b?.cut && b.action === f) return b.cut < 12 ? 3 : 0;
      return f.t <= (f.move?.[1] ?? 25) + 3 ? 3 : 0;
    }
    if (f.mode === 'idle' && (time + (id ? 101 : 42)) % (id ? 241 : 193) < 6) return 1;
    return 0;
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

  function make(id) {
    const T = THREE,
      whis = id === 1,
      itachi = id === 3,
      sasuke = id === 2,
      uchiha = sasuke || itachi;
    const group = new T.Group();
    group.name = itachi
      ? 'Itachi head'
      : sasuke
        ? 'Sasuke head'
        : whis
          ? 'Whis head'
          : 'Minato head';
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
      color: uchiha ? '#0a0d1d' : whis ? '#312c48' : '#321d25',
      side: T.BackSide,
    });
    const textures = toon({ map: features(whis, uchiha, itachi) });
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
    const skin = color(sasuke ? '#ffd9c0' : whis ? '#b8d5fa' : '#ffc4a2'),
      shadow = color(whis ? '#7a8fbe' : '#bf6c58');
    const dark = color(whis ? '#3e405d' : '#823f36');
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
          [-119, 1, 75, 74, 74],
          [-118, 7, 78, 65, 73],
          [-114, 16, 78, 46, 65],
          [-104, 29, 79, 22, 56],
          [-89, 44, 81, -11, 36],
          [-73, 55, 83, -43, 18],
          [-48, 69, 85, -81, 8],
          [-25, 80, 86, -98, -2],
          [0, 83, 86, -107, -4],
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
        9,
        [-119, 1, 72, 71, 71],
        [-117, 6, 76, 66, 71],
        [-112, 13, 78, 54, 65],
        [-102, 28, 80, 24, 53],
        [-86, 49, 83, -5, 38],
        [-69, 63, 86, -36, 19],
        [-49, 72, 88, -78, 9],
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
          2 * g(41, 13, 23, 16) -
          2 * g(37, -4, 27, 11) +
          2.7 * g(44, -28, 32, 20) +
          4 * g(0, -22, 10, 29) +
          10.5 * g(0, -55, 8.3, 12) +
          5.9 * g(0, -44, 5.7, 22) +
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
          ? m + (f - m) * pow(co, 0.8) + faceProfile(x, y) * smooth(co * 4)
          : m + (m - b) * co;
        const uv = [0.5 + x / 200, co >= -0.05 ? 0.5 + y / 250 : 0.64];
        return [[x, y, z], white, uv, unit([sin(a), (whis ? 0.72 : 1.75) * (v - 0.5), co])];
      },
      whis ? 1.36 : 1.62,
      true,
    );
    for (const d of [-1, 1]) {
      // Projecting outer helix, hollow concha and the antitragus.
      const ears = [
        [-53, 1, 1, 82, -5],
        [-48, 6, 8, 87, -5],
        [-34, 10, 10, 91, -7],
        [-17, 12, 11, 94, -9],
        [-4, 11, 10, 95, -7],
        [2, 6, 6, 93, -5],
        [4, 0.4, 0.4, 93, -6],
      ];
      const earBase = bucket(paint).pos.length;
      const lineBase = bucket(ink).pos.length;
      patch(
        paint,
        14,
        12,
        (u, v) => {
          const [y, w, h, l, z] = section(ears, -53 + 57 * v);
          const a = tau * u;
          return [[d * l + w * sin(a), y, z + h * cos(a)], skin, nullUV, [sin(a), v - 0.5, cos(a)]];
        },
        1.05,
        true,
      );
      oval([d * 93, -22, 1.3], [8.6, 18.7, 3.7], shadow);
      oval([d * 92, -23, 3.1], [6.1, 14.2, 2.5], dark);
      oval([d * 91, -23, 4.8], [5.2, 9.8, 2.3], shadow);
      oval([d * 87, -34, 4.2], [4.2, 7.7, 3], skin);
      if (!whis) {
        for (const [mat, first] of [
          [paint, earBase],
          [ink, lineBase],
        ]) {
          const points = bucket(mat).pos;
          for (let i = first; i < points.length; i += 3) {
            points[i] -= d * 10;
            points[i + 1] = 0.84 * points[i + 1] + 5;
            points[i + 2] -= 6;
          }
        }
      }
    }
    const blonde = color('#e1cc62');
    const raven = color('#0b1020'),
      sheen = color('#303d5c'),
      jet = color('#1d2c49');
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
      const low = uchiha ? raven : silver;
      const lockAt = (u, t) => {
        const a = tau * u,
          sa = sin(a),
          ca = cos(a);
        const f = pow(1 - t, uchiha ? 1.08 : 0.87) * (0.82 + 1.1 * t);
        const n = out.map((l) => l * ca);
        const point = add(
          add(bez(root, guide, tip, t), across, w * f * sa),
          out,
          h * f * ca * (ca > 0 ? 1 - 0.72 * abs(sa) : 0.77),
        );
        // Large connected planes of colour survive the transition from
        // a face close-up to a long shot. Darken the roots and undersides.
        const under = smooth((0.27 - ca) * 2.6);
        const occlusion = 0.18 * (1 - smooth(t * 3.5));
        let tint = mix(tone, low, under * 0.53 + occlusion);
        if (ca > 0.94 && t > 0.18) tint = mix(tint, uchiha ? sheen : white, uchiha ? 0.05 : 0.12);
        return [point, tint, nullUV, add(n, across, sa)];
      };
      patch(hair, uchiha ? 16 : 12, uchiha ? 11 : 7, lockAt, uchiha ? 0.93 : 1.05, true);
      if (accent) {
        patch(flat, 1, 6, (u, v) => {
          const a = 0.19 + 0.58 * v;
          const p = lockAt(0.929 + 0.032 * v + u * 0.009 * sin(pi * v), a)[0];
          return [add(p, out, 0.18), uchiha ? sheen : graphite];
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
    const hairOutlineStart = bucket(ink).pos.length / 3;
    if (sasuke) {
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
        side([36, 87, 51], [87, 22, 93], [61, -115 + off, 80], [0.52, 0, 1], 23, 13, true);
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
        [[-4, 106, 28], [-98, 89, 107], [-92, -67, 60], 28, 17, true],
        [[18, 119, 22], [-85, 79, 135], [-51, -53, 92], 21, 15, true],
        [[4, 122, 37], [-59, 63, 135], [-58, -15, 87], 26, 17, false],
        [[22, 119, 18], [-69, 74, 128], [-28, 10, 107], 26, 18, false],
        [[42, 118, 21], [-48, 67, 145], [9, -14, 109], 27, 16, true],
        [[42, 117, 37], [1, 64, 143], [44, 3, 102], 25, 17, true],
        [[6, 117, 22], [45, 78, 122], [67, -16, 87], 25, 14, false],
        [[21, 117, 21], [69, 83, 123], [96, -42, 63], 24, 18, true],
        [[32, 110, 20], [78, 44, 112], [58, -89, 88], 18, 11, false],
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
            r = 96 + 1.6 * sin(v * pi) - 9 * pow(sa, 4);
          return [
            [r * sa, -12 + 57 * v + 17 * co, (r + 1) * co - 4],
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
            [(r - soft * 0.6) * sin(a), 16.5 + 41 * v - 15 * (1 - cos(a)), r * cos(a) - 4],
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
            [57, 74, 119],
            [69, -135 + off, 94],
            20,
            11,
            [0.25, 0, 1],
            silk,
            true,
          );
          strand([4, 113, 57], [28, 78, 118], [59, -52 - off, 96], 12, 8, [0.18, 0, 1]);
          strand([4, 110, 61], [18, 89, 109], [46, 21 + off, 100], 9, 6, [0.22, 0, 1], raven);
          strand([59, 72, -33], [115, -17, -90], [28, -116, -103], 34, 15, [0.8, 0, -0.5]);
          strand([42, 55, -68], [65, -44, -124], [4, -113, -104], 30, 16, [0.2, 0, -1], silk, true);
          strand([9, 4, -94], [34, -72, -113], [8, -143, -105], 25, 13, [0, 0, -1]);
        }
        oval([0, -101, -93], [29, 18, 24], raven, 1.1);
        lock([0, -95, -93], [-10, -143, -81], [18, -231, -62], [0, 0, -1], 32, 18, silk);
      } else {
        // The fringe, temple panels and nape form the bottom edge of a single
        // cap. The underside rolls back into the scalp, so the same shape is
        // visible from above, behind, or under the chin during a jumping kick.
        const fringe = [
          [-82, -1, 83],
          [-63, 50, 96],
          [-36, 1, 108],
          [-45, 55, 110],
          [2, -13, 112],
          [-9, 55, 110],
          [42, 2, 99],
          [33, 47, 98],
          [63, -8, 87],
          [65, 16, 85],
          [87, -61, 76],
          [107, -119, 68],
          [111, -104, 65],
          [114, -109, 54],
          [110, -71, 50],
          [101, -5, 31],
          [135, -36, 22],
          [101, 9, 16],
          [136, -5, 10],
          [93, 52, 2],
          [116, 34, -8],
          [102, 37, -22],
          [102, 20, -65],
          [110, -36, -86],
          [97, -9, -100],
          [88, -68, -113],
          [68, -31, -122],
          [61, -91, -121],
          [42, -42, -130],
          [23, -79, -135],
          [10, -42, -141],
          [-13, -86, -133],
          [-32, -43, -132],
          [-49, -87, -121],
          [-63, -25, -126],
          [-84, -59, -103],
          [-93, -14, -90],
          [-77, -31, -54],
          [-82, 17, -52],
          [-84, 5, -40],
          [-97, 19, -22],
          [-91, 1, -4],
          [-92, 26, 10],
          [-109, 7, 35],
          [-104, 19, 35],
          [-105, -26, 42],
          [-103, -18, 46],
          [-99, -49, 55],
          [-87, -76, 71],
          [-66, -105, 83],
          [-63, -100, 86],
          [-56, -120, 94],
        ];
        // Subdivide around the headband as well as along the length so the
        // edges sit on a rounded forehead even between widely spaced points.
        // Assign the long sections a root at the temple rather than
        // directly above their tips. This keeps a clean edge at the eyes.
        const anchors = [
          -0.79, -0.61, -0.37, -0.345, -0.065, 0.005, 0.28, 0.316, 0.54, 0.58, 0.68, 0.74, 0.82,
          0.88, 1, 1.12, 1.21, 1.24, 1.31, 1.36, 1.43, 1.58,
        ];
        const leftRoots = [
          -1.52, -1.4, -1.25, -1.18, -1.12, -1.07, -1.02, -0.95, -0.9, -0.862, -0.819,
        ];
        function rootAngle(i) {
          const p = fringe[i];
          return (
            anchors[i] ??
            leftRoots[i - fringe.length + leftRoots.length] ??
            Math.atan2(p[0], p[2] + 13)
          );
        }
        const brim = [];
        for (let i = 0; i < fringe.length; i++) {
          const a = fringe[i],
            b = fringe[(i + 1) % fringe.length];
          const count = Math.ceil(Math.hypot(b[0] - a[0], (b[1] - a[1]) * 0.32, b[2] - a[2]) / 4);
          for (let j = 0; j < count; j++) {
            const f = j / count,
              p = mix(a, b, f);
            if (i < 9) p[2] += 4 * f * (1 - f) * sq((a[0] - b[0]) / 30);
            // A slight convex edge on the two long locks keeps the
            // forehead clear as the neck tilts back in a launch.
            if (i === fringe.length - 1 || i === 9 || i === 10) p[2] += 14 * f * (1 - f);
            const a0 = rootAngle(i),
              a1 = rootAngle((i + 1) % fringe.length);
            const angle = a0 + f * Math.atan2(sin(a1 - a0), cos(a1 - a0));
            brim.push({ p, angle });
          }
        }
        function crown(u, v) {
          const { p, angle: a } = brim[Math.round(u * brim.length) % brim.length];
          const rim = [sin(a) * (110 - 16 * pow(sin(a), 4)), 81, cos(a) * 117 - 11];
          let q;
          if (v < 0.65) {
            const t = v / 0.65;
            const guide = mix(p, rim, 0.57);
            guide[0] += sin(a) * (p[1] < -80 ? 2 : 4);
            guide[2] += cos(a) * 8;
            q = bez(p, guide, rim, t);
          } else {
            const el = (Math.min(1, (v - 0.65) / 0.35) * pi) / 2;
            q = [rim[0] * cos(el), 81 + 85 * sin(el), (rim[2] + 14) * cos(el) - 14];
          }
          return q;
        }
        patch(hair, brim.length, 20, (u, v) => [crown(u, v), blonde], 0, true);
        patch(
          hair,
          brim.length,
          5,
          (u, v) => {
            const p = crown(u, 0.42 * v);
            const inset = smooth(v) * (p[2] > 0 ? 0.115 : 0.32);
            return [[p[0] * (1 - inset), p[1] + v * 10, p[2] * (1 - inset)], blonde];
          },
          0,
          true,
          true,
        );

        // The tufts share the cap's colour field. Each starts inside the dome
        // and tapers along its own curved axis. No individual conical rims.
        function tuft(root, tip, breadth, depth, front, bend = 0) {
          const dir = unit(add(tip, root, -1)),
            x = unit(cross(dir, front)),
            z = unit(cross(x, dir));
          const guide = mix(root, tip, 0.51);
          guide[1] += bend;
          patch(
            hair,
            18,
            9,
            (u, t) => {
              const r = (1 - t) * (1 + 0.08 * t);
              const p = add(
                add(bez(root, guide, tip, t), x, breadth * r * sin(u * tau)),
                z,
                depth * r * cos(u * tau),
              );
              return [p, blonde];
            },
            0,
            true,
          );
        }
        for (const [root, tip, w, d] of [
          [[-51, 120, 16], [-85, 198, 14], 44, 36],
          [[-19, 119, 6], [-36, 185, -9], 36, 38],
          [[-4, 119, 13], [-12, 212, 23], 43, 46],
          [[20, 112, 17], [55, 195, 11], 39, 32],
          [[42, 99, -9], [117, 179, -45], 38, 39],
          [[-46, 100, 9], [-95, 177, -10], 25, 27],
          [[-45, 95, 23], [-110, 152, -4], 24, 25],
          [[37, 102, 48], [118, 126, 28], 26, 25],
          [[-57, 91, 21], [-144, 98, 24], 28, 32],
          [[55, 64, 12], [147, 70, -3], 24, 24],
          [[-68, 100, 41], [-132, 38, 38], 32, 26],
          [[45, 89, 53], [98, 78, 45], 22, 22],
          [[-63, 61, 27], [-116, 4, 39], 21, 26],
        ])
          tuft(root, tip, w, d, [0, 0, 1]);
        tuft([0, 95, 30], [-21, 156, 78], 38, 39, [1, 0, 0], 4);
        tuft([-6, 89, 48], [-14, 156, 132], 36, 34, [1, 0, 0], 3);
        tuft([49, 75, 44], [56, 125, 97], 33, 30, [1, 0, 0], 4);
        tuft([-60, 71, 41], [-77, 110, 121], 34, 27, [1, 0, 0], 3);
        for (const s of [-1, 1]) {
          const q = (p) => [s * p[0], p[1], p[2]];
          for (const [root, tip, w, d, bend] of [
            [[43, 93, -51], [52, 158 + s * 5, -91], 43, 40, 3],
            [[11, 103, -69], [23, 158 - s * 9, -150], 38, 30, 2],
            [[52, 72, -62], [63, 102, -136], 43, 36, 2],
            [[43, 44, -80], [64, 60 + s * 6, -188], 39, 44, 5],
            [[68, 75, -31], [83, 88 + s * 6, -65], 38, 37, 1],
            [[75, 50, -42], [80, 46, -71], 35, 35, 4],
            [[65, 22, -54], [88, 0, -90], 40, 37, 5],
            [[67, -6, -36], [82, -39, -71], 31, 32, 6],
            [[55, -8, -72], [72, -60, -91], 30, 31, 4],
            [[37, 2, -84], [60, -38, -160], 46, 31, 0],
            [[12, 31, -87], [7, 23 + s * 15, -181], 37, 38, 7],
          ])
            tuft(q(root), q(tip), w, d, [s, 0.14, -0.18], bend);
        }
        // Narrow locks where the ear meets the hairline, and the
        // short return point of the far temple.
        tuft([45, 96, 49], [97, 76, 47], 25, 24, [0, 0, 1]);
        tuft([70, 94, -8], [142, 105, -13], 24, 23, [0, 0, 1]);
        tuft([85, 48, 16], [109, -13, 20], 17, 15, [0, 0, 1]);
        tuft([-84, 29, 23], [-101, -54, 50], 23, 24, [0, 0, 1]);
        tuft([-82, 36, 17], [-102, -26, 42], 20, 25, [0, 0, 1]);
        tuft([-79, 23, 38], [-92, -63, 55], 25, 22, [0, 0, 1]);
        // Round the interior of each temple so the headband and
        // ears meet a solid scalp when the camera crosses the profile.
        for (const side of [-1, 1]) {
          oval([side * 86, 23, 5], [18, 46, 39], blonde, 0, hair);
          oval([side * 87, 8, 26], [17, 35, 28], blonde, 0, hair);
        }
        // Close the cap behind the ears and under the knot.
        oval([-90, -3, 17], [16, 39, 28], blonde, 0, hair);
        oval([0, 9, -64], [97, 76, 66], blonde, 0, hair);
        for (const side of [-1, 1]) {
          oval([side * 83, 16, -9], [16, 31, 32], blonde, 0, hair);
          oval([side * 71, -4, -51], [27, 30, 45], blonde, 0, hair);
        }
        // Two fabric tails turn over as they leave the knot at the back.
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
                d * (14 + 24 * v) + 14 * sin(6 * v),
                6 - 95 * v + 10 * sin(11 * v + d),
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
      // A brushed-up chignon with a ridged whorl, curved all the way to the tip.
      const crest = [
        [66, 46, 68, -9],
        [78, 65, 85, -19],
        [112, 75, 84, -52],
        [177, 73, 68, -68],
        [238, 66, 38, -93],
        [296, 50, -4, -113],
        [343, 37, -52, -141],
        [372, 25, -100, -157],
        [383, 14, -123, -165],
        [386, 0.2, -145, -145],
      ];
      const slices = Array.from({ length: 27 }, (_, i) => section(crest, 66 + (i * 320) / 26));
      patch(
        hair,
        102,
        26,
        (u, v) => {
          const [y, w, front, rear] = slices[Math.round(26 * v)];
          const a = tau * u + 0.07 * sin(v * 6) - 0.27 * v;
          const phase = 17 * tau * u + 0.47 * sin(4 * tau * u + v * 4);
          const valley = pow(0.5 + 0.5 * cos(phase), 4);
          const inset = 1 - 0.048 * valley;
          const co = cos(a),
            sa = sin(a);
          const p = [w * sa * inset, y, (front + rear) / 2 + ((front - rear) * co * inset) / 2];
          const tone = mix(platinum, graphite, valley * (0.87 - 0.36 * v));
          return [p, tone, nullUV, [sa, v * 0.75, co]];
        },
        1.05,
        true,
      );
      // The rear lip sweeps down into a short curl.
      lock([0, 356, -124], [0, 403, -170], [3, 323, -194], [0, 0.82, -1], 28, 16, platinum);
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
            const phi = v * 8 * tau + sin(u * 5.4) * 0.73 + sin(v * tau) * 0.21;
            const valley = pow(0.5 + 0.5 * cos(phi), 3);
            const fac = 1 - 0.038 * valley;
            const x = sin(a) * w * fac,
              z = cos(a) * (a < pi / 2 ? f : -b) * fac;
            const tone = mix(
              platinum,
              graphite,
              0.85 * valley + 0.065 * pow(0.5 + 0.5 * sin(phi), 2),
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
      if (uchiha && (material === hair || material === ink || material === flat)) {
        // Bake matching displacements for the colour, glints and ink.
        // Only the loose temple locks, bangs and rear tips catch the wind.
        const p = g.attributes.position;
        const lift = new Float32Array(p.count * 3),
          sway = new Float32Array(p.count * 3);
        for (let i = material === ink ? hairOutlineStart : 0; i < p.count; i++) {
          const x = p.getX(i),
            y = p.getY(i),
            z = p.getZ(i);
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
      const m = new T.Mesh(material === textures ? cacheExpressions(id, g) : g, material);
      m.castShadow = material !== ink;
      m.name = material === ink ? 'Head contours' : material === textures ? 'Face' : 'Head detail';
      group.add(m);
    }
    return group;
  }
  window.makeHead3D = (id) => {
    if (!heads.has(id)) heads.set(id, make(id));
    const head = heads.get(id).clone();
    head.scale.set(id ? 1.055 : 1.095, id ? 1.015 : 1.08, 1.035);
    const face = head.getObjectByName('Face');
    const variants = faceFrames.get(id);
    const hairParts = head.children.filter((m) => m.morphTargetInfluences);
    let wind = 0,
      previous,
      lastTime;
    head.emote = (f, time, b) => {
      face.geometry = variants[expressionFor(id, f, time, b)];
      if (id < 2) return;
      const dt = previous === f ? time - lastTime : -1;
      previous = f;
      lastTime = time;
      const drive =
        f.mode === 'dash'
          ? 1
          : f.mode === 'run'
            ? 0.52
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
