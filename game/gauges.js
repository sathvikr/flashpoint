'use strict';
// HUD in the same 1280 x 720 design space as the stage. Both players use
// inward-facing geometry. Portraits and lettering stay unmirrored.
function drawDuelHUD(b) {
  c.save();
  const pulse = 0.5 + 0.5 * Math.cos(b.time / 10);
  rect(0, 0, 1280, 101, shade(0, 0, 0, 101, ['#06091678', '#06091600']));
  b.p.forEach((f, index) => duelSide(b, f, index, pulse));
  duelClock(b, pulse);
  c.restore();
}

function duelArc(radius, start, end, color, thickness) {
  c.beginPath();
  c.arc(0, 0, radius, start, end);
  c.lineWidth = thickness;
  c.strokeStyle = color;
  c.stroke();
}

function duelDisk(radius, color) {
  c.beginPath();
  c.arc(0, 0, radius, 0, tau);
  c.fillStyle = color;
  c.fill();
}

// A tapering stroke with individual bristle marks along its trailing edge.
function duelInk(x, y, width, height, color, seed) {
  c.save();
  c.translate(x, y);
  const w = width,
    h = height;
  poly(
    color,
    0,
    3,
    0.17 * w,
    0,
    0.74 * w,
    2,
    w,
    0,
    0.91 * w,
    0.26 * h,
    0.97 * w,
    0.42 * h,
    0.82 * w,
    0.48 * h,
    w,
    h - 1,
    0.5 * w,
    h,
    0,
    h - 1,
  );
  for (let i = 0; i < 14; i++) {
    const v = noise(seed + i),
      u = noise(seed + i * 5);
    const yy = h * v,
      tip = w * (0.88 + u * 0.16);
    poly(color, 0.41 * w, yy - 2, tip, yy - 5 * u, 0.69 * w, yy + 1);
    rect(tip + (i % 7), yy - 2, 1 + 2 * u, 1 + v, color);
  }
  c.restore();
}

// Ink this close-up once at twice the largest HUD resolution. Keep the
// Sharingan on Sasuke's right even when he occupies the right-hand seat.
const portraits = new Map();
function duelPortrait(id) {
  if (!portraits.has(id)) portraits.set(id, drawFaceMedallion(id));
  c.drawImage(portraits.get(id), -35, -35, 70, 70);
}

function drawFaceMedallion(id) {
  const frame = document.createElement('canvas');
  frame.width = frame.height = 560;
  const p = frame.getContext('2d');
  p.scale(2, 2);
  const ink = '#090c19';
  const fill = (color, path, line = 0) => {
    const shape = new Path2D(path);
    p.fillStyle = color;
    p.fill(shape);
    if (line) {
      p.strokeStyle = ink;
      p.lineWidth = line;
      p.stroke(shape);
    }
    return shape;
  };
  const wash = (x, y, x1, y1, light, dark) => {
    const gradient = p.createLinearGradient(x, y, x1, y1);
    gradient.addColorStop(0, light);
    gradient.addColorStop(1, dark);
    return gradient;
  };
  if (id === 5) {
    drawMadaraFace(p, ink, fill, wash);
    return frame;
  }
  if (id === 4) {
    drawObitoFace(p, ink, fill, wash);
    return frame;
  }
  if (id === 3) {
    drawItachiFace(p, ink, fill, wash);
    return frame;
  }
  p.fillStyle = wash(0, 46, 264, 220, '#5e49ab', '#d5ebff');
  p.fillRect(0, 0, 280, 280);
  p.translate(140, 140);
  p.rotate(-0.071);
  p.translate(-140, -140);
  // Swept spikes behind the face and the raised collar.
  fill(
    ink,
    'M-8 70L29 68 10 35 56 48 41 -24H238L255 78 268 102 248 109 253 168 238 147 241 203 221 184 209 231 174 209 93 235 65 199 34 214 43 184 6 190 33 154 -15 159 24 113 -7 112 25 95Z',
  );
  fill('#c48479', 'M82 179L209 171 210 286H76Z', 3);
  fill('#734958', 'M86 192L204 188 204 226 133 270 95 255Z');
  fill('#38465c', 'M-30 182Q42 167 84 207L114 300H-10ZM177 291L218 186Q254 166 300 181V288Z', 4);
  fill('#a7b7cd', 'M-8 186Q76 188 124 281L120 304H0ZM164 293Q208 208 291 179V294Z', 3);
  fill('#e4efff', 'M175 280Q219 200 280 185L276 195Q223 208 175 280');
  // Cast shadow, planes of the cheeks and the thin rim of reflected light.
  fill(
    wash(78, 61, 215, 223, '#ffe8cf', '#fff0df'),
    'M51 85L62 174Q70 202 137 246Q150 255 163 246L210 207Q224 195 226 175L235 69 161 28Z',
    4,
  );
  fill(
    '#d59788',
    'M46 76L71 40 193 12 234 77 225 174Q218 197 207 207L189 222 206 193 215 123 181 143 162 138 150 156 157 119 140 104 140 118 131 130 104 139 92 136 82 171 74 143 78 195 62 175Z',
  );
  fill('#f1bda9', 'M158 132L182 141 172 154 161 151 158 174 149 184 146 175 152 156Z');
  fill(
    '#a36b6a',
    'M72 92L118 71 101 90 86 143 82 121 74 181ZM155 119L174 54 182 86 172 112 201 66 228 90 196 121 215 95 170 128Z',
  );
  fill('#fffcf1', 'M92 155L118 149 102 155ZM136 171L147 134 144 172Z');
  fill(
    '#663f49',
    'M148 138L147 171 151 175 147 182 144 175ZM139 176L132 173 134 175ZM153 176L159 173 156 173Z',
  );
  fill(
    '#422931',
    'M122 205Q133 199 150 199Q161 198 172 202L165 202Q154 200 147 202Q139 201 122 205',
  );
  fill('#d49386', 'M139 210Q149 212 157 209L151 214 144 214Z');
  // Slanted lids clip each iris. A red six-point pattern faces the concentric
  // violet rings and six black tomoe of the Rinnegan.
  for (const left of [true, false]) {
    p.save();
    const lid = fill(
      left ? '#fffcf4' : '#dfcaff',
      left
        ? 'M73 111Q96 108 134 132Q112 145 88 132Z'
        : 'M159 132Q189 107 214 111L201 132Q180 143 159 132Z',
    );
    p.clip(lid);
    p.translate(left ? 107 : 181, 124);
    const circle = (radius, color, stroke = 0) => {
      p.beginPath();
      p.arc(0, 0, radius, 0, tau);
      p.fillStyle = p.strokeStyle = color;
      p.lineWidth = stroke;
      if (stroke) p.stroke();
      else p.fill();
    };
    if (left) {
      circle(17, ink);
      circle(15, '#e9122f');
      for (let i = 0; i < 3; i++) {
        p.beginPath();
        p.ellipse(0, 0, 6.5, 15, 0, 0, tau);
        p.lineWidth = 1.7;
        p.strokeStyle = ink;
        p.stroke();
        p.rotate(pi / 3);
      }
      circle(4.8, ink);
    } else {
      for (const r of [8, 15, 22, 29]) circle(r, '#482f6d', 1.5);
      for (let i = 0; i < 6; i++) {
        p.save();
        p.translate(0, i % 2 ? 8 : 15);
        fill(ink, 'M-2 0Q-1 -4 4 -2Q1 -2 2 0C2 3 -2 3 -2 0');
        p.restore();
        p.rotate(pi / 3);
      }
      circle(3.7, ink);
    }
    p.translate(-6, -4);
    circle(2.25, '#ffffff');
    p.restore();
  }
  fill(
    ink,
    'M69 105Q94 101 135 132Q99 111 80 114L88 132 74 116ZM158 132Q194 99 217 106L204 128 208 113Q193 110 158 132Z',
  );
  fill('#693f4d', 'M85 128Q97 140 128 135Q99 143 85 128ZM161 133Q185 139 204 129Q186 143 161 133Z');
  fill('#b06f66', 'M88 146L121 141 105 146ZM170 142L201 140 194 145Z');
  fill(
    ink,
    'M68 76Q97 84 127 108Q136 114 139 107L138 119Q127 117 105 99ZM155 108Q156 115 167 106L208 80Q168 118 156 118Z',
  );
  // Long, tapered bangs leave both irises and the far cheek visible.
  fill(
    wash(128, 9, 163, 190, '#202c42', '#080d19'),
    'M5 -49H267L249 45Q262 129 212 229Q220 190 217 142L201 168 215 96 185 112Q210 88 210 57L168 96 182 64Q148 88 142 121L137 65Q102 90 83 149L87 92Q64 160 80 235Q38 192 43 133L24 156 42 90 1 129 35 63 8 80Z',
    3.6,
  );
  fill(
    '#0c1427',
    'M27 125Q55 64 130 24Q77 67 56 116L79 86 57 151 68 138 71 211Q50 177 48 110ZM88 129Q113 47 181 22L146 52 144 101 139 54Q105 81 88 129ZM204 157Q221 109 222 57Q235 69 228 113L248 80 228 148 230 109Z',
  );
  fill(
    '#334560',
    'M15 89L88 14 64 53 113 10 71 58 72 44ZM86 76Q134 15 183 9L151 28 155 22ZM146 65L176 27 168 48 202 21 166 58 165 47ZM207 15L232 35 220 32 232 65Z',
  );
  fill(
    '#536482',
    'M55 60L74 36 68 50 86 37 65 56 66 49ZM128 38L155 21 144 33 144 29ZM182 45L197 31 193 39Z',
  );
  fill('#817ca8', 'M24 132L56 76 44 103ZM44 134Q44 186 73 221Q51 183 44 134');
  fill('#b9e2fa', 'M248 53Q250 139 214 224Q246 160 253 60Z');
  return frame;
}

// Six Paths Madara. The third eye and the two outer horns remain distinct
// at the medallion's in-fight size as well as on the fighter select screen.
function drawMadaraFace(p, ink, fill, wash) {
  p.fillStyle = wash(0, 0, 280, 270, '#514497', '#14132c');
  p.fillRect(0, 0, 280, 280);
  fill(
    wash(0, 66, 0, 250, '#fffffe', '#9cafd2'),
    'M-5 259L12 189 -9 210 20 143 -6 164 27 85 0 97 46 53 12 47 75 31 52 6 105 17 106 -17 139 10 187 -11 186 11 228 -2 211 30 282 46 253 65 301 112 260 99 292 179 266 159 291 239 251 204 267 291Z',
    4,
  );
  fill(
    '#687897',
    'M21 221L44 126 21 161 43 69 92 79 130 245 190 54 219 77 256 199 227 166 264 246Z',
  );
  fill('#3f1935', 'M-10 291L22 206 80 180 208 180 275 224 288 296Z', 5);
  fill('#899ba5', 'M89 159H191L201 221 126 266 80 222Z', 4);
  fill('#cddcd6', 'M50 110L84 120 81 182 58 169ZM232 104L203 115 205 177 224 165Z', 3);
  fill(
    wash(20, 100, 246, 203, '#ffffed', '#b8d1cb'),
    'M66 76Q142 20 216 76L210 146 195 191 147 228 130 227 82 188 68 146Z',
    4,
  );
  fill(
    '#8ca3ad',
    'M66 86L201 78 205 122 192 120 185 95 161 99 134 129 113 93 101 101 94 174 82 143 89 191 76 165Z',
  );
  fill('#779198', 'M139 123L138 161 124 171 142 177 150 167 141 161Z');
  fill('#443447', 'M136 155L134 166 124 170 136 172ZM113 189Q141 185 161 192L141 191 126 193Z');
  for (const flip of [false, true]) {
    p.save();
    if (flip) {
      p.translate(281, 0);
      p.scale(-1, 1);
    }
    fill('#607385', 'M76 105L122 119 126 125 81 114Z');
    fill('#f8f7f1', 'M72 119L121 130 124 139Q88 151 72 119Z', 4);
    for (const [radius, color] of [
      [12, ink],
      [10, '#b793ef'],
      [7, '#563c81'],
      [5, '#c49bf2'],
      [3, ink],
    ]) {
      p.beginPath();
      p.arc(101, 134, radius, 0, Math.PI * 2);
      p.fillStyle = color;
      p.fill();
    }
    fill(ink, 'M64 112Q88 121 124 127L125 134 82 125Z');
    fill('#758595', 'M83 148L110 153 94 154Z');
    p.restore();
  }
  fill('#f5f2d8', 'M49 15L82 52Q143 56 204 50L234 11 223 102Q147 86 58 108Z', 4);
  fill('#acb8b5', 'M58 83L157 81 215 73 221 99Q138 83 60 106Z');
  fill('#65122e', 'M130 88Q137 61 152 74Q173 101 145 115Q127 113 130 88Z', 3);
  fill('#ff3253', 'M135 91Q140 71 150 80Q166 101 143 110Q134 103 135 91Z');
  fill(ink, 'M142 91L148 84 153 92 147 104 142 101Z');
  fill('#fbfaff', 'M105 -14L139 36Q108 75 119 169L99 115 85 69 51 187 57 83 18 124 59 39Z', 3);
  fill('#bccbe4', 'M90 57L119 16 106 68 116 146Z');
  fill('#fff', 'M157 15L211 -13 194 38 212 30 190 75 187 44 138 67Z');
  fill('#270f26', 'M31 204L139 261 244 201 221 285 45 284Z', 4);
  fill('#eff4ff', 'M-9 220L134 276 94 299H-8ZM105 292L293 200 294 299Z', 4);
}

function drawObitoFace(p, ink, fill, wash) {
  p.fillStyle = wash(0, 42, 273, 184, '#1f3c56', '#a5d4ea');
  p.fillRect(0, 0, 280, 280);
  p.translate(140, 140);
  p.rotate(-0.062);
  p.translate(-140, -140);
  // Short, irregular spikes behind the orange shell and high red-lined collar.
  fill(
    ink,
    'M34 107L47 81 30 88 42 61 18 52 39 48 17 30 44 31 32 8 68 20 56 -17 102 11 105 -24 158 8 183 -26 184 7 218 -5 211 15 239 14 230 31 262 29 237 49 256 60 226 63 248 88 226 80 235 114 202 132 64 139Z',
  );
  fill('#202740', 'M31 32L68 47 43 17 87 30 70 0 110 25 111 -9 152 12 103 19 75 45 46 59Z');
  fill('#383d50', 'M74 11L103 21 86 20ZM129 8L165 11 180 -9 169 14 155 17Z');
  fill('#172032', 'M-15 181Q5 142 99 143H189Q274 146 300 184L290 308H-10Z', 6);
  fill(
    wash(17, 135, 228, 241, '#811b3d', '#ef3c4b'),
    'M-9 185Q5 150 77 148L207 149Q270 151 289 185Q242 228 140 265Q52 240 -9 185Z',
    3,
  );
  fill('#56142b', 'M11 179L77 181 97 245 37 216ZM186 150L248 170 215 237 157 263Z');
  fill('#13182b', 'M87 204L196 184 207 258 161 276 102 254Z', 4);
  const shell = fill(
    wash(67, 38, 188, 212, '#ffab4b', '#ed6a20'),
    'M135 18C191 18 221 51 220 118Q220 175 183 225Q155 263 119 247Q77 219 62 161C46 73 69 19 135 18Z',
    5,
  );
  p.save();
  p.clip(shell);
  fill('#aa421c', 'M219 62L234 126 224 222 141 271 103 240Q167 250 206 113L205 136Z');
  fill('#642520', 'M221 119L221 210 155 271 129 253Q198 228 221 119Z');
  fill('#ffba5d', 'M63 123Q49 23 138 18Q195 14 212 67Q187 25 134 26Q61 29 63 123Z');
  // Wind a single groove outwards. The aperture is to the viewer's left,
  // and the outer turns follow the sloping planes of the jaw.
  p.beginPath();
  for (let i = 0; i < 590; i++) {
    const angle = (i * tau) / 80 - pi;
    const r = 6 + (i * 18.4) / 80;
    const x = 101 + r * (0.31 + 0.76 * Math.cos(angle) - 0.13 * Math.sin(angle));
    const y = 134 + r * (1.08 * Math.sin(angle) - 0.015);
    if (!i) p.moveTo(x, y);
    else p.lineTo(x, y);
  }
  p.lineWidth = 2.5;
  p.shadowColor = '#ffcd8160';
  p.shadowOffsetY = 4;
  p.strokeStyle = '#742713';
  p.stroke();
  p.restore();
  fill('#8c3418', 'M84 133Q85 115 101 116Q119 116 118 135Q116 153 99 151Q83 149 84 133Z');
  fill('#05050c', 'M87 134Q86 120 101 119Q116 119 116 134Q115 149 101 149Q87 148 87 134Z');
  fill('#293449', 'M-12 174Q49 230 137 256Q237 231 292 174V308H-10Z', 4);
  fill('#131b2c', 'M-9 194Q73 252 161 268Q248 233 282 202L261 281H90Z');
  fill('#ae3042', 'M96 242L102 244 106 280 100 280Z');
}

function drawItachiFace(p, ink, fill, wash) {
  // Face the camera, with the scarlet lining framing the jaw and the
  // long bangs breaking the highlights on the scratched forehead plate.
  p.fillStyle = wash(0, 16, 204, 259, '#680829', '#ff754e');
  p.fillRect(0, 0, 280, 280);
  p.translate(140, 140);
  p.rotate(0.046);
  p.translate(-140, -140);
  fill(ink, 'M16 -22H257L278 233L219 298H37L-6 244Z');
  fill('#8c3845', 'M-5 173Q35 153 125 195L142 297H-5ZM288 171Q240 152 166 195L137 300H288Z');
  fill('#93574d', 'M78 165H201V277H78Z');
  fill(
    wash(89, 87, 193, 239, '#edb699', '#fff1d9'),
    'M41 40H237L219 163Q213 197 151 238Q139 245 127 238Q70 202 60 162Z',
    4,
  );
  fill(
    '#c48678',
    'M57 46L216 48 218 165 192 201 201 113 170 139 151 138 154 123 140 114 131 136 114 138 91 127 74 193 56 153Z',
  );
  fill('#e6a184', 'M143 132L161 164 147 164 140 177Z');
  fill(
    '#754143',
    'M140 136L142 162 139 173 137 164ZM128 165L135 166 132 168ZM149 168L154 165 148 166Z',
  );
  fill('#fffce9', 'M135 141L136 161 129 161ZM111 156L126 143 121 151Z');
  fill('#462c33', 'M115 197Q136 191 165 197L139 196Z');
  fill('#cc826c', 'M130 201L149 201 138 206Z');
  // Struck leaf, plate bevel and cloth shadow.
  fill(ink, 'M32 -32H245L232 92Q155 80 47 90Z');
  fill(wash(134, 6, 155, 75, '#7e819a', '#dce2ef'), 'M48 15Q135 5 233 14L222 73Q125 64 51 74Z', 3);
  fill('#5e6279', 'M60 15L122 10 79 71 57 73ZM165 9L176 10 145 68 132 68Z');
  fill('#f7f6ff', 'M115 10L143 10 105 68 97 70ZM174 11L182 12 161 69 157 69Z');
  p.strokeStyle = ink;
  p.lineWidth = 4.5;
  p.stroke(
    new Path2D(
      'M162 20L151 30C121 15 125 48 113 56L145 56C169 54 156 20 138 34C129 43 142 50 146 42',
    ),
  );
  fill(ink, 'M73 39L193 37 214 40 155 42 98 45Z');
  fill('#fff8d5', 'M99 45L188 42 121 47Z');
  for (const side of [-1, 1]) {
    p.save();
    p.translate(140, 0);
    p.scale(side, 1);
    fill(ink, 'M9 107Q17 112 49 94L74 93 50 98Q17 117 11 113Z');
    fill('#88494d', 'M15 123Q29 105 65 108Q29 109 15 123');
    const eye = fill('#fff9e6', 'M12 132Q30 115 69 115L60 131Q38 142 12 132Z', 2);
    p.save();
    p.clip(eye);
    p.translate(38, 125);
    p.beginPath();
    p.arc(0, 0, 13, 0, tau);
    p.fillStyle = '#ff1737';
    p.fill();
    p.stroke();
    for (let j = 0; j < 3; j++) {
      fill(ink, 'M0 -3Q6 -5 4 -13Q14 2 0 4L-4 0Z');
      p.rotate(tau / 3);
    }
    p.translate(5 * side, -4);
    p.beginPath();
    p.arc(0, 0, 2.3, 0, tau);
    p.fillStyle = 'white';
    p.fill();
    p.restore();
    fill(ink, 'M10 133Q25 113 71 111L78 109 61 130 65 117Q34 115 10 133Z');
    fill('#ae665e', 'M13 137L51 177Q25 161 13 137ZM20 136Q40 142 61 132Q45 146 20 136Z');
    fill('#5d383c', 'M13 133Q19 149 52 177Q24 158 13 139Z');
    // Taper bangs past the cheekbones. Keep the irises uncovered.
    fill(
      wash(22, -13, 63, 195, '#293450', '#080f22'),
      'M9 -40Q63 -15 90 50L76 22Q111 77 103 181L113 162 104 223 81 238 91 184Q83 214 67 234L77 188 65 211Q74 155 59 90L53 146Q50 94 43 65L47 135Q33 75 30 47Q26 13 9 -40Z',
      3,
    );
    fill('#384766', 'M24 -12Q56 13 63 58L48 28 53 58ZM70 20Q101 83 91 135L86 87 83 101Z');
    fill('#ad7993', 'M38 16L47 38 40 31 35 13ZM104 75Q114 132 97 198Q110 123 104 75Z');
    fill('#202438', 'M138 161Q66 188 36 229L26 286H150Z', 4);
    fill('#ed3341', 'M150 153Q78 173 33 233L31 259Q44 205 150 163Z');
    fill('#3e445b', 'M127 185L61 221 108 198 59 236Z');
    p.restore();
  }
}

function duelMedallion(f, side, pulse) {
  const hue = colors[f.id];
  const foil = shade(-30, -29, 31, 34, ['#ac5719', '#fffbe2', '#ecad4f', '#683a24', '#ffdf87']);
  const charge = clamp(1 - f.assistCD / 360, 0, 1);
  c.save();
  c.translate(62, 52);
  c.scale(0.91, 0.91);
  duelDisk(43, '#100e14');
  c.lineCap = 'butt';
  // Offset sweeps keep the ink rim broken and asymmetric.
  for (let i = 0; i < 17; i++) {
    const a = noise(i + 87) * tau;
    duelArc(
      43 + noise(i + 81) * 3.5,
      a,
      a + 0.15 + noise(i + 149) * 0.68,
      '#120f19',
      0.8 + noise(i + 12) * 1.9,
    );
  }
  duelDisk(39, foil);
  duelDisk(36.8, '#16101a');
  c.save();
  c.beginPath();
  c.arc(0, 0, 34.6, 0, tau);
  c.clip();
  c.scale(side, 1);
  if (f.id >= 2) duelPortrait(f.id);
  else cutFrame(f.id, -35, -35, 70, 70, f.id ? 1.16 : 1.06);
  if (f.flash) rect(-35, -35, 70, 70, '#fff3cf44');
  rect(
    -35,
    -35,
    70,
    70,
    shade(0, -35, 0, 35, ['#04112722', '#04112700', '#04112700', '#04112755']),
  );
  c.restore();

  // The outer crescent lights up as Echo recharges.
  const start = 1.02,
    sweep = 3.88;
  duelArc(42.3, start, start + sweep, '#53454c', 3.9);
  duelArc(42.3, start, start + sweep * charge, hue, 3.5);
  duelArc(41.5, start, start + sweep * charge, '#fff8c6a6', 0.9);
  if (charge >= 1) {
    glow(-24, -35, 13, hue, 0.29 + 0.27 * pulse);
    poly(paper, -25, -44, -23, -36, -15, -35, -23, -34, -24, -27, -25, -34, -33, -35, -25, -36);
  }
  if (f.dodge > 0) {
    // A quick silver sweep around the face confirms an automatic dodge.
    const u = 1 - f.dodge / 14;
    const a = 0.93 + 4.9 * u;
    duelArc(38.5, a, a + 2.7, '#f9ffff', 2.3);
    glow(39 * Math.cos(a), 39 * Math.sin(a), 22, '#71fbff', 1 - u);
  }
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate(-0.57 + i * 0.18);
    poly(foil, 39, -3, 45, -6, 40, 2, 38, 4);
    c.restore();
  }
  c.restore();
}

function duelRibbon(x, y, width, height, taper, color) {
  if (width <= 0) return;
  const end = x + width;
  poly(color, x, y, end, y, end - Math.min(width, taper), y + height, x, y + height);
}

// Project the victim’s view without touching either actor, even on rollback.
// Use it for prices and prompts as well as for the numeric labels and bars.
function duelPerception(b, f) {
  if (b.ending) return f;
  // Both players see the same apparent combo, even in a shared-screen match.
  if (f.illusionDamage) return { ...f, hp: apparentHP(f), red: f.illusionRed };
  if (!(f.phantom || f.falseSecurity) || !b.seesDeception(f)) return f;
  if (f.phantom) {
    // Match the Chidori thrust on frame 16. Let the red damage trace
    // follow the health bar down as the victim falls to the ground.
    const age = PHANTOM_TICKS - f.phantom;
    const low = Math.min(1, f.hp);
    return {
      ...f,
      hp: lerp(f.hp, low, easeUnit((age - 16) / 14)),
      red: lerp(f.red, low, easeUnit((age - 29) / 25)),
      flash: age >= 16 && age < 22 ? 1 : f.flash,
    };
  }
  return {
    ...f,
    energy: Math.min(100, f.energy + 20),
    instinctHits: (f.instinctHits || 0) + 1,
    extraBlades: f.falseBlades?.length || 0,
  };
}

function duelMeters(b, f, pulse, veil, privateView) {
  const { hp, energy } = veil || f;
  const life = clamp(hp / 100, 0, 1);
  const power = clamp(energy / 100, 0, 1);
  const foil = shade(0, 35, 0, 59, ['#fff4bc', '#a05a21', '#522e19', '#f3bd62']);
  // Life and delayed damage trace share a tapered point towards the clock.
  duelRibbon(84, 35, 513, 24, 17, '#080913');
  duelRibbon(86, 37, 506, 20, 14, foil);
  duelRibbon(88, 38.5, 501, 17, 13, '#191419');
  duelRibbon(94, 40, 491, 14, 11, '#462431');
  duelRibbon(
    94,
    40,
    (491 * f.red) / 100,
    14,
    11,
    shade(0, 40, 0, 54, ['#ffc57d', '#f44c33', '#a00e20']),
  );
  const green =
    life <= 0.25
      ? ['#fff6a1', '#ffcd42', '#ff5728', '#bc182b']
      : ['#eeffb0', '#bbf544', '#63d536', '#249948'];
  duelRibbon(94, 40, 491 * life, 14, 11, shade(0, 40, 0, 54, green));
  duelRibbon(94, 41, 491 * life - 1, 1.3, 1, '#ffffe797');
  if (veil && f.hp < hp) {
    // The stripes show how much damage the visible double has absorbed.
    const left = 94 + 4.91 * f.hp,
      width = 4.91 * (hp - f.hp);
    duelRibbon(left, 40, width, 14, 11, '#942f5e');
    for (let x = left + 9; x < left + width - 10; x += 8)
      poly('#ffc2c9', x, 40, x + 4, 40, x - 5, 54, x - 9, 54);
    rect(left - 1, 40, 2, 14, paper);
  }
  for (let i = 1; i < 10; i++) {
    const x = 94 + 49.1 * i;
    poly('#2d22199c', x, 54, x + 3.7, 50, x + 2, 54);
  }
  // The diamond marks the energy needed for the fighter’s escape.
  duelRibbon(94, 57, 367, 13, 13, '#080913');
  duelRibbon(94, 59, 360, 9, 9, '#4d739d');
  duelRibbon(94, 60, 357, 7, 7, '#0f274f');
  duelRibbon(94, 60, 357 * power, 7, 7, shade(0, 60, 0, 67, ['#f6ffff', '#54eaff', '#0089e8']));
  if (f.mode === 'charge') {
    const tip = 94 + 357 * power;
    glow(tip, 63, 18 + 7 * pulse, '#42dfff', 0.65, 11);
    poly('#f2ffff', tip - 3, 55, tip, 64, tip - 6, 72, tip - 6, 64);
  }
  poly(black, 273, 58, 277, 58, 272, 69, 268, 69);
  if (power >= 0.5) {
    glow(272, 63, 15, '#4acfff', 0.45 + pulse * 0.37);
    poly('#f3ffff', 274, 56, 274, 63, 270, 70, 271, 63);
  }
  const whis = f.id === 1;
  if (b.specialTiers || f.id >= 2) {
    const costs = new Set();
    if (b.specialTiers) costs.add(costOf(f.id, f.id === 2 ? 'inferno' : 'super', b));
    if (f.id === 4) {
      for (const key of ['fan', 'super', 'nova']) costs.add(costOf(4, key, b));
    } else if (f.id === 5) costs.add(costOf(5, 'fan'));
    else if (f.id === 2 || (f.id === 3 && !b.specialTiers)) {
      costs.add(KI_COST.amaterasu);
      if (!b.specialTiers) costs.add(KI_COST.susanoo);
      if (f.id === 2 && b.gravityKit) costs.add(KI_COST.pull);
    }
    // The center tick already marks 50 and overlaps Whis's rewind diamond.
    costs.delete(50);
    for (const cost of costs) {
      const x = 94 + 3.57 * cost;
      poly(black, x + 3, 57, x + 6, 57, x - 1, 69, x - 4, 69);
      if (energy >= cost)
        poly(
          f.id === 4 ? '#ffd197' : f.id !== 5 && cost === KI_COST.amaterasu ? '#ff739b' : '#f4d7ff',
          x + 4,
          55,
          x + 1,
          67,
          x - 3,
          71,
          x - 1,
          60,
        );
    }
  }
  if (f.id !== 0 && !(f.id >= 3 && f.suppressed)) {
    const cost =
      f.id === 5
        ? privateView && b.limboPressure && !f.limbo.length
          ? PUSH_COST
          : costOf(5, 'step')
        : f.id === 4
          ? costOf(4, 'step', b)
          : whis
            ? costOf(1, 'nova', b)
            : f.id === 3
              ? FLIGHT_COST
              : b.swapCost();
    const x = 94 + 3.57 * cost;
    const lit =
      energy >= cost && !(b.kamuiUpdate && f.id === 4 && (f.kamuiCD || b.realm || f.riftEscape));
    poly(black, x, 54, x + 7, 63, x, 72, x - 7, 63);
    poly(lit ? '#fff7ff' : '#bc94fa', x, 56, x + 5, 63, x, 70, x - 5, 63);
    poly(lit ? '#d16bff' : '#322948', x, 59, x + 3, 63, x, 67, x - 3, 63);
    if (lit) glow(x, 63, 21, '#d79bff', 0.4 + 0.32 * pulse, 12);
  }
  // E consumes only chakra. Suppression still restores ordinary guard fatigue.
  if (f.id !== 4 || f.suppressed || !b.kamuiUpdate) {
    const shield = whis && !f.suppressed;
    const eyeMeter = f.id === 3 && !f.suppressed;
    const guard = clamp(
      f.id === 4 && !f.suppressed && privateView
        ? 1 - (f.phaseTicks || 0) / 300
        : eyeMeter
          ? 1 - f.eyeCD / 360
          : shield
            ? b.timeKit
              ? b.prism ? b.prism.life / PRISM_DURATION : f.energy / REPRISE_COST
              : f.barrier > 0
                ? f.barrier / 120
                : 1 - (f.barrierCD || 0) / 360
            : 1 - f.guard / 60,
      0,
      1,
    );
    const defensive = eyeMeter
      ? ['#ffd1a8', '#ff6b4c', '#bd002d']
      : !shield
        ? ['#ffea83', '#ff9d27', '#ec5614']
        : f.barrier > 0 || b.prism
          ? ['#fffefb', '#89fbff', '#17cfeb']
          : ['#e5dcff', '#bb8bff', '#7c4ff2'];
    duelRibbon(86, 71, 134, 10, 8, black);
    duelRibbon(86, 73, 128, 6, 5, shield ? '#302848' : '#60351e');
    duelRibbon(86, 73, 128 * guard, 6, 5, shade(0, 73, 0, 79, defensive));
    for (let i = 0; i < 4; i++) {
      const x = 113 + i * 24;
      poly(black, x, 72, x + 2, 72, x - 2, 80, x - 4, 80);
    }
  } else if (f.kamuiCD) {
    duelInk(91, 70, 118, 16, '#1c0f19f0', 28);
    c.save();
    c.scale(f.side, 1);
    txt(
      'RIFT  ' + duelSeconds(f.kamuiCD),
      150 * f.side,
      78,
      14,
      '#ffc287',
      'center',
      display,
      1,
      0.08,
    );
    c.restore();
  }
  const dash = clamp(1 - f.cd / 28, 0, 1);
  for (let i = 0; i < 5; i++) {
    const x = 220 + i * 9;
    poly(black, x, 71, x + 12, 71, x + 5, 81, x - 7, 81);
    poly(dash >= (i + 1) / 5 ? '#c9f2ff' : '#3f4a64', x, 73, x + 6, 73, x + 2, 79, x - 4, 79);
  }
}

function duelGem(x, lit) {
  c.save();
  c.translate(x, 25);
  duelDisk(9.6, black);
  duelDisk(8.2, shade(-5, -6, 5, 5, ['#ffe798', '#a26433', '#f5c36d']));
  duelDisk(7, black);
  duelDisk(5.8, lit ? '#ff8623' : '#533842');
  if (lit) {
    glow(0, 0, 16, '#ff9130', 0.78);
    poly('#ffffca', 0, -6, 3, 0, 0, 6, -3, 0);
  } else duelArc(4.7, 3.39, 4.87, '#d8a881b6', 1.3);
  c.restore();
}

// Paired swept curls, with separate shadow, lacquer and gold-leaf strokes.
function duelFlourish() {
  c.save();
  c.translate(63, 53);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    c.beginPath();
    c.moveTo(-45, -31);
    c.bezierCurveTo(-60, 7, -18, 62, 19, 43);
    c.bezierCurveTo(41, 33, 60, 45, 81, 39);
    c.bezierCurveTo(120, 30, 120, 29, 155, 37);
    c.bezierCurveTo(120, 23, 89, 41, 83, 32);
    c.bezierCurveTo(71, 22, 57, 25, 64, 36);
    c.bezierCurveTo(68, 41, 80, 35, 71, 31);
    c.bezierCurveTo(71, 37, 66, 34, 68, 30);
    c.bezierCurveTo(75, 24, 85, 44, 44, 31);
    c.bezierCurveTo(13, 16, -2, 26, -22, 17);
    c.bezierCurveTo(-41, 10, -47, -3, -45, -31);
    c.lineWidth = 4;
    c.strokeStyle = '#170d1c';
    c.stroke();
    c.strokeStyle = shade(0, 24, 0, 47, ['#e8a747', '#fcdd75', '#a5561e', '#ffea93']);
    c.lineWidth = 1.6;
    c.stroke();
    c.fillStyle = shade(0, 25, 0, 45, ['#641827', '#eb3820', '#911717']);
    c.fill();
    for (const r of [43.5, 47])
      duelArc(r, 1.1, 3.58, r > 44 ? '#32191b' : '#ffcf69', r > 44 ? 3 : 1.4);
    for (let j = 0; j < 3; j++) {
      const end = 92 + j * 29;
      c.beginPath();
      c.moveTo(34, 29 + j * 3);
      c.quadraticCurveTo(48 + j * 5, 24 + j * 10, end, 44 - j * 2);
      c.lineWidth = 1.25;
      c.strokeStyle = j === 1 ? '#ea6c21' : '#ffda73';
      c.stroke();
    }
    poly('#ffd96c', -48, -5, -42, 24, -31, 42, -38, 22);
    poly('#cd341f', -46, 1, -41, 22, -33, 37, -39, 23);
    c.restore();
  }
  c.restore();
}

// The violet eye tracks Amenotejikara. The red half of the pair lights up
// when a special is ready. Key hints only appear on the human player's own side.
function duelRinnegan(b, f, side, pulse, controls, combo, swapReady, cast, choice) {
  const cost = b.swapCost();
  const human = controls !== null;
  // During combos the swap input moves below the energy meter.
  const prompt = human && swapReady && !combo;
  const charge = 1 - f.swapCD / SWAP_COOLDOWN;
  const violet = swapReady ? '#e7dcff' : '#b8a8d1';
  const crimson = cast ? '#ffb6b7' : '#b8a5b7';
  c.save();
  c.translate(282, 22);
  if (swapReady) glow(0, 0, 27, '#995dff', 0.37 + pulse * 0.22, 18);
  duelDisk(9.5, black);
  duelDisk(8.5, swapReady ? '#b799ff' : '#514667');
  duelArc(6, 0, tau, '#38255e', 1);
  duelArc(3.8, 0, tau, '#38255e', 1);
  duelDisk(1.9, black);
  duelArc(9, -pi / 2, tau * charge - pi / 2, violet, 1.5);
  c.restore();
  let swap = 'SWAP';
  if (f.swapCD) swap += '  ' + (Math.ceil(f.swapCD / 6) / 10).toFixed(1) + 's';
  else if (f.energy < cost) swap += '  ' + Math.floor(f.energy) + '/' + cost;
  else if (!prompt) swap += ' ' + cost + ' CHAKRA';
  c.save();
  c.translate(387, 22);
  if (cast) glow(0, 0, 23, '#e32145', 0.3 + pulse * 0.24, 16);
  duelDisk(9, black);
  duelDisk(8, cast ? '#ff4352' : '#895565');
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.ellipse(0, 0, 3.2, 7.3, (i * pi) / 3, 0, tau);
    c.lineWidth = 1.1;
    c.strokeStyle = black;
    c.stroke();
  }
  duelDisk(2.1, black);
  c.restore();
  c.save();
  c.scale(side, 1);
  if (prompt) {
    txt(
      controls === 2 ? '↓+X' : controls === 1 ? '↓+4' : 'S+U',
      312 * side,
      22,
      controls === 2 ? 13 : 15,
      violet,
      'center',
      plain,
    );
  }
  txt(
    swap,
    (prompt ? 350 : 336) * side,
    22,
    swap.length > 10 ? 12 : 15,
    violet,
    'center',
    display,
    2,
    0.09,
  );
  const storm = f.storm > 0;
  const guardian = f.energy >= costOf(2, 'susanoo', b);
  const fire = !guardian && f.energy >= KI_COST.amaterasu && (b.stormKit || f.energy < KI_COST.nova);
  const pull = b.gravityKit && f.energy >= KI_COST.pull && f.energy < KI_COST.amaterasu;
  let label = b.stormKit ? 'INFERNO' : 'GENJUTSU',
    key = b.stormKit ? ['I', '5', 'Y'] : ['S+I', '↓+5', '↓+Y'],
    accent = crimson;
  if (choice) {
    label = 'GENJUTSU  ' + (Math.ceil(choice / 6) / 10).toFixed(1) + 's';
    accent = '#f1d6ff';
  } else if (storm) {
    label = 'KIRIN ' + Math.ceil(f.storm / 60) + 's';
    key = b.gravityKit ? ['E+O', '0+6', 'RT+RB'] : ['W+U', '↑+4', '↑+X'];
    accent = '#79f4ff';
  } else if (b.stormKit && f.energy >= costOf(2, 'prison', b)) {
    label = 'CHIBAKU';
    key = ['S+I', '↓+5', '↓+Y'];
    accent = '#ffb6d7';
  } else if (guardian) {
    label = 'SUSANOO';
    key = b.stormKit ? ['W+I', '↑+5', '↑+Y'] : ['W+O', '↑+6', '↑+RB'];
    accent = '#d9bcff';
  } else if (fire) {
    label = 'AMATERASU';
    key = ['S+O', '↓+6', '↓+RB'];
    accent = '#ff8ba1';
  } else if (pull) {
    label = 'PULL';
    key = ['W+U', '↑+4', '↑+X'];
    accent = '#d9bcff';
  }
  const showKey = !choice && human && (cast || (!storm && (fire || pull) && !f.stun));
  if (showKey)
    txt(key[controls], 416 * side, 22, controls === 2 ? 11 : 14, accent, 'center', plain);
  txt(
    label,
    (showKey ? 466 : 445) * side,
    22,
    choice || (fire && !storm) ? 13 : 15,
    accent,
    'center',
    display,
    2,
    0.09,
  );
  c.restore();
  if (choice) duelRibbon(391, 33, (107 * choice) / GENJUTSU_TICKS, 2, 2, '#f3b6ff');
  else if (storm) duelRibbon(391, 33, (107 * f.storm) / KIRIN_TICKS, 2, 2, '#64ecff');
}

function sharingan(ready) {
  c.save();
  duelDisk(10.5, black);
  duelDisk(8.8, ready ? '#ff4f58' : '#9b6976');
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.moveTo(0, -2);
    c.quadraticCurveTo(5, -4, 2, -9);
    c.quadraticCurveTo(10, 2, 0, 3);
    c.fillStyle = black;
    c.fill();
    c.rotate(tau / 3);
  }
  duelDisk(2.5, black);
  c.restore();
}

function duelGuard(f, side, controls) {
  const ready = !f.stun && !f.airborne && ['idle', 'run', 'guard', 'charge'].includes(f.mode);
  const key = ready && controls !== null ? ['E', '0', 'RT'][controls] + '  ' : '';
  c.save();
  c.translate(303, 22);
  sharingan(false);
  poly(black, -12, 11, 8, -12, 12, -11, -8, 12);
  poly('#ddc5ff', -11, 11, 10, -12, 11, -10, -8, 11);
  c.restore();
  c.save();
  c.scale(side, 1);
  txt(key + 'GUARD', 371 * side, 22, 16, ready ? '#ffdf87' : '#afa4b5', 'center', display, 2, 0.09);
  c.restore();
}

function duelSeconds(ticks) {
  return (Math.ceil(ticks / 6) / 10).toFixed(1) + 's';
}

// Only the owner gets the clocks. No shadow positions enter the HUD,
// even when both players share a screen.
function duelLimbo(b, f, side, pulse, local, controls, combo, ready) {
  const count = local ? f.limbo.length : 0;
  const cost = costOf(5, count ? 'step' : 'fan');
  const enough = f.energy >= cost;
  const recharge = count ? f.shiftCD : f.limboCD;
  const accent = '#e1cfff';
  const dim = '#b7adc7';
  const prompt = controls !== null && !recharge && enough;
  c.save();
  c.translate(305, 22);
  if (count) glow(0, 0, 25, '#8749ff', 0.25 + pulse * 0.27, 14);
  for (let i = 0; i < 2; i++) {
    c.save();
    c.translate(i ? 4 : -4, i ? 1 : -1);
    duelDisk(9, '#110c1d');
    duelArc(7, 0, tau, i < count ? accent : '#8877ac', 1.6);
    duelDisk(3.6, i < count ? '#bf91ff' : '#554666');
    c.restore();
  }
  c.restore();
  let label = 'LIMBO';
  let shift;
  if (count) {
    label += ' ×' + count + '  ' + duelSeconds(f.limbo[0].life);
    if (recharge) shift = 'SHIFT  ' + duelSeconds(recharge);
    else if (!enough) shift = 'SHIFT  ' + Math.floor(f.energy) + '/' + cost;
    else if (ready && !combo && controls !== null)
      shift = ['S+U', '↓+4', '↓+X'][controls] + '  SHIFT';
  } else if (local) {
    if (recharge) label += '  ' + duelSeconds(recharge);
    else if (!enough) label += '  ' + Math.floor(f.energy) + '/' + cost;
    else if (prompt && !f.stun) label = ['W+U', '↑+4', '↑+X'][controls] + '  LIMBO';
    if (b.limboPressure && f.pushCD) shift = 'PUSH  ' + duelSeconds(f.pushCD);
    else if (b.pushWindow(f) && f.energy < PUSH_COST)
      shift = 'PUSH  ' + Math.floor(f.energy) + '/' + PUSH_COST;
  }
  c.save();
  c.scale(side, 1);
  txt(
    label,
    324 * side,
    22,
    15,
    count || prompt ? accent : dim,
    side > 0 ? 'left' : 'right',
    display,
    2,
    0.08,
  );
  if (shift)
    txt(
      shift,
      488 * side,
      22,
      14,
      ready ? paper : dim,
      side > 0 ? 'right' : 'left',
      display,
      2,
      0.08,
    );
  c.restore();
}

// On a shared screen or the rival's display, keep the sigil static.
function duelPhase(b, f, side, controls, privateView) {
  const ticks = privateView && f.phaseTicks;
  const key = controls === null ? '' : ['E', '0', 'RT'][controls] + '  ';
  const label = ticks
    ? b.kamuiUpdate
      ? 'PHASED'
      : 'KAMUI  ' + duelSeconds(300 - ticks)
    : f.riftEscape
      ? controls === null
        ? 'ESCAPING'
        : ['S+U', '↓+4', '↓+X'][controls] + '  EXIT'
      : privateView && f.guardLatch && controls !== null
        ? 'RELEASE ' + ['E', '0', 'RT'][controls]
        : b.realm && controls !== null
          ? ['W+I', '↑+5', '↑+Y'][controls] + '  RETURN'
          : key + 'KAMUI';
  c.save();
  c.translate(308, 22);
  if (ticks) {
    c.rotate(ticks / 14);
    glow(0, 0, 26, '#ff8d39', 0.45, 16);
  }
  duelDisk(11, '#110e19');
  for (let i = 0; i < 5; i++) {
    c.rotate(pi);
    duelArc(9 - i * 1.35, 0, pi, i === 4 ? '#ffe99f' : '#ff9549', 1.75);
    c.translate(-1.35, 0);
  }
  c.restore();
  c.save();
  c.scale(side, 1);
  txt(label, 394 * side, 22, 16, ticks ? '#fff6c2' : '#ffbe7a', 'center', display, 2, 0.09);
  c.restore();
}

function duelEye(b, f, side, pulse, controls, rival) {
  const { mirrorUpdate } = b;
  // On a shared screen, only use the visible reaction. Checking the hidden
  // body here would give away a double the first time the rival hits it.
  const counter = controls !== null && f.mode === 'hit' && f.stun > 0 && f.hp > 0;
  const near = counter && (mirrorUpdate || counterRange(f, rival));
  const cost = costOf(3, 'barrage', b);
  const distant = controls !== null && separation(f, rival) > EYE_RANGE;
  const ready = counter
    ? near && f.energy >= COUNTER_COST
    : f.energy >= cost && !f.eyeCD && !distant;
  const chord = counter ? ['W+U', '↑+4', '↑+X'] : ['W+I', '↑+5', '↑+Y'];
  const key = controls === null ? '' : chord[controls] + '  ';
  const cooldown = f.eyeCD ? '  ' + (Math.ceil(f.eyeCD / 6) / 10).toFixed(1) + 's' : '';
  const color = ready ? '#ffb4b1' : '#afa4b5';
  c.save();
  c.translate(303, 22);
  if (ready) glow(0, 0, 26, '#f32141', 0.31 + pulse * 0.21, 15);
  sharingan(ready);
  c.restore();
  c.save();
  c.scale(side, 1);
  txt(
    counter
      ? !near
        ? 'OUT OF RANGE'
        : ready
          ? key + (mirrorUpdate ? 'MIRROR' : 'COUNTER')
          : 'NEED ' + COUNTER_COST + ' CHAKRA'
      : cooldown
        ? 'EYE RECOVERY' + cooldown
        : controls !== null && f.energy < cost
          ? 'TSUKUYOMI  ' + Math.floor(f.energy) + '/' + cost
          : distant
            ? 'MOVE CLOSER'
            : key + 'TSUKUYOMI',
    392 * side,
    22,
    16,
    color,
    'center',
    display,
    2,
    0.09,
  );
  c.restore();
}

function duelCaptive(f, side, mirror = null) {
  const remaining = mirror?.left || f.mindPause || f.tsuku;
  const duration = mirror ? MIRROR_TICKS : f.mindPause ? PAUSE_TICKS : EYE_DURATION;
  c.save();
  c.translate(62, 52);
  c.scale(0.91, 0.91);
  c.lineCap = 'round';
  const step = tau / 3;
  for (let i = 0; i < 3; i++) {
    const start = -pi / 2 + step * i + 0.067;
    const end = start + step - 0.134;
    const left = clamp((3 * remaining) / duration - i, 0, 1);
    duelArc(47, start, end, '#350c21', 7);
    if (left > 0) {
      duelArc(47, start, lerp(start, end, left), '#ff3c55', 4.5);
      duelArc(47, start, lerp(start, end, left), '#ffe6cc', 1.6);
    }
  }
  c.restore();
  duelInk(118, 86, 161, 22, '#390c20ef', 83);
  c.save();
  c.scale(side, 1);
  txt(
    (mirror ? 'MIRROR  ' : f.mindPause ? 'GENJUTSU  ' : 'TSUKUYOMI  ') +
      (Math.ceil(remaining / 6) / 10).toFixed(1) +
      's',
    192 * side,
    97,
    16,
    '#ffe1cc',
    'center',
    display,
    2,
    0.08,
  );
  c.restore();
}

// Match the silver star to Whis's halo. Leave the approach to the clock
// clear for the barrier prompt, even during an opponent's combo.
function duelInstinct(b, f, side, pulse) {
  const hits = f.instinctHits || 0;
  const limit = b.instinctLimit(f);
  const active = f.mode === 'riposte';
  const ready = active || hits >= limit - 1;
  // Older rooms can change the limit mid-combo. False Security can also fill the last pip.
  const label = active ? 'COUNTER!' : hits >= limit ? 'COUNTER  NEXT' : `COUNTER  ${hits}/${limit}`;
  const silver = ready ? '#efffff' : '#aacedf';
  duelInk(137, 84, 131, 22, ready ? '#063050f8' : '#0a1022ed', 14);
  if (ready) glow(151, 95, 25, '#66faff', 0.6 + 0.32 * pulse);
  poly(silver, 151, 85, 153, 93, 161, 95, 153, 97, 151, 105, 149, 97, 141, 95, 149, 93);
  const step = 90 / limit;
  for (let i = 0; i < limit; i++) {
    const lit = active || i < hits;
    const fill = lit ? '#69ecff' : ready ? '#fff' : '#435370';
    duelRibbon(162 + step * i, 103, step - 2, 3, 3, fill);
  }
  c.save();
  c.scale(side, 1);
  txt(label, 206 * side, 94, 15, silver, 'center', display, 2, 0.11);
  c.restore();
}

function duelIllusion(f, side) {
  const time = (Math.ceil(f.illusion / 6) / 10).toFixed(1) + 's';
  duelInk(151, 84, 121, 23, '#190e26ee', 83);
  duelRibbon(155, 104, (113 * f.illusion) / ILLUSION_TICKS, 3, 3, '#fd5374');
  c.save();
  c.scale(side, 1);
  txt('GENJUTSU  ' + time, 211 * side, 95, 15, '#ffcbda', 'center', display, 2, 0.08);
  c.restore();
}

// A reusable seal never increases the weapon count. Its brush stamp sits
// beneath the guard meter and yields to temporary status timers.
function duelGroundSeal(side, pulse) {
  duelInk(129, 84, 145, 23, '#27180cf5', 48);
  duelRibbon(137, 105, 115, 2, 2, '#ffab35');
  c.save();
  c.translate(146, 95);
  glow(0, 0, 19, gold, 0.27 + 0.2 * pulse);
  duelArc(8, -2.8, 3.1, '#ffc43c', 1.7);
  duelArc(5, -0.35, 4.7, '#ffe8a0', 1.35);
  poly(paper, 0, -4, 2.5, 0, 0, 4, -2.5, 0);
  c.restore();
  c.save();
  c.scale(side, 1);
  txt('GROUND SEAL', 204 * side, 95, 15, '#ffda80', 'center', display, 2, 0.09);
  c.restore();
}

// Use the exact destination selector used by the teleport. A stored seal
// can be underfoot, and a flying kunai cannot get a player out of hit stun.
function raijinCommand(b, f, rival) {
  if (
    b.intro ||
    b.ending ||
    b.rewind ||
    f.suppressed ||
    !f.hp ||
    ['down', 'grab', 'caught', 'throw', 'tired'].includes(f.mode) ||
    f.phantom ||
    f.tsuku ||
    f.mindPause
  )
    return '';
  const point = b.raijinPreview(f);
  if (point) {
    if (f.mode === 'hit') return 'ESCAPE';
    if (point.seal) return 'RETURN';
    return point.vx == null ? 'WARP' : 'CATCH';
  }
  if (b.canEscapeTag(f, b.targetFor(f, rival))) return 'MARK';
  return f.groundSeal ? '' : 'SET SEAL';
}

// Draw lettering outside the mirrored transform for player two.
function duelTechnique(b, f, index, side, pulse, combo, controls) {
  const mutedInk = '#a4a6b4';
  const human = controls !== null;
  const rewindCost = costOf(1, 'nova', b);
  const rewind = f.id === 1 && f.energy >= rewindCost && f.hp > 0 && !b.ending;
  let count, label, accent, amount, icon;
  let stamp = false,
    markedAction = '';
  c.save();
  c.translate(320, 23);
  if (!f.id) {
    const owner = b.p[index];
    const dancing = f.dance && !f.broken;
    count = f.extraBlades || 0;
    for (const blade of b.anchors) if (blade.owner === owner) count++;
    if (!combo && !dancing) {
      for (const blade of b.shots)
        if (blade.owner === owner && blade.id === 0 && !blade.assist) count++;
    }
    icon = count ? gold : mutedInk;
    const rival = b.p[1 - index];
    const target = b.escapeKit ? b.targetFor(owner, rival) : rival;
    const key = controls === 2 ? 'X' : controls === 1 ? '4' : 'U';
    const close = canTag(f, target);
    stamp = target.mark || (human && close && !combo && !dancing);
    if (dancing) {
      label = target.mark ? 'MARKED' : 'DANCE';
      if (target.mark) markedAction = 'DANCE';
    } else if (target.mark) {
      label = 'MARKED';
      if (human && !(f.suppressed && close))
        markedAction = combo ? (b.escapeKit ? '' : 'PLANTED') : key + (close ? ' SLASH' : ' KUNAI');
    } else if (combo) label = b.escapeKit ? 'KUNAI' : 'PLANTED';
    else label = human ? key + (close ? ' SEAL' : ' KUNAI') : 'UNMARKED';
    accent = stamp ? black : dancing ? gold : combo ? icon : mutedInk;
    // Three prongs and a ring, turned diagonally like the weapon in hand.
    c.rotate(0.84);
    duelArc(3, 0, tau, icon, 1.55);
    c.translate(0, -1);
    poly(icon, -1.8, -1, -1, -8, 1, -8, 1.8, -1);
    poly(icon, -2, -7, -6.5, -13, -1.8, -10, 0, -19, 1.8, -10, 6.5, -13, 2, -7);
    poly('#fff5c4', 0, -17, 1.6, -9, 0, -8);
  } else {
    count =
      f.energy >= rewindCost
        ? `REWIND  ${rewindCost} KI`
        : `REWIND  ${Math.floor(f.energy)}/${rewindCost}`;
    icon = rewind ? '#f6dcff' : '#c2b5dd';
    const dodging = !f.suppressed && (guarding(f) || f.dodge > 0);
    const live = f.barrier > 0;
    const waiting = !live && f.barrierCD > 0;
    label =
      f.suppressed && f.mode === 'guard'
        ? 'GUARD'
        : dodging
          ? 'INSTINCT'
          : live
            ? 'SHIELD'
            : waiting
              ? 'BARRIER ' + Math.ceil(f.barrierCD / 60) + 's'
              : 'BARRIER';
    accent = dodging || live ? '#e3ffff' : waiting ? mutedInk : colors[1];
    amount = live ? f.barrier / 120 : waiting ? 1 - f.barrierCD / 360 : 1;
    if (b.timeKit) {
      const healing = b.recoverable(b.p[index], true);
      const available = healing > 0 && f.energy >= REPRISE_COST;
      if (!dodging && !(f.suppressed && guarding(f)))
        label = !available && b.prism ? 'CAGE ' + Math.ceil(b.prism.life / 60) + 's' : 'REPRISE';
      amount = b.prism ? b.prism.life / PRISM_DURATION : Math.min(1, f.energy / REPRISE_COST);
      accent = dodging || available ? '#e3ffff' : b.prism ? colors[1] : mutedInk;
    }
    c.translate(-75, -1);
    c.rotate(0.19);
    // A double diamond hourglass echoes the markings on Whis's robe.
    poly(icon, -7, -9, 7, -9, 7, -7, 1, 0, 7, 7, 7, 9, -7, 9, -7, 7, -1, 0, -7, -7);
    poly('#30244e', -4.8, -7, 4.8, -7, 0, -1);
    poly('#30244e', -4.8, 7, 4.8, 7, 0, 1);
    const sand = 4.6 * clamp(f.energy / rewindCost, 0, 1);
    poly(rewind ? paper : '#bf99ff', -sand, -7, sand, -7, 0, -7 + sand * 1.25);
  }
  c.restore();
  if (f.id) {
    if (rewind) {
      glow(250, 22, 45, '#c271ff', 0.27 + 0.17 * pulse, 14);
      if (human) {
        poly('#7543ba', 185, 14, 231, 12, 227, 33, 180, 33);
        poly('#e7baff', 183, 12, 230, 12, 226, 31, 179, 31);
      }
    }
    duelRibbon(371, 30, 81, 3, 3, '#393643');
    duelRibbon(371, 30, 81 * amount, 3, 3, '#82eeff');
    if (b.prism || f.barrier || f.dodge) glow(410, 22, 52, colors[f.id], 0.21 + 0.18 * pulse, 12);
  } else if (stamp) {
    // Keep the seal visible until Temporal Do-Over clears it or the round ends.
    if (markedAction) duelInk(407, 12, 100, 23, '#0a0b13ee', 51);
    poly('#b9430d', 369, 15, 434, 11, 429, 30, 366, 31);
    duelInk(371, 11, 68, 20, shade(371, 12, 435, 24, ['#ffad29', '#fff1a1', gold]), 17);
  }
  c.save();
  c.scale(side, 1);
  if (f.id) {
    if (rewind && human)
      txt(
        controls === 2 ? '↓+Y' : controls === 1 ? '↓+5' : 'S+I',
        205 * side,
        22,
        15,
        black,
        'center',
        plain,
      );
    txt(count, 307 * side, 23, 15, icon, 'center', display, 2.5, 0.09);
  } else txt('×' + count, 350 * side, 23, 16, icon, 'center', display, 2.5, 0.09);
  txt(label, (stamp ? 401 : 411) * side, 21, 15, accent, 'center', display, stamp ? 0 : 2, 0.11);
  if (markedAction)
    txt(markedAction, (b.kind === 3 ? 470 : 474) * side, 22, 15, paper, 'center', display, 2, 0.11);
  c.restore();
}

// Use the strip below the meter only while a player can act on the prompt.
function duelEscapePrompt(f, controls, side, canChase) {
  const keys = f.tsuku
    ? ['Q', '8', 'R3']
    : f.id || !canChase
      ? ['S+U', '↓+4', '↓+X']
      : ['W+L / S+U', '↑+3 / ↓+4', '↓+X'];
  const key = keys[controls];
  const action = f.tsuku
    ? 'BREAK'
    : f.stun
      ? 'ESCAPE'
      : ['WARP', 'SHIELD', 'SWAP', 'CROWS', 'ESCAPE', 'SHIFT'][f.id];
  duelCommand(f, side, key, action, f.id || !canChase ? 413 : 377);
}

function duelCommand(f, side, key, action, left = 413) {
  c.save();
  duelInk(left - 5, 74, 560 - left, 23, '#080d1af5', 81);
  poly(colors[f.id], left + 2, 76, 466, 76, 461, 94, left - 2, 94);
  c.scale(side, 1);
  txt(key, (left + 464) * 0.5 * side, 85, 14, black, 'center', plain);
  txt(action, 503 * side, 85, 16, paper, 'center', display, 2, 0.1);
  c.restore();
}

// Keep recovery on the fighter’s own side. The other player only gets a
// counter prompt while close enough to reach, with their own device keys.
function duelTired(f, side) {
  const left = clamp(1 - f.t / TIRED_TICKS, 0, 1);
  duelInk(412, 74, 136, 24, '#360d18f5', 68);
  duelRibbon(413, 95, 116 * left, 3, 3, '#ff8754');
  poly('#ff8754', 419, 77, 424, 77, 422, 87, 419, 87);
  rect(419, 89, 3, 3, '#ffe793');
  c.save();
  c.scale(side, 1);
  txt('TIRED', 476 * side, 85, 17, '#ffe59c', 'center', display, 2, 0.1);
  c.restore();
}

// Match the inner and outer rings at the selected destinations. Reuse the
// combo strip so holding Guard never adds a second row of escape controls.
function duelSwapTargets(preview, controls, side) {
  const both = preview.self && preview.rival;
  duelInk(both ? 369 : 406, 74, both ? 194 : 140, 22, '#190e30ef', 81);
  c.save();
  c.scale(side, 1);
  if (preview.self)
    txt(
      ['E+U', '0+4', 'RT+X'][controls] + '  SELF',
      (both ? 417 : 476) * side,
      85,
      14,
      '#f3e6ff',
      'center',
      display,
      2,
      0.08,
    );
  if (preview.rival)
    txt(
      ['E+I', '0+5', 'RT+Y'][controls] + '  RIVAL',
      (both ? 510 : 476) * side,
      85,
      14,
      '#c296ff',
      'center',
      display,
      2,
      0.08,
    );
  c.restore();
}

// The caster chooses on the next button edge. Keep the row in reading
// order for both seats, mirroring only its location under the Chakra meter.
function duelGenjutsuChoices(controls, side) {
  const keys = [
    ['J', 'S+I', 'U'],
    ['1', '↓+5', '4'],
    ['B', '↓+Y', 'X'],
  ][controls];
  c.save();
  c.translate(334, 99);
  c.scale(side, 1);
  duelInk(-227, -12, 464, 25, '#150b28f5', 48);
  const option = (x, width, key, label, hue) => {
    poly(hue, x, -8, x + width, -9, x + width - 4, 9, x - 4, 9);
    txt(key, x + width / 2 - 2, 1, 14, black, 'center', plain);
    txt(label, x + width + 4, 1, 15, paper, 'left', display, 2, 0.09);
  };
  option(-215, 25, keys[0], 'PHANTOM CHIDORI', '#99ecff');
  option(-66, 41, keys[1], 'FALSE SECURITY', '#ffd2dc');
  option(90, 25, keys[2], 'SUPPRESSION', '#d9baff');
  c.restore();
}

function duelGenjutsuTimer(side, label, left, duration) {
  const time = (Math.ceil(left / 6) / 10).toFixed(1) + 's';
  duelInk(112, 87, 171, 24, '#190e26ee', 83);
  duelRibbon(114, 108, (152 * left) / duration, 3, 3, '#c791ff');
  c.save();
  c.scale(side, 1);
  txt(label + '  ' + time, 191 * side, 98, 15, '#f1d6ff', 'center', display, 2, 0.08);
  c.restore();
}

function duelNotice(f, index, below) {
  c.save();
  c.globalAlpha = clamp(f.noticeTime / 9, 0, 1);
  c.translate(index ? 897 : 383, below ? 155 : 132);
  c.rotate(-0.039);
  c.font = '18px ' + brushTitle;
  const text = f.id === 1 ? f.notice : f.notice.replace(/ KI$/, ' CHAKRA');
  const width = Math.min(256, Math.ceil(c.measureText(text).width) + 40);
  brush(-width / 2, -17, width, 35, '#080d1ae8', 71);
  poly(colors[f.id], -width / 2, 14, 8, 15, width / 2, 13, 0, 18);
  c.scale(Math.min(1, (width - 25) / Math.max(1, c.measureText(text).width)), 1);
  txt(text, 0, 0, 18, paper, 'center', brushTitle, 2, 0.05);
  c.restore();
}

function duelSide(b, f, index, pulse) {
  const side = index ? -1 : 1;
  // Online seats share the WASD layout. Only local versus uses the number row.
  const online = b.kind === 3;
  const local = online ? index === b.localSeat : index === 0 || b.kind === 1;
  const seat = online ? 0 : index;
  const device = typeof pads !== 'undefined' && pads.active[seat] ? 2 : seat;
  const busy = f.mode === 'tired' || f.mode === 'throw' || f.mode === 'caught';
  const controls = local && !busy && !f.tsuku && !f.mindPause ? device : null;
  // The Rinnegan reveals both health totals, even on a shared screen.
  const veil = f.veil && b.showTruth(f) ? f.veil : null;
  const perceived = duelPerception(b, f);
  const shown = veil || perceived;
  c.save();
  c.translate(index * 1280 + side * 16, 25);
  c.scale(side * 0.91, 0.94);
  duelFlourish();
  duelInk(62, 10, 424, 27, '#0a0b13ee', 7);
  poly(colors[f.id], 97, 36, 102, 34, 298, 34, 279, 36);
  duelInk(446, 56, 117, 17, '#0a0b13e8', 11);
  duelInk(278, 69, 95, 17, '#10101af0', 41);
  const rival = b.p[1 - index];
  const choice = f.id === 2 && controls !== null && !b.ending && rival.genjutsu;
  const privateView = local && b.kind !== 1;
  duelMeters(b, perceived, pulse, veil, privateView);
  const combo = !b.ending && !f.tsuku && !f.mindPause && inCombo(f, rival);
  let escape, preview;
  if (f.id === 5) {
    const available = !b.ending && !b.realm && !f.phantom && f.mode !== 'down';
    escape =
      available &&
      !f.suppressed &&
      f.limbo.length > 0 &&
      !f.shiftCD &&
      shown.energy >= costOf(5, 'step');
    if (f.suppressed) duelGuard(f, side, controls);
    else duelLimbo(b, shown, side, pulse, local, available ? controls : null, combo, escape);
  } else if (f.id === 4) {
    escape =
      !f.suppressed &&
      !f.riftEscape &&
      (!b.kamuiUpdate || (!f.kamuiCD && !b.realm)) &&
      f.mode !== 'down' &&
      shown.energy >= costOf(4, 'step', b);
    if (f.suppressed) duelGuard(f, side, controls);
    else duelPhase(b, f, side, controls, privateView);
  } else if (f.id === 3) {
    escape = !f.suppressed && shown.energy >= FLIGHT_COST && !f.flight;
    if (f.suppressed) duelGuard(f, side, controls);
    else {
      const immune = !b.mirrorUpdate && shown.stun && b.piercesGenjutsu(rival);
      duelEye(b, shown, side, pulse, immune ? null : controls, rival);
    }
  } else if (f.id === 2) {
    const available = !b.ending && f.hp > 0 && f.mode !== 'down';
    const swapReady = available && !f.swapCD && f.energy >= b.swapCost();
    // Crow flight blocks a direct swap. A self swap can still use a weapon.
    if (b.gravityKit && controls !== null && swapReady && typeof swapPreview === 'function')
      preview = swapPreview(b);
    escape = swapReady && !rival.flight;
    const threshold = f.storm ? KI_COST.kirin : costOf(2, b.stormKit ? 'inferno' : 'nova', b);
    const cast = available && (choice || f.energy >= threshold) && !f.stun;
    duelRinnegan(b, f, side, pulse, controls, combo, escape, cast, choice);
  } else {
    duelTechnique(b, perceived, index, side, pulse, combo, controls);
    escape =
      f.id === 1
        ? b.timeKit
          ? !b.rewind && !b.ending && f.hp && f.energy >= REPRISE_COST &&
            !f.tsuku && !f.mindPause && !vanished(rival) && !rival.veil && b.recoverable(f, true) > 0
          : !f.barrier && !f.barrierCD
        : !f.suppressed && (perceived.extraBlades || b.anchors.some((blade) => blade.owner === f));
  }
  const groundSeal =
    b.escapeKit &&
    !f.id &&
    f.groundSeal &&
    !b.ending &&
    !f.suppressed &&
    !f.tsuku &&
    !f.mindPause &&
    !f.illusion &&
    b.mirror?.target !== f;
  if (groundSeal) duelGroundSeal(side, pulse);
  const instinct =
    f.id === 1 && !f.suppressed && b.instinctCounter && !b.ending && !f.tsuku && !f.mindPause;
  if (instinct) duelInstinct(b, perceived, side, pulse);
  if (shown.illusion && !b.ending && !f.tsuku) {
    c.save();
    if (instinct) c.translate(124, 3);
    duelIllusion(shown, side);
    c.restore();
  }
  const privateTimer =
    f.id === 2 &&
    local &&
    !f.tsuku &&
    !b.ending &&
    (rival.phantom || rival.falseSecurity) &&
    !b.seesDeception(rival);
  if (f.suppressed && !b.ending) {
    const sealed = ['WARP', 'INSTINCT', '', 'JUTSU', 'KAMUI', 'LIMBO'][f.id] + ' SEALED';
    duelGenjutsuTimer(side, sealed, f.suppressed, SUPPRESSION_TICKS);
  } else if (privateTimer) {
    // Keep the name of the deception off the victim’s screen.
    if (rival.phantom) duelGenjutsuTimer(side, 'PHANTOM', rival.phantom, PHANTOM_TICKS);
    else duelGenjutsuTimer(side, 'FALSE SECURITY', rival.falseSecurity, FALSE_SECURITY_TICKS);
  }
  if (veil) {
    duelInk(386, 74, 177, 22, '#310e24ef', 49);
    c.save();
    c.scale(side, 1);
    txt(
      'DOUBLE   ' + Math.ceil(f.hp) + ' HP',
      469 * side,
      85,
      16,
      '#ffc3d0',
      'center',
      display,
      2,
      0.08,
    );
    c.restore();
  } else if (local && f.flight) {
    duelInk(412, 74, 132, 22, '#150c28ef', 81);
    c.save();
    c.scale(side, 1);
    txt(
      controls === 2 ? '↓+X   LAND' : controls === 1 ? '↓+4   LAND' : 'S+U   LAND',
      477 * side,
      85,
      16,
      paper,
      'center',
      display,
      2,
      0.08,
    );
    c.restore();
  } else if (!b.ending && f.mode === 'tired') {
    duelTired(f, side);
  } else if (
    b.guardKit &&
    !b.ending &&
    rival.mode === 'tired' &&
    controls !== null &&
    !choice &&
    !f.stun &&
    !f.airborne &&
    !f.riftEscape &&
    !rival.airborne &&
    !b.mirror &&
    (guarding(f) || ['idle', 'run', 'charge'].includes(f.mode)) &&
    separation(f, rival) <= grabReach(f.id, b.sixPaths)
  ) {
    duelCommand(f, side, ['E+J', '0+1', 'RT+B'][controls], 'GRAB');
  } else if (preview?.self || preview?.rival) {
    duelSwapTargets(preview, controls, side);
  } else if (choice && controls !== null && !f.stun && f.mode !== 'guard') {
    duelGenjutsuChoices(controls, side);
  } else if (
    controls !== null &&
    f.id === 2 &&
    !b.ending &&
    (f.mode === 'step' || (f.mode === 'pull' && f.connected))
  ) {
    duelInk(402, 74, 146, 22, '#150c28ef', 81);
    c.save();
    c.scale(side, 1);
    txt(
      ['J', '1', 'B'][controls] + (f.mode === 'pull' ? '   STRIKE' : '   PURSUIT'),
      477 * side,
      85,
      16,
      '#efdaff',
      'center',
      display,
      2,
      0.09,
    );
    c.restore();
  } else if (local && !b.ending && b.canBreakTsuku(f)) duelEscapePrompt(f, device, side);
  else if (b.escapeKit && !f.id && controls !== null) {
    const action = raijinCommand(b, f, rival);
    if (action) duelCommand(f, side, ['S+U', '↓+4', '↓+X'][controls], action);
  } else if (
    f.id === 5 &&
    controls !== null &&
    !b.ending &&
    b.pushWindow(f) &&
    !f.pushCD &&
    shown.energy >= PUSH_COST
  )
    duelCommand(f, side, ['S+U', '↓+4', '↓+X'][controls], 'PUSH');
  else if (b.timeKit && f.id === 1 && controls !== null && escape)
    duelCommand(f, side, ['S+U', '↓+4', '↓+X'][controls], 'REPRISE');
  else if (combo && controls !== null && escape)
    duelEscapePrompt(f, controls, side, !b.raijinRoutes || (rival.mark && !f.dance));
  else if (!b.ending && (rival.id === 3 || rival.id === 5) && b.piercesGenjutsu(f)) {
    // The passive stays active even when Swap is on cooldown. Action prompts take priority.
    duelInk(405, 74, 142, 22, '#190e30ef', 81);
    duelRibbon(405, 74, 6, 22, 5, '#cba9ff');
    c.save();
    c.scale(side, 1);
    txt('RINNEGAN', 471 * side, 85, 16, '#e1caff', 'center', display, 2, 0.09);
    c.restore();
  }
  duelMedallion(perceived, side, pulse);
  // Both sides see Tsukuyomi's clock. Only the caster sees a false pause countdown.
  if ((f.tsuku || (f.mindPause && !local)) && !b.ending) duelCaptive(f, side);
  else if (b.mirror?.target === f && !b.ending) duelCaptive(f, side, b.mirror);
  for (let i = 0; i < 2; i++) duelGem(551 + i * 22, b.score[index] > i);
  const ready = f.assistCD <= 0;
  const hue = ready ? colors[f.id] : '#a3a2b5';
  poly(black, 270, 80, 282, 66, 290, 66, 286, 74, 292, 74, 274, 89, 278, 80);
  poly(hue, 274, 78, 283, 68, 287, 68, 283, 76, 288, 76, 278, 84, 281, 78);
  c.scale(side, 1);
  const align = index ? 'right' : 'left';
  txt(fighterNames[f.id], side * 110, 22, 22, '#fffdfa', align, brushName, 4.4, 0.035);
  if (online && local) {
    const x = side * 521;
    poly(black, x - 17, 12, x + 22, 12, x + 16, 36, x - 22, 36);
    poly(colors[f.id], x - 15, 14, x + 19, 14, x + 14, 34, x - 19, 34);
    txt('YOU', x, 24, 16, black, 'center', display, 0, 0.14);
  } else {
    const role = online ? 'RIVAL' : index ? ['CPU', 'P2', 'DUMMY'][b.kind] : 'P1';
    txt(role, side * 532, 25, 18, colors[f.id], index ? 'left' : 'right', display, 4, 0.14);
  }
  txt(
    ready ? 'ASSIST' : 'ASSIST ' + Math.ceil(f.assistCD / 60),
    side * 295,
    78,
    15,
    hue,
    align,
    display,
    3,
    0.13,
  );
  txt(
    meterName(f.id).toUpperCase() + ' ' + Math.floor(shown.energy),
    side * 460,
    64,
    15,
    shown.energy >= costOf(f.id, f.id === 2 ? 'inferno' : 'super', b)
      ? '#c2fcff'
      : '#aeaabd',
    align,
    display,
    3,
    0.12,
  );
  txt(Math.ceil(shown.hp) + ' HP', side * 111, 48, 14, paper, align, plain, 3.5);
  c.restore();
  const extraRow = choice || f.suppressed || privateTimer || groundSeal;
  if (f.combo > 1 && f.link > 0) duelCombo(f, index, extraRow);
  if (
    !(f.veil && !veil) &&
    f.noticeTime > 0 &&
    f.notice &&
    (local || f.notice.endsWith('CLEARED') || f.notice === 'TIME REWOUND') &&
    !b.ending
  )
    duelNotice(f, index, extraRow);
}

function duelClock(b, pulse) {
  const practice = b.kind === 2;
  const urgent = !practice && b.clock <= 600;
  c.save();
  c.translate(640, 66);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    poly('#0b1422', 16, 12, 84, -11, 51, 5, 85, 6, 35, 12, 22, 23);
    poly('#d6983b', 21, 14, 75, -7, 42, 8, 65, 7, 28, 14);
    poly('#fff7bc', 18, 19, 66, 8, 31, 14);
    poly('#78eefd', 44, 4, 51, 0, 46, 6, 39, 9);
    c.restore();
  }
  if (practice) {
    // Crossed brush loops have pointed ends and a bright core.
    glow(0, 0, 71, '#1bb3ff', 0.6 + pulse * 0.22, 48);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-58, -77, -48, 66, 0, 0);
    c.bezierCurveTo(58, -77, 48, 66, 0, 0);
    for (const [w, col] of [
      [14, '#0d1727'],
      [10, '#0364a3'],
      [7, '#00e1ff'],
      [3, '#d3ffff'],
    ]) {
      c.lineWidth = w;
      c.strokeStyle = col;
      c.stroke();
    }
    glow(-16, -16, 13, '#73f4ff', 0.82);
    poly('#eeffff', -17, -26, -16, -17, -7, -16, -16, -15, -17, -8, -18, -15, -25, -16, -18, -17);
  } else {
    const text = String(Math.ceil(b.clock / 60)).padStart(2, '0');
    if (urgent) glow(0, 0, 51, '#ff4326', 0.5 + 0.42 * pulse);
    else glow(0, 0, 54, '#1aaaff', 0.45);
    const face = shade(
      0,
      -18,
      0,
      20,
      urgent ? ['#fff8b7', '#ffc027', '#ff3923'] : ['#fffdfa', '#9affff', '#18c5ff'],
    );
    c.scale(1.1, 1);
    txt(text, 0, 2, 52, urgent ? '#ae2416' : '#0060a3', 'center', display, 9, 0.08);
    txt(text, 0, -1, 52, face, 'center', display, 0, 0.08);
    duelRibbon(-26, 25, 54, 5, 3, black);
    duelRibbon(-25, 26, 50 * clamp(b.clock / 5940, 0, 1), 2, 2, urgent ? '#ff6d3e' : '#68eaff');
  }
  c.restore();
  const solo = b.kamuiUpdate && b.p.find((f) => f.riftAxis);
  const time = b.realm || solo?.riftEscape;
  if (time > 0 && !b.ending) {
    const total = solo ? KAMUI_SOLO : b.kamuiUpdate ? KAMUI_SHARED : 480;
    const label = solo ? 'SOLO KAMUI  ' : 'KAMUI DIMENSION  ';
    duelInk(531, 101, 226, 25, '#170c24ed', 44);
    duelRibbon(540, 125, (200 * time) / total, 3, 3, '#ff914b');
    txt(label + duelSeconds(time), 640, 114, 16, '#ffd293', 'center', display, 2, 0.1);
  }
}

function duelCombo(f, index, below) {
  const pop = clamp((f.link - 33) / 8, 0, 1);
  const number = String(f.combo);
  c.save();
  c.globalAlpha = clamp(f.link / 9, 0, 1);
  c.translate(index ? 1149 : 131, below ? 171 : 163);
  c.rotate(-0.116);
  c.scale(1 + 0.13 * pop, 1 + 0.13 * pop);
  const x = number.length > 1 ? -89 : -64;
  const vellum = shade(0, -15, 0, 24, ['#faac20', '#fff3a4', '#ffca36', '#d9701d']);
  poly('#261822', x - 9, -17, 76, -16, 98, -22, 87, 1, 104, 20, 62, 24, x - 8, 25);
  poly(vellum, x - 6, -15, 72, -14, 93, -19, 84, 1, 99, 19, 57, 22, x - 6, 22);
  poly('#bd5324', x, -12, 83, -13, 76, -10, x, -10);
  poly('#b6501d', x, 17, 96, 16, 90, 19, x, 20);
  for (let i = 0; i < 14; i++) {
    const u = noise(i + 51),
      v = noise(i + 77);
    rect(x + u * 140, v * 32 - 14, 1 + u * 7, 1.2, '#b14a2444');
  }
  rect(x - 7, -21, 15, 50, black);
  rect(x - 5, -19, 11, 46, shade(x - 5, 0, x + 6, 0, ['#9b2b0c', '#ffe571', '#aa4817']));
  for (const y of [-21, 20]) {
    rect(x - 8, y, 17, 9, black);
    rect(x - 6, y + 2, 13, 5, '#ffbb39');
    rect(x - 4, y + 3, 5, 2, paper);
  }
  const hot = shade(0, -26, 0, 30, ['#fffde1', '#edff32', '#7dca13']);
  txt(number, 0, 4, 70, '#406d17', 'right', display, 9, 0.2);
  txt(number, 1, 0, 70, hot, 'right', display, 0, 0.2);
  txt('Hits', 6, 4, 30, '#eeff69', 'left', brushTitle, 5, 0.09);
  c.restore();
}
