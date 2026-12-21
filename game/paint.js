'use strict';
const surface = document.querySelector('canvas'),
  c = surface.getContext('2d', { alpha: true });
const image = {},
  pi = Math.PI,
  tau = pi * 2,
  black = '#080d1a',
  paper = '#fff6da',
  gold = '#ffc03a';
const fighterNames = [
  'Minato Namikaze',
  'Whis',
  'Sasuke Uchiha',
  'Itachi Uchiha',
  'Obito Uchiha',
  'Madara Uchiha',
];
const display = 'Impact, "Arial Black", sans-serif',
  brushName = '"Trade Winds", Georgia, serif',
  brushTitle = 'Knewave, Impact, sans-serif',
  plain = 'Arial, sans-serif';
const noise = (n) => {
  const h = Math.sin(13.45 * n + 10) * 43658.5453;
  return h - Math.floor(h);
};
function shade(x, y, x1, y1, stops) {
  const g = c.createLinearGradient(x, y, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function rect(x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}
function poly(col, ...a) {
  c.beginPath();
  c.moveTo(a[0], a[1]);
  for (let i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
  c.closePath();
  if (col) {
    c.fillStyle = col;
    c.fill();
  }
}
function glow(x, y, r, col, power = 1, h = r) {
  c.save();
  c.translate(x, y);
  c.scale(1, h / r);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= power;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, col);
  g.addColorStop(0.22, col + '88');
  g.addColorStop(1, col + '00');
  rect(-r, -r, r * 2, r * 2, g);
  c.restore();
}
function txt(s, x, y, n, fill = paper, align = 'left', family = display, stroke = 0, slant = 0) {
  c.save();
  c.translate(x, y);
  c.transform(1, 0, -slant, 1, 0, 0);
  c.font = (family === plain ? 'bold ' : '') + n + 'px ' + family;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  if (stroke) {
    c.strokeStyle = black;
    c.lineWidth = stroke;
    c.strokeText(s, 0, 0);
  }
  c.fillStyle = fill;
  c.fillText(s, 0, 0);
  c.restore();
}
// Long irregular bristles, tapered ends and dry speckle. Seeded to stay fixed on screen.
function brush(x, y, w, h, color, seed = 7) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  poly(
    color,
    0,
    0.21,
    0.09,
    0.1,
    0.47,
    0.02,
    0.98,
    0.09,
    0.93,
    0.31,
    0.99,
    0.6,
    0.94,
    0.89,
    0.4,
    0.96,
    0.02,
    0.95,
    0.055,
    0.81,
  );
  for (let i = 0; i < 60; i++) {
    const a = noise(i + seed),
      b = noise(i * 6 + seed),
      z = noise(i + 13);
    const dx = a * 0.085 - 0.035;
    poly(
      color,
      dx,
      b,
      0.4,
      b * 0.7 + 0.13,
      1.02 - 0.107 * z,
      b - 0.05,
      0.84,
      b + 0.045,
      0.2,
      b + 0.053,
    );
  }
  for (let i = 0; i < 30; i++) {
    let a = noise(i + 3),
      b = noise(i + 4);
    rect((i % 2 ? 1.01 : 0.02) - a * 0.075, b * 1.32 - 0.18, 0.006 * a, 0.038 * a, color);
  }
  c.restore();
}
function cutFrame(actor, x, y, w, h, zoom = 1) {
  // Portrait crops use different close-ups from the original opening sheet.
  const a = actor === 0,
    src = image.faces;
  const [cx, cy] = a ? [865, 455] : [311, 443];
  const sw = Math.min(512, (275 * w) / h) / zoom,
    sh = Math.min(275, (512 * h) / w) / zoom;
  c.drawImage(src, cx - sw * 0.5, cy - sh * 0.5, sw, sh, x, y, w, h);
}
function mote(t, num, color, seed) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 1; i <= num; i++) {
    const v = noise(seed + i),
      x = ((noise(2 * i) * 1310 + t * (0.35 + v)) % 1310) - 15,
      y = 724 - ((noise(i * 4 + seed) * 728 + t * (0.25 + v * 0.68)) % 728);
    c.globalAlpha = (0.46 + 0.41 * Math.sin(v * 21 + t * 0.046)) * v;
    poly(color, x, y, x + v * 6, y - 4 * v, x + 2, y + 1, x - 1, y + 2);
  }
  c.restore();
}
function ribbon(x, y, angle, length, width, color) {
  const a = Math.cos(angle),
    b = Math.sin(angle);
  poly(
    color,
    x,
    y,
    x + a * length * 0.34 - b * width,
    y + b * length * 0.34 + a * width,
    x + a * length,
    y + b * length,
    x + a * length * 0.34 + b * width,
    y + b * length * 0.34 - a * width,
  );
}
// Character-space effects use the same anchor as the fighters. Keep the
// lightning in world space so both ends track through camera zoom and shake.
function flashStar(x, y, color, age, size = 1) {
  if (age < 0 || age >= 1) return;
  const a = 1 - age,
    spread = Math.sqrt(age);
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.globalAlpha *= a;
  c.globalCompositeOperation = 'lighter';
  glow(0, 0, 144, color, 0.78, 208);
  glow(0, 0, 260, color, 0.7, 27 * a);
  for (let j = 0; j < 26; j++) {
    const angle = noise(j * 3) * tau;
    const distance = (58 + 162 * noise(j + 46)) * spread;
    ribbon(
      Math.cos(angle) * distance,
      Math.sin(angle) * distance,
      angle,
      (30 + noise(j + 71) * 82) * a,
      (1 + noise(j + 77) * 3) * a,
      j % 3 ? color : paper,
    );
  }
  c.rotate(-0.13);
  // Keep the gold contour saturated against the moonlit sky.
  c.globalCompositeOperation = 'source-over';
  for (let j = 0; j < 8; j++) {
    const length = j % 2 ? 96 : j % 4 ? 204 : 282;
    ribbon(0, 0, (j * pi) / 4, length * a, (j % 2 ? 6 : 14) * a, color);
    ribbon(0, 0, (j * pi) / 4, length * a * 0.88, 3 * a, '#fffef5');
  }
  glow(0, 0, 56 * a, '#fffce5', 1, 103 * a);
  c.restore();
}

function roundCall(b, sub = 0) {
  const end = b.ending > 12;
  if (!end && (!b.intro || b.kind === 2)) return;
  const smooth = THREE.MathUtils.smoothstep;
  const left = b.intro - sub;
  // The opening shot ends with 41 ticks left. Later rounds start wide.
  const cue = b.round === 1 ? 23 : 36;
  const number = !end && left > cue;
  const age = end
    ? b.ending + sub - 12
    : number
      ? b.time + sub - (b.round === 1 ? 2 * ENTRANCE_TICKS : 0)
      : cue - left;
  const fade = end
    ? smooth(110 - b.ending - sub, 0, 14)
    : smooth(left - (number ? cue : 0), 0, number ? 4 : 7);
  const attack = 1 - smooth(age, 0, 5);
  const hold = smooth(age, 4, 19);
  const word = end
    ? b.win === -1
      ? 'DRAW'
      : b.clock
        ? 'K.O.'
        : 'TIME UP'
    : number
      ? 'ROUND ' + b.round
      : 'FIGHT!';
  c.save();
  c.globalAlpha = fade * smooth(age, -0.8, 2.6);
  c.translate(640 - 128 * attack + 90 * (1 - fade), number ? 281 : 314);
  c.rotate(-0.073 + 0.017 * hold);
  const scale = (number ? 0.78 : 1.05) * (1 + 0.29 * attack - 0.034 * hold);
  c.scale(scale, scale);
  const ink = end ? '#3a0e1eea' : '#06081bf0';
  // Bristle tracks run ahead of the lettering and turn into fine tails.
  const accent = end ? '#fa452a' : number ? '#fff2d6' : '#ff7633';
  const run = 1 - attack;
  for (let i = 0; i < 12; i++) {
    const x = -480 + noise(i + 5) * 295;
    const y = (i % 2 ? -1 : 1) * (31 + noise(i) * 41);
    ribbon(
      x,
      y,
      -0.025 + noise(i + 31) * 0.046,
      (-x + 300 + noise(i + 21) * 183) * run,
      i % 4 ? 2 : 4,
      i % 3 ? '#0b0d1ec9' : accent,
    );
  }
  brush(-310, -66, 620, 128, ink, 20);
  brush(-223, 51, 412, 9, number ? gold : accent, 13);
  txt(word, 1, 1, 86, '#501f20', 'center', brushTitle, 12, 0.065);
  txt(
    word,
    0,
    -5,
    86,
    number ? paper : shade(0, -49, 0, 44, ['#fffbe9', '#ffde51', '#ff9320']),
    'center',
    brushTitle,
    6,
    0.065,
  );
  c.restore();
}
