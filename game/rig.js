// World-space bind pose. All bones point down -Y except the spine.
(function () {
  'use strict';
  const T = THREE,
    V = T.Vector3,
    pi = Math.PI;
  const smooth = (x) => T.MathUtils.smoothstep(x, 0, 1);
  const signed = (x, p) => Math.sign(x) * Math.abs(x) ** p;
  const ink = 0x161328,
    white = 0xf9f6df,
    pearl = 0xf3f2ff;
  const navy = 0x374063,
    shadow = 0x1c336b,
    scarlet = 0xdb283b;
  const berry = 0xb21649,
    wine = 0x640d35,
    charcoal = 0x302e40,
    gold = 0xffcf45;
  const sky = 0x86e9ff,
    lapis = 0x0985c0,
    sage = 0x809c88,
    fern = 0x516b55;
  const skin = [0xffb487, 0xb6d5ff];

  const ramp = new T.DataTexture(
    new Uint8Array([2, 2, 2, 2, 3, 7, 9, 16, 121, 155, 215, 220, 236, 245, 255, 255]),
    16,
    1,
    T.RedFormat,
  );
  ramp.minFilter = ramp.magFilter = T.NearestFilter;
  ramp.needsUpdate = true;
  // The painted shadows follow the fabric as it deforms. All the pieces of
  // both costumes share one sheet so a fold, welt or cuff adds no draw calls.
  const tiles = [
    'coat',
    'sleeve',
    'trouser',
    'vest',
    'cuff',
    'collar',
    'leather',
    'spat',
    'sash',
    'palm',
    'seal',
    'open shirt',
    'metal',
    'tabard',
    'silk',
    'wrap',
  ];
  function tailorSheet() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2048;
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 2048, 2048);
    const dark = '#61617c',
      shade = '#abb1cc',
      light = '#dde2f2',
      edge = '#34334c';
    function path(color, d) {
      c.fillStyle = color;
      c.fill(new Path2D(d));
    }
    function band(y, h, color) {
      c.fillStyle = color;
      c.fillRect(-4, y, 520, h);
    }
    // Sharp, asymmetrical folds with a broken ink line on the compressed edge.
    function pleat(x, y, w, h, angle) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(w / 100, h / 40);
      path(light, 'M0 0 Q22 4 100 -15 L43 7 74 13 21 14 2 40Z');
      path(shade, 'M0 0 Q25 4 90 -12 L27 9 46 13 18 10 3 31Z');
      path(dark, 'M0 0 Q19 4 69 -7 L11 6 3 20Z');
      path(edge, 'M0 0 L36 0 5 4 3 13Z');
      c.restore();
    }
    for (const [i, key] of tiles.entries()) {
      c.save();
      c.translate((i % 4) * 512 + 6, Math.floor(i / 4) * 512 + 6);
      c.scale(500 / 512, 500 / 512);
      c.beginPath();
      c.rect(-4, -4, 520, 520);
      c.clip();
      if (key === 'coat') {
        // The two fronts of the haori pull towards a single clasp. Cut the
        // hard shadow first, then flick two fine lines along each fold.
        for (const d of [-1, 1]) {
          c.save();
          if (d < 0) {
            c.translate(512, 0);
            c.scale(-1, 1);
          }
          path('#dedbea', 'M0 0H242L165 19 88 26 120 58 84 50 60 85 77 48 1 65Z');
          path('#b2b1c5', 'M39 0L84 42 64 21 93 33 65 0Z M123 13L156 37 147 20 205 0Z');
          path('#716983', 'M0 0H238V3L94 2 4 5 4 119 0 168Z');
          path(
            '#dedcea',
            'M22 146Q98 110 116 65L111 97 148 84 101 144 109 247 84 204 63 273 78 170 36 222 60 165Z',
          );
          path(
            '#b8b6c9',
            'M111 92L99 124 71 148 102 138 102 208 93 184 76 224 80 158 61 163 73 151 39 146Z',
          );
          path(
            '#726982',
            'M117 102L87 140 102 134 84 151 87 164 82 155 60 171 78 152 51 151 80 147Z',
          );
          path('#e2e0ed', 'M0 135L45 107 23 132 64 123 4 143 55 199 8 165 44 312 13 232 0 448Z');
          path(
            '#afa9c2',
            'M0 144L28 135 3 146 29 168 6 156 8 198Z M58 364L63 328 89 299 105 256 99 304 74 341Z',
          );
          path('#77718a', 'M1 146L21 141 2 148 12 155Z M64 331L96 295 78 318Z');
          path(
            '#ddddeb',
            'M107 206Q119 249 161 275L117 261 151 324 103 270 129 409 76 512 92 385 43 439 87 367 62 370 109 318Z',
          );
          path('#c5c2d6', 'M1 373L24 272 17 340 53 295 18 362 9 512 0 512Z');
          path('#aaa5bf', 'M0 162L3 174 3 414 0 512Z');
          // Separate island for the short sleeve opening.
          path(
            '#dbdbea',
            'M0 380L83 369 131 420 106 390 191 385 127 365 230 366 141 410 228 484 145 444 160 493 81 410 0 400Z',
          );
          path(
            '#bab6cb',
            'M0 371L79 370 98 424 77 395 52 392 41 469 24 389 0 394Z M157 389L128 413 180 460 119 423Z',
          );
          path('#776f86', 'M132 401L124 418 152 438 115 419Z M79 385L89 428 76 404Z');
          c.restore();
        }
        // Wrap a sweeping vermilion accent around the open shoulder.
        // Leave the white cloth visible in the breaks between tongues.
        for (const d of [0, 256]) {
          c.save();
          c.translate(d, 0);
          path(
            '#c52435',
            'M-2 474Q27 457 75 460Q86 458 97 448Q90 460 79 463C138 460 138 416 172 415Q153 424 157 437C169 433 180 406 213 414Q183 416 188 432Q213 429 214 418Q220 431 207 437Q227 431 232 418C226 456 170 440 157 461Q178 452 210 461C183 459 155 474 123 474Q84 474 62 470Q39 466 -2 474Z',
          );
          path(
            '#921d38',
            'M60 467Q112 477 160 437L149 454Q169 444 198 440Q166 449 154 463L163 461Q135 469 127 469L136 464Q97 475 60 467Z',
          );
          path(
            '#544253',
            'M39 489L84 482 122 483Q80 484 39 489Z M94 419L122 447 117 437Z M169 406L145 421 158 407Z',
          );
          c.restore();
        }
        band(492, 16, '#e4dfec');
        band(492, 2, '#948da6');
        band(507, 5, '#615a75');
        c.fillStyle = '#fff';
        c.fillRect(213, 213, 86, 86);
      } else if (key === 'sleeve' || key === 'trouser') {
        const leg = key === 'trouser';
        path(
          light,
          'M0 -5 H130 Q77 109 124 217 L91 276 138 418 72 518 H0Z M512 -5 H412 L459 175 383 306 437 352 366 518 H512Z',
        );
        path(
          shade,
          'M0 -5 H53 L29 135 77 256 23 346 68 518 H0Z M512 -5 H474 L503 123 449 278 461 392 428 518 H512Z',
        );
        path(
          light,
          leg
            ? 'M149 50 Q231 90 269 185 L201 109 175 194Z'
            : 'M93 52 Q246 70 361 155 L204 106 125 138Z',
        );
        pleat(98, leg ? 96 : 138, 130, 48, 0.28);
        pleat(417, leg ? 161 : 121, -144, 42, -0.44);
        pleat(133, 260, 125, 45, 0.34);
        pleat(367, 247, -129, 57, -0.28);
        pleat(129, 291, 95, 38, -0.14);
        pleat(392, 291, -172, 45, 0.18);
        pleat(42, 307, 114, 46, 0.18);
        pleat(465, 321, -73, 51, -0.21);
        if (leg) {
          pleat(310, 325, -117, 40, 0.12);
          pleat(160, 382, 105, 54, -0.16);
          pleat(379, 400, -149, 44, -0.34);
          pleat(63, 381, 78, 45, -0.16);
        } else {
          pleat(348, 369, -152, 41, 0.44);
          pleat(144, 458, 144, 61, -0.72);
        }
        band(499, 15, shade);
      } else if (key === 'open shirt') {
        // The upper 360 pixels wrap from the zipper around the back to
        // the zipper again. Draw the drag lines toward each underarm.
        path(
          '#dee0ed',
          'M-3 0H515V10H-3Z M63 0L145 53L120 45L137 76Z M422 0L372 49L402 37L378 78Z',
        );
        path('#c8c8de', 'M0 7L9 64L33 78L5 74L1 129Z M512 24L502 69L487 77L506 72L513 147Z');
        path('#adafc5', 'M6 20L8 68L22 72L7 70Z M511 60L487 84L505 69Z');
        path(
          '#d5d6ea',
          'M96 83 Q139 145 113 197 L86 174 L111 208 L112 294 L127 264 L142 294 L135 233 L179 287 L138 186 L154 149 L169 133 L156 136 L154 71 L133 60Z',
        );
        path(
          '#c2c4db',
          'M131 103L106 168 L116 203 L123 198 L134 227 L129 184 L167 204 L142 180 L147 117Z',
        );
        path(
          '#7c7991',
          'M98 160L114 166L120 187L116 169L144 151L118 164Z M133 194L126 179L124 186Z',
        );
        path(
          '#d5d6ea',
          'M408 77L363 62L358 139L332 128L357 170L329 207L366 190L345 219L380 198L396 259L397 228L435 215L395 222L421 169Z',
        );
        path('#b5b8d0', 'M404 111L368 158L387 199L414 179L400 187Z');
        path('#747287', 'M410 155L395 174L359 160L392 178L386 201L396 180Z');
        path(
          '#e8e9f6',
          'M50 98Q84 123 102 137L60 112Z M39 187Q81 196 98 177L82 191L58 192Z M467 211L440 215L477 204L456 207Z M257 250Q291 248 339 218L311 241L320 236L304 251L294 245Z',
        );
        path(
          '#9596b1',
          'M54 189L100 177L84 184Z M452 211L482 203L469 208Z M326 229L344 215L340 220Z',
        );
        pleat(77, 243, -52, 31, -0.31);
        pleat(138, 238, 82, 36, 0.42);
        pleat(321, 273, -94, 30, -0.18);
        pleat(440, 269, 50, 27, -0.35);
        band(323, 34, shade);
        // A second UV island starts below the waist. The sleeve opens
        // into a stiff folded cuff, with the main crease along its inside.
        path(
          '#d4d7e6',
          'M337 362L419 360L433 432L468 463L438 455L466 507L319 508L380 452L350 467L365 432L321 403L359 416Z',
        );
        path('#9397ad', 'M356 422L388 430L421 405L399 432L439 467L400 438L365 452L389 434Z');
        path(
          '#c1c6da',
          'M63 414L91 473L137 503L130 483L184 492L116 470Z M190 414L193 440L237 458L203 434Z',
        );
        path('#87889e', 'M88 445L111 473L134 482L110 477Z M183 443L230 457L213 456Z');
        band(492, 17, '#d6d9e9');
        band(493, 2, '#8286a1');
        band(508, 4, '#595878');
      } else if (key === 'vest' || key === 'collar') {
        path(light, 'M0 0H128L64 160 134 306 80 512H0ZM512 0H379L419 182 388 270 461 512H512Z');
        path(shade, 'M0 0H68L21 296 78 512H0ZM512 0H474L426 330 458 512H512Z');
        if (key === 'vest') {
          path(shade, 'M125 0 H390 L328 48 290 69 231 69Z');
          pleat(148, 193, 111, 38, 0.23);
          pleat(349, 231, -97, 39, 0.13);
          pleat(136, 344, 89, 47, -0.47);
          pleat(389, 392, -136, 48, 0.08);
          band(454, 22, shade);
          band(474, 6, dark);
        } else {
          pleat(81, 161, 110, 92, 0.74);
          pleat(402, 360, -104, 65, 0.66);
          path(light, 'M315 503 Q287 267 284 178 L329 460 359 421 343 512Z');
          band(21, 4, dark);
          band(473, 39, shade);
          band(484, 5, dark);
        }
      } else if (key === 'leather' || key === 'spat' || key === 'wrap' || key === 'cuff') {
        path(light, 'M0 0H136L93 128 166 512H0ZM512 0H386L444 116 369 512H512Z');
        band(0, 25, shade);
        band(26, 7, dark);
        band(458, 55, shade);
        band(475, 6, dark);
        if (key === 'leather') {
          for (let x = 0; x < 512; x += 12) {
            c.fillStyle = dark;
            c.fillRect(x, 51, 7, 5);
            c.fillRect(x, 439, 7, 5);
          }
          pleat(125, 400, 112, 46, -0.45);
          pleat(370, 382, -100, 38, 0.34);
        } else if (key === 'spat' || key === 'cuff') {
          pleat(139, 304, 102, 101, -0.91);
          pleat(404, 340, -149, 76, 0.45);
        }
      } else if (key === 'silk') {
        // One swept crease on the compressing side of each joint. Most of
        // the sleeve stays a single field of colour, as in the animation.
        path(
          '#dee1ec',
          'M0 0H64Q82 141 39 304L88 294Q50 316 75 512H0ZM512 0H471L480 216 403 238 470 234 435 512H512Z',
        );
        path(
          '#9c9eca',
          'M0 247Q58 279 150 266L53 281 87 292 0 267ZM512 260L377 245 476 264 448 276Z',
        );
        pleat(159, 254, -95, 23, 0.24);
        pleat(363, 277, 87, 29, -0.35);
        path(
          '#989abf',
          'M129 104 Q73 203 128 259 L107 247 99 277 Q60 194 129 104Z M372 116 Q419 204 378 260 L411 225 399 233 Q412 171 372 116Z M174 305 Q119 327 105 421 L133 364 135 374Z M419 290 Q368 366 414 460 L395 385Z',
        );
        path(
          '#575b83',
          'M124 252 L101 227 123 242Z M380 261 L405 231 394 254Z M142 273 L91 280 110 281Z',
        );
      } else if (key === 'palm') {
        path(light, 'M0 0H106L148 269 176 426 268 512H0ZM512 0H395L338 319 383 512H512Z');
        pleat(132, 73, 96, 45, 1.05);
        pleat(396, 90, -100, 52, -1.12);
        pleat(222, 431, 29, 180, -0.05);
        pleat(285, 456, 28, 138, 0.28);
      } else if (key === 'seal') {
        for (const x of [0, 128, 256, 384, 512]) {
          c.save();
          c.translate(x, 0);
          for (let n = 0; n < 5; n++) {
            c.save();
            c.translate(0, n * 95 + 18);
            c.rotate(0.09 * Math.sin(n * 7.8));
            path(
              '#211629',
              'M-28 7 L19 0 26 12 6 8 -7 28 23 22 12 40 22 55 -17 79 9 52 1 35 -26 39 -9 13Z',
            );
            if (n % 2) path('#211629', 'M-30 19L35 61 28 64 -27 35ZM15 18L30 24 31 17Z');
            else path('#211629', 'M-23 50L27 38 23 48 -25 62Z');
            c.restore();
          }
          c.restore();
        }
      } else {
        const metal = key === 'metal' || key === 'halo';
        path(shade, 'M0 0H91L84 512H0ZM512 0H419L407 512H512Z');
        path(light, 'M107 0H158L141 512H99ZM371 0H400L359 512H336Z');
        if (metal) {
          path(dark, 'M34 0H57L49 512H21ZM462 0H491L484 512H453Z');
          path('#fff', 'M85 0H115L102 512H77ZM293 0H307L269 512H261Z');
        } else if (key === 'sash') {
          band(385, 131, shade);
          band(478, 36, dark);
          pleat(123, 397, 118, 51, -0.85);
        }
      }
      c.restore();
    }
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  const paint = new T.MeshToonMaterial({
    map: tailorSheet(),
    vertexColors: true,
    gradientMap: ramp,
  });
  const black = new T.MeshBasicMaterial({ color: ink, side: T.BackSide });

  const fingers = ['index', 'middle', 'ring', 'little'];
  const fingerLengths = [0.032, 0.036, 0.034, 0.028];
  function makeBones(root, id, headHeight = id ? 0.409 : 0.38) {
    const bones = {};
    function joint(parent, name, x, y) {
      const b = (bones[name] = new T.Bone());
      b.name = name;
      b.position.set(x, y, 0);
      parent.add(b);
      return b;
    }
    const pelvis = joint(root, 'hips', 0, 0.93);
    const chest = joint(pelvis, 'chest', 0, 0.33);
    // The pivot under the ears belongs to the neck. The face sits just
    // forward of it, leaving room for the chin to turn over a collar.
    joint(chest, 'head', 0, headHeight).position.z = id ? 0.008 : 0.016;
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const arm = joint(chest, 'upperArm' + side, s * 0.2, 0.2);
      const fore = joint(arm, 'foreArm' + side, 0, -0.31);
      joint(fore, 'hand' + side, 0, -0.27);
      const thigh = joint(pelvis, 'thigh' + side, s * 0.1, 0);
      const shin = joint(thigh, 'shin' + side, 0, -0.43);
      joint(shin, 'foot' + side, 0, -0.42);
      joint(arm, 'elbow' + side, 0, -0.31);
      joint(thigh, 'knee' + side, 0, -0.43);
    }
    {
      // The off hand has independent knuckle, middle and tip hinges.
      const palm = id ? bones.handR : bones.handL,
        sign = id ? -1 : 1;
      fingers.forEach((key, i) => {
        const length = fingerLengths[i];
        const base = joint(palm, key, sign * 0.009, i === 3 ? -0.081 : -0.088);
        base.position.z = 0.034 - i * 0.022;
        const mid = joint(base, key + 'Mid', 0, -length);
        joint(mid, key + 'Tip', 0, -length * 0.67);
      });
      const thumb = joint(palm, 'thumb', sign * -0.019, -0.035);
      thumb.position.z = 0.026;
      joint(thumb, 'thumbTip', 0, -0.039);
    }
    root.updateMatrixWorld(true);
    return bones;
  }

  // Joint liners rotate half as far as the distal bone. The centre of
  // the sleeve follows a quadratic arc instead of pinching to a sharp corner.
  function bendLiners(bones) {
    for (const side of ['L', 'R']) {
      for (const arm of [true, false]) {
        const liner = bones[(arm ? 'elbow' : 'knee') + side];
        const distal = bones[(arm ? 'foreArm' : 'shin') + side];
        const r = arm ? 0.025 : 0.034;
        liner.quaternion.identity().slerp(distal.quaternion, 0.5);
        liner.position.set(0, -r, 0).applyQuaternion(distal.quaternion);
        liner.position.y += r + distal.position.y;
      }
    }
  }

  // Monotone cubic interpolation along a garment's centre line. The tangent
  // of each ring matches its neighbours even at the elbow and cuff.
  function profile(rows, subdivisions = 3) {
    const result = [];
    const slope = (a, b) => (a * b > 0 ? (2 * a * b) / (a + b) : 0);
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i],
        b = rows[i + 1],
        before = rows[i - 1],
        after = rows[i + 2],
        h = b[0] - a[0];
      for (let j = 0; j < subdivisions; j++) {
        const t = j / subdivisions;
        result.push(
          a.map((v, k) => {
            if (k === 0) return v + t * h;
            const d = (b[k] - v) / h;
            const l = before ? slope((v - before[k]) / (a[0] - before[0]), d) : d;
            const r = after ? slope(d, (after[k] - b[k]) / (after[0] - b[0])) : d;
            return v + (b[k] - v) * t * t * (3 - 2 * t) + h * t * (1 - t) * ((1 - t) * l - t * r);
          }),
        );
      }
    }
    result.push(rows[rows.length - 1]);
    return result;
  }

  // Accumulate procedural tailoring into one skinned color pass and one
  // inverted hull. The dark edge is weighted to the same joints as each panel.
  function atelier(bones) {
    const joints = bones ? Object.values(bones) : [];
    const caches = [0, 1].map(() => ({ p: [], c: [], uv: [], v: [], i: [], w: [] }));
    const point = new V(),
      normal = new V(),
      color = new T.Color();
    function add(anchor, geometry, shade, edge = 0.0027) {
      const { position, normal: normals } = geometry.attributes;
      const index = geometry.index;
      const [first, second, influence, liner, pin, pinWeight] = Array.isArray(anchor)
        ? anchor
        : [anchor];
      const i = joints.indexOf(first),
        j = joints.indexOf(second),
        bridge = joints.indexOf(liner),
        seam = joints.indexOf(pin);
      color.set(shade);
      for (let k = 0; k <= (edge ? 1 : 0); k++) {
        const cache = caches[k],
          base = cache.p.length / 3;
        for (let n = 0; n < position.count; n++) {
          point.fromBufferAttribute(position, n);
          const w = influence ? influence(point.y) : 0;
          const hold = pinWeight ? pinWeight(point.y) : 0;
          if (k) point.addScaledVector(normal.fromBufferAttribute(normals, n), edge);
          if (first) point.applyMatrix4(first.matrixWorld);
          cache.p.push(point.x, point.y, point.z);
          if (!k) {
            const tint = geometry.getAttribute('tailorTint');
            if (tint)
              cache.c.push(color.r * tint.getX(n), color.g * tint.getY(n), color.b * tint.getZ(n));
            else cache.c.push(color.r, color.g, color.b);
            const coords = geometry.getAttribute('tailorUV');
            if (coords) cache.uv.push(coords.getX(n), coords.getY(n));
            else cache.uv.push(0.125, 0.875); // Untinted reserve at the centre of the coat tile.
          }
          if (bones) {
            const mid = liner ? 0.86 * 4 * w * (1 - w) : 0;
            const outer = (1 - mid) * (1 - hold);
            cache.i.push(i, Math.max(j, 0), Math.max(bridge, 0), Math.max(seam, 0));
            cache.w.push((1 - w) * outer, w * outer, mid * (1 - hold), hold);
          }
        }
        for (let n = 0; n < (index ? index.count : position.count); n++) {
          cache.v.push(base + (index ? index.getX(n) : n));
        }
      }
      geometry.dispose();
    }
    // A fitted stack of cross-sections. Each row defines height, width,
    // depth and optional horizontal and forward offsets, ordered bottom-up.
    function cut(anchor, shade, rows, edge = 0.0027, round = 1, steps = 20, shape, pattern) {
      const positions = [],
        triangles = [],
        uv = [];
      const stride = steps + (pattern ? 1 : 0);
      const tile = tiles.indexOf(pattern);
      const top = rows[rows.length - 1][0];
      for (let j = 0; j < rows.length; j++) {
        const [y, rx, rz = rx, x = 0, z = 0] = rows[j];
        for (let k = 0; k < stride; k++) {
          const t = (2 * pi * k) / steps - (pattern ? pi : 0);
          point.set(x + rx * signed(Math.sin(t), round), y, z + rz * signed(Math.cos(t), round));
          if (shape) shape(point, t, j);
          positions.push(point.x, point.y, point.z);
          if (pattern)
            uv.push(
              ((tile % 4) + 0.012 + (0.976 * k) / steps) / 4,
              1 - (Math.floor(tile / 4) + 0.012 + (0.976 * (top - y)) / (top - rows[0][0])) / 4,
            );
          if (j && k < steps) {
            const a = (j - 1) * stride + k,
              b = (j - 1) * stride + ((k + 1) % stride);
            triangles.push(a, b, a + stride, b, b + stride, a + stride);
          }
        }
      }
      const last = (rows.length - 1) * stride;
      for (let i = 1; i < steps - 1; i++) triangles.push(0, i + 1, i, last, last + i, last + i + 1);
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      if (pattern) g.setAttribute('tailorUV', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(triangles);
      g.computeVertexNormals();
      add(anchor, g, shade, edge);
    }
    // A thin double-faced sheet, used wherever a lining is visible. The
    // lining has its own colour and shares the silhouette of the outer cloth.
    function sheet(
      anchor,
      tone,
      lining,
      rows,
      columns,
      sample,
      open = false,
      shirtUV = null,
      pattern = 'open shirt',
    ) {
      const pos = [],
        indices = [],
        uv = [],
        stride = columns + (open ? 1 : 0);
      const tile = tiles.indexOf(pattern);
      for (const [j, row] of rows.entries()) {
        for (let k = 0; k < stride; k++) {
          pos.push(...sample(row, k / columns));
          if (shirtUV) {
            const u = k / columns,
              v = shirtUV(row) / 512;
            uv.push(
              ((tile % 4) + 0.012 + 0.976 * u) / 4,
              1 - (Math.floor(tile / 4) + 0.012 + 0.976 * v) / 4,
            );
          }
          if (j && k < columns) {
            const a = (j - 1) * stride + k,
              b = (j - 1) * stride + ((k + 1) % stride);
            indices.push(a, b, a + stride, b, b + stride, a + stride);
          }
        }
      }
      for (const reverse of [false, true]) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        if (!reverse && shirtUV) g.setAttribute('tailorUV', new T.Float32BufferAttribute(uv, 2));
        g.setIndex(reverse ? indices.reverse() : indices);
        g.computeVertexNormals();
        add(anchor, g, reverse ? lining : tone, 0);
      }
    }
    function egg(anchor, shade, x, y, z, rx, ry, rz, edge = 0.002, angle = 0) {
      const g = new T.SphereGeometry(1, 14, 10);
      add(anchor, g.scale(rx, ry, rz).rotateZ(angle).translate(x, y, z), shade, edge);
    }
    function rod(anchor, shade, from, to, width, end = width, edge = 0.001) {
      const a = new V(...from),
        b = new V(...to),
        d = b.clone().sub(a);
      const q = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize());
      const center = a.clone().lerp(b, 0.5);
      const g = new T.CylinderGeometry(end, width, a.distanceTo(b), 12);
      add(anchor, g.applyQuaternion(q).translate(center.x, center.y, center.z), shade, edge);
    }
    function hoop(anchor, shade, center, radius, thickness, tilt = 0, yaw = 0, edge = 0.0015) {
      const g = new T.TorusGeometry(radius, thickness, 8, 44);
      add(
        anchor,
        g
          .rotateX(tilt)
          .rotateY(yaw)
          .translate(...center),
        shade,
        edge,
      );
    }
    function cord(anchor, shade, coords, width, edge = 0.001) {
      const curve = new T.CatmullRomCurve3(coords.map((p) => new V(...p)));
      add(
        anchor,
        new T.TubeGeometry(
          curve,
          bones?.elbowL ? Math.max(9, Math.ceil(coords.length * 1.5)) : coords.length * 3,
          width,
          6,
          false,
        ),
        shade,
        edge,
      );
    }
    function finish(parent) {
      const skeleton = bones ? new T.Skeleton(joints) : null;
      caches.forEach((cache, n) => {
        if (!cache.p.length) return;
        const geometry = new T.BufferGeometry();
        geometry.setIndex(cache.v);
        geometry.setAttribute('position', new T.Float32BufferAttribute(cache.p, 3));
        if (!n) {
          geometry.setAttribute('color', new T.Float32BufferAttribute(cache.c, 3));
          geometry.setAttribute('uv', new T.Float32BufferAttribute(cache.uv, 2));
        }
        geometry.computeVertexNormals();
        const material = n ? black : paint;
        let mesh;
        if (skeleton) {
          geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(cache.i, 4));
          geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(cache.w, 4));
          mesh = new T.SkinnedMesh(geometry, material);
          mesh.bind(skeleton);
          mesh.frustumCulled = false;
        } else mesh = new T.Mesh(geometry, material);
        mesh.name = n ? 'ink edge' : 'cel colors';
        mesh.castShadow = !n;
        parent.add(mesh);
      });
    }
    return { add, cut, egg, rod, hoop, cord, sheet, finish };
  }

  const ash = 0xc2c6de,
    midnight = 0x283150,
    ivory = 0xffded4;
  function limbs(id, bones, tailor, sasuke = false, cloak = false) {
    const { cut, egg, rod, cord } = tailor;
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const upper = bones['upperArm' + side],
        fore = bones['foreArm' + side];
      const thigh = bones['thigh' + side],
        shin = bones['shin' + side],
        foot = bones['foot' + side];
      const sleeve = id
        ? [
            upper,
            fore,
            (y) => smooth((-y - 0.23) / 0.16),
            bones['elbow' + side],
            bones.chest,
            (y) => smooth((y + 0.136) / 0.126),
          ]
        : [upper, fore, (y) => smooth((-y - 0.218) / 0.184), bones['elbow' + side]];
      const legs = id
        ? [thigh, shin, (y) => smooth((-y - 0.342) / 0.174), bones['knee' + side]]
        : [thigh, shin, (y) => smooth((-y - 0.322) / 0.216), bones['knee' + side]];
      const fold = (v, t, j) => {
        if (j > 1) {
          v.y += 0.009 * Math.sin(2 * t + 1.8 * j);
          const crease = 1 + 0.034 * Math.cos(3 * t + 0.58 * j) + 0.015 * Math.sin(5 * t - j);
          v.x *= crease;
          v.z *= crease;
        }
      };
      if (cloak === 'paths') sageSleeve(s, sleeve, fore, tailor);
      else if (cloak) cloakSleeve(s, sleeve, fore, tailor);
      else
        cut(
          sleeve,
          sasuke ? ivory : id ? berry : navy,
          !id
            ? profile(
                [
                  [-0.563, 0.037, 0.035],
                  [-0.512, 0.04, 0.04],
                  [-0.461, 0.047, 0.049],
                  [-0.412, 0.052, 0.056],
                  [-0.38, 0.053, 0.058],
                  [-0.347, 0.049, 0.053],
                  [-0.321, 0.044, 0.049],
                  [-0.309, 0.044, 0.05],
                  [-0.283, 0.045, 0.047],
                  [-0.252, 0.049, 0.052],
                  [-0.209, 0.055, 0.061],
                  [-0.157, 0.06, 0.068],
                  [-0.095, 0.068, 0.065],
                  [-0.048, 0.062, 0.06],
                  [-0.016, 0.043, 0.044],
                  [0.012, 0.024, 0.025],
                  [0.026, 0.004, 0.004],
                ],
                2,
              )
            : [
                [-0.563, 0.04],
                [-0.535, 0.045],
                [-0.481, 0.05],
                [-0.439, 0.06],
                [-0.416, 0.065],
                [-0.375, 0.059],
                [-0.36, 0.052],
                [-0.345, 0.063],
                [-0.326, 0.064],
                [-0.31, 0.051],
                [-0.29, 0.061],
                [-0.278, 0.054],
                [-0.249, 0.062],
                [-0.212, 0.069],
                [-0.187, 0.064],
                [-0.169, 0.069],
                [-0.145, 0.07],
                [-0.09, 0.067],
                [-0.052, 0.072],
                [-0.009, 0.066],
                [0.013, 0.041],
                [0.019, 0.001],
              ],
          id ? 0.00165 : 0.00128,
          id ? 1 : 0.872,
          id ? 24 : 28,
          id
            ? fold
            : (v, t) => {
                const muscle = smooth((-v.y - 0.19) / 0.09) * (1 - smooth((-v.y - 0.39) / 0.15));
                const tuck = 0.085 * muscle * Math.cos(t - 0.41 * s);
                v.x *= 0.94 + tuck;
                v.z *= 0.94 + 0.042 * muscle - tuck;
                // Flatten at the crook of the elbow, with the biceps leading
                // the triceps and the outside edge of the forearm.
                const bend = Math.exp(-(((v.y + 0.31) * 30) ** 2));
                v.x += s * 0.004 * muscle;
                v.z += 0.006 * Math.sin(22 * (v.y + 0.33)) - 0.008 * bend;
                if (!sasuke) {
                  const tuck = Math.cos(3 * t + 32 * v.y + s * 0.3);
                  const pressure = smooth(1 - Math.abs(v.y + 0.31) / 0.078);
                  const ridge = pressure * (0.002 * tuck + 0.003 * Math.cos(98 * v.y + 2 * t));
                  v.x += ridge * Math.sin(t);
                  v.z += ridge * Math.cos(t);
                }
              },
          sasuke ? null : id ? 'sleeve' : 'silk',
        );
      if (sasuke) {
        cut(
          fore,
          midnight,
          [
            [-0.282, 0.042],
            [-0.263, 0.045],
            [-0.231, 0.047],
            [-0.184, 0.052],
            [-0.148, 0.056],
            [-0.141, 0.056],
          ],
          0.002,
          0.89,
          24,
          null,
          'leather',
        );
        for (const [y, r] of [
          [-0.28, 0.043],
          [-0.148, 0.056],
        ])
          cut(
            fore,
            0x172339,
            [
              [y, r],
              [y + 0.007, r + 0.001],
            ],
            0.0007,
          );
      } else if (!cloak && (id || s === 1))
        cut(
          fore,
          id ? wine : 0x363b60,
          [
            [-0.277, 0.042],
            [-0.246, 0.045],
            [-0.22, 0.047],
          ],
          0.0015,
          1,
          id ? 16 : 24,
          null,
          id ? 'cuff' : null,
        );
      if (id)
        cut(
          fore,
          berry,
          [
            [-0.233, 0.046],
            [-0.227, 0.046],
          ],
          0.0009,
        );
      // Trouser volume pinches into bandages at the calves.
      cut(
        legs,
        cloak === 'paths' ? 0x241e34 : cloak ? midnight : sasuke ? 0x333a57 : id ? wine : navy,
        !id
          ? profile(
              [
                [-0.766, 0.042, 0.042],
                [-0.658, 0.052, 0.051],
                [-0.617, 0.058, 0.057],
                [-0.589, 0.074, 0.076],
                [-0.554, 0.081, 0.083],
                [-0.507, 0.079, 0.083],
                [-0.465, 0.079, 0.081],
                [-0.43, 0.079, 0.082],
                [-0.395, 0.083, 0.086],
                [-0.345, 0.087, 0.09],
                [-0.28, 0.094, 0.094],
                [-0.227, 0.1, 0.099],
                [-0.162, 0.101, 0.101],
                [-0.091, 0.105, 0.102],
                [-0.042, 0.103, 0.102],
                [0.022, 0.093, 0.092],
                [0.067, 0.037, 0.037],
              ],
              2,
            )
          : [
              [-0.762, 0.045],
              [-0.688, 0.052],
              [-0.628, 0.058],
              [-0.606, 0.076],
              [-0.575, 0.074],
              [-0.56, 0.083],
              [-0.532, 0.088],
              [-0.5, 0.078],
              [-0.477, 0.088],
              [-0.448, 0.082],
              [-0.428, 0.073],
              [-0.41, 0.084],
              [-0.386, 0.093],
              [-0.352, 0.087],
              [-0.322, 0.096],
              [-0.292, 0.09],
              [-0.26, 0.096],
              [-0.16, 0.101],
              [-0.12, 0.096],
              [-0.045, 0.102],
              [0.039, 0.086],
              [0.072, 0.041],
            ],
        id ? 0.003 : 0.0019,
        1,
        id ? 18 : 28,
        id
          ? (v, t, j) => {
              fold(v, t, j);
              if (id) {
                v.x *= 0.73;
                v.z *= 0.73;
              }
            }
          : null,
        'trouser',
      );
      if (!id) {
        // White spiral winding across the shin.
        if (sasuke) {
          cut(
            shin,
            0x424a60,
            [
              [-0.422, 0.053],
              [-0.32, 0.057],
              [-0.215, 0.064],
              [-0.17, 0.065],
            ],
            0.002,
            0.82,
            20,
            null,
            'spat',
          );
          cut(
            shin,
            midnight,
            [
              [-0.197, 0.066],
              [-0.162, 0.068],
            ],
            0.0014,
          );
        } else
          cut(
            shin,
            0xd2d7ed,
            [
              [-0.374, 0.055],
              [-0.31, 0.054],
              [-0.244, 0.061],
              [-0.172, 0.064],
            ],
            0.002,
          );
        if (!sasuke)
          for (let i = 0; i < 6; i++) {
            const y = -0.35 + i * 0.032,
              r = 0.055 + i * 0.002;
            cut(
              shin,
              i % 2 ? 0xd8d8ec : 0xeae7ea,
              [
                [y - 0.018, r],
                [y + 0.018, r + 0.004],
              ],
              0.0014,
              1,
              18,
              (v, t) => (v.y += 0.008 * Math.cos(t + i * 0.65)),
              'wrap',
            );
          }
        if (!sasuke && !cloak && s < 0) {
          for (let i = 0; i < 2; i++) {
            const y = -0.24 + 0.049 * i;
            cut(
              thigh,
              pearl,
              [
                [y - 0.021, 0.108],
                [y + 0.021, 0.11],
              ],
              0.002,
            );
          }
          cut(
            thigh,
            0x44374a,
            [
              [-0.34, 0.027, 0.045, -0.095],
              [-0.32, 0.036, 0.059, -0.096],
              [-0.18, 0.036, 0.06, -0.097],
              [-0.15, 0.028, 0.053, -0.097],
            ],
            0.002,
            0.48,
            20,
            null,
            'leather',
          );
          cut(
            thigh,
            0x685968,
            [
              [-0.234, 0.038, 0.064, -0.1],
              [-0.16, 0.038, 0.061, -0.1],
            ],
            0.002,
            0.48,
            20,
            null,
            'leather',
          );
          egg(thigh, 0xd5c7a2, -0.14, -0.214, 0, 0.005, 0.01, 0.01);
        }
        if (!cloak) {
          // Flared open sleeves, with a thin ink edge rather than a solid cap.
          const shoulder = [
            upper,
            bones.chest,
            (y) => (sasuke ? 0.61 : 0.74) * smooth((y + 0.052) / 0.133),
          ];
          const sleeveRows = profile([
            [-0.157, 0.087, 0.085, 0],
            [-0.113, 0.088, 0.085, 0],
            [-0.028, 0.094, 0.091, 0],
            [0.009, 0.096, 0.093, -0.006],
            [0.043, 0.087, 0.083, -0.017],
            [0.064, 0.069, 0.069, -0.027],
            [0.076, 0.049, 0.051, -0.037],
            [0.082, 0.021, 0.022, -0.045],
            [0.084, 0.002, 0.002, -0.049],
          ]);
          const surface = ([y, w, d, offset], u) => {
            const t = u * 2 * pi;
            if (sasuke) {
              const flare = smooth((0.045 - y) / 0.177);
              const turn = t + (s < 0 ? pi : 0);
              const outside = Math.sin(t);
              const under = smooth((-outside - 0.12) / 0.88);
              const crease =
                1 + flare * (0.034 * Math.cos(t * 5 + y * 16) + 0.019 * Math.cos(t * 3 - y * 9));
              const cuff = smooth((-y - 0.175) / 0.02) * 0.006;
              const tug = under * 0.009 * Math.sin(17 * y + 4 * t);
              const x = (w * crease + cuff + tug) * Math.sin(turn) + s * offset;
              return [
                x,
                y -
                  0.013 * outside * flare +
                  0.008 * flare * Math.sin(2 * t + y * 11) +
                  under * flare * 0.017,
                (d * crease + cuff + tug) * Math.cos(turn),
              ];
            }
            // Taper the underside into the shoulder seam so the sleeve cap
            // stays under the green lining as the arm rises.
            const gather = smooth((0.034 - y) / 0.131);
            const fold = 1 + gather * (0.061 * Math.cos(t * 4 + 9 * y) - 0.032 * Math.sin(7 * t));
            const x = s * w * fold * Math.sin(t) + offset;
            const tuck = Math.max(0, -x - 0.023) * smooth((y + 0.054) / 0.096);
            return [
              s * (x + 0.82 * tuck) * (1 + 0.1 * gather),
              y - s * 0.024 * Math.sin(t) * gather + 0.011 * gather * Math.sin(3 * t),
              d * fold * Math.cos(t) * (1 + 0.082 * gather),
            ];
          };
          if (sasuke)
            for (const row of sleeveRows) {
              if (row[0] < 0) row[0] *= 1.3;
              row[1] *= 0.855 + 0.092 * smooth((-row[0] - 0.11) / 0.097);
              row[2] *= 0.88 + 0.07 * smooth((-row[0] - 0.11) / 0.097);
            }
          tailor.sheet(
            shoulder,
            sasuke ? ash : white,
            sasuke ? 0x555973 : 0x807995,
            sleeveRows,
            sasuke ? 40 : 32,
            surface,
            true,
            ([y]) => 364 + (145 * (0.084 - y)) / (sasuke ? 0.289 : 0.241),
            sasuke ? 'open shirt' : 'coat',
          );
          cord(
            shoulder,
            0x363344,
            Array.from({ length: 17 }, (_, k) => surface(sleeveRows[0], k / 16)),
            sasuke ? 0.0019 : 0.00112,
            0,
          );
          if (!sasuke) {
            egg(upper, scarlet, 0.048 * s, -0.181, -0.031, 0.004, 0.025, 0.026);
            const spiral = [];
            for (let k = 0; k < 22; k++) {
              const t = k * 0.45,
                r = 0.002 + k * 0.00104;
              spiral.push([s * 0.052, -0.181 + r * Math.cos(t), -0.031 + r * Math.sin(t)]);
            }
            cord(upper, wine, spiral, 0.0024, 0);
          }
        }
      }
      // Feet, sole, instep and an open-toed shinobi sandal or Whis's spats.
      cut(
        foot,
        ink,
        [
          [-0.08, 0.053, 0.116, 0, 0.042],
          [-0.073, 0.064, 0.13, 0, 0.042],
          [-0.049, 0.066, 0.131, 0, 0.042],
        ],
        0.002,
        0.75,
      );
      cut(
        foot,
        sasuke ? ivory : id ? charcoal : shadow,
        [
          [-0.053, 0.065, id ? 0.126 : 0.092, 0, 0.03],
          [-0.029, 0.064, id ? 0.122 : 0.088, 0, 0.025],
          [-0.008, 0.06, 0.092, 0, 0.021],
          [0.033, 0.052, 0.064, 0, 0],
          [0.082, 0.048, 0.053, 0, 0],
        ],
        0.002,
        0.74,
      );
      if (id) {
        cut(
          foot,
          pearl,
          [
            [-0.027, 0.062, 0.099, 0, 0.017],
            [0.018, 0.06, 0.073],
            [0.131, 0.056, 0.058],
            [0.149, 0.063, 0.06],
          ],
          0.002,
          0.75,
          20,
          null,
          'spat',
        );
        cut(
          foot,
          gold,
          [
            [0.131, 0.058, 0.06],
            [0.144, 0.064, 0.062],
          ],
          0.001,
        );
      } else {
        const flesh = cloak === 'paths' ? 0xdceae4 : sasuke ? ivory : skin[0];
        egg(foot, flesh, 0, -0.031, 0.121, 0.057, 0.021, 0.036, 0.0008);
        for (const [offset, z, w, h] of [
          [-0.039, 0.14, 0.017, 0.018],
          [-0.012, 0.14, 0.013, 0.016],
          [0.011, 0.136, 0.012, 0.015],
          [0.032, 0.13, 0.011, 0.014],
          [0.05, 0.123, 0.009, 0.012],
        ]) {
          egg(foot, flesh, s * offset, -0.049 + h, z, w, h, 0.032, 0.00094);
          egg(
            foot,
            sasuke ? 0xffede4 : 0xffdbc7,
            s * offset,
            -0.05 + h * 1.89,
            z + 0.014,
            w * 0.59,
            0.0013,
            0.009,
            0.00033,
          );
        }
        if (sasuke) {
          cut(
            foot,
            0x434c64,
            [
              [-0.046, 0.069, 0.034, 0, 0.098],
              [-0.017, 0.067, 0.036, 0, 0.094],
              [0.006, 0.053, 0.034, 0, 0.086],
              [0.014, 0.017, 0.028, 0, 0.081],
            ],
            0.0016,
            0.73,
          );
          cut(
            foot,
            0x434c64,
            [
              [-0.046, 0.065, 0.06, 0, -0.023],
              [0.029, 0.056, 0.055, 0, -0.015],
              [0.069, 0.053, 0.058],
              [0.086, 0.051, 0.055],
            ],
            0.0018,
            0.76,
          );
          egg(foot, 0x3f495f, 0, 0.04, 0, 0.056, 0.062, 0.061, 0.0011);
          continue;
        }
        cut(
          foot,
          0x1e304a,
          [
            [-0.037, 0.07, 0.09, 0, 0.025],
            [-0.012, 0.065, 0.087, 0, 0.023],
            [0.036, 0.056, 0.06, 0, 0.004],
          ],
          0.002,
          0.66,
          20,
          null,
          'spat',
        );
        cut(
          foot,
          navy,
          [
            [0.037, 0.056, 0.062],
            [0.084, 0.055, 0.055],
          ],
          0.002,
        );
      }
    }
  }

  function minatoVest(bones, tailor) {
    const { cut, egg, cord } = tailor;
    const chest = bones.chest,
      hips = bones.hips;
    const torso = [chest, hips, (y) => smooth((-y - 0.098) / 0.218)];
    cut(hips, navy, [
      [-0.114, 0.115, 0.067],
      [-0.066, 0.17, 0.105],
      [0.045, 0.17, 0.106],
      [0.117, 0.132, 0.088],
    ]);
    cut(
      hips,
      shadow,
      [
        [0.018, 0.171, 0.112],
        [0.07, 0.163, 0.108],
      ],
      0.003,
    );
    cut(
      chest,
      shadow,
      [
        [-0.098, 0.141, 0.098],
        [0.07, 0.124, 0.094],
        [0.183, 0.115, 0.085],
        [0.226, 0.086, 0.08],
        [0.288, 0.071, 0.071],
      ],
      0.0014,
      1,
      32,
      (v, t, j) => {
        if (j === 4) v.y -= 0.036 * Math.max(0, Math.cos(t + 0.17));
      },
    );
    cut(
      chest,
      skin[0],
      [
        [0.219, 0.069, 0.064],
        [0.32, 0.056, 0.06],
        [0.38, 0.063, 0.068],
      ],
      0.0015,
    );
    cut(
      torso,
      sage,
      [
        [-0.286, 0.17, 0.122],
        [-0.265, 0.183, 0.129],
        [-0.243, 0.176, 0.124],
        [-0.212, 0.172, 0.118],
        [-0.161, 0.167, 0.114],
        [-0.1, 0.168, 0.117],
        [0.008, 0.16, 0.13],
        [0.091, 0.15, 0.129],
        [0.166, 0.145, 0.103],
        [0.201, 0.157, 0.095],
        [0.222, 0.094, 0.083],
      ],
      0.0035,
      0.8,
      24,
      null,
      'vest',
    );
    cut(
      torso,
      fern,
      [
        [-0.268, 0.183, 0.131],
        [-0.252, 0.182, 0.13],
      ],
      0.001,
      0.8,
    );
    // Quilted vertical pouches with pressed folds, button straps and front zip.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const x = s * (0.036 + i * 0.046),
          z = 0.12 - 0.006 * i * i;
        cut(
          torso,
          0x76968a,
          [
            [-0.231, 0.021, 0.012, x, z],
            [-0.217, 0.024, 0.018, x, z],
            [-0.124, 0.024, 0.017, x, z],
            [-0.112, 0.023, 0.012, x, z],
          ],
          0.002,
          0.41,
          12,
          null,
          'leather',
        );
        cut(
          torso,
          0x89aa98,
          [
            [-0.153, 0.024, 0.016, x, z + 0.009],
            [-0.121, 0.025, 0.019, x, z + 0.008],
          ],
          0.0014,
          0.32,
          12,
        );
        egg(torso, fern, x, -0.145, z + 0.026, 0.005, 0.005, 0.003, 0.0008);
      }
    }
    cord(
      torso,
      0x9cafc0,
      [
        [0, -0.265, 0.132],
        [0, -0.212, 0.12],
        [0, -0.161, 0.116],
        [0, -0.1, 0.119],
        [0, 0.008, 0.132],
        [0, 0.091, 0.131],
        [0, 0.166, 0.105],
        [0, 0.201, 0.096],
        [0, 0.222, 0.084],
      ],
      0.0053,
      0.0006,
    );
    // The front opening, lapels and high collar are a continuous shell.
    // The leading edges flare out at the cheek and turn in to the clasp.
    const facing = profile([
      [-0.337, 0.211, 0.182, 0.655, 0, 0],
      [-0.284, 0.2, 0.183, 0.595, 0, 0],
      [-0.22, 0.195, 0.187, 0.485, 0, 0],
      [-0.128, 0.19, 0.182, 0.434, 0, 0],
      [-0.047, 0.194, 0.175, 0.4, 0, 0],
      [0.041, 0.202, 0.178, 0.37, 0, 0],
      [0.106, 0.209, 0.18, 0.336, 0, 0],
      [0.151, 0.213, 0.173, 0.356, 0, 0],
      [0.183, 0.211, 0.161, 0.416, 0, 0],
      [0.205, 0.201, 0.155, 0.493, 0.009, -0.001],
      [0.227, 0.185, 0.151, 0.625, 0.018, -0.002],
      [0.251, 0.177, 0.155, 0.782, 0.023, -0.005],
      [0.278, 0.178, 0.157, 0.901, 0.031, -0.009],
      [0.307, 0.187, 0.166, 0.969, 0.038, -0.012],
      [0.335, 0.198, 0.173, 1.034, 0.046, -0.013],
    ]);
    function shape([y, w, d, open, drop, z], u) {
      const angle = open + u * (2 * pi - 2 * open);
      const front = Math.cos(angle);
      const fold = 1 + 0.025 * Math.sin(angle * 5 + y * 11) * smooth((0.14 - y) / 0.4);
      return [
        w * Math.sin(angle) * fold,
        y - (drop * (1 + front)) / (1 + Math.cos(open)),
        z + d * front * fold * (front < 0 ? 0.87 + 0.13 * smooth((y - 0.16) / 0.09) : 1),
      ];
    }
    // The lapels below the collar belong to the dynamic coat. Both
    // meshes share an identical row at the base of the collar.
    const neck = facing.findIndex((row) => row[0] >= 0.205 - 1e-6);
    tailor.sheet(
      torso,
      white,
      0x645979,
      facing.slice(neck),
      56,
      shape,
      true,
      ([y]) => 3 + (352 * (0.335 - y)) / 0.672,
      'coat',
    );
    const outer = facing[facing.length - 1];
    cord(
      chest,
      0x3d344a,
      Array.from({ length: 26 }, (_, i) => shape(outer, i / 25)),
      0.00123,
      0,
    );
    for (const side of [0, 1]) {
      cord(
        torso,
        0x53495c,
        facing.filter((_, i) => !(i % 3)).map((row) => shape(row, side)),
        0.00094,
        0,
      );
      // Two small, tapering tension seams radiate from each fastening.
      for (const direction of [1, -1]) {
        const points = [];
        for (let i = 0; i <= 6; i++) {
          const row = facing[18 + i * direction],
            t = (i / 6) * 0.084;
          const q = shape(row, side === 0 ? t : 1 - t);
          q[2] += 0.00035;
          points.push(q);
        }
        cord(torso, 0x8a8090, points, 0.00059, 0);
      }
    }
    // Shorter green stand collar inside the white coat.
    const vestCollar = profile([
      [0.151, 0.141, 0.108, 0.33, 0, 0],
      [0.209, 0.126, 0.116, 0.54, 0.014, 0],
      [0.254, 0.133, 0.128, 0.752, 0.03, -0.005],
      [0.303, 0.151, 0.139, 0.891, 0.04, -0.009],
    ]);
    tailor.sheet(chest, 0x7d9b91, 0x4c655f, vestCollar, 34, shape, true);
    for (const side of [0, 1]) {
      cord(
        chest,
        0x314044,
        vestCollar.map((row) => shape(row, side)),
        0.00077,
        0,
      );
    }
    cord(
      chest,
      0x263646,
      Array.from({ length: 22 }, (_, i) => shape(vestCollar[vestCollar.length - 1], i / 21)),
      0.0011,
      0,
    );
    for (const s of [-1, 1]) {
      egg(chest, 0x7f2133, s * 0.071, 0.108, 0.17, 0.0092, 0.009, 0.005, 0.00085);
      egg(chest, 0xc84b55, s * 0.071, 0.109, 0.174, 0.0077, 0.0075, 0.0038, 0.00045);
    }
    cord(
      chest,
      0xbb3d4b,
      [
        [-0.071, 0.108, 0.174],
        [-0.041, 0.101, 0.174],
        [0, 0.098, 0.174],
        [0.041, 0.101, 0.174],
        [0.071, 0.108, 0.174],
      ],
      0.004,
      0.00073,
    );
    return (row, u) => {
      const data = facing[Math.round(neck * (1 - row / 13))];
      const [x, y, z] = shape(data, u);
      return { x, y: y + 0.33, z, weight: 1 - smooth((-y - 0.098) / 0.218) };
    };
  }

  function whisRobe(bones, tailor) {
    const { cut, hoop, egg, rod } = tailor;
    const chest = bones.chest,
      hips = bones.hips;
    const torso = [chest, hips, (y) => smooth((-y - 0.106) / 0.22)];
    cut(hips, berry, [
      [-0.115, 0.164, 0.101],
      [-0.027, 0.18, 0.117],
      [0.055, 0.162, 0.115],
      [0.104, 0.132, 0.098],
    ]);
    cut(torso, berry, [
      [-0.342, 0.167, 0.121],
      [-0.247, 0.143, 0.098],
      [-0.166, 0.118, 0.089],
      [-0.08, 0.126, 0.091],
      [0.07, 0.167, 0.099],
      [0.199, 0.177, 0.094],
      [0.227, 0.098, 0.081],
      [0.285, 0.082, 0.078],
    ]);
    cut(
      chest,
      skin[1],
      [
        [0.239, 0.064, 0.057],
        [0.323, 0.062, 0.06],
        [0.384, 0.074, 0.07],
      ],
      0.002,
    );
    // Four folds in a sash, extending round the back under the tabard.
    for (let i = 0; i < 4; i++) {
      const h = -0.233 + i * 0.027,
        rx = 0.158 - i * 0.002;
      cut(
        torso,
        i % 2 ? 0x1a9dd0 : lapis,
        [
          [h - 0.013, rx, 0.113],
          [h, rx + 0.008, 0.117],
          [h + 0.015, rx, 0.114],
        ],
        0.0018,
        1,
        24,
        null,
        'sash',
      );
    }
    // The flat black shoulders extend to raised wing tips, with white epaulette edges.
    const yoke = [
      [-0.151, 0.139, 0.112],
      [-0.091, 0.139, 0.117],
      [0.014, 0.165, 0.12],
      [0.12, 0.237, 0.118],
      [0.166, 0.269, 0.11],
      [0.195, 0.304, 0.097],
      [0.23, 0.333, 0.087],
      [0.231, 0.095, 0.089],
    ];
    const flare = (p, t) => {
      p.y += Math.max(0, Math.abs(p.x) - 0.16) * 0.27;
      p.z -= 0.045 * smooth((Math.abs(p.x) - 0.19) / 0.14);
    };
    cut(torso, pearl, yoke, 0.003, 0.73, 32, flare);
    cut(
      torso,
      charcoal,
      yoke.map(([h, w, d]) => [h + 0.004, w - 0.017, d + 0.006]),
      0.002,
      0.72,
      32,
      flare,
      'tabard',
    );
    cut(
      chest,
      gold,
      [
        [0.17, 0.102, 0.108],
        [0.22, 0.142, 0.117],
        [0.24, 0.144, 0.111],
      ],
      0.002,
      1,
      24,
      null,
      'metal',
    );
    cut(
      chest,
      berry,
      [
        [0.218, 0.103, 0.095],
        [0.252, 0.086, 0.087],
        [0.278, 0.084, 0.078],
      ],
      0.002,
      1,
      24,
      null,
      'collar',
    );
    const bib = [
      [-0.27, 0.077, 0.13],
      [-0.166, 0.074, 0.127],
      [-0.088, 0.074, 0.127],
      [0.024, 0.079, 0.132],
      [0.162, 0.084, 0.132],
    ];
    cut(torso, gold, bib, 0.002, 0.25, 24, null, 'metal');
    cut(
      torso,
      charcoal,
      bib.map(([h, w, d]) => [h, w - 0.01, d + 0.004]),
      0.001,
      0.25,
      24,
      null,
      'tabard',
    );
    for (const s of [-1, 1]) {
      rod(chest, 0xff8a1f, [0, 0.043, s * 0.139], [0, 0.163, s * 0.139], 0.011, 0.01, 0.0017);
      // Gold borders on both sides of the mantle.
      const x = s * 0.266;
      egg(chest, gold, x, 0.201, 0, 0.019, 0.018, 0.088, 0.001);
    }
    hoop(chest, 0x409bd9, [0, 0.309, 0], 0.269, 0.017, pi * 0.663, 0, 0.0016);
    hoop(chest, sky, [0, 0.311, 0], 0.27, 0.0164, pi * 0.663, 0, 0);
    hoop(chest, 0xdcfeff, [0, 0.322, 0.005], 0.268, 0.006, pi * 0.663, 0, 0);
  }

  const leather = 0x424652;
  function freeHand(bones, { cut, egg }, angel, sword = false, itachi = false, glove = false) {
    const color = glove ? leather : sword ? ivory : angel ? skin[1] : 0xffc8a2;
    const sign = angel ? -1 : 1;
    const palm = angel ? bones.handR : bones.handL;
    cut(
      palm,
      color,
      [
        [-0.093, 0.017, 0.038],
        [-0.08, 0.024, 0.045],
        [-0.052, 0.027, 0.044],
        [-0.021, 0.028, 0.036],
        [0.008, 0.036, 0.032],
      ],
      0.002,
      0.7,
      20,
      null,
      'palm',
    );
    if (!angel)
      cut(
        palm,
        sword ? midnight : shadow,
        [
          [-0.024, 0.037, 0.037],
          [0.004, 0.041, 0.038],
        ],
        0.0015,
      );
    function link(bone, length, r) {
      cut(
        bone,
        color,
        [
          [-length - r * 0.69, r * 0.45],
          [-length, r * 0.85],
          [-length * 0.35, r],
          [0, r],
          [0.004, r * 0.84],
        ],
        0.00088,
        0.89,
        14,
      );
    }
    fingers.forEach((key, i) => {
      const radius = 0.0118 - i * 0.0005;
      link(bones[key], fingerLengths[i], radius);
      link(bones[key + 'Mid'], fingerLengths[i] * 0.67, radius * 0.94);
      link(bones[key + 'Tip'], fingerLengths[i] * 0.49, radius * 0.87);
      egg(
        bones[key + 'Tip'],
        glove ? leather : itachi ? 0x352337 : angel ? 0xe3ebff : 0xffc8a9,
        sign * radius * 0.79,
        -0.011,
        0,
        0.0018,
        0.007,
        0.0065,
        0.00038,
      );
    });
    egg(palm, color, sign * -0.018, -0.044, 0.024, 0.018, 0.028, 0.019, 0.001);
    link(bones.thumb, 0.039, 0.016);
    link(bones.thumbTip, 0.029, 0.013);
  }

  function animateGrip(bones, actor, time, dt, angel, seal = 0, openHand) {
    // Open at the windup. Sweep the fingertips together as force is released.
    const m = actor.mode;
    let open = 0.18 + 0.06 * Math.sin(time * 2.85);
    if (!angel && (m === 'idle' || m === 'run'))
      open = (actor.id === 2 ? 0.44 : 0.71) + 0.042 * Math.sin(time * 2.3);
    if (actor.move) {
      const contact = actor.contactTick ?? actor.move[0];
      const windup = 1 - smooth((actor.t - contact + 4) / 7);
      const gather = ['super', 'nova', 'finish', 'barrage'].includes(m);
      open = gather ? 0.94 - 0.28 * windup : 0.39 + 0.55 * windup;
      if (m === 'kick' || m === 'air') open = 0.88;
      if (m === 'tag') open = 1.06 - 0.77 * smooth((actor.t - 9) / 7);
    } else if (m === 'run') open = T.MathUtils.lerp(open, 0.89, actor[footwork]?.run ?? 1);
    else if (m === 'dash') open = 0.92;
    else if (m === 'hit' || m === 'jump' || m === 'down') open = 0.76;
    else if (m === 'guard') open = 0.04;
    if (m === 'charge' || seal) open = 0.91;
    if (actor.id === 3 && m === 'jab') open = 0.96;
    if (actor.id === 4) {
      if (m === 'absorb') open = 1.04 - 0.92 * smooth((actor.t - 10) / 5);
      if (m === 'chain' || m === 'cross') open = 0.04;
      if (m === 'nova') open = 0.99;
      if (actor.victory) open = 0.16;
    }
    const sign = angel ? -1 : 1;
    if (angel) {
      const palm = m === 'jab' || m === 'step';
      open = palm
        ? 1.04
        : m === 'hit' || m === 'down'
          ? 0.42
          : actor.move || actor.dodge
            ? 0.93
            : 0.74 + 0.05 * Math.sin(time * 1.78);
    }
    if (m === 'down' && actor.hp && actor.t > 27)
      open += (1.04 - open) * smooth((actor.t - 27) / 3) * (1 - smooth((actor.t - 35) / 5));
    // Match the fingers to a scripted grip on the same tick as the wrist.
    if (openHand != null) open = openHand;
    const relax = (angle, target, rate) =>
      dt < 0 || openHand != null
        ? target
        : T.MathUtils.damp(angle, target, m === 'tag' ? 44 : rate, dt);
    fingers.forEach((key, i) => {
      const base = bones[key],
        mid = bones[key + 'Mid'],
        tip = bones[key + 'Tip'];
      const curl = seal
        ? i < 2
          ? 0.015
          : 0.94
        : actor.portrait && angel && !actor.victory
          ? [0.025, 0.55, 0.66, 0.71][i]
          : Math.min(1, 1 - open + i * 0.034);
      base.rotation.x = relax(base.rotation.x, (i - 1.4) * open * 0.125, 21 - 1.6 * i);
      base.rotation.z = relax(base.rotation.z, sign * (-1.16 * curl), 25 - 1.5 * i);
      mid.rotation.z = relax(mid.rotation.z, sign * (-1.63 * curl), 20 - i);
      tip.rotation.z = relax(tip.rotation.z, sign * (-0.13 - 0.91 * curl), 18 - i);
    });
    const thumb = bones.thumb.rotation;
    thumb.x = relax(thumb.x, 0.29 - open, 24);
    thumb.z = relax(thumb.z, sign * (-0.51 - 0.22 * open), 21);
    bones.thumbTip.rotation.x = relax(bones.thumbTip.rotation.x, 0.92 - 0.75 * open, 19);
  }

  function kunaiGrip(bones, tailor, sword = false, glove = false) {
    const palm = bones.handR;
    const { cut, rod, cord, sheet, add } = tailor;
    const flesh = glove ? leather : sword ? ivory : 0xffc4a5,
      crease = glove ? ink : 0x83494c;
    // The hilt runs along local Z. The back of the hand bridges all four
    // knuckles and the distal phalanges close behind the grip.
    cut(
      palm,
      flesh,
      profile(
        [
          [-0.085, 0.013, 0.038, -0.021, 0.0],
          [-0.076, 0.018, 0.048, -0.022, 0.0],
          [-0.059, 0.021, 0.053, -0.021, 0.002],
          [-0.043, 0.031, 0.049, -0.012, 0.004],
          [-0.026, 0.036, 0.043, -0.005, 0.003],
          [-0.007, 0.037, 0.037, -0.002, 0.001],
          [0.011, 0.035, 0.034, 0, 0],
        ],
        2,
      ),
      0.0012,
      0.73,
      22,
    );
    // Each ring follows the centreline of one finger around the handle.
    // The two radii vary separately at joints, pads and fingertips.
    function finger(rows, tone, thickness) {
      const pos = [],
        index = [],
        tint = [],
        steps = 12;
      const side = new V(),
        up = new V(),
        forward = new V();
      let previous = null;
      for (let j = 0; j < rows.length; j++) {
        const [x, y, z, w, d] = rows[j];
        const prev = rows[Math.max(0, j - 1)],
          next = rows[Math.min(rows.length - 1, j + 1)];
        forward.set(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]).normalize();
        if (!previous) side.set(0, 0, -1);
        side.addScaledVector(forward, -side.dot(forward)).normalize();
        up.crossVectors(side, forward).normalize();
        previous = rows[j];
        for (let k = 0; k < steps; k++) {
          const angle = (2 * pi * k) / steps;
          const a = signed(Math.cos(angle), 0.72) * d,
            b = signed(Math.sin(angle), 0.72) * w;
          pos.push(x + a * up.x + b * side.x, y + a * up.y + b * side.y, z + a * up.z + b * side.z);
          const compressed = (k >= 8 && k <= 10 && j < 7) || (k === 11 && j < 4);
          if (compressed) tint.push(0.48, 0.22, 0.25);
          else if (k === 3 && j < 8) tint.push(0.77, 0.61, 0.58);
          else tint.push(1, 1, 1);
          if (j) {
            const i = (j - 1) * steps + k,
              n = (j - 1) * steps + ((k + 1) % steps);
            index.push(i, n, i + steps, n, n + steps, i + steps);
          }
        }
      }
      const end = (rows.length - 1) * steps;
      for (let i = 1; i < steps - 1; i++) index.push(0, i + 1, i, end, end + i, end + i + 1);
      const mesh = new T.BufferGeometry();
      mesh.setIndex(index);
      mesh.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      mesh.setAttribute('tailorTint', new T.Float32BufferAttribute(tint, 3));
      mesh.computeVertexNormals();
      add(palm, mesh, tone, thickness);
    }
    const knuckles = [
      [0.039, 0.0133, -0.032, 0.032, -0.083, -0.107],
      [0.011, 0.0143, -0.036, 0.034, -0.081, -0.112],
      [-0.016, 0.0136, -0.034, 0.031, -0.078, -0.109],
      [-0.04, 0.0117, -0.027, 0.021, -0.069, -0.099],
    ];
    for (const [i, [z, r, top, end, at, reach]] of knuckles.entries()) {
      const taper = 1 - i * 0.058;
      const tilt = 0.0045 - i * 0.001;
      finger(
        [
          [-0.024, -0.039, z - 0.003, 0.003, 0.003],
          [top + 0.002, -0.055, z, r * 0.89, 0.01 * taper],
          [top, at + 0.009, z + tilt, r, 0.012 * taper],
          [top + 0.003, at, z + tilt, r, 0.0125 * taper],
          [top + 0.014, reach + 0.006, z + 0.006, r * 0.87, 0.011 * taper],
          [-0.005, reach, z, r * 0.99, 0.011 * taper],
          [0.004, reach + 0.001, z + 0.001, r * 0.98, 0.011 * taper],
          [end - 0.006, reach + 0.009, z - 0.004, r * 0.88, 0.0108 * taper],
          [end, reach + 0.015, z - 0.004, r * 0.92, 0.0105 * taper],
          [end + 0.002, -0.08, z - 0.003, r * 0.91, 0.01 * taper],
          [end, -0.064, z, r * 0.8, 0.009 * taper],
          [end - 0.008, -0.054, z, 0.002, 0.002],
        ],
        flesh,
        0.0011,
      );
      // Tapering lines between the fingers, fading out over the knuckles.
      if (i < 3) {
        const jointZ = z - r;
        cord(
          palm,
          crease,
          [
            [top + 0.006, at - 0.003, jointZ + tilt],
            [top + 0.015, reach - 0.001, jointZ + 0.003],
            [-0.004, reach - 0.009, jointZ],
            [0.008, reach - 0.007, jointZ - 0.002],
            [end - 0.004, reach + 0.002, jointZ - 0.004],
            [end + 0.004, reach + 0.014, jointZ - 0.003],
          ],
          0.0007,
          0,
        );
      }
      rod(
        palm,
        glove ? leather : 0xbb7465,
        [-0.005, reach - 0.011 * taper, z + r * 0.63],
        [-0.003, reach - 0.011 * taper, z + 0.002],
        0.00042,
        0.00014,
        0,
      );
      // Nail plates turn away beneath the curled tips.
      cut(
        palm,
        glove ? leather : 0xffd2b7,
        [
          [-0.078, 0.001, r * 0.38, end + 0.011 * taper, z - 0.003],
          [-0.073, 0.0015, r * 0.56, end + 0.011 * taper, z - 0.002],
          [-0.066, 0.001, r * 0.5, end + 0.009 * taper, z],
        ],
        0.00038,
        0.78,
        10,
      );
    }
    // A small sliver of nail shows just below the index knuckle.
    cut(
      palm,
      glove ? leather : 0xffd5bc,
      [
        [-0.104, 0.003, 0.005, 0.03, 0.035],
        [-0.101, 0.0052, 0.007, 0.032, 0.035],
        [-0.098, 0.004, 0.006, 0.033, 0.035],
      ],
      0.00048,
      0.72,
      12,
    );
    // The thumb opposes the index finger at the blade side of the grip.
    finger(
      [
        [0.003, -0.017, 0.028, 0.006, 0.009],
        [0.007, -0.03, 0.041, 0.017, 0.018],
        [0.017, -0.043, 0.052, 0.016, 0.017],
        [0.028, -0.055, 0.058, 0.011, 0.014],
        [0.035, -0.066, 0.058, 0.011, 0.013],
        [0.042, -0.075, 0.056, 0.01, 0.012],
        [0.043, -0.08, 0.055, 0.009, 0.009],
        [0.043, -0.083, 0.054, 0.006, 0.007],
        [0.043, -0.084, 0.054, 0.001, 0.001],
      ],
      glove ? leather : 0xffbea0,
      0.00086,
    );
    cut(
      palm,
      glove ? leather : 0xffd9bb,
      [
        [-0.085, 0.004, 0.004, 0.043, 0.054],
        [-0.083, 0.005, 0.005, 0.043, 0.054],
        [-0.08, 0.006, 0.005, 0.043, 0.054],
      ],
      0.00029,
      0.83,
      12,
    );
    if (sword) return;
    // A single flared sleeve opening follows wrist pronation.
    const cuff = [palm, bones.foreArmR, (y) => smooth((y + 0.026) / 0.071)];
    const rings = profile(
      [
        [-0.039, 0.052, 0.058],
        [-0.033, 0.053, 0.059],
        [-0.026, 0.051, 0.056],
        [0.004, 0.047, 0.052],
        [0.029, 0.047, 0.05],
        [0.064, 0.052, 0.056],
      ],
      2,
    );
    const edge = ([y, w, d], u) => {
      const angle = u * pi * 2,
        fold = 1 + 0.023 * Math.sin(angle * 4 + 0.5);
      const inside = smooth((Math.sin(angle) + 0.23) * 2.2);
      return [
        w * fold * signed(Math.sin(angle), 0.78) * (1 - 0.37 * inside),
        y + 0.005 * Math.sin(angle * 3),
        d * fold * signed(Math.cos(angle), 0.78) * (1 - 0.24 * inside),
      ];
    };
    sheet(cuff, 0x393f68, 0x24223f, rings, 28, edge);
    cord(
      cuff,
      0x252038,
      Array.from({ length: 19 }, (_, k) => edge(rings[0], k / 18)),
      0.0011,
      0,
    );
  }

  function fists(id, bones, tailor) {
    const { egg, cut, rod } = tailor;
    freeHand(bones, tailor, id);
    if (!id) {
      kunaiGrip(bones, tailor);
      return;
    }
    {
      const s = 1;
      const palm = bones.handL;
      const c = skin[1];
      cut(
        palm,
        c,
        [
          [-0.095, 0.016, 0.038, 0.014 * s],
          [-0.082, 0.024, 0.045, 0.012 * s],
          [-0.061, 0.029, 0.046, 0.009 * s],
          [-0.048, 0.034, 0.044, 0.002 * s],
          [-0.023, 0.034, 0.034],
          [0.012, 0.036, 0.032],
        ],
        0.002,
        0.75,
        18,
        null,
        'palm',
      );
      for (let i = 0; i < 4; i++) {
        // Knuckles curl back into the palm.
        const z = 0.035 - i * 0.0235,
          h = -0.093 + (i === 3 ? 0.011 : i === 2 ? 0.003 : 0);
        const r = 0.0129 - i * 0.00048;
        cut(
          palm,
          c,
          [
            [h - 0.023, 0.017, r * 0.68, s * 0.001, z],
            [h - 0.017, 0.031, r * 0.98, s * 0.002, z],
            [h - 0.009, 0.033, r, s * 0.002, z],
            [h + 0.002, 0.031, r, s * 0.003, z],
            [h + 0.011, 0.013, r, s * 0.022, z],
            [h + 0.031, 0.009, r * 0.72, s * 0.023, z],
          ],
          0.0014,
          0.72,
          10,
        );
        cut(
          palm,
          c,
          [
            [h - 0.015, 0.01, r * 0.78, s * -0.026, z],
            [h - 0.009, 0.013, r, s * -0.028, z],
            [h + 0.009, 0.012, r, s * -0.03, z],
            [h + 0.025, 0.011, r * 0.91, s * -0.026, z],
            [h + 0.031, 0.006, r * 0.72, s * -0.02, z],
          ],
          0.0013,
          0.84,
          9,
        );
        if (i < 3)
          rod(
            palm,
            0x819fd9,
            [0.034 * s, h + 0.014, z - 0.01],
            [0.037 * s, h + 0.038, z - 0.008],
            0.0012,
            0.00025,
            0,
          );
      }
      egg(palm, c, -s * 0.031, -0.054, 0.032, 0.017, 0.031, 0.019, 0.0018, -s * 0.49);
      rod(palm, c, [-s * 0.04, -0.063, 0.037], [-s * 0.049, -0.079, 0.014], 0.016, 0.014, 0.001);
      egg(palm, c, -s * 0.049, -0.078, 0.012, 0.014, 0.014, 0.017, 0.001);
      egg(palm, 0xd9eaff, -s * 0.061, -0.077, 0.012, 0.0028, 0.008, 0.009, 0.00065);
    }
  }

  function weapon(id, bones) {
    const mount = new T.Group();
    mount.name = id ? 'Angelic staff' : 'Thunder kunai';
    mount.position.set(0, -0.07, 0.035);
    bones[id ? 'handL' : 'handR'].add(mount);
    const prop = atelier();
    const { cut, egg, hoop, rod } = prop;
    if (id) {
      cut(
        null,
        0x1d6bad,
        [
          [-0.866, 0.011],
          [-0.84, 0.014],
          [0.694, 0.014],
          [0.725, 0.018],
        ],
        0.0022,
        1,
        18,
        null,
        'metal',
      );
      rod(null, sky, [0, -0.842, 0.012], [0, 0.706, 0.012], 0.003, 0.003, 0);
      cut(
        null,
        gold,
        [
          [-0.944, 0.002],
          [-0.866, 0.018],
          [-0.837, 0.017],
        ],
        0.0018,
      );
      cut(
        null,
        gold,
        [
          [0.675, 0.018],
          [0.704, 0.021],
          [0.748, 0.024],
          [0.826, 0.036],
          [0.864, 0.055],
          [0.879, 0.052],
        ],
        0.002,
        1,
        28,
        null,
        'metal',
      );
      for (const y of [0.689, 0.71, 0.864]) {
        hoop(null, 0xffe895, [0, y, 0], y > 0.8 ? 0.054 : 0.02, 0.004, pi * 0.5, 0, 0.0009);
      }
      hoop(null, sky, [0, 0.98, 0], 0.113, 0.011, 0, 0.46, 0.002);
      hoop(null, 0xdcfdff, [0.002, 0.982, 0.006], 0.115, 0.005, 0, 0.46, 0);
      egg(null, 0x161537, 0, 0.98, 0, 0.071, 0.071, 0.071);
      egg(null, 0x394181, 0, 0.944, -0.001, 0.061, 0.035, 0.062, 0);
      for (const s of [-1, 1]) {
        egg(null, 0x6f7ace, s * 0.019, 0.94, s * 0.054, 0.025, 0.008, 0.009, 0, s * 0.33);
        egg(null, white, s * 0.041, 1.006, s * 0.052, 0.005, 0.005, 0.005, 0);
      }
      egg(null, 0x707a92, 0.024, 1.005, 0.053, 0.02, 0.024, 0.013, 0);
      egg(null, white, 0.025, 1.014, 0.055, 0.012, 0.014, 0.012, 0);
      egg(null, pearl, -0.034, 1.001, -0.053, 0.013, 0.017, 0.014, 0);
    } else {
      cut(
        null,
        ink,
        [
          [-0.117, 0.021],
          [-0.11, 0.023],
          [0.084, 0.023],
        ],
        0.0018,
        1,
        16,
      );
      cut(
        null,
        0xcaa363,
        [
          [-0.099, 0.024],
          [0.066, 0.024],
        ],
        0.001,
        1,
        24,
        null,
        'seal',
      );
      for (const y of [-0.108, -0.101, 0.068, 0.08])
        hoop(null, 0x5e6478, [0, y, 0], 0.023, 0.003, pi * 0.5, 0, 0.0005);
      hoop(null, 0x303047, [0, -0.143, 0], 0.033, 0.0095, 0, 0, 0.0012);
      hoop(null, 0x9297ab, [0, -0.143, 0.007], 0.032, 0.0024, 0, 0, 0);
      // The prongs have offset ridges. Separate polished and blued facets
      // keep the cutting edges readable as the kunai spins.
      function facet(a, b, c, tone, side) {
        const points = [...a, ...b, ...c];
        const facing = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
        g.setIndex(facing * side < 0 ? [0, 2, 1] : [0, 1, 2]);
        g.computeVertexNormals();
        prop.add(null, g, tone, 0);
      }
      const tip = [0, 0.305, 0];
      for (const face of [-1, 1]) {
        const keel = [0, 0.129, 0.019 * face];
        for (const s of [-1, 1]) {
          const base = [s * 0.018, 0.075, 0],
            corner = [s * 0.041, 0.133, 0];
          const inner = [s * 0.029, 0.135, 0.005 * face];
          const shine = s === face;
          facet(base, keel, [0, 0.075, 0.012 * face], 0x393951, face);
          facet(base, keel, corner, 0x41425c, face);
          facet(keel, inner, tip, shine ? 0xcbdbe7 : 0x42425d, face);
          facet(inner, corner, tip, shine ? 0xcbdbe7 : 0x42425d, face);
          facet(inner, corner, keel, 0x41425c, face);
          const elbow = [s * 0.073, 0.097, 0],
            wing = [s * 0.118, 0.176, 0];
          const joint = [s * 0.061, 0.132, 0],
            ridge = [s * 0.071, 0.116, 0.005 * face];
          facet(base, corner, ridge, 0x41425c, face);
          facet(base, elbow, ridge, 0x41425c, face);
          facet(corner, joint, ridge, 0xc2d3df, face);
          facet(ridge, joint, wing, 0xc2d3df, face);
          facet(elbow, wing, ridge, 0x41425c, face);
        }
      }
      for (const s of [-1, 1]) {
        rod(null, ink, [s * 0.018, 0.075, 0], [s * 0.073, 0.097, 0], 0.002, 0.002, 0);
        rod(null, ink, [s * 0.073, 0.097, 0], [s * 0.118, 0.176, 0], 0.002, 0.00045, 0);
        rod(null, 0xe7faff, [s * 0.041, 0.133, 0], tip, 0.00135, 0.00028, 0);
      }
      mount.rotation.x = pi * 0.45;
    }
    prop.finish(mount);
    return mount;
  }

  // Four corners, sweeping tails and tapered strokes for the hand-lettered
  // 四代目火影. Widen the upper characters to follow the UVs at the shoulders.
  function hokageLettering(ctx) {
    ctx.save();
    ctx.translate(512, 81);
    ctx.fillStyle = '#b81228';
    function brush(...points) {
      const other = [];
      ctx.beginPath();
      points.forEach(([x, y, weight], i) => {
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(points.length - 1, i + 1)];
        const d = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const dx = Math.sin(d) * weight * 0.5;
        const dy = -Math.cos(d) * weight * 0.5;
        ctx.lineTo(x + dx, y + dy);
        other.push([x - dx, y - dy]);
      });
      for (let i = other.length - 1; i >= 0; i--) ctx.lineTo(...other[i]);
      ctx.fill();
    }
    function panel(x, y, w, h, weight) {
      brush([x - 3, y - 2, 3], [x, y + 4, weight], [x + 4, y + h, weight], [x + 5, y + h + 6, 2]);
      brush(
        [x, y + 1, 3],
        [x + w - 6, y - 5, weight],
        [x + w, y - 2, weight],
        [x + w - 5, y + h, weight],
        [x + w - 8, y + h + 4, 1],
      );
      brush([x + 3, y + h, 4], [x + w * 0.67, y + h - 5, weight], [x + w - 4, y + h - 4, 4]);
    }
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate(Math.sin(i * 7) * 0.033);
      ctx.scale(1.73 - i * 0.19, 1);
      ctx.translate(-50, 0);
      if (i === 0) {
        panel(10, 20, 77, 62, 10);
        brush([36, 18, 8], [35, 37, 11], [27, 54, 8], [14, 66, 1]);
        brush([54, 16, 9], [52, 44, 8], [58, 51, 9], [72, 48, 7], [74, 36, 1]);
      } else if (i === 1) {
        brush([34, 6, 11], [24, 26, 10], [12, 39, 7], [0, 48, 1]);
        brush([22, 29, 7], [23, 42, 11], [20, 84, 10], [18, 97, 1]);
        brush([26, 44, 2], [45, 40, 8], [80, 29, 9], [90, 29, 1]);
        brush([46, 6, 10], [52, 37, 11], [62, 64, 10], [77, 82, 11], [89, 88, 9], [92, 65, 1]);
        brush([67, 6, 2], [76, 12, 10], [83, 21, 3]);
      } else if (i === 2) {
        panel(22, 12, 55, 73, 10);
        brush([25, 36, 3], [56, 30, 8], [66, 31, 1]);
        brush([26, 59, 3], [55, 52, 8], [65, 54, 1]);
      } else if (i === 3) {
        brush([9, 27, 1], [21, 41, 11], [23, 52, 5]);
        brush([84, 18, 12], [72, 32, 8], [54, 45, 1]);
        brush([49, 5, 9], [46, 34, 13], [39, 55, 11], [26, 73, 8], [3, 89, 1]);
        brush([44, 41, 4], [63, 64, 10], [81, 79, 13], [99, 84, 1]);
      } else {
        panel(10, 9, 44, 25, 6);
        brush([14, 22, 3], [42, 16, 5]);
        brush([28, 34, 7], [34, 40, 7]);
        brush([3, 48, 2], [46, 41, 7], [59, 42, 1]);
        panel(12, 54, 39, 14, 6);
        brush([30, 68, 7], [30, 86, 8], [26, 92, 7], [17, 84, 1]);
        brush([19, 75, 8], [4, 87, 2]);
        brush([39, 73, 3], [51, 80, 7]);
        brush([87, 8, 10], [76, 20, 9], [56, 32, 1]);
        brush([91, 30, 10], [78, 44, 9], [55, 57, 1]);
        brush([95, 55, 11], [81, 73, 10], [63, 86, 7], [41, 95, 1]);
      }
      ctx.restore();
      ctx.translate(0, 108);
    }
    ctx.restore();
  }

  function clothMap(id) {
    const sheet = document.createElement('canvas');
    sheet.width = 1024;
    sheet.height = 1024;
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = id ? '#b11348' : '#fffce8';
    ctx.fillRect(0, 0, 1024, 1024);
    if (!id) {
      // Match the clasp seams and compressed folds painted on the sleeves.
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(paint.map.image, 6, 95, 500, 258, 0, 0, 1024, 462);
      ctx.globalCompositeOperation = 'source-over';
      // Individual tapering, three-pronged tongues along the hem.
      ctx.fillStyle = '#e92532';
      ctx.fillRect(0, 970, 1024, 54);
      for (let i = 0; i < 14; i++) {
        ctx.save();
        ctx.translate(i * 73.15, 1006);
        ctx.scale(1, 0.97 + 0.19 * Math.sin(i * 7.7));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -94);
        ctx.bezierCurveTo(7, -108, 6, -143, 15, -158);
        ctx.quadraticCurveTo(9, -125, 20, -117);
        ctx.bezierCurveTo(21, -171, 50, -188, 40, -243);
        ctx.bezierCurveTo(64, -195, 39, -152, 53, -127);
        ctx.quadraticCurveTo(62, -147, 59, -174);
        ctx.bezierCurveTo(75, -145, 58, -99, 74, -94);
        ctx.lineTo(74, 0);
        ctx.fill();
        ctx.fillStyle = '#b21531';
        ctx.fill(new Path2D('M0 -70 Q18 -89 14 -127 L19 -97 Q28 -78 44 -159 Q33 -78 2 -44Z'));
        ctx.fillStyle = '#ffebe1';
        ctx.fill(new Path2D('M28 -195 Q41 -217 36 -252 Q56 -222 28 -195'));
        ctx.restore();
      }
      hokageLettering(ctx);
    } else {
      // Split skirt panels and a long central tapered tabard with twin diamonds.
      for (const side of [-1, 1]) {
        ctx.save();
        if (side < 0) {
          ctx.translate(1024, 0);
          ctx.scale(-1, 1);
        }
        ctx.fillStyle = '#fff9ef';
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.lineTo(107, 0);
        ctx.lineTo(245, 1024);
        ctx.lineTo(0, 1024);
        ctx.fill();
        ctx.fillStyle = '#333041';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(88, 0);
        ctx.lineTo(229, 1024);
        ctx.lineTo(0, 1024);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#20132d';
      ctx.fillRect(428, 0, 168, 1024);
      ctx.fillStyle = '#ffcf45';
      ctx.fillRect(432, 0, 160, 1024);
      ctx.fillStyle = '#302e40';
      ctx.fillRect(444, 0, 136, 1024);
      for (const y of [287, 709]) {
        ctx.fillStyle = '#16152d';
        ctx.beginPath();
        ctx.moveTo(512, y - 112);
        ctx.lineTo(551, y + 2);
        ctx.lineTo(512, y + 109);
        ctx.lineTo(473, y + 2);
        ctx.fill();
        ctx.fillStyle = '#fffef7';
        ctx.beginPath();
        ctx.moveTo(512, y - 102);
        ctx.lineTo(547, y);
        ctx.lineTo(512, y + 98);
        ctx.lineTo(477, y);
        ctx.fill();
      }
    }
    // Broad, tapered valley shadows across the two layers of fabric, kept
    // away from the lettering in the middle of the back.
    for (const side of [-1, 1]) {
      ctx.save();
      if (side < 0) {
        ctx.translate(1024, 0);
        ctx.scale(-1, 1);
      }
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = id ? '#c3bbd7' : '#d8daec';
      ctx.fill(
        new Path2D(
          'M0 0 L111 0 Q69 131 52 315 L85 276 Q8 707 25 1024 L0 1024Z M239 0 Q189 102 151 428 Q193 150 290 0Z M123 1024 Q201 860 233 475 Q234 726 198 847 L240 805 198 1024Z M300 0 Q305 119 365 254 Q331 128 330 0Z',
        ),
      );
      ctx.fillStyle = id ? '#9fa0bc' : '#b5b3cc';
      ctx.fill(
        new Path2D(
          'M0 0 H47 Q5 96 0 558Z M154 1024 Q191 956 212 751 L175 1024Z M302 0 Q321 141 356 207 Q312 34 325 0Z',
        ),
      );
      ctx.fillStyle = '#767896';
      ctx.fill(
        new Path2D('M17 0 Q34 160 9 405 L7 4Z M168 1024 L194 896 177 1024Z M297 4 L315 95 305 1Z'),
      );
      if (!id) {
        // Pull the outer panels into the back yoke. Leave a clear column
        // for the lettering and a few short brush accents above the flames.
        ctx.fillStyle = '#dee0ed';
        ctx.fill(
          new Path2D(
            'M51 0H135Q49 281 69 562L56 399 34 478Q43 167 51 0Z M360 37 Q354 120 392 239 L403 293 Q385 156 381 78Z M303 1024 L322 937 312 955 Q362 807 365 653 Q374 825 341 966 L349 940 342 1024Z M10 785 Q35 632 103 518 L81 587 111 551 Q62 601 10 785Z',
          ),
        );
        ctx.fillStyle = '#acadc4';
        ctx.fill(
          new Path2D(
            'M96 0L138 0Q79 126 69 318Q70 109 96 0Z M282 65 Q218 204 218 294 Q231 207 282 65Z M337 923 Q355 870 360 782 L348 883Z M66 605 Q48 624 24 721Z',
          ),
        );
        ctx.fillStyle = '#84859e';
        ctx.fill(
          new Path2D(
            'M100 0H109L85 99Z M14 411Q17 585 11 734Z M360 190L378 246 375 233Z M333 977L322 1024H325Z M266 551Q253 614 231 658Q247 635 266 551Z',
          ),
        );
      }
      ctx.restore();
    }
    ctx.strokeStyle = '#1e172a';
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, 1024, 1024);
    ctx.strokeStyle = id ? '#2b182b8c' : '#5d183064';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(10, 0, 1004, 1009);
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }

  // Distance to the closest point on a bone, measured in pelvis space.
  // Keep a margin for the outline and the facets between cloth samples.
  const capsuleAxis = new V(),
    capsuleGap = new V();
  function deflect(p, a, b, inverseLengthSq, radius) {
    capsuleAxis.subVectors(b, a);
    capsuleGap.subVectors(p, a);
    const t = T.MathUtils.clamp(capsuleGap.dot(capsuleAxis) * inverseLengthSq, 0, 1);
    capsuleGap.addScaledVector(capsuleAxis, -t);
    const d2 = capsuleGap.lengthSq();
    if (d2 < radius * radius) p.addScaledVector(capsuleGap, radius / Math.sqrt(d2 + 1e-8) - 1);
  }
  // Shorter panels have a sewn waistband. Only their free edge can lag
  // behind a pivot or catch a sideways gust. Integrate in small substeps
  // so slow motion, hit stops and 120 Hz displays all keep the same weight.
  function fabricSwing(hips, stiffness) {
    const forward = new V();
    let lastYaw = 0,
      lastX = 0,
      lastZ = 0,
      turn = 0,
      spin = 0,
      drag = 0,
      sway = 0;
    return function advance(dt, reset) {
      const root = hips.parent;
      forward.set(0, 0, 1).applyQuaternion(hips.quaternion);
      const yaw = root.rotation.y + Math.atan2(forward.x, forward.z);
      const delta = yaw - lastYaw;
      const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
      const side =
        (root.position.x - lastX) * Math.cos(yaw) - (root.position.z - lastZ) * Math.sin(yaw);
      lastYaw = yaw;
      lastX = root.position.x;
      lastZ = root.position.z;
      if (reset) spin = turn = sway = drag = 0;
      else if (dt > 0) {
        const steps = Math.ceil(dt * 120 - 1e-8);
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          turn = T.MathUtils.clamp(turn - angle / steps, -0.82, 0.82);
          spin -= stiffness * (stiffness * turn + spin * 1.27) * h;
          turn += spin * h;
          drag = T.MathUtils.clamp(drag - side / steps, -0.12, 0.12);
          sway -= stiffness * (stiffness * drag + 1.35 * sway) * h;
          drag += sway * h;
        }
      }
      return { turn, drag };
    };
  }
  // Each horizontal band has its own lag. The stiff yoke follows the
  // shoulders, while the flame border can swing past the body and settle.
  // The dynamics are measured in metres and seconds, independent of draw rate.
  function mantleMotion(bones, height) {
    const { hips, chest } = bones;
    const root = hips.parent;
    const position = new V(),
      forward = new V();
    const layers = Array.from({ length: height + 1 }, (_, j) => ({
      frequency: 26 - (17 * j) / height,
      flow: 0,
      flowV: 0,
      sway: 0,
      swayV: 0,
      twist: 0,
      twistV: 0,
    }));
    const leg = (thigh, shin) => ({
      thigh,
      shin,
      knee: new V(),
      ankle: new V(),
      lastKnee: new V(),
    });
    const legs = [leg(bones.thighL, bones.shinL), leg(bones.thighR, bones.shinR)];
    const pouchTop = new V(),
      pouchEnd = new V();
    let lastWaist = 0,
      lastShoulder = 0,
      pulse = 0,
      blinking = false;
    const yaw = (bone) => {
      forward.set(0, 0, 1).applyQuaternion(bone.quaternion);
      return Math.atan2(forward.x, forward.z);
    };
    const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
    function advance(actor, speed, dt, reset) {
      const waist = root.rotation.y + yaw(hips);
      const shoulder = waist + yaw(chest);
      const inv = !reset && dt > 0 ? 1 / dt : 0;
      const side =
        (root.position.x - position.x) * Math.cos(waist) -
        (root.position.z - position.z) * Math.sin(waist);
      const velocity = Math.hypot(root.position.x - position.x, root.position.z - position.z) * inv;
      const updraft = actor.airborne
        ? 0.45 - 0.29 * Math.tanh((root.position.y - position.y) * inv * 0.38)
        : 0;
      const lateral = -0.23 * Math.tanh(0.34 * side * inv);
      const rotation = reset ? 0 : wrap(waist - lastWaist);
      const sweep = reset ? 0 : wrap(shoulder - lastShoulder);
      position.copy(root.position);
      lastWaist = waist;
      lastShoulder = shoulder;
      let kneeSpeed = 0;
      for (const limb of legs) {
        const { thigh, shin, knee, ankle, lastKnee } = limb;
        knee.copy(shin.position).applyQuaternion(thigh.quaternion).add(thigh.position);
        ankle
          .set(0, -0.42, 0)
          .applyQuaternion(shin.quaternion)
          .applyQuaternion(thigh.quaternion)
          .add(knee);
        kneeSpeed = Math.max(kneeSpeed, knee.distanceTo(lastKnee) * inv);
        lastKnee.copy(knee);
      }
      const pouch = bones.thighR;
      pouchTop.set(-0.097, -0.18, 0).applyQuaternion(pouch.quaternion).add(pouch.position);
      pouchEnd.set(-0.097, -0.315, 0).applyQuaternion(pouch.quaternion).add(pouch.position);
      // A blink or a sharp kick launches a wave down the back even when the
      // root stops moving immediately.
      pulse = reset ? 0 : pulse * Math.exp(-dt * 7);
      if ((actor.hidden && !blinking) || velocity > 17) pulse = 1.23;
      blinking = !!actor.hidden;
      const fan = Math.min(1, inv * (Math.abs(rotation) + 0.57 * Math.abs(sweep)) * 0.07);
      const lift = Math.max(
        speed,
        updraft,
        pulse,
        Math.min(0.88, velocity * 0.2),
        0.71 * fan,
        Math.min(0.67, kneeSpeed * 0.095),
      );
      const steps = Math.ceil(dt * 120 - 1e-8);
      const step = dt / (steps || 1);
      const amount = (0.68 * rotation + 0.32 * sweep) / (steps || 1);
      for (const row of layers) {
        if (reset) {
          row.flow = lift;
          row.sway = row.twist = row.flowV = row.swayV = row.twistV = 0;
          continue;
        }
        const k = row.frequency;
        for (let i = 0; i < steps; i++) {
          row.twist = T.MathUtils.clamp(row.twist - amount, -0.99, 0.99);
          row.twistV -= (k * row.twist + 1.21 * row.twistV) * k * step;
          row.twist += row.twistV * step;
          row.swayV += (k * (lateral - row.sway) - 1.39 * row.swayV) * k * step;
          row.sway += row.swayV * step;
          row.flowV += (k * (lift - row.flow) - 1.26 * row.flowV) * k * step;
          row.flow += row.flowV * step;
        }
      }
    }
    // Thighs and shins act as capsules in the same space as the cloth.
    function collide(p) {
      // Keep the sash clear of the body on torso twists.
      if (p.y < 0.22 && p.y > -0.12) {
        const distance = Math.max(1e-5, Math.hypot(p.x / 0.213, p.z / 0.152));
        if (distance < 1) {
          p.x /= distance;
          p.z /= distance;
        }
      }
      for (const { thigh, knee, ankle } of legs) {
        deflect(p, thigh.position, knee, 1 / 0.43 ** 2, 0.124);
        deflect(p, knee, ankle, 1 / 0.42 ** 2, 0.108);
      }
      deflect(p, pouchTop, pouchEnd, 1 / 0.135 ** 2, 0.079);
    }
    return { layers, advance, collide };
  }

  function garment(id, bones, pattern) {
    const W = id ? 64 : 56,
      H = 29,
      count = (W + 1) * (H + 1);
    const pos = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
    const uv = [],
      cols = [],
      triangles = [],
      weave = [];
    const geometry = new T.BufferGeometry();
    const mat = new T.MeshToonMaterial({
      map: clothMap(id),
      vertexColors: true,
      side: T.DoubleSide,
      gradientMap: ramp,
    });
    const cloth = new T.Mesh(geometry, mat);
    cloth.frustumCulled = false;
    cloth.castShadow = true;
    cloth.name = id ? 'Angel robe' : 'Fourth Hokage mantle';
    bones.hips.add(cloth);
    for (let j = 0; j <= H; j++) {
      const v = j / H;
      for (let i = 0; i <= W; i++) {
        const u = i / W,
          n = i + j * (W + 1);
        // The fitted torso flows directly into the free skirt. Shared
        // vertices prevent gaps when the pelvis and shoulders counterturn.
        const skirt = Math.max(0, (j - 13) / (H - 13));
        const fit = id ? null : pattern(Math.min(j, 13), u);
        const theta = id ? (2 * u - 1) * pi : (1 - 2 * u) * (1.76 - 0.33 * skirt);
        const x = Math.sin(theta),
          z = (id ? 1 : -1) * Math.cos(theta);
        const fold = Math.cos(theta * 9 + 2.7 * v) + 0.28 * Math.cos(theta * 16 - v * 2.1);
        const strength = id ? 0.92 + 0.08 * fold : 0.94 + 0.06 * fold;
        cols.push(strength, strength, Math.min(1, strength + 0.054));
        // Pack the back lettering into a constant physical width
        // through the waist. Transition to the wider flame border below.
        const centre = 1 - smooth((Math.abs(u - 0.5) - 0.078) / 0.205);
        const print = id ? u : u + (u - 0.5) * centre * (0.44 * (1 - skirt));
        uv.push(print, fit && !skirt ? 1 - (0.535 - fit.y) / 1.205 : 1 - v);
        weave.push({ x, z, v, theta, fold, fit, skirt });
        if (i && j) triangles.push(n - W - 2, n - 1, n, n - W - 2, n, n - W - 1);
      }
    }
    geometry.setAttribute('position', pos);
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    geometry.setIndex(triangles);

    const mantle = id ? null : mantleMotion(bones, H);
    const robe = id ? fabricSwing(bones.hips, 11.6) : null;
    const pinned = new T.Quaternion(),
      point = new V(),
      left = new V(),
      right = new V();
    const floorNormal = new V(),
      hipInverse = new T.Quaternion();
    const gaiters = [new V(), new V()];
    function topOfBoot(out, foot, shin, thigh) {
      out
        .set(0, 0.142, 0)
        .applyQuaternion(foot.quaternion)
        .add(foot.position)
        .applyQuaternion(shin.quaternion)
        .add(shin.position)
        .applyQuaternion(thigh.quaternion)
        .add(thigh.position);
    }
    const seamPoint = new V();
    let wind = 0,
      drift = 0,
      lastTime = 0,
      lastActor;
    function legCenter(out, thigh, shin, depth) {
      out.set(0, -Math.min(depth, 0.43), 0);
      if (depth > 0.43) out.add(point.set(0, 0.43 - depth, 0).applyQuaternion(shin.quaternion));
      return out.applyQuaternion(thigh.quaternion).add(thigh.position);
    }
    return function update(time, actor) {
      const yaw = bones.hips.parent.rotation.y;
      // A cutscene or costume preview has a posed root but no combat
      // coordinates. Treat missing history as zero movement on that axis.
      const dx = actor.lastX == null ? 0 : actor.x - actor.lastX;
      const dz = actor.lastZ == null ? 0 : actor.z - actor.lastZ;
      const sideSpeed = actor.hidden ? 0 : dx * Math.cos(yaw) - dz * Math.sin(yaw);
      const speed =
        actor.mode === 'dash'
          ? 1
          : actor.mode === 'run'
            ? 0.85 * (actor[footwork]?.speed ?? 0)
            : actor.airborne && id
              ? 0.52
              : Math.min(0.86, Math.hypot(actor.vx || 0, actor.vz || 0) * 0.055);
      const reset = actor !== lastActor || time < lastTime || time - lastTime > 0.25;
      const dt = reset ? 0 : time - lastTime;
      if (reset) {
        wind = speed;
        drift = 0;
      }
      animateGrip(bones, actor, time, reset ? -1 : dt, id);
      bendLiners(bones);
      if (mantle) {
        mantle.advance(actor, speed, dt, reset);
      } else {
        topOfBoot(gaiters[0], bones.footL, bones.shinL, bones.thighL);
        topOfBoot(gaiters[1], bones.footR, bones.shinR, bones.thighR);
        wind += (speed - wind) * (1 - Math.exp(-dt * (speed > wind ? 14 : 6)));
        drift += (-0.28 * Math.tanh(sideSpeed * 0.13) - drift) * (1 - Math.exp(-dt * 7));
      }
      lastTime = time;
      lastActor = actor;
      const swing = robe?.(dt, reset);
      const beat = time * 3.82;
      const root = bones.hips.parent;
      const floor = 0.022 - bones.hips.position.y - Math.max(0, root.position.y) / root.scale.y;
      floorNormal.set(0, 1, 0).applyQuaternion(hipInverse.copy(bones.hips.quaternion).invert());
      let depth = 0,
        layer,
        twistSin,
        twistCos,
        flow;
      for (let n = 0; n < count; n++) {
        const { x, z, v, theta, fold, fit, skirt } = weave[n];
        if (id) {
          if (n % (W + 1) === 0) {
            depth = 0.778 * v - 0.088;
            legCenter(left, bones.thighL, bones.shinL, Math.max(0, depth));
            legCenter(right, bones.thighR, bones.shinR, Math.max(0, depth));
          }
          const spread = Math.max(0.092, Math.abs(left.x - right.x) * 0.5);
          const flare = smooth(v / 0.195);
          const slack = v * v;
          const wave = Math.sin(beat * 1.48 - v * 6 + theta * 4);
          const ripple =
            (0.008 + 0.015 * v) * fold * flare +
            (0.003 + 0.011 * wind + 0.008 * Math.abs(swing.turn)) * wave * slack;
          const dx = spread + 0.058 + 0.052 * flare + 0.072 * v * v + ripple;
          const dz = 0.123 + 0.021 * flare + 0.066 * v * v + ripple;
          const lateral = x * 0.5 + 0.5;
          const sideWeight = smooth((Math.abs(x) - 0.52) / 0.48);
          const legZ = T.MathUtils.lerp(right.z, left.z, lateral);
          const nearLeg = smooth(0.5 + (left.z - right.z) * (z > 0 ? 6 : -6));
          const outside = T.MathUtils.lerp(right.z, left.z, nearLeg);
          const along = T.MathUtils.lerp(outside, legZ, sideWeight);
          const hemLift =
            depth +
            T.MathUtils.lerp(right.y, left.y, T.MathUtils.lerp(nearLeg, lateral, sideWeight));
          const raised =
            smooth((Math.max(left.z, right.z) - 0.058) / 0.16) *
            smooth((Math.max(left.y, right.y) + depth - 0.025) / 0.16);
          const turn = raised * smooth((z + 0.27) / 0.77);
          point.set(
            signed(x, 0.88) * dx +
              (left.x + right.x) * 0.5 +
              (drift * 0.18 + swing.drag * 0.53) * slack +
              z * dz * swing.turn * 0.56 * slack,
            -depth +
              v * v * 0.011 * Math.cos(beat + theta * 4) +
              flare * hemLift * 0.83 +
              turn * (0.105 + 0.15 * hemLift) +
              slack * (0.063 * Math.abs(swing.turn) + 0.02 * wind * wave),
            signed(z, 0.69) * dz +
              along -
              0.06 * slack * wind -
              turn * 0.135 -
              x * dx * swing.turn * 0.56 * slack,
          );
          if (v > 0.67) {
            for (const boot of gaiters) {
              const reach = 0.093 - point.distanceTo(boot);
              if (reach > 0) {
                point.x += x * reach;
                point.z += z * reach;
              }
            }
          }
        } else if (!skirt) {
          point.set(fit.x, fit.y, fit.z);
          if (fit.weight > 0) {
            pinned.identity().slerp(bones.chest.quaternion, fit.weight);
            point.sub(bones.chest.position).applyQuaternion(pinned).add(bones.chest.position);
          }
          if (fit.y < 0.048) mantle.collide(point);
        } else {
          if (n % (W + 1) === 0) {
            layer = mantle.layers[n / (W + 1)];
            const twist = 0.59 * layer.twist * skirt;
            twistSin = Math.sin(twist);
            twistCos = Math.cos(twist);
            flow = skirt * (0.164 + 0.81 * Math.min(1.06, layer.flow));
          }
          const flutter = Math.sin(beat * 2.6 + theta * 3 - v * 8);
          const drape = (0.004 + 0.019 * skirt) * fold + 0.03 * flutter * flow;
          const width = 0.341 + 0.094 * skirt + drape + 0.061 * flow;
          const back = 0.245 + 0.105 * skirt + drape;
          const height = -0.007 - 0.655 * skirt;
          const puff = flow * (0.55 + 0.11 * flutter + 0.19 * x * layer.twist);
          const across = x * width + 0.041 * flutter * flow + layer.sway;
          const trail = z * back - 0.167 - 0.55 * flow;
          const flare = 1 - (1 - skirt) ** 1.4;
          point.set(
            T.MathUtils.lerp(fit.x, across * twistCos + trail * twistSin, flare),
            height + skirt * (puff + 0.018 * Math.sin(theta * 5 + beat)),
            T.MathUtils.lerp(fit.z, trail * twistCos - across * twistSin, flare),
          );
          // The edge can trail a change of direction but cannot stretch
          // past the cut length of the fabric. Constrain each next row to
          // the row above it before sliding over the legs and pouch.
          seamPoint.fromBufferAttribute(pos, n - W - 1);
          point.sub(seamPoint).clampLength(0, 0.056).add(seamPoint);
          mantle.collide(point);
        }
        // Pool loose fabric along the floor during deep crouches and falls.
        const surface = floor + 0.012 * Math.cos(theta * 7);
        const lift = surface - point.dot(floorNormal);
        if (lift > 0) {
          point.x += 0.26 * x * lift;
          point.z -= 0.44 * lift * (1 - Math.abs(floorNormal.z));
          point.addScaledVector(floorNormal, surface - point.dot(floorNormal));
        }
        pos.setXYZ(n, point.x, point.y, point.z);
      }
      pos.needsUpdate = true;
      geometry.computeVertexNormals();
    };
  }

  // The high collar and open shirt form one continuous tailored shell.
  function sasukeShirt(bones, tailor) {
    const { cut, sheet, cord, rod, egg } = tailor;
    const { chest, hips } = bones;
    const torso = [chest, hips, (y) => smooth((-y - 0.082) / 0.198)];
    cut(hips, midnight, [
      [-0.131, 0.085, 0.061],
      [-0.088, 0.165, 0.101],
      [0.029, 0.176, 0.116],
      [0.112, 0.153, 0.098],
    ]);
    cut(
      chest,
      ivory,
      profile([
        [-0.086, 0.121, 0.088],
        [0.048, 0.138, 0.109],
        [0.141, 0.158, 0.103],
        [0.189, 0.154, 0.098],
        [0.22, 0.099, 0.078],
        [0.253, 0.059, 0.061],
        [0.356, 0.055, 0.064],
      ]),
      0.0012,
      1,
      26,
    );
    for (const s of [-1, 1]) {
      cord(
        chest,
        0x6d444b,
        [
          [s * 0.009, 0.147, 0.103],
          [s * 0.025, 0.156, 0.101],
          [s * 0.044, 0.161, 0.098],
          [s * 0.072, 0.169, 0.09],
        ],
        0.0014,
        0,
      );
      cord(
        chest,
        0xb1766d,
        [
          [s * 0.021, 0.155, 0.102],
          [s * 0.027, 0.177, 0.099],
          [s * 0.038, 0.219, 0.077],
          [s * 0.05, 0.249, 0.041],
        ],
        0.0013,
        0,
      );
    }
    const rows = profile([
      [-0.287, 0.167, 0.124, 0.002],
      [-0.226, 0.163, 0.124, 0.002],
      [-0.167, 0.172, 0.119, 0.003],
      [-0.145, 0.165, 0.121, 0.005],
      [-0.112, 0.172, 0.124, 0.005],
      [-0.089, 0.159, 0.117, 0.006],
      [-0.041, 0.162, 0.126, 0.006],
      [0.008, 0.17, 0.129, 0.008],
      [0.052, 0.18, 0.13, 0.113],
      [0.135, 0.196, 0.124, 0.311],
      [0.188, 0.213, 0.111, 0.428],
      [0.218, 0.207, 0.103, 0.496],
      [0.236, 0.185, 0.103, 0.564],
      [0.265, 0.14, 0.113, 0.635],
      [0.291, 0.144, 0.126, 0.664],
      [0.347, 0.155, 0.149, 0.674],
      [0.355, 0.153, 0.15, 0.679],
    ]);
    const blouse = ([y, w, d, gap], v) => {
      const t = gap + (2 * pi - 2 * gap) * v;
      const rise = smooth((y - 0.198) / 0.171);
      const angle = Math.cos(t);
      const twist = Math.sin(t * 3 + y * 17);
      const pinch = smooth((0.117 - y) / 0.163) * smooth((y + 0.225) / 0.11);
      const fold =
        1 +
        pinch * (0.041 * Math.sin(6 * t + y * 14) + 0.018 * twist) +
        rise * 0.04 * Math.sin(4 * t);
      const corner = Math.sign(angle) * Math.abs(angle) ** (1 - 0.22 * rise);
      return [
        w * Math.sin(t) * fold,
        y -
          rise * angle * (angle > 0 ? 0.074 : 0.004) -
          0.016 * Math.abs(Math.sin(t)) * smooth((y - 0.13) / 0.08) +
          0.018 * pinch * twist,
        d * corner * fold - 0.018 * rise,
      ];
    };
    sheet(torso, ash, 0x414966, rows, 72, blouse, true, ([y]) => 3 + (353 * (0.355 - y)) / 0.642);
    for (const s of [0, 1]) {
      cord(
        torso,
        0x242539,
        rows.map((row) => blouse(row, s)),
        0.00186,
        0,
      );
      cord(
        torso,
        0xc5cbe2,
        rows.map((row) => blouse(row, s ? 0.996 : 0.004)),
        0.00142,
        0,
      );
    }
    cord(
      chest,
      ink,
      Array.from({ length: 31 }, (_, i) => blouse(rows.at(-1), i / 30)),
      0.0019,
      0,
    );
    cord(
      chest,
      0xc8d1e1,
      Array.from({ length: 31 }, (_, i) => blouse(rows.at(-2), i / 30)),
      0.0014,
      0,
    );
    rod(chest, 0x393d54, [0, 0.021, 0.131], [0, -0.017, 0.131], 0.0064, 0.0041);
    egg(chest, 0xd7e2f2, 0, -0.014, 0.137, 0.004, 0.008, 0.001, 0.0005);

    // Fan badge conforming to the back instead of floating above it.
    const crest = (x, y, depth = 0) => {
      const hi = rows.findIndex((r) => r[0] > y),
        a = rows[hi - 1],
        b = rows[hi],
        v = (y - a[0]) / (b[0] - a[0]);
      const w = a[1] + v * (b[1] - a[1]),
        d = a[2] + v * (b[2] - a[2]);
      return [x, y, -d * Math.sqrt(1 - (x / w) ** 2) - depth - 0.002];
    };
    const radius = 0.063,
      cy = 0.112;
    for (const upper of [true, false]) {
      const tone = upper ? 0xb43241 : 0xfff7e6;
      sheet(
        chest,
        tone,
        tone,
        Array.from({ length: 13 }, (_, i) => i / 12),
        28,
        (v, u) => {
          const x = (2 * u - 1) * radius,
            h = Math.sqrt(Math.max(0, radius * radius - x * x));
          const edge = Math.min(h, 0.014 * (1 - (x / radius) ** 2));
          const line = -edge + (upper ? 0.003 : -0.003);
          return crest(x, cy + line * (1 - v) + (upper ? h : -h) * v);
        },
        true,
      );
    }
    const border = Array.from({ length: 43 }, (_, i) =>
      crest(radius * Math.sin((i * pi) / 21), cy + radius * Math.cos((i * pi) / 21), 0.001),
    );
    cord(chest, ink, border, 0.00165, 0);
    cord(
      chest,
      midnight,
      Array.from({ length: 15 }, (_, i) => {
        const x = i / 7 - 1;
        return crest(x * radius, cy - 0.014 * (1 - x * x), 0.001);
      }),
      0.0034,
      0,
    );
    sheet(
      chest,
      white,
      white,
      [0.004, 0.037, 0.063],
      4,
      (y, v) => crest((v - 0.5) * 0.022, y, 0.002),
      true,
    );
    for (const s of [-1, 1])
      cord(
        chest,
        ink,
        [
          crest(s * 0.012, 0.004, 0.003),
          crest(s * 0.012, 0.026, 0.003),
          crest(s * 0.012, 0.044, 0.003),
        ],
        0.0013,
        0,
      );
  }

  function sasukeBelt(bones, tailor) {
    const { add, cut, rod, cord } = tailor;
    const { hips } = bones;
    cut(
      hips,
      0x515a85,
      [
        [-0.045, 0.204, 0.155],
        [0.041, 0.198, 0.149],
        [0.13, 0.193, 0.144],
        [0.19, 0.208, 0.154],
      ],
      0.002,
      0.89,
      34,
      (p, t, j) => {
        if (j === 3) p.y -= 0.076 * Math.exp(-17 * (1 - Math.cos(t)));
      },
      'sash',
    );
    // A shallow three-ply helix modulates both the surface and its paint.
    function braid(anchor, path, r = 0.028, loop = false) {
      const spline = new T.CatmullRomCurve3(
        path.map((x) => new V(...x)),
        loop,
      );
      const len = spline.getLength();
      const turns = Math.max(1, Math.round(len / 0.156)),
        steps = turns * 18;
      const tube = new T.TubeGeometry(spline, steps, r, 12, loop);
      const { position, normal } = tube.attributes;
      const tint = [],
        pt = new V(),
        off = new V();
      for (let i = 0; i < position.count; i++) {
        const u = Math.floor(i / 13) / steps,
          v = (i % 13) / 12;
        const fiber = 0.5 + 0.5 * Math.cos(6 * pi * (v - turns * u));
        const groove = fiber ** 4,
          dark = 1 - 0.47 * groove;
        off.fromBufferAttribute(normal, i);
        pt.fromBufferAttribute(position, i).addScaledVector(off, r * (0.022 - 0.049 * groove));
        if (anchor === hips) pt.y += 0.042;
        position.setXYZ(i, pt.x, pt.y, pt.z);
        tint.push(dark, dark, dark);
      }
      tube.setAttribute('tailorTint', new T.Float32BufferAttribute(tint, 3));
      // Trace the seam around each ply. Keep its width below the outer ink line.
      for (let strand = 0; strand < 3; strand++) {
        const points = [];
        for (let step = 0; step <= steps; step++) {
          const phi = 2 * pi * (strand / 3 + (turns * step) / steps);
          const p = spline.getPointAt(step / steps);
          p.addScaledVector(tube.normals[step], -r * Math.cos(phi));
          p.addScaledVector(tube.binormals[step], r * Math.sin(phi));
          if (anchor === hips) p.y += 0.042;
          points.push(p);
        }
        add(
          anchor,
          new T.TubeGeometry(new T.CatmullRomCurve3(points), steps, 0.00112, 4),
          0x493258,
          0,
        );
      }
      add(anchor, tube, 0x8a75b1, 0.0019);
    }
    for (let j = 0; j < 2; j++) {
      const waist = Array.from({ length: 26 }, (_, k) => {
        const a = (2 * pi * k) / 26;
        return [
          0.207 * Math.sin(a),
          0.011 + j * 0.055 + 0.007 * Math.sin(2 * a),
          0.16 * Math.cos(a),
        ];
      });
      braid(hips, waist, 0.03, true);
    }
    braid(
      hips,
      [
        [-0.066, 0.02, 0.156],
        [-0.081, 0.059, 0.173],
        [-0.045, 0.097, 0.193],
        [0.011, 0.089, 0.194],
        [0.054, 0.054, 0.21],
        [0.049, -0.001, 0.21],
        [0.008, -0.035, 0.215],
        [-0.045, -0.026, 0.193],
      ],
      0.03,
      true,
    );
    braid(
      hips,
      [
        [0.062, 0.072, 0.162],
        [0.032, 0.071, 0.212],
        [-0.033, 0.036, 0.239],
        [-0.057, 0.005, 0.206],
        [-0.034, -0.034, 0.159],
      ],
      0.032,
    );
    for (const [i, s] of [
      [0, -1],
      [1, 1],
    ]) {
      const b = bones['tie' + i];
      const trail = [
        [0, 0, 0],
        [s * 0.062, -0.028, 0.029],
        [s * 0.117, -0.048, 0.069],
        [s * 0.196, -0.087, 0.127],
        [s * 0.214, -0.141, 0.143],
        [s * 0.218, -0.204 + i * 0.042, 0.158],
      ];
      braid(b, trail, 0.023);
      const end = trail.at(-1);
      for (let j = 0; j < 6; j++) {
        const a = (j * pi) / 3;
        const tip = [
          end[0] + 0.015 * Math.sin(a),
          end[1] - 0.012 - 0.009 * Math.cos(a * 3),
          end[2] + 0.015 * Math.cos(a),
        ];
        rod(b, 0x645485, end, tip, 0.007, 0.004, 0.0009);
      }
    }
    // Lacquered scabbard slung diagonally behind the rope.
    const onSling = (u) => [-0.215 + 0.495 * u, 0.326 - 0.665 * u, -0.142 - 0.111 * u];
    rod(hips, 0x192339, onSling(0), onSling(1), 0.022, 0.018, 0.0027);
    for (const u of [0.33, 0.405]) {
      const loc = onSling(u);
      cord(
        hips,
        0x624779,
        [
          [loc[0] - 0.029, loc[1] - 0.019, -0.152],
          [loc[0] - 0.022, loc[1] - 0.018, loc[2] - 0.012],
          [loc[0], loc[1], loc[2] - 0.026],
          [loc[0] + 0.029, loc[1] + 0.021, -0.153],
        ],
        0.008,
        0.0014,
      );
    }
    for (const [u, w] of [
      [0, 0.025],
      [0.12, 0.022],
      [0.964, 0.02],
    ])
      rod(hips, 0x303952, onSling(u), onSling(u + 0.032), w, w, 0.0012);
    const edge = [0, 0.125, 0.68, 0.966].map((u) => {
      const p = onSling(u);
      p[2] -= 0.02;
      return p;
    });
    cord(hips, 0x465372, edge, 0.0028, 0);
  }

  function grassCutter(bones) {
    const mount = new T.Group(),
      prop = atelier();
    mount.name = 'Kusanagi';
    mount.position.set(0, -0.07, 0.035);
    mount.rotation.x = pi * 0.5;
    bones.handR.add(mount);
    const { cut, rod } = prop;
    cut(
      null,
      0x172335,
      [
        [-0.171, 0.017, 0.014],
        [-0.159, 0.021, 0.017],
        [0.094, 0.022, 0.018],
      ],
      0.002,
      0.63,
      16,
      null,
      'leather',
    );
    cut(
      null,
      0x38475d,
      [
        [-0.177, 0.019, 0.015],
        [-0.167, 0.022, 0.018],
      ],
      0.001,
      0.61,
    );
    cut(
      null,
      0x24293e,
      [
        [0.079, 0.023, 0.019],
        [0.097, 0.023, 0.019],
      ],
      0.0014,
      0.68,
    );
    cut(
      null,
      0x94a4b6,
      [
        [0.097, 0.02, 0.009],
        [0.118, 0.019, 0.008],
      ],
      0.0009,
      0.44,
    );
    const blade = [
      [0.114, -0.019, 0.018],
      [0.731, -0.018, 0.017],
      [0.819, -0.017, 0.015],
      [0.864, -0.015, -0.014],
    ];
    for (const s of [-1, 1]) {
      for (const [j, col] of [0x73829b, 0xd5e5f8, 0xfaffff].entries()) {
        const path = ([y, a, b]) => [
          [a, y, 0],
          [a + 0.27 * (b - a), y, s * 0.01],
          [a + 0.77 * (b - a), y, s * 0.007],
          [b, y, 0],
        ];
        prop.sheet(null, col, col, blade, 1, (row, v) => path(row)[j + v], true);
      }
    }
    for (const side of [1, 2])
      for (let j = 0; j < 3; j++) {
        const a = blade[j],
          b = blade[j + 1];
        rod(null, 0x2b3650, [a[side], a[0], 0], [b[side], b[0], 0], 0.0014, 0.0012, 0);
      }
    prop.finish(mount);
    return mount;
  }
  // Fit the inside of each coat to the moving thighs and calves. Each ring
  // is pushed out to a tangent plane of the leg at the same height. When a
  // foot kicks through the front split, let the panel slide beside it.
  function legEnvelope(bones, side) {
    const hip = bones['thigh' + side];
    const knee = new V(),
      ankle = new V();
    const calf = bones['shin' + side];
    let kick = 0;
    const samples = Array.from({ length: 17 }, () => new V());
    const radii = samples.map((_, i) =>
      i <= 8 ? 0.128 - 0.001 * i : Math.max(0.094, 0.124 - 0.0052 * (i - 8)),
    );
    const { sqrt, max } = Math;
    return {
      update() {
        knee.set(0, -0.43, 0).applyQuaternion(hip.quaternion).add(hip.position);
        ankle
          .set(0, -0.42, 0)
          .applyQuaternion(calf.quaternion)
          .applyQuaternion(hip.quaternion)
          .add(knee);
        for (let i = 0; i < samples.length; i++) {
          if (i < 8) samples[i].lerpVectors(hip.position, knee, i / 8);
          else samples[i].lerpVectors(knee, ankle, (i - 8) / 8);
        }
        kick = smooth((knee.y + 0.201) / 0.143) * smooth((knee.z - 0.17) / 0.14);
        return kick;
      },
      hemLift() {
        return Math.min(0.34, Math.max(0, ankle.y + 0.68)) * smooth(-ankle.z / 0.25);
      },
      support(y, sa, ca) {
        let reach = 0;
        for (let i = 0; i < samples.length; i++) {
          const point = samples[i];
          const dy = point.y - y;
          const radius = radii[i];
          if (dy < -radius || dy > radius) continue;
          const circle = sqrt(radius * radius - dy * dy);
          reach = max(reach, point.x * sa + point.z * ca + circle);
        }
        return reach * (1 - kick);
      },
    };
  }
  // Paint the creases on the pattern before it wraps around the thighs.
  // The dark return on the slit and two rows of topstitching stay pinned
  // to the selvage even when the two sides move in opposite directions.
  function wrapMap() {
    const sheet = document.createElement('canvas');
    sheet.width = 1536;
    sheet.height = 384;
    const c = sheet.getContext('2d');
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 1536, 384);
    for (const side of [1, -1]) {
      c.save();
      if (side === -1) {
        c.translate(1536, 0);
        c.scale(-1, 1);
      }
      const paint = (tone, path) => {
        c.fillStyle = tone;
        c.fill(new Path2D(path));
      };
      paint(
        '#cdcde4',
        'M0 0 H769 V72 Q605 78 541 141 L566 99 Q379 96 302 81 L209 115 230 85 Q79 85 0 139Z',
      );
      paint('#9897bc', 'M0 0 H769 V57 Q396 81 242 64 L148 78 183 62 0 81Z');
      c.translate(0, side === 1 ? 0 : 10);
      paint(
        '#d1d8ea',
        'M0 100 L66 30 Q34 108 32 208 L65 163 Q25 294 26 384 H0 Z M117 387 Q211 219 198 72 Q264 212 172 387Z M252 26 L299 63 Q293 198 319 222 Q273 163 252 26Z M407 50 L505 67 Q414 112 374 217Z M530 384 Q578 330 568 203 L590 256 622 159 Q583 274 674 384Z M713 62 L760 42 Q699 142 717 284 Q680 184 713 62Z',
      );
      paint(
        '#b0b3d0',
        'M0 67 H44 Q17 135 14 296 L9 384 H0Z M132 384 Q203 247 203 171 Q202 291 164 384Z M428 68 L468 59 397 128Z M593 384 Q615 343 594 261 Q612 351 640 384Z',
      );
      paint(
        '#8187aa',
        'M0 81 H17 L5 302 V384 H0Z M128 384 L161 324 148 384Z M386 178 L419 80 431 73Z M567 383 L602 368 639 384Z M711 74 L722 63 696 157Z',
      );
      c.restore();
    }
    c.fillStyle = '#656485';
    c.fillRect(0, 365, 1536, 2);
    c.fillStyle = '#c3c7e3';
    c.fillRect(0, 369, 1536, 2);
    c.strokeStyle = '#292842';
    c.lineWidth = 7;
    c.strokeRect(0, 0, 1536, 384);
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  function sasukeCloth(bones) {
    const front = legEnvelope(bones, 'L'),
      back = legEnvelope(bones, 'R');
    const cols = 52,
      rows = 17;
    const geometry = new T.BufferGeometry();
    const pos = new T.BufferAttribute(new Float32Array((cols + 1) * (rows + 1) * 3), 3).setUsage(
      T.DynamicDrawUsage,
    );
    const index = [],
      uv = [],
      colors = [];
    const tone = new T.Color();
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const a = j * (cols + 1) + i;
        uv.push(i / cols, 1 - j / rows);
        if (j < rows && i < cols)
          index.push(a, a + cols + 1, a + 1, a + cols + 1, a + cols + 2, a + 1);
        tone.setHex(j === rows ? 0x223254 : j === rows - 1 ? 0x4d5986 : 0x697aa4);
        // Darken only the valleys of the pressed folds. The two narrow
        // bands at the hem move with their matching rows of vertices.
        const fold = Math.cos((i * 12 * pi) / cols - (1.1 * j) / rows);
        const pleat = Math.max(0, -fold) ** 5;
        tone.multiplyScalar(
          1 - 0.21 * pleat * (1 - j / rows) - 0.08 * Math.exp(-0.7 * Math.abs(j - 3)),
        );
        colors.push(tone.r, tone.g, tone.b);
      }
    geometry.setAttribute('position', pos);
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    const material = new T.MeshToonMaterial({
      map: wrapMap(),
      gradientMap: ramp,
      vertexColors: true,
      side: T.DoubleSide,
    });
    const panel = new T.Mesh(geometry, material);
    panel.name = 'Split waist wrap';
    panel.castShadow = true;
    panel.frustumCulled = false;
    bones.hips.add(panel);
    const left = new V(),
      right = new V();
    const { hips, thighL, thighR, shinL, shinR } = bones;
    const swing = fabricSwing(hips, 15.4);
    const kneeL = new V(),
      kneeR = new V(),
      point = new V(),
      floorNormal = new V();
    const inverse = new T.Quaternion();
    let last = -1,
      prev,
      flow = 0;
    return function update(time, f, seal, openHand) {
      const dt = prev === f && time >= last && time - last < 0.25 ? time - last : -1;
      prev = f;
      last = time;
      const speed =
        f.mode === 'dash'
          ? 1
          : f.mode === 'run'
            ? 0.68 * (f[footwork]?.speed ?? 0)
            : Math.min(0.9, Math.hypot(f.vx || 0, f.vz || 0) / 20);
      flow = dt < 0 ? speed : T.MathUtils.damp(flow, speed, 11, dt);
      animateGrip(bones, f, time, dt, false, seal, openHand);
      bendLiners(bones);
      front.update();
      back.update();
      const { turn, drag } = swing(dt, dt < 0);
      kneeL.copy(shinL.position).applyQuaternion(thighL.quaternion).add(thighL.position);
      kneeR.copy(shinR.position).applyQuaternion(thighR.quaternion).add(thighR.position);
      const floor = 0.017 - hips.position.y - Math.max(0, hips.parent.position.y);
      floorNormal.set(0, 1, 0).applyQuaternion(inverse.copy(hips.quaternion).invert());
      for (let j = 0; j < rows + 1; j++) {
        const u = j < rows - 1 ? j / (rows - 1) : j === rows - 1 ? 0.983 : 1;
        const depth = Math.max(0, 0.38 * u - 0.052);
        left.set(0, -depth, 0).applyQuaternion(thighL.quaternion);
        right.set(0, -depth, 0).applyQuaternion(thighR.quaternion);
        const loose = u * u;
        const lag = turn * 0.46 * loose;
        const slit = 0.046 * u + (0.12 + 0.14 * flow + 0.061 * Math.abs(turn)) * loose;
        for (let i = 0; i <= cols; i++) {
          const a = ((i / cols) * 2 - 1) * (pi - slit) + pi + lag;
          const ca = Math.cos(a),
            sa = Math.sin(a);
          // Each panel is carried by the leg furthest in its direction.
          // Blend at the tangent so the front never hooks on the midline.
          const l = sa * left.x + ca * left.z,
            r = sa * right.x + ca * right.z;
          const lead = smooth(0.5 + 4 * (l - r + 0.2 * sa));
          const out = Math.max(0, T.MathUtils.lerp(r, l, lead));
          const sideLift = smooth((out + 0.025) / 0.17);
          const raise = depth + T.MathUtils.lerp(right.y, left.y, lead);
          const ripple = Math.sin(5.6 * time + a * 4 - u * 4.2);
          const crease =
            (0.013 - 0.009 * u) * Math.cos(a * 6 - 1.1 * u) +
            u * (0.005 + 0.012 * flow + 0.011 * Math.abs(turn)) * ripple;
          const radius = (0.209 + 0.073 * u) * sa * sa + (0.156 + 0.062 * u) * ca * ca + crease;
          const inflate = (0.82 - 0.09 * flow) * out;
          const x = sa * (radius + inflate) + drag * 0.52 * loose;
          const y =
            0.064 -
            0.378 * u +
            raise * sideLift * 0.97 +
            0.011 * u * Math.sin(a * 3 + time * 2.5) +
            loose *
              (0.019 * Math.sin(a + 1.3) +
                0.047 * Math.abs(turn) +
                flow * (0.036 + 0.021 * ripple));
          const z = ca * (radius + inflate) - flow * loose * 0.069 + 0.017 * ca * u;
          point.set(x, y, z);
          const margin = 0.117 - 0.013 * u;
          deflect(point, thighL.position, kneeL, 1 / 0.43 ** 2, margin);
          deflect(point, thighR.position, kneeR, 1 / 0.43 ** 2, margin);
          const tangent = Math.max(front.support(point.y, sa, ca), back.support(point.y, sa, ca));
          const push = Math.max(0, tangent - point.x * sa - point.z * ca);
          point.x += sa * push;
          point.z += ca * push;
          const lift = floor - point.dot(floorNormal);
          if (lift > 0) point.addScaledVector(floorNormal, lift);
          pos.setXYZ(j * (cols + 1) + i, point.x, point.y, point.z);
        }
      }
      for (const [i, s] of [
        [0, -1],
        [1, 1],
      ]) {
        const thigh = s < 0 ? right : left;
        // A turning kick crosses the knot. Carry the opposite loose end
        // slightly upward too, leaving both tips clear of the rising knee.
        const rival = s < 0 ? left : right;
        const lift = Math.max(
          smooth((thigh.z - 0.11) / 0.18) * smooth((thigh.y + 0.27) / 0.24),
          0.59 * smooth((rival.z - 0.13) / 0.18) * smooth((rival.y + 0.23) / 0.26),
        );
        bones['tie' + i].rotation.set(
          -0.2 -
            flow * 0.68 -
            Math.max(0, thigh.z) * 1.4 -
            lift * 0.35 +
            0.08 * Math.sin(3 * time + i),
          s * 0.23 * flow + turn * (0.34 + i * 0.09),
          s * (0.066 * Math.sin(2.7 * time + 0.9 * i) + flow * 0.11 + lift * 0.74) + drag * 1.8,
          'XYZ',
        );
      }
      pos.needsUpdate = true;
      geometry.computeVertexNormals();
    };
  }

  function shortKunai(bones) {
    const grip = new T.Group();
    grip.name = 'Short kunai';
    grip.position.set(-0.007, -0.07, 0.005);
    bones.handR.add(grip);
    const model = atelier();
    model.rod(null, 0x2a2c43, [0, -0.096, 0], [0, 0.092, 0], 0.015);
    model.hoop(null, 0x393f58, [0, -0.128, 0], 0.035, 0.008);
    for (let i = 0; i < 8; i++) {
      const y = i * 0.018 - 0.08;
      model.rod(null, 0x8e8192, [0, y, 0], [0, y + 0.012, 0], 0.016, 0.016, 0);
    }
    // Diamond-section steel, with a pale bevel along the cutting edges.
    model.cut(
      null,
      0x48506a,
      [
        [0.075, 0.011, 0.009],
        [0.127, 0.044, 0.013],
        [0.283, 0.001, 0.001],
      ],
      0.002,
      1,
      4,
    );
    for (const sign of [-1, 1])
      model.rod(null, 0xc6cede, [0.043 * sign, 0.127, 0], [0, 0.281, 0], 0.0025, 0.0005, 0);
    model.finish(grip);
    grip.visible = false;
    return grip;
  }

  const obsidian = 0x232537,
    crimson = 0x9f102b;
  function cloakSleeve(s, sleeve, fore, { cut, sheet, cord }) {
    // Broad continuous bell sleeves. The red turnback follows the wrist.
    cut(
      sleeve,
      obsidian,
      profile([
        [-0.564, 0.094, 0.098],
        [-0.521, 0.092, 0.096],
        [-0.405, 0.085, 0.089],
        [-0.331, 0.088, 0.092],
        [-0.288, 0.083, 0.086],
        [-0.24, 0.087, 0.092],
        [-0.125, 0.089, 0.093],
        [-0.019, 0.093, 0.097],
        [0.023, 0.078, 0.082],
        [0.045, 0.056, 0.061],
        [0.059, 0.011, 0.012],
      ]),
      0.002,
      0.91,
      28,
      (v, t) => {
        const crease = 1 + 0.023 * Math.cos(t * 5 + v.y * 5) + 0.017 * Math.sin(6 * t - v.y * 9);
        v.x = v.x * crease - s * 0.044 * smooth(v.y / 0.059);
        v.z *= crease;
      },
    );
    const cuff = ([y, r], u) => [r * Math.sin(2 * pi * u), y, r * 1.04 * Math.cos(2 * pi * u)];
    sheet(
      fore,
      obsidian,
      crimson,
      [
        [-0.287, 0.098],
        [-0.256, 0.098],
        [-0.235, 0.097],
      ],
      32,
      cuff,
    );
    cord(
      fore,
      0x141526,
      Array.from({ length: 33 }, (_, i) => cuff([-0.287, 0.098], i / 32)),
      0.003,
    );
    cut(
      fore,
      crimson,
      [
        [-0.269, 0.085],
        [-0.257, 0.096],
      ],
      0,
    );
  }

  function highCollar(bones, { sheet, cord, cut, egg }, mask) {
    const chest = bones.chest;
    cut(chest, mask ? ink : ivory, [
      [0.14, 0.08],
      [0.25, 0.053],
      [0.351, 0.05],
    ]);
    cut(chest, obsidian, [
      [0.1, 0.19, 0.112],
      [0.19, 0.21, 0.116],
      [0.238, 0.129, 0.096],
      [0.251, 0.069, 0.073],
    ]);
    cut(bones.hips, obsidian, [
      [-0.105, 0.154, 0.101],
      [0.04, 0.162, 0.102],
      [0.113, 0.131, 0.081],
    ]);
    const rows = profile([
      [0.18, 0.132, 0.121, 0.005],
      [0.234, 0.136, 0.133, 0.025],
      [0.293, 0.152, 0.151, 0.34],
      [0.338, 0.166, 0.162, 0.61],
      [0.371, 0.168, 0.167, 0.72],
    ]);
    const surface = ([y, w, r, open], u) => {
      const slit = mask ? 0.008 : open;
      const a = slit + (pi - slit) * 2 * u,
        c = Math.cos(a),
        v = smooth((y - 0.206) / 0.16);
      return [w * Math.sin(a), y - v * (0.028 + 0.054 * c), r * c + 0.015 * v];
    };
    sheet(chest, obsidian, 0xc01d35, rows, 48, surface, true);
    cord(
      chest,
      0x131225,
      Array.from({ length: 49 }, (_, i) => surface(rows[rows.length - 1], i / 48)),
      0.004,
    );
    for (const edge of [0, 1])
      cord(
        chest,
        scarlet,
        rows.map((row) => surface(row, edge)),
        0.003,
      );
    if (mask) {
      // The wide silver ring follows the left thumb as the hand closes.
      cut(
        bones.thumb,
        0xdbe0e9,
        [
          [-0.031, 0.016],
          [-0.029, 0.018],
          [-0.019, 0.018],
          [-0.017, 0.016],
        ],
        0.0008,
      );
      egg(bones.thumb, 0x774892, -0.001, -0.024, 0.017, 0.007, 0.005, 0.002, 0.0005);
      return;
    }
    // Ruby ring on the articulated hand.
    cut(
      bones.ring,
      0xbcbac3,
      [
        [-0.021, 0.013],
        [-0.011, 0.013],
      ],
      0.0005,
    );
    egg(bones.ring, scarlet, 0.012, -0.016, 0, 0.004, 0.008, 0.008, 0.0005);
  }

  let cloudMap;
  // Six Paths robe. Paint the wrap, seams and tomoe into the same moving
  // surface as the skirt so the ink follows each fold through a pivot.
  let sageMap;
  function sageFabric() {
    if (sageMap) return sageMap;
    const canvas = document.createElement('canvas');
    canvas.width = 1536;
    canvas.height = 1408;
    const c = canvas.getContext('2d');
    const silk = c.createLinearGradient(0, 0, 0, 1408);
    ['#ffffff', '#f6f4ff', '#edf0fd', '#d9daef'].forEach((v, i) => silk.addColorStop(i / 3, v));
    c.fillStyle = silk;
    c.fillRect(0, 0, 1536, 1408);
    function patch(color, path) {
      c.fillStyle = color;
      c.fill(new Path2D(path));
    }
    function line(color, path, width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke(new Path2D(path));
    }
    function tomoe(x, y, angle, size = 1) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(size, size);
      patch('#100e24', 'M-3 21 C-39 16 -30 -28 0 -28 C38 -29 42 26 -12 46 Q4 32 5 21Z');
      c.fillStyle = '#e5e2f0';
      c.beginPath();
      c.arc(-1, -4, 5, 0, 2 * pi);
      c.fill();
      c.restore();
    }
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side === 1 ? 0 : 1536, 0);
      c.scale(side, 1);
      patch('#d4d6e6', 'M275 61 L411 198 317 409 350 261 218 344 310 225Z');
      patch('#c0c4da', 'M237 245 L330 199 270 251 364 219 288 257 307 247Z');
      patch('#d2d4e6', 'M67 522 L266 430 175 498 316 493 181 516 261 528Z');
      patch('#c1c4da', 'M160 553 L239 521 115 541 187 522 281 516Z');
      for (let i = 0; i < 5; i++) {
        const x = 110 + 136 * i;
        patch(
          '#d1d3e5',
          'M' + x + ' 1410 l' + (-27 - i * 4) + ' ' + (-450 - i * 44) + ' q39 320 83 483Z',
        );
      }
      patch('#30142f', 'M0 0 H356 Q98 61 0 161Z');
      line('#343046', 'M0 164 Q100 63 356 0', 5);
      for (let k = 0; k < 3; k++) tomoe(53 + 77 * k, 214 - k * 38, -0.33 * side, 1.05);
      c.restore();
    }
    patch('#c8cada', 'M0 404 L239 262 146 340 284 282 0 437Z');
    line(
      '#817e9b',
      'M270 260 Q106 360 0 419 M1536 419 L1357 562 M1337 538 Q1491 569 1536 655 M0 655 Q103 777 255 897',
      3,
    );
    line(
      '#1a172b',
      'M367 0 Q155 35 0 189 M1536 189 L1326 552 M1326 552 Q1438 599 1536 676 M0 676 Q144 828 300 930',
      4,
    );
    for (const r of [62, 49, 34, 21, 10]) {
      c.beginPath();
      c.arc(768, 156, r, 0, 2 * pi);
      c.lineWidth = 6;
      c.strokeStyle = '#19162a';
      c.stroke();
    }
    for (let i = 0; i < 9; i++) tomoe(668 + (i % 3) * 100, 303 + Math.floor(i / 3) * 82, 0, 0.89);
    c.fillStyle = '#231a32';
    c.fillRect(0, 1400, 1536, 8);
    sageMap = new T.CanvasTexture(canvas);
    sageMap.colorSpace = T.SRGBColorSpace;
    sageMap.anisotropy = 4;
    return sageMap;
  }

  function sageSleeve(s, sleeve, fore, { cut, sheet, cord }) {
    const rim = 0x38182f;
    cut(
      sleeve,
      0xf3f2fb,
      profile([
        [-0.49, 0.136, 0.138],
        [-0.445, 0.13, 0.13],
        [-0.359, 0.109, 0.113],
        [-0.325, 0.108, 0.107],
        [-0.3, 0.099, 0.103],
        [-0.276, 0.107, 0.107],
        [-0.223, 0.093, 0.104],
        [-0.193, 0.102, 0.104],
        [-0.134, 0.096, 0.098],
        [-0.045, 0.1, 0.108],
        [0.008, 0.097, 0.102],
        [0.046, 0.071, 0.079],
        [0.061, 0.017, 0.018],
      ]),
      0.0018,
      0.92,
      32,
      (v, t) => {
        const fold = 1 + 0.034 * Math.cos(t * 5 + v.y * 8) + 0.018 * Math.sin(3 * t - v.y * 11);
        v.x = v.x * fold - s * 0.042 * smooth(v.y / 0.06);
        v.z *= fold;
      },
      'silk',
    );
    const bell = ([y, r], u) => {
      const t = 2 * pi * u;
      return [r * Math.sin(t), y + 0.023 * Math.cos(t + 0.25 * s), r * Math.cos(t)];
    };
    sheet(
      fore,
      0xf8f5ff,
      rim,
      [
        [-0.248, 0.156],
        [-0.209, 0.146],
        [-0.153, 0.133],
      ],
      32,
      bell,
    );
    cord(
      fore,
      ink,
      Array.from({ length: 33 }, (_, i) => bell([-0.248, 0.156], i / 32)),
      0.002,
    );
    cut(
      fore,
      rim,
      [
        [-0.214, 0.137],
        [-0.192, 0.14],
      ],
      0,
    );
    cut(
      fore,
      0x221b31,
      [
        [-0.286, 0.038],
        [-0.263, 0.043],
        [-0.17, 0.061],
      ],
      0.0015,
    );
  }

  function sageFighter(root) {
    root.name = 'Six Paths Madara';
    const bones = makeBones(root, 0, 0.418),
      body = atelier(bones);
    const { cut, cord, sheet } = body;
    limbs(0, bones, body, false, 'paths');
    freeHand(bones, body, false, true, false, true);
    kunaiGrip(bones, body, true, true);
    cut(bones.chest, 0xdceae4, [
      [0.19, 0.089, 0.078],
      [0.3, 0.074, 0.067],
      [0.41, 0.078, 0.078],
    ]);
    // Raised plum shawl, with the two visible lapels tapering at his sternum.
    const lapel = ([height, w, d], u) => {
      const t = 2 * pi * u;
      const opening = Math.pow(Math.max(0, Math.cos(t)), 4);
      return [w * Math.sin(t), height - 0.114 * opening, d * Math.cos(t) - 0.024 + 0.067 * opening];
    };
    sheet(
      bones.chest,
      0x39142d,
      0x58263e,
      [
        [0.219, 0.175, 0.129],
        [0.264, 0.211, 0.131],
        [0.328, 0.158, 0.121],
      ],
      52,
      lapel,
    );
    cord(
      bones.chest,
      0x180e20,
      Array.from({ length: 53 }, (_, i) => lapel([0.328, 0.158, 0.121], i / 52)),
      0.003,
    );
    body.finish(root);
    const staff = new T.Group();
    staff.name = 'Six Paths staff';
    bones.handR.add(staff);
    const tool = atelier();
    const iron = 0x1c1629;
    tool.rod(null, iron, [0, -0.922, 0], [0, 0.865, 0], 0.014, 0.019, 0.002);
    tool.rod(null, iron, [0, -0.944, 0], [0, -0.884, 0], 0.001, 0.017, 0.002);
    tool.cord(
      null,
      iron,
      Array.from({ length: 30 }, (_, i) => {
        const angle = -pi / 2 + (1.51 * pi * i) / 29;
        return [0.118 * Math.cos(angle), 0.86 + 0.117 * (1 + Math.sin(angle)), 0];
      }),
      0.017,
      0.002,
    );
    tool.finish(staff);
    const orbs = new T.Group();
    orbs.name = 'Truth-Seeking Orbs';
    root.add(orbs);
    const orbGeo = new T.SphereGeometry(0.071, 24, 16);
    const obsidian = new T.ShaderMaterial({
      vertexShader: `varying vec3 vN;
        void main(){vN=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 vN;
      void main(){
        vec3 n=normalize(vN);
        float edge=1.-smoothstep(0.,.47,n.z);
        float shine=smoothstep(.955,.969,dot(n,normalize(vec3(-.41,.53,.78))));
        vec3 color=mix(vec3(.005,.0023,.016),vec3(.47,.24,.88),edge*edge);
        gl_FragColor=vec4(mix(color,vec3(.23,.19,.34),shine*.76),1.);
        #include <colorspace_fragment>
      }`,
    });
    for (let i = 0; i < 6; i++) orbs.add(new T.Mesh(orbGeo, obsidian));
    const robe = cloudCloak(bones, true);
    function updateCloth(t, f, seal, openHand) {
      robe(t, f, seal, openHand);
      const air = Math.sin(t * 2.45) * 0.015;
      orbs.position.y = bones.hips.position.y + 0.405 + air;
      orbs.position.z = -0.505;
      const expand = f.mode === 'charge' ? 0.055 : 0;
      orbs.visible = f.mode !== 'down' && f.mode !== 'caught';
      orbs.children.forEach((o, i) => {
        const k = Math.floor(i / 2),
          s = i % 2 ? 1 : -1;
        o.position.set(
          s * ([0.368, 0.526, 0.471][k] + expand + 0.018 * Math.sin(t * 1.51 + k)),
          0.433 - 0.32 * k + 0.018 * Math.sin(2.61 * t + i),
          0.06 * Math.cos(t * 1.28 + i) - k * 0.026,
        );
      });
    }
    updateCloth(0, {});
    return { root, bones, updateCloth, staff, orbs, sword: null, kunai: null };
  }

  function cloudFabric() {
    if (cloudMap) return cloudMap;
    const fabric = document.createElement('canvas');
    fabric.width = 1536;
    fabric.height = 1280;
    const c = fabric.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 1280);
    ['#191a27', '#292b3c', '#242635', '#202131', '#161725'].forEach((x, i) =>
      g?.addColorStop(i / 4, x),
    );
    c.fillStyle = g;
    c.fillRect(0, 0, 1536, 1280);
    // Rolled edges of the embroidered clouds include two inward curls.
    const cloud = new Path2D(
      'M-108 23 C-136 -1 -114 -37 -86 -38 C-84 -74 -54 -91 -27 -79 C5 -125 60 -103 61 -67 C88 -76 97 -47 119 -60 Q116 -40 104 -33 C112 -28 127 -28 136 -36 Q135 -5 109 2 C120 37 90 55 64 46 C43 98 -5 102 -33 74 C-71 95 -113 65 -108 23 Z',
    );
    const curl = new Path2D(
      'M-108 23 C-87 8 -61 20 -65 42 M-27 -79 C-48 -42 -13 -21 3 -35 M64 46 C71 6 26 -4 17 24 M61 -67 Q61 -51 53 -45',
    );
    function emblem(x, y, sx, sy, tilt) {
      c.save();
      c.translate(x, y);
      c.scale(sx, sy);
      c.rotate(tilt);
      c.lineJoin = c.lineCap = 'round';
      c.fillStyle = '#d21a34';
      c.strokeStyle = '#100c1c';
      c.lineWidth = 11;
      c.stroke(cloud);
      c.fill(cloud);
      c.strokeStyle = '#fff2de';
      c.lineWidth = 6.5;
      c.stroke(cloud);
      c.lineWidth = 5;
      c.stroke(curl);
      c.restore();
    }
    emblem(763, 348, -1.29, 1.2, -0.13);
    // The front embroidery wraps across the opening without a UV seam.
    for (const x of [0, 1536]) emblem(x - 21, 477, 1.26, 1.12, 0.1);
    for (const d of [-1, 1]) {
      emblem(768 + 537 * d, 909 + 37 * d, -d * 0.93, 1.24, 0.25 * d);
      emblem(768 + 234 * d, 866 - 26 * d, -d * 0.79, 1.06, -0.34 * d);
    }
    c.fillStyle = '#0f1020';
    c.fillRect(0, 1268, 1536, 12);
    for (const x of [0, 1530]) {
      c.fillRect(x, 0, 6, 1280);
      c.fillStyle = '#ce1e34';
      c.fillRect(x + 1, 0, 4, 1270);
      c.fillStyle = '#0f1020';
    }
    cloudMap = new T.CanvasTexture(fabric);
    cloudMap.colorSpace = T.SRGBColorSpace;
    cloudMap.anisotropy = 4;
    return cloudMap;
  }

  // One continuous mesh follows the ribcage, hips and both legs. The slit
  // widens for a raised knee and the heavier hem trails pivots and dashes.
  function cloudCloak(bones, paths = false) {
    const rows = profile(
      [
        [paths ? -0.774 : -0.613, paths ? 0.394 : 0.331, paths ? 0.306 : 0.252],
        [-0.46, 0.313, 0.224],
        [-0.297, 0.288, 0.201],
        [-0.175, 0.261, 0.181],
        [0, 0.233, 0.17],
        [0.128, 0.214, 0.148],
        [0.24, 0.205, 0.135],
        [0.378, 0.226, 0.157],
        [0.453, 0.239, 0.154],
        [0.513, 0.24, 0.131],
        [0.549, 0.204, 0.112],
        [0.576, 0.111, 0.081],
      ],
      4,
    );
    const cols = 64,
      stride = cols + 1;
    const geometry = new T.BufferGeometry();
    const pos = new T.BufferAttribute(new Float32Array(stride * rows.length * 3), 3).setUsage(
      T.DynamicDrawUsage,
    );
    const uv = [],
      index = [];
    for (const [j, [y]] of rows.entries())
      for (let i = 0; i <= cols; i++) {
        uv.push(i / cols, paths ? (y + 0.774) / 1.35 : (y + 0.613) / 1.189);
        if (i < cols && j > 0) {
          const a = (j - 1) * stride + i;
          index.push(a, a + 1, a + stride, a + 1, a + 1 + stride, a + stride);
        }
      }
    geometry.setIndex(index);
    geometry.setAttribute('position', pos);
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    const outer = new T.MeshToonMaterial({
      map: paths ? sageFabric() : cloudFabric(),
      gradientMap: ramp,
    });
    const lining = new T.MeshToonMaterial({
      color: paths ? 0x3c1a38 : crimson,
      gradientMap: ramp,
      side: T.BackSide,
    });
    for (const mat of [outer, lining]) {
      const panel = new T.Mesh(geometry, mat);
      panel.name = paths
        ? mat === outer
          ? 'Six Paths wrap'
          : 'Plum lining'
        : mat === outer
          ? 'Cloud cloak'
          : 'Carmine lining';
      panel.castShadow = mat === outer;
      panel.frustumCulled = false;
      bones.hips.add(panel);
    }
    let prev,
      last,
      flow = 0,
      lag = 0,
      yaw = 0;
    const v = new V(),
      turned = new V();
    const left = legEnvelope(bones, 'L'),
      right = legEnvelope(bones, 'R');
    return function update(time, f, seal, openHand) {
      const dt = prev === f && time >= last && time - last < 0.25 ? time - last : -1;
      prev = f;
      last = time;
      bendLiners(bones);
      animateGrip(bones, f, time, dt, false, seal, openHand);
      const speed =
        f.mode === 'dash'
          ? 1
          : Math.min(0.82, (f.strideStep || 0) * 12 + Math.hypot(f.vx || 0, f.vz || 0) * 0.019);
      const angle = bones.hips.rotation.y;
      const twist = dt > 0 ? T.MathUtils.clamp((yaw - angle) / dt, -11, 11) : 0;
      yaw = angle;
      lag = dt < 0 ? 0 : T.MathUtils.damp(lag, 0.041 * twist, 9, dt);
      flow = dt < 0 ? speed : T.MathUtils.damp(flow, speed, 11, dt);
      const kickL = left.update(),
        kickR = right.update();
      const rearL = left.hemLift(),
        rearR = right.hemLift();
      for (const [j, [y, w, r]] of rows.entries()) {
        const d = Math.max(0, -y),
          u = smooth((d + 0.07) / 0.69),
          spine = smooth((y - 0.055) / 0.299);
        const split = smooth((0.17 - y) / 0.29);
        const opening = 0.013 * smooth(-y / 0.42) + u * (0.14 + 0.43 * flow);
        const openL = opening + kickL * split * 1.13;
        const openR = opening + kickR * split * 1.13;
        const flare = 0.067 * flow + 0.11 * Math.abs(lag) + 0.14 * (kickL + kickR);
        for (let i = 0; i <= cols; i++) {
          const a = openL + ((2 * pi - openL - openR) * i) / cols + lag * u,
            sa = Math.sin(a),
            ca = Math.cos(a);
          const ripple =
            Math.sin(6 * a + y * 2.4 + u * Math.sin(time * 5 + a)) * 0.007 +
            0.003 * Math.cos(11 * a + y * 5);
          const inflate = ripple + u * flare;
          v.set((w + inflate) * sa, y, (r + inflate) * ca);
          if (paths) {
            v.y += u * (0.038 * Math.cos(7 * a) + 0.058 * Math.max(0, ca) + 0.048 * flow);
            v.z -= 0.083 * u;
          }
          v.x += lag * 0.11 * u;
          v.y += u * (0.041 * flow + 0.022 * Math.sin(3 * a - time * 4) + Math.abs(lag) * 0.096);
          v.y += u * Math.max(0, ca + 0.38) * (sa > 0 ? kickL : kickR) * 0.245;
          v.z -= flow * 0.176 * u * (1 - 0.51 * ca);
          const heel = rearR + (rearL - rearR) * smooth(0.5 + sa);
          v.y += u * heel * smooth(-ca / 0.63);
          v.z -= u * heel * 0.37 * smooth(-ca / 0.62);
          // Lift the back of the coat in a crouch, above the floor.
          v.y +=
            u *
            Math.max(0, 0.67 - bones.hips.position.y) *
            Math.max(0, Math.cos(bones.hips.rotation.x));
          if (spine) {
            turned
              .copy(v)
              .sub(bones.chest.position)
              .applyQuaternion(bones.chest.quaternion)
              .add(bones.chest.position);
            v.lerp(turned, spine);
          }
          if (y < 0.132) {
            const push = Math.max(
              0,
              Math.max(left.support(v.y, sa, ca), right.support(v.y, sa, ca)) - v.x * sa - v.z * ca,
            );
            v.x += sa * push;
            v.z += ca * push;
          }
          pos.setXYZ(j * stride + i, v.x, v.y, v.z);
        }
      }
      pos.needsUpdate = true;
      geometry.computeVertexNormals();
    };
  }

  window.makeFighter3D = function makeFighter3D(id) {
    const root = new T.Group();
    if (id === 5) return sageFighter(root);
    if (id === 3 || id === 4) {
      const mask = id === 4;
      root.name = mask ? 'Obito' : 'Itachi';
      const bones = makeBones(root, 0, mask ? 0.421 : 0.401),
        body = atelier(bones);
      limbs(0, bones, body, false, true);
      freeHand(bones, body, false, true, !mask, mask);
      kunaiGrip(bones, body, true, mask);
      highCollar(bones, body, mask);
      body.finish(root);
      const updateCloth = cloudCloak(bones);
      updateCloth(0, {});
      return {
        root,
        bones,
        updateCloth,
        staff: null,
        sword: null,
        kunai: mask ? null : shortKunai(bones),
      };
    }
    if (id === 2) {
      root.name = 'Sasuke';
      const bones = makeBones(root, 0, 0.392);
      for (const i of [0, 1]) {
        const joint = (bones['tie' + i] = new T.Bone());
        joint.name = 'tie' + i;
        joint.position.set(i ? 0.038 : -0.038, 0.055, 0.194);
        bones.hips.add(joint);
      }
      root.updateMatrixWorld(true);
      const body = atelier(bones);
      limbs(0, bones, body, true);
      freeHand(bones, body, false, true);
      kunaiGrip(bones, body, true);
      sasukeShirt(bones, body);
      sasukeBelt(bones, body);
      body.finish(root);
      const sword = grassCutter(bones);
      // Keep the ninja's flat ink shader independent of the shared atlas.
      const indigo = paint.clone();
      root.traverse((m) => {
        if (m.material === paint) m.material = indigo;
      });
      const updateCloth = sasukeCloth(bones);
      updateCloth(0, {});
      return { root, bones, updateCloth, sword, staff: null, kunai: null };
    }
    root.name = id ? 'Whis' : 'Minato';
    const bones = makeBones(root, id, id ? 0.409 : 0.397);
    const body = atelier(bones);
    limbs(id, bones, body);
    fists(id, bones, body);
    const pattern = id ? whisRobe(bones, body) : minatoVest(bones, body);
    body.finish(root);
    const handProp = weapon(id, bones);
    // The angel's moving silver light belongs to his costume alone.
    if (id) {
      const silk = paint.clone();
      root.traverse((mesh) => {
        if (mesh.material === paint) mesh.material = silk;
      });
    }
    const cloth = garment(id, bones, pattern);
    cloth(0, {});
    return {
      root,
      bones,
      updateCloth: cloth,
      staff: id ? handProp : null,
      kunai: id ? null : handProp,
    };
  };
})();
