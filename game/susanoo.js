'use strict';
// Each guardian uses its fighter's attack clock, including freezes and rollbacks.
// All geometry is in metres. The local X axis points along the attack.
window.makeSusanoo = function (scene, rigs, camera, id = 2) {
  const red = id === 3,
    blue = id === 5;
  const other = blue ? null : window.makeSusanoo(scene, rigs, camera, red ? 5 : 3);
  const T = THREE,
    V = T.Vector3;
  const { sin, cos, atan2, PI, min, max } = Math,
    tau = PI * 2;
  const damp = (a, b, t) => T.MathUtils.smoothstep(t, a, b);
  const root = new T.Group();
  root.name = blue ? 'Susanoo • Madara' : red ? 'Susanoo • Totsuka' : 'Susanoo';
  scene.add(root);
  const { joint, basis, pad, tube, plate, joints, positions, tones, indices } =
    window.makeSpiritSculptor();
  const bone = 0,
    shell = 1,
    shade = 2,
    ink = 3,
    sun = 5,
    edge = 6;
  const torso = joint(basis),
    face = joint(torso, 0, 2.93, 0.05);
  // An open breastplate wraps down around the conjurer.
  tube(torso, shade, [
    [0, 0.22, -0.46, 0.19],
    [0, 1.4, -0.57, 0.28],
    [0, 2.34, -0.5, 0.41],
    [0, 2.76, -0.17, 0.38],
  ]);
  const ribs = [];
  for (let i = 0; i < 7; i++) {
    const start = indices.length;
    const y = 0.42 + i * 0.26,
      size = 0.78 + i * 0.068;
    for (const s of [-1, 1]) {
      const line = [];
      for (let j = 0; j <= 14; j++) {
        const a = PI * (0.07 + ((0.91 - (0.06 * i) / 7) * j) / 14);
        const end = damp(8, 14, j);
        line.push([
          s * sin(a) * size,
          y + 0.23 * cos(a) + 0.1 * sin(2 * a) + 0.1 * end,
          -cos(a) * size * 0.67,
          0.099 + 0.017 * sin(a) - 0.032 * end,
          0.062 + 0.014 * sin(a),
        ]);
      }
      tube(torso, i % 2 === 0 ? bone : shell, line, 10);
    }
    // The partial summon uses three spaced ribs. Keep those adjacent
    // to the arm in the index buffer to draw the pair in a single pass.
    if (!red && !blue && i % 2) ribs.push(...indices.splice(start));
  }
  for (const s of [-1, 1]) {
    tube(torso, shell, [
      [0, 2.15, -0.14, 0.26],
      [s * 0.58, 2.3, -0.18, 0.3],
      [s * 1.21, 2.23, -0.22, 0.33],
    ]);
    for (let i = 0; i < 3; i++) {
      const y = 2.03 + i * 0.192,
        w = 1.63 - i * 0.06;
      plate(
        torso,
        shell,
        [
          [s * 0.74, y + 0.04, 0.23],
          [s * 0.92, y + 0.26, 0.33],
          [s * w, y + 0.39, 0.18],
          [s * (w + 0.13), y + 0.04, 0.1],
          [s * 1.12, y - 0.04, 0.38],
        ],
        0.62,
        0.066,
      );
      tube(
        torso,
        bone,
        [
          [s * 0.82, y + 0.032, 0.26, 0.016],
          [s * 1.12, y - 0.022, 0.406, 0.02],
          [s * (w + 0.1), y + 0.06, 0.13, 0.012],
        ],
        7,
      );
    }
    // Flamelike mantle rising behind both shoulders.
    for (let j = 0; j < 9; j++) {
      const p = j / 8,
        h = sin(j * 2.49 + 0.3) * 0.21;
      tube(
        torso,
        j % 3 === 0 ? shade : shell,
        [
          [s * 0.31, 2.48, -0.32, 0.33],
          [s * (0.73 + 0.41 * p), 2.67 + 0.52 * (1 - p), -0.58, 0.23],
          [s * (0.72 + 1.02 * p), 2.79 + 0.52 * (1 - p) + 0.5 * h, -0.72, 0.136],
          [s * (0.38 + 1.51 * p), 3.43 + 0.46 * (1 - p) + h, -0.71 - 0.67 * p, 0.002],
        ],
        8,
      );
    }
  }
  pad(face, shade, 0, 0.11, -0.096, 0.695, 0.713, 0.64);
  pad(face, ink, 0, -0.08, 0.2, 0.503, 0.467, 0.391);
  // The blade of the helmet continues into the long tengu nose.
  tube(
    face,
    shell,
    [
      [0, 0.55, 0.21, 0.164, 0.214],
      [0, 0.35, 0.5, 0.16, 0.142],
      [0, 0.065, 0.634, 0.083, 0.145],
      [0, -0.22, 0.809, 0.062, 0.083],
      [0, -0.33, 0.832, 0.004],
    ],
    9,
  );
  tube(
    face,
    edge,
    [
      [0, 0.49, 0.49, 0.009],
      [0, 0.34, 0.65, 0.014],
      [0, 0.01, 0.744, 0.013],
      [0, -0.25, 0.864, 0.003],
    ],
    6,
  );
  for (const s of [-1, 1]) {
    const mask = (tone, points, d = 0.07, b = 0.018) =>
      plate(
        face,
        tone,
        points.map(([x, y, z]) => [x * s, y, z]),
        d,
        b,
      );
    mask(
      shell,
      [
        [0, 0.17, 0.596],
        [0, 0.666, 0.29],
        [0.23, 0.78, 0.235],
        [0.595, 0.56, 0.13],
        [0.75, 0.267, 0.02],
        [0.42, 0.29, 0.487],
      ],
      0.335,
      0.089,
    );
    mask(
      bone,
      [
        [0.018, 0.21, 0.66],
        [0.149, 0.52, 0.522],
        [0.74, 0.56, 0.21],
        [0.567, 0.286, 0.49],
        [0.183, 0.082, 0.625],
      ],
      0.14,
      0.04,
    );
    mask(
      ink,
      [
        [0.039, 0.1, 0.607],
        [0.46, 0.27, 0.501],
        [0.565, 0.16, 0.378],
        [0.36, -0.065, 0.522],
        [0.14, -0.097, 0.616],
      ],
      0.11,
    );
    mask(
      sun,
      [
        [0.09, 0.054, 0.646],
        [0.23, 0.13, 0.627],
        [0.434, 0.178, 0.544],
        [0.351, 0.045, 0.586],
        [0.174, -0.015, 0.647],
      ],
      0.023,
      0.018,
    );
    mask(
      bone,
      [
        [0.12, -0.143, 0.604],
        [0.44, 0.021, 0.54],
        [0.701, 0.249, 0.154],
        [0.511, -0.283, 0.257],
        [0.24, -0.291, 0.428],
      ],
      0.174,
      0.048,
    );
    mask(
      shell,
      [
        [0.22, -0.22, 0.478],
        [0.558, -0.046, 0.367],
        [0.576, -0.391, 0.231],
        [0.288, -0.5, 0.412],
      ],
      0.141,
    );
    mask(
      edge,
      [
        [0.168, -0.157, 0.636],
        [0.4, -0.048, 0.571],
        [0.61, 0.136, 0.351],
        [0.452, -0.041, 0.54],
      ],
      0.008,
      0.001,
    );
    // Paired swept horns and temple blades.
    tube(
      face,
      bone,
      [
        [s * 0.444, 0.35, 0.194, 0.18],
        [s * 0.696, 0.508, 0.214, 0.149],
        [s * 0.811, 0.814, 0.21, 0.096],
        [s * 0.84, 1.178, 0.267, 0.004],
      ],
      10,
    );
    tube(
      face,
      shade,
      [
        [s * 0.476, 0.19, 0.04, 0.176],
        [s * 0.828, 0.286, -0.068, 0.134],
        [s * 1.017, 0.578, -0.146, 0.001],
      ],
      8,
    );
    tube(
      face,
      shade,
      [
        [s * 0.461, -0.22, -0.076, 0.198],
        [s * 0.615, -0.413, -0.249, 0.17],
        [s * 0.95, -0.618, -0.451, 0.001],
      ],
      8,
    );
    for (let i = 0; i < 3; i++) {
      const x = 0.053 + i * 0.096,
        z = 0.564 - 0.028 * i;
      tube(
        face,
        bone,
        [
          [x * s, -0.252, z, 0.056, 0.069],
          [x * s, -0.321, z, 0.047, 0.056],
          [x * s, -0.384 - 0.022 * i, z + 0.04, 0.007],
        ],
        7,
      );
      tube(
        face,
        shell,
        [
          [x * s, -0.456, z, 0.054],
          [x * s, -0.404, z + 0.022, 0.035],
          [x * s, -0.341, z + 0.047, 0.007],
        ],
        8,
      );
    }
    tube(
      face,
      bone,
      [
        [s * 0.29, -0.443, 0.523, 0.083],
        [s * 0.338, -0.3, 0.624, 0.061],
        [s * 0.334, -0.174, 0.654, 0.002],
      ],
      9,
    );
  }
  plate(
    face,
    shell,
    [
      [-0.29, -0.457, 0.475],
      [0, -0.423, 0.646],
      [0.29, -0.457, 0.475],
      [0, -0.696, 0.507],
    ],
    0.423,
    0.052,
  );
  tube(
    face,
    shell,
    [
      [0, 0.502, 0.12, 0.25],
      [0, 0.86, -0.038, 0.176],
      [0, 1.128, -0.109, 0.001],
    ],
    9,
  );
  // A radius and ulna, five metacarpals and individually jointed digits.
  const cageStart = indices.length;
  indices.push(...ribs);
  const armStart = indices.length;
  function buildArm(parent) {
    const upper = joint(parent),
      lower = joint(parent),
      hand = joint(parent);
    const digits = [];
    function armBone(node, x0, x1, y0, y1, z0, z1, r) {
      const shape = [
        [0, 0.65],
        [0.056, 1],
        [0.144, 0.89],
        [0.276, 0.564],
        [0.59, 0.497],
        [0.806, 0.716],
        [0.906, 0.988],
        [0.977, 0.97],
        [1, 0.6],
      ];
      const path = shape.map(([u, s]) => [
        lerp(x0, x1, u),
        lerp(y0, y1, u) + sin(PI * u) * r * 0.29,
        lerp(z0, z1, u),
        r * s,
        r * s * 0.94,
      ]);
      tube(node, bone, path, 14);
      const ridge = path
        .slice(1, -1)
        .map(([x, y, z, w], j) => [
          x,
          y + w * 0.873,
          z + w * 0.43,
          0.013 * sin((PI * (j + 0.2)) / 7),
        ]);
      tube(node, shade, ridge, 6);
    }
    armBone(upper, 0, 1, 0, 0, 0, 0, 0.178);
    for (const s of [-1, 1]) {
      armBone(lower, 0.005, 0.995, 0.076 * s, 0.125 * s, 0.036 * s, -0.049 * s, 0.126);
      pad(lower, shell, 0.04, 0.084 * s, 0, 0.06, 0.118, 0.117);
    }
    pad(hand, shell, 0.001, 0, 0, 0.119, 0.14, 0.194);
    for (let j = 0; j < 4; j++) {
      const z = (j - 1.5) * 0.167;
      const x = 0.473 - 0.021 * (j - 1) ** 2;
      armBone(hand, 0.012, x, 0.004, -0.013 * (j - 1.5) ** 2, z * 0.57, z, 0.088);
      const scale = j === 1 ? 1.08 : j === 3 ? 0.83 : 1;
      const joint1 = joint(hand, x, 0, z);
      const joint2 = joint(joint1, 0.238, 0, 0);
      const joint3 = joint(joint2, 0.182, 0, 0);
      joint1.scale.setScalar(scale);
      pad(hand, shell, x - 0.025, 0.005, z, 0.112, 0.088, 0.096);
      armBone(joint1, 0, 0.243, 0, 0, 0, 0, 0.082);
      armBone(joint2, 0, 0.182, 0, 0, 0, 0, 0.074);
      tube(joint3, bone, [
        [0, 0, 0, 0.056],
        [0.06, 0, 0, 0.071],
        [0.159, -0.027, 0, 0.045],
        [0.244, -0.137, 0, 0.002],
      ]);
      digits.push([joint1, joint2, joint3]);
    }

    const thumb = joint(hand, 0.067, -0.067, -0.131),
      thumb2 = joint(thumb, 0.228),
      thumb3 = joint(thumb2, 0.201);
    armBone(thumb, 0, 0.228, 0, 0, 0, 0, 0.095);
    armBone(thumb2, 0, 0.201, 0, 0, 0, 0, 0.093);
    tube(thumb3, bone, [
      [0, 0, 0, 0.08],
      [0.08, 0, 0, 0.075],
      [0.18, -0.013, 0, 0.048],
      [0.227, -0.106, 0, 0.001],
    ]);
    function grasp(curl) {
      for (let i = 0; i < 4; i++) {
        const finger = digits[i],
          amount = clamp(curl + (i - 1.5) * 0.046, 0, 1);
        finger[0].rotation.set(0, (1.5 - i) * 0.18 * (1 - amount), 0.12 - 1.48 * amount, 'YZX');
        finger[1].rotation.z = -0.15 - 1.47 * amount;
        finger[2].rotation.z = -0.08 - 0.82 * amount;
      }
      thumb.rotation.set(0.79, 0.84 - 0.23 * curl, -0.33 - 0.59 * curl, 'YZX');
      thumb2.rotation.set(0, -0.47 - 0.83 * curl, 0);
      thumb3.rotation.set(0, -0.43 - 0.14 * curl, 0);
    }
    // An opposing thumb and curved fingers enclose a chest-sized hollow.
    // A normal fist would close through the target at the first knuckle.
    function seize(curl) {
      digits.forEach(([base, mid, tip], i) => {
        const bend = damp(i * 0.045, 0.87 + i * 0.043, curl);
        base.rotation.set(0, (1.5 - i) * (0.24 - 0.21 * bend), 0.07 - 1.36 * bend, 'YZX');
        mid.rotation.z = -0.23 - 0.96 * bend;
        tip.rotation.z = -0.13 - 0.08 * bend;
      });
      thumb.rotation.set(0.05, 0.68 - 0.31 * curl, -0.56 - 1.12 * curl, 'YZX');
      thumb2.rotation.set(0, -0.38, 0.29 + 0.54 * curl);
      thumb3.rotation.set(0, -0.16, 0.34 + 0.56 * curl);
    }
    return { upper, lower, hand, grasp, seize };
  }
  const { upper, lower, hand, grasp, seize } = buildArm(basis);
  const armSize = indices.length - armStart;
  const ward = buildArm(torso);
  // The flask and double-edged blade move with the striking hand, while
  // the blade can slide out through the stopper independently of the fist.
  let bottle, sword;
  if (red) {
    bottle = joint(basis);
    sword = joint(bottle, 0.39);
    pad(bottle, shade, -0.64, 0, 0, 0.47, 0.45, 0.44);
    pad(bottle, shell, -0.31, 0, 0, 0.28, 0.31, 0.31);
    tube(bottle, bone, [
      [-0.22, 0, 0, 0.146],
      [0.17, 0, 0, 0.117],
      [0.28, 0, 0, 0.155],
      [0.4, 0, 0, 0.118],
    ]);
    for (const x of [-0.39, -0.09, 0.23, 0.4]) {
      const width = x === -0.39 ? 0.309 : x === 0.4 ? 0.169 : 0.156;
      tube(bottle, x === -0.39 ? ink : sun, [
        [x - 0.041, 0, 0, width],
        [x + 0.041, 0, 0, width],
      ]);
    }
    const curve = [
      [0, 0, 0, 0.071, 0.047],
      [0.19, 0.042, 0, 0.183, 0.052],
      [0.49, 0.132, 0, 0.223, 0.05],
      [0.91, 0.097, 0, 0.191, 0.051],
      [1.32, 0.047, 0, 0.186, 0.051],
      [1.86, 0.158, 0, 0.158, 0.045],
      [2.18, 0.153, 0, 0.149, 0.041],
      [2.66, 0.083, 0, 0.108, 0.023],
      [3.31, 0.23, 0, 0.002, 0.002],
    ];
    tube(sword, 7, curve, 8);
    for (const s of [-1, 1]) {
      tube(
        sword,
        sun,
        curve.map(([x, y, z, ry]) => [x, y + ry * s * 0.96, z, 0.021]),
        6,
      );
      tube(
        sword,
        edge,
        curve.map(([x, y, z, ry, rz]) => [x, y, rz * s, 0.013]),
        6,
      );
      for (let i = 0; i < 5; i++) {
        const x = i * 0.51 + 0.11;
        tube(
          sword,
          sun,
          [
            [x, 0.13, s * 0.022, 0.08],
            [x + 0.13, 0.26, 0.01, 0.055],
            [x + 0.31, 0.29, 0.018, 0.031],
            [x + 0.47, 0.47, 0.012, 0.002],
          ],
          6,
        );
      }
    }
  }

  if (blue) {
    // Layered armour, swept helmet crests, greaves and split skirt give
    // Madara a standing silhouette distinct from the other two guardians.
    for (const s of [-1, 1]) {
      const panel = (node, tone, points, depth) =>
        plate(
          node,
          tone,
          points.map(([x, y, z]) => [x * s, y, z]),
          depth,
          0.044,
        );
      panel(
        face,
        shell,
        [
          [0.37, 0.58, 0.29],
          [0.93, 1.29, 0.08],
          [0.85, 0.67, 0.23],
          [0.63, 0.27, 0.42],
        ],
        0.17,
      );
      panel(
        face,
        bone,
        [
          [0.49, 0.43, 0.37],
          [1.04, 0.88, 0.04],
          [0.76, 0.24, 0.34],
        ],
        0.13,
      );
      tube(
        face,
        edge,
        [
          [s * 0.12, 0.41, 0.64, 0.015],
          [s * 0.66, 0.55, 0.43, 0.018],
          [s * 0.94, 1.24, 0.1, 0.002],
        ],
        7,
      );
      tube(torso, shade, [
        [s * 0.49, 0.28, 0, 0.45],
        [s * 0.76, -0.38, 0.18, 0.38],
        [s * 0.81, -1.04, 0.09, 0.26],
      ]);
      pad(torso, ink, s * 0.81, -1.04, 0.24, 0.31, 0.16, 0.48);
      panel(
        torso,
        shell,
        [
          [0.41, -0.31, 0.52],
          [0.76, -0.18, 0.65],
          [1.1, -0.34, 0.54],
          [1.05, -0.96, 0.36],
          [0.59, -1, 0.44],
        ],
        0.42,
      );
      for (let i = 0; i < 4; i++) {
        const y = 2.12 - i * 0.31,
          w = 1.16 - i * 0.09;
        panel(
          torso,
          i % 2 ? shell : bone,
          [
            [0, y, 0.95],
            [w, y + 0.15, 0.48],
            [w - 0.08, y - 0.13, 0.55],
            [0.17, y - 0.39, 0.92],
          ],
          0.22,
        );
        tube(
          torso,
          shade,
          [
            [s * 0.08, y - 0.33, 0.98, 0.039],
            [s * (w - 0.08), y - 0.09, 0.63, 0.021],
          ],
          7,
        );
        const bottom = 0.88 - i * 0.28;
        panel(
          torso,
          shell,
          [
            [0.37, bottom, 0.68],
            [1.08 + i * 0.09, bottom + 0.13, 0.24],
            [1.23 + i * 0.09, bottom - 0.24, 0.26],
            [0.54, bottom - 0.37, 0.63],
          ],
          0.64,
        );
      }
      panel(
        torso,
        shade,
        [
          [0, 0.92, 0.84],
          [0.56, 0.78, 0.77],
          [0.44, -0.36, 0.75],
          [0, -0.59, 0.89],
        ],
        0.29,
      );
      tube(
        torso,
        edge,
        [
          [s * 0.07, 0.85, 0.92, 0.026],
          [s * 0.34, 0.67, 0.85, 0.018],
          [s * 0.27, -0.24, 0.82, 0.002],
        ],
        6,
      );
    }
    // A diamond-section, slightly curved katana with luminous bevels,
    // braided grip, pommel and double guard. Its local X axis runs from
    // the middle of the hilt to the cutting tip.
    sword = joint(basis);
    tube(sword, ink, [
      [-1.3, 0, 0, 0.09],
      [-1.22, 0, 0, 0.14],
      [0.62, 0, 0, 0.14],
    ]);
    for (let i = 0; i < 12; i++) {
      const x = -1.22 + i * 0.157;
      tube(
        sword,
        i % 3 ? shell : bone,
        [
          [x, 0, 0, 0.157],
          [x + 0.056, 0, 0, 0.157],
        ],
        10,
      );
    }
    pad(sword, bone, -1.33, 0, 0, 0.16, 0.21, 0.21);
    tube(
      sword,
      shade,
      [
        [0.48, 0, 0, 0.35, 0.27],
        [0.56, 0, 0, 0.72, 0.37],
        [0.69, 0, 0, 0.59, 0.34],
        [0.77, 0, 0, 0.26, 0.18],
      ],
      8,
    );
    tube(
      sword,
      edge,
      [
        [0.56, 0, 0, 0.73, 0.38],
        [0.59, 0, 0, 0.72, 0.38],
      ],
      8,
    );
    const profile = [
      [0.68, 0, 0, 0.33, 0.103],
      [1.06, 0.018, 0, 0.348, 0.12],
      [3.8, 0.08, 0, 0.297, 0.104],
      [6.46, 0.27, 0, 0.215, 0.087],
      [7.16, 0.56, 0, 0.003, 0.003],
    ];
    tube(sword, 7, profile, 4);
    for (const s of [-1, 1]) {
      tube(
        sword,
        edge,
        profile.map(([x, y, z, r]) => [x, y + s * r, z, 0.029]),
        8,
      );
      tube(
        sword,
        bone,
        profile.map(([x, y, z, r, d]) => [x, y, s * d, 0.035]),
        6,
      );
    }
  }

  // A small matrix palette poses the entire guardian in a single draw.
  // One depth pass keeps layered violet glass from turning opaque where
  // the phalanges overlap the forearm or the mask overlaps the helmet.
  const palette = new Float32Array(16 * joints.length);
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('jointTone', new T.Float32BufferAttribute(tones, 2));
  geometry.computeVertexNormals();
  const uniforms = {
    pose: { value: palette },
    show: { value: 1 },
    clock: { value: 0 },
    charge: { value: 0 },
  };
  const skin = `
    uniform mat4 pose[${joints.length}];
    attribute vec2 jointTone;
    varying vec3 axis;
    varying vec3 eye;
    varying vec3 p;
    varying float kind;
    void main(){
      mat4 local=pose[int(jointTone.x)];
      p=(local*vec4(position,1.)).xyz;
      vec3 d0=local[0].xyz,d1=local[1].xyz,d2=local[2].xyz;
      vec3 n=normalize(mat3(local)*(normal/max(vec3(.0001),vec3(dot(d0,d0),dot(d1,d1),dot(d2,d2)))));
      axis=normalize(normalMatrix*n);
      kind=jointTone.y;
      eye=-(modelViewMatrix*vec4(p,1.)).xyz;
      #ifdef AURA
        float dist=length(eye);
        eye-=axis*min(.045,.005*dist);
      #endif
      gl_Position=projectionMatrix*vec4(-eye,1.);
    }`;
  const shadeCode = `
    varying vec3 axis;
    varying vec3 eye;
    varying vec3 p;
    varying float kind;
    uniform float show;
    uniform float clock;
    uniform float charge;
    void main(){
      vec3 n=normalize(axis);
      float norm=abs(dot(n,normalize(eye)));
      float noiseA=sin(7.1*p.x+5.6*p.z+clock*.114);
      float vein=sin(p.y*13.1-p.x*4.2+clock*.34+noiseA*.61);
      float band=sin(5.*p.y-5.*p.z+.44*noiseA-clock*.15);
      float l=dot(n,normalize(vec3(-.62,.86,.32)));
      float rim=1.-smoothstep(.1,.32,norm);
      vec3 low=vec3(.105,.014,.237);
      vec3 hi=vec3(.58,.232,.791);
      if(kind>.5) {low=vec3(.061,.009,.234);hi=vec3(.283,.096,.595);}
      if(kind>1.5){low=vec3(.021,.004,.077);hi=vec3(.15,.028,.355);}
      vec3 color=mix(low,hi,.10+.17*l+.65*smoothstep(.13,.163,l)+.07*band);
      float glint=smoothstep(.78,.81,l)*smoothstep(.06,.34,norm);
      color=mix(color,vec3(.864,.586,1.),(kind<1.5?.34:.11)*glint);
      color+=vec3(.018,.004,.045)*(1.+.45*noiseA+.25*vein);
      color+=vec3(.173,.043,.284)*(1.-smoothstep(.34,.57,norm));
      if(kind>2.5)color=vec3(.01,.001,.028);
      color=mix(color,vec3(.016,.001,.069),.93*rim);
      if(kind>4.5)color=vec3(2.8,1.1,.04)*(.97+.05*sin(clock*.33));
      if(kind>5.5)color=vec3(.94,.643,1.);
      float alpha=kind>2.5?1.:.899+.047*rim+.023*charge;
      #ifdef AURA
        color=vec3(.65,.078,.99);
        alpha=.20+.39*(1.-norm)+.08*vein;
      #endif
      #ifdef TOTSUKA
        color=vec3(color.b*1.28,color.r*.25,color.g*.057);
        if(kind>4.5)color=vec3(1.45,.73,.13);
        if(kind>5.5)color=vec3(1.66,1.,.74);
        if(kind>6.5)color=mix(vec3(1.21,.052,.003),vec3(1.5,.48,.02),.5+.5*band);
        #ifdef AURA
          color=vec3(1.,.137,.005);
        #endif
      #endif
      #ifdef COBALT
        color=vec3(.24*color.r,.37*color.b+.18*color.g,1.37*color.b);
        if(kind>4.5)color=vec3(1.65,1.52,.54);
        if(kind>5.5)color=vec3(.83,1.53,2.);
        if(kind>6.5)color=mix(vec3(.015,.28,.99),vec3(.41,1.32,2.16),.53+.34*band+.13*charge);
        #ifdef AURA
          color=vec3(.02,.67,1.47);
        #endif
      #endif
      gl_FragColor=vec4(color,alpha*show);
      #include <colorspace_fragment>
    }`;
  function draw(geometry, order, props) {
    const material = new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: skin,
      fragmentShader: shadeCode,
      ...props,
    });
    if (red) material.defines.TOTSUKA = 1;
    if (blue) material.defines.COBALT = 1;
    const batch = new T.Mesh(geometry, material);
    batch.frustumCulled = false;
    batch.renderOrder = order;
    root.add(batch);
    return batch;
  }
  draw(geometry, 3.1, {
    colorWrite: false,
    depthWrite: true,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
  });
  draw(geometry, 3.2, { depthFunc: T.LessEqualDepth });
  draw(geometry, 3.3, { defines: { AURA: 1 }, blending: T.AdditiveBlending, side: T.BackSide });
  // Rising ribbons of chakra. Each streamer follows its attachment joint.
  // Width and opacity taper independently to keep the interiors readable.
  const vapor = new T.BufferGeometry();
  const coords = [],
    seeds = [],
    winds = [];
  function streamer(part, x, y, z, r, h, phase, lean) {
    const start = coords.length / 3;
    for (let i = 0; i <= 14; i++) {
      for (const side of [-1, 1]) {
        coords.push(x, y, z);
        seeds.push(part.slot, phase, r, h, i / 14, side, lean);
      }
      if (!i) continue;
      const ad = start + 2 * i;
      winds.push(ad - 2, ad - 1, ad, ad - 1, ad + 1, ad);
    }
  }
  for (let i = 0; i < 59; i++) {
    const a = (tau * i) / 59;
    streamer(
      torso,
      1.25 * cos(a),
      0.012,
      0.84 * sin(a),
      0.14 + 0.156 * sin(i * 68) ** 2,
      1.23 + 1.9 * sin(19 * i) ** 2,
      i * 7,
      0.28 * cos(a),
    );
  }
  for (let i = 0; i < 19; i++) {
    const a = (tau * i) / 19;
    streamer(
      face,
      0.671 * cos(a),
      0.31,
      0.38 * sin(a) - 0.28,
      0.11 + 0.06 * cos(9 * i) ** 2,
      0.56 + 0.74 * cos(3 * i) ** 2,
      i * 4,
      0.39 * cos(a),
    );
  }
  const palmStart = winds.length;
  if (red || blue)
    for (let i = 0; i < 34; i++)
      streamer(
        sword,
        blue ? 0.68 + (6.4 * i) / 34 : (3 * i) / 34,
        0.12,
        0,
        0.078,
        0.31 + 0.43 * sin(i * 1.17) ** 2,
        i * 2.4,
        0.55,
      );
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32;
    const high = i % 2 === 0;
    streamer(
      high ? hand : lower,
      high ? 0.11 + 0.4 * cos(a) : 0.5 + 0.51 * cos(a),
      0.086 + 0.12 * sin(6 * a),
      0.213 * sin(a),
      0.053 + 0.067 * sin(7 * a) ** 2,
      0.31 + 0.45 * cos(61 * a) ** 2,
      i * 13,
      -0.26 - 0.21 * sin(11 * a),
    );
  }
  const params = new T.InterleavedBuffer(new Float32Array(seeds), 7);
  vapor.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  vapor.setAttribute('stream', new T.InterleavedBufferAttribute(params, 4, 0));
  vapor.setAttribute('shape', new T.InterleavedBufferAttribute(params, 3, 4));
  vapor.setIndex(winds);
  const aura = draw(vapor, 3.4, {
    side: T.DoubleSide,
    vertexShader: `
      uniform mat4 pose[${joints.length}];
      uniform float clock;
      attribute vec4 stream;
      attribute vec3 shape;
      varying vec3 flame;
      void main(){
        mat4 local=pose[int(stream.x)];
        vec3 p=(local*vec4(position,1.)).xyz;
        float w=stream.y+.148*clock;
        float u=shape.x;
        float wind=sin(u*6.29-w+cos(w*.4));
        float ripple=sin(u*12.-w*1.6);
        float flicker=.68+.20*sin(w*.48)+.10*cos(w*.77);
        float high=stream.w*u*flicker;
        vec4 center=modelViewMatrix*vec4(p,1.);
        float halfW=stream.z*(.42+.17*wind+.1*ripple)*(1.-pow(u,2.));
        center.x+=(shape.y*halfW+(shape.z*.86+.18*wind+.05*ripple)*high)*length(local[1].xyz);
        center.y+=high*length(local[1].xyz);
        gl_Position=projectionMatrix*center;
        flame=vec3(u,shape.y,flicker);
      }`,
    fragmentShader: `
      varying vec3 flame;
      uniform float show;
      void main(){
        float t=flame.x;
        float edge=abs(flame.y);
        float fade=(1.-t*t)*(1.-smoothstep(.89,1.,edge));
        vec3 color=mix(vec3(.312,.015,.671),vec3(.91,.231,1.),smoothstep(.56,.74,edge));
        color+=vec3(.31,.02,.54)*(1.-t);
        #ifdef TOTSUKA
          color=vec3(color.b*1.41,color.r*.094,.003);
        #endif
        #ifdef COBALT
          color=vec3(.12*color.r,.74*color.b,1.41*color.b);
        #endif
        gl_FragColor=vec4(color,fade*show*.87*flame.z);
        #include <colorspace_fragment>
      }`,
  });
  aura.material.forceSinglePass = true;
  // Hot specks lift off the wrist as the fist closes. The two longer
  // highlights are pinned to the eyes, so they turn with the face.
  const luminous = new T.BufferGeometry();
  const centers = [],
    sparks = [],
    triangles = [];
  function gleam(node, x, y, z, seed, mode) {
    const i = centers.length / 3;
    for (let a = 0; a < 4; a++) {
      centers.push(x, y, z);
      sparks.push(node.slot, seed, mode, a);
    }
    triangles.push(i, i + 1, i + 2, i + 2, i + 3, i);
  }
  for (const side of [-1, 1]) gleam(face, side * 0.249, 0.077, 0.675, 0, 0);
  for (let i = 0; i < 92; i++) {
    const a = 2.4 * i,
      r = 1.4 + 0.5 * sin(i * 1.7);
    gleam(torso, r * cos(a), 0.16, 0.83 * r * sin(a), 41.31 * i, 1);
  }
  const freeSparks = triangles.length;
  for (let i = 0; i < 38; i++) {
    const a = 2.4 * i;
    gleam(hand, 0.24 + 0.29 * sin(i * 1.72), 0.36 * cos(a), 0.41 * sin(a), 65.54 * i, 2);
  }
  luminous.setIndex(triangles);
  luminous.setAttribute('position', new T.Float32BufferAttribute(centers, 3));
  luminous.setAttribute('symbol', new T.Float32BufferAttribute(sparks, 4));
  draw(luminous, 3.5, {
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `
      uniform mat4 pose[${joints.length}];
      uniform float clock;
      uniform float charge;
      attribute vec4 symbol;
      varying vec2 local;
      varying float warm;
      varying float fade;
      void main(){
        mat4 joint=pose[int(symbol.x)];
        vec3 center=(modelViewMatrix*joint*vec4(position,1.)).xyz;
        local=vec2(symbol.w==1.||symbol.w==2.?1.:-1.,symbol.w>=2.?1.:-1.);
        float i=symbol.y;
        if(symbol.z==0.){
          warm=1.;
          fade=.7+.09*cos(.3*clock)+.21*charge;
          center.xy+=local*vec2(.48,.19);
        }else{
          warm=0.;
          bool wrist=symbol.z>1.5;
          float v=fract(.013*clock*(1.+.44*sin(i))+i);
          fade=sin(v*3.14159);
          float drift=sin(i*7.3);
          float size=(.012+.009*drift)*fade;
          center.y+=v*(wrist?.98:4.)*(.81+.35*cos(i*9.14));
          center.x+=v*(.29*sin(clock*.094+i)+.45*drift);
          center.xy+=size*vec2(local.x+local.y*drift,local.y*2.7);
        }
        gl_Position=projectionMatrix*vec4(center,1.);
      }`,
    fragmentShader: `
      uniform float show;
      varying vec2 local;
      varying float warm;
      varying float fade;
      void main(){
        float d=length(local);
        float a=1.-smoothstep(0.,1.,d);
        vec3 violet=mix(vec3(.48,.059,.96),vec3(.94,.78,1.),a*a);
        vec3 color=mix(violet,vec3(1.,.43,.024),warm);
        #ifdef TOTSUKA
          color=mix(vec3(1.,.15,.01),vec3(1.,.82,.28),a);
        #endif
        #ifdef COBALT
          color=mix(vec3(.07,.48,1.),vec3(.87,1.45,1.78),a);
        #endif
        float ray=(1.-smoothstep(.0,.125,abs(local.y)))*(1.-abs(local.x));
        gl_FragColor=vec4(color,(a*a+ray*.5*warm)*show*fade);
        #include <colorspace_fragment>
      }`,
  }).material.forceSinglePass = true;
  // Hand keys are expressed in target space. The wrist tilts into the hit
  // before the elbow catches up, with the claws closing on staggered ticks.
  const shoulder = new V(),
    elbow = new V(),
    wrist = new V(),
    axis = new V(1, 0, 0),
    delta = new V();
  function link(node, start, end, size) {
    node.position.copy(start);
    const length = delta.subVectors(end, start).length();
    node.scale.set(max(0.02, length), size, size);
    node.quaternion.setFromUnitVectors(axis, delta.normalize());
  }
  const guardBase = new V(1.19, 2.12, -0.13),
    guardElbow = new V(),
    guardWrist = new V();
  function commitPose() {
    basis.updateMatrixWorld(true);
    for (let i = 0; i < joints.length; i++) joints[i].matrixWorld.toArray(palette, i * 16);
  }

  // The hand grows behind the target and folds around the torso. The palm
  // follows the caught rig through the lift, with no screen-space offsets.
  function holdVictim(foe, t) {
    const target = rigs[foe.id];
    const reach = damp(0, 10, t),
      squeeze = damp(8, 21, t);
    const crush = damp(21, 29, t) + 0.42 * damp(36, 41, t);
    const release = damp(42, 46, t);
    const tall = foe.id === 1;
    const size = (tall ? 1.86 : 1.65) * (0.62 + 0.38 * reach) * (1 - 0.08 * crush);
    uniforms.show.value = 0.94 * damp(0, 5, t) * (1 - release);
    uniforms.charge.value = crush;
    geometry.setDrawRange(armStart, armSize);
    luminous.setDrawRange(freeSparks, triangles.length - freeSparks);
    vapor.setDrawRange(palmStart, winds.length - palmStart);
    torso.scale.setScalar(0.0001);
    root.updateMatrixWorld(true);
    if (target.bones?.chest) {
      target.bones.chest.getWorldPosition(wrist);
      wrist.y -= 0.29;
    } else {
      wrist.copy(target.root.position);
      wrist.y += tall ? 1.29 : 1.08;
    }
    root.worldToLocal(wrist);
    hand.rotation.set(
      -1.71 + 0.22 * crush,
      0.27 - 0.3 * reach,
      -0.33 + 0.34 * reach - 0.24 * release,
      'ZYX',
    );
    hand.scale.setScalar(size);
    delta.set(0.247, -0.187, 0).multiplyScalar(size).applyQuaternion(hand.quaternion);
    wrist.sub(delta);
    wrist.x = lerp(-0.34, wrist.x, reach) - 0.68 * release;
    wrist.z -= 0.32 * (1 - reach) + 0.48 * release;
    wrist.y = lerp(0.73, wrist.y, reach) - 0.11 * release;
    shoulder.set(-0.05, 1.3, -0.46);
    elbow.set(-0.71 + 0.53 * reach, 0.69 + 0.24 * squeeze, -0.71 - 0.12 * crush);
    link(upper, shoulder, elbow, size);
    link(lower, elbow, wrist, size);
    hand.position.copy(wrist);
    seize((0.07 + 0.78 * squeeze + 0.13 * crush) * (1 - release));
  }

  // Sample the sword's hilt and point from the same motion at arbitrary
  // attack ticks. The afterimage can be reconstructed after a rollback.
  function bladePose(node, t) {
    const lift = damp(0, 16, t),
      cut = damp(16, 24, t),
      settle = damp(24, 31, t),
      back = damp(32, 50, t);
    node.position.set(
      -0.89 + 0.55 * lift + 1.73 * cut + 0.08 * settle - 0.88 * back,
      2.84 + 2.97 * lift - 4.01 * cut - 0.14 * settle + 0.72 * back,
      1.47 - 0.4 * lift - 1.53 * cut + 0.95 * settle + 0.23 * back,
    );
    node.rotation.set(
      0,
      0.29 - 0.19 * lift + 0.04 * cut - 0.31 * settle,
      0.22 + 0.68 * lift - 1.19 * cut - 0.023 * settle + 0.32 * back,
      'YXZ',
    );
    node.scale.x = 0.1 + 0.9 * damp(-1, 10, t) - 0.59 * back;
  }
  function makeCleaveTrail() {
    const n = 18,
      trail = new T.PlaneGeometry(1, 1, 1, n);
    const coords = trail.attributes.position;
    coords.setUsage(T.DynamicDrawUsage);
    const mat = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { pressure: { value: 0 } },
      vertexShader: `
        varying vec2 coord;
        void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader: `
        varying vec2 coord;
        uniform float pressure;
        void main(){
          float side=coord.x, v=coord.y;
          float bands=.45+.3*sin(131.*side+v*4.)+.25*cos(32.*side-v*1.6);
          float rim=smoothstep(.963,.99,side);
          float cut=smoothstep(.82,.98,v);
          vec3 c=mix(vec3(.013,.19,.85),vec3(.29,1.12,1.47),max(rim,cut));
          float a=pressure*smoothstep(0.,.24,side)*v*(.17+.23*bands+.42*rim+.41*cut);
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }
      `,
    });
    mat.forceSinglePass = true;
    const arc = new T.Mesh(trail, mat);
    arc.frustumCulled = false;
    arc.renderOrder = 3.6;
    root.add(arc);
    const sample = new T.Object3D(),
      point = new V();
    return function sweep(t) {
      arc.visible = t > 16 && t < 35;
      if (!arc.visible) return;
      mat.uniforms.pressure.value = damp(16, 20, t) * (1 - damp(25, 35, t));
      for (let i = 0; i <= n; i++) {
        bladePose(sample, max(16, t - (6 * i) / n));
        for (let end = 0; end < 2; end++) {
          point
            .set(end ? 7.16 : 0.72, end ? 0.56 : 0, 0)
            .applyQuaternion(sample.quaternion)
            .add(sample.position);
          coords.setXYZ(i * 2 + end, point.x, point.y, point.z);
        }
      }
      coords.needsUpdate = true;
    };
  }
  const cleaveTrail = blue && makeCleaveTrail();
  const swordGrip = blue && new T.Quaternion().setFromEuler(new T.Euler(0, PI / 2, 0.64, 'YXZ'));
  function cleave(t) {
    const lift = damp(0, 16, t),
      cut = damp(16, 25, t),
      back = damp(32, 49, t);
    const press = cut - 0.48 * back;
    uniforms.show.value = damp(-1, 8, t) * (1 - damp(34, 53, t));
    uniforms.charge.value = damp(12, 23, t) * (1 - damp(24, 33, t));
    const mass = 1.66 * (0.62 + 0.38 * damp(-1, 9, t));
    torso.scale.setScalar(mass);
    torso.position.set(-2.12 + 0.54 * press, 1.1 * mass - 0.16 * press, -0.61);
    torso.rotation.set(
      -0.065 * lift + 0.32 * press,
      PI / 2 + 0.46 * lift - 0.7 * press,
      -0.07 * lift + 0.12 * press,
      'YXZ',
    );
    face.rotation.set(
      0.26 - 0.11 * lift + 0.08 * press,
      -0.37 * lift + 0.54 * press,
      0.085 - 0.07 * lift,
      'YXZ',
    );
    // The free arm opens as a counterweight to the cutting shoulder.
    guardElbow.set(1.62 + 0.21 * lift, 1.05 + 0.22 * lift, -0.21 - 0.63 * press);
    guardWrist.set(1.22 + 0.57 * press, 1.33 + 0.36 * lift - 0.73 * press, 1.12 - 1.03 * press);
    link(ward.upper, guardBase, guardElbow, 1.27);
    link(ward.lower, guardElbow, guardWrist, 1.27);
    ward.hand.position.copy(guardWrist);
    ward.hand.rotation.set(0.51, -1.26, -0.18 - 0.24 * press, 'YZX');
    ward.hand.scale.setScalar(1.18);
    ward.grasp(0.45 + 0.42 * lift - 0.71 * press);
    bladePose(sword, t);
    cleaveTrail(t);
    hand.quaternion.copy(sword.quaternion).multiply(swordGrip);
    hand.scale.setScalar(1.91);
    delta.set(0.254, -0.161, 0).multiplyScalar(1.91).applyQuaternion(hand.quaternion);
    wrist.copy(sword.position).sub(delta);
    hand.position.copy(wrist);
    grasp(0.98);
    torso.updateMatrix();
    shoulder.set(-1.19, 2.16, -0.12).applyMatrix4(torso.matrix);
    elbow.copy(shoulder).lerp(wrist, 0.51);
    elbow.x -= 0.32 + 0.58 * lift - 0.21 * press;
    elbow.y -= 0.77 + 0.45 * lift - 0.75 * press;
    elbow.z += 0.77 + 0.35 * lift;
    link(upper, shoulder, elbow, 2.16);
    link(lower, elbow, wrist, 2.1);
  }

  const moves = new Set([
    'kick',
    'cross',
    'finish',
    'rise',
    'heavy',
    'air',
    'wheel',
    'dive',
    'lift',
    'chain',
    'brand',
    'snare',
    'susanoo',
  ]);
  root.visible = false;
  return function updateGuardian(b, time) {
    other?.(b, time);
    const f = b.p[0].id === id ? b.p[0] : b.p[1];
    root.visible = false;
    if (f.id !== id || !rigs[id].root.visible || b.portrait || b.rewind) return;
    const foe = f === b.p[0] ? b.p[1] : b.p[0];
    const capture = id === 2 && f.mode === 'throw' && foe.mode === 'caught';
    if (blue || capture) {
      if (b.sixPaths !== true || b.cut || f.broken || (blue && f.mode !== 'barrage')) return;
      const axis = blue && f.aim ? f.aim : b.mirror?.target === f ? b.mirror.axis : b.axis;
      const t = f.t + (b.stop ? 0 : time - b.time);
      root.position.copy(rigs[id].root.position);
      root.rotation.y = atan2(-axis.z * f.face, axis.x * f.face);
      root.scale.z = f.face;
      uniforms.clock.value = time;
      root.visible = true;
      if (capture) holdVictim(foe, t);
      else cleave(t);
      commitPose();
      return;
    }
    if (!f.move || (red ? f.mode !== 'nova' : !moves.has(f.mode))) return;
    const ultimate = red || f.mode === 'susanoo';
    const cut = ultimate && b.cut && b.action === f;
    const sub = time - b.time;
    const t = cut ? -b.cut + sub : f.t + (b.stop ? 0 : sub);
    const doubleCut = f.mode === 'chain' && !f.finisher;
    const hit = f.move[0];
    const age = t - hit;
    const bloom = red
      ? damp(0, 10, t)
      : ultimate
        ? damp(-37, -12, t)
        : damp(-1, min(hit - 2, 5), t);
    const fade = ultimate
      ? damp(41, 58, t)
      : damp(red ? 6 : 1.5, min(red ? 14 : 9, f.move[2] - hit), doubleCut ? t - f.move[1] : age);
    const strength = bloom * (1 - fade);
    if (strength < 0.012) return;
    root.visible = true;
    geometry.setDrawRange(
      ultimate ? 0 : cageStart,
      ultimate ? indices.length : ribs.length + armSize,
    );
    luminous.setDrawRange(
      ultimate ? 0 : freeSparks,
      ultimate ? triangles.length : triangles.length - freeSparks,
    );
    vapor.setDrawRange(
      ultimate ? 0 : palmStart,
      ultimate ? winds.length : winds.length - palmStart,
    );
    const body = rigs[id].root;
    root.position.copy(body.position);
    const reflected = b.mirror?.target === f && rigs.mirror;
    const axis = reflected ? b.mirror.axis : b.axis;
    root.rotation.y = atan2(-axis.z * f.face, axis.x * f.face);
    root.scale.z = f.face;
    const foeRoot = (reflected || rigs[foe.id]).root;
    const gap = Math.hypot(
      foeRoot.position.x - body.position.x,
      foeRoot.position.z - body.position.z,
    );
    const reach = min(f.move[3] / 143, max(0.74, gap));
    const vertical = clamp(foeRoot.position.y - body.position.y, -0.75, 0.86);
    const wind = damp(-hit, -2, age);
    const reverse = doubleCut ? damp(hit + 0.2, f.move[1], t) : 0;
    const strike = damp(-min(7, hit), 0.85, age) - 0.32 * sin(reverse * PI);
    const over = damp(0.1, 6, age);
    const impact = ultimate
      ? max(1 - damp(0, 8, Math.abs(age)), 1 - damp(0, 8, Math.abs(t - 31)))
      : 1 - damp(0, 8, Math.abs(age));
    uniforms.show.value = strength;
    uniforms.clock.value = time;
    uniforms.charge.value = impact;
    const dx = camera ? camera.position.x - body.position.x : -axis.z;
    const dz = camera ? camera.position.z - body.position.z : axis.x;
    const viewAngle = atan2((dx * axis.x + dz * axis.z) * f.face, dz * axis.x - dx * axis.z);
    let size = 1,
      pitch = 0,
      roll = 0,
      sway = 0,
      grip = 0;
    if (ultimate) {
      const lift = red ? damp(0, 12, t) : damp(-32, -4, t);
      const drawBack = damp(-9, 10, t);
      const first = damp(10, red ? 18 : 22, t);
      const second = damp(23, 31, t);
      const release = damp(33, 50, t);
      const surge = first - 0.29 * sin(second * PI) + second * 0.29 - 0.71 * release;
      const h = sin(second * PI);
      torso.scale.setScalar(0.74 + 0.26 * lift);
      const orient = cut ? viewAngle * 0.94 : viewAngle * 0.76 + 0.31 + 0.14 * surge;
      const horizontal = cut ? -0.11 : -1.07 + 0.32 * surge - 0.07 * drawBack;
      const offset = cut ? -1.51 : -1.47;
      const yaw = orient - 0.21 * drawBack + 0.11 * lift + 0.17 * surge;
      torso.position.set(
        horizontal * cos(viewAngle) + offset * sin(viewAngle),
        -0.64 * (1 - lift) - 0.19 * surge - 0.66 * fade,
        -horizontal * sin(viewAngle) + offset * cos(viewAngle),
      );
      torso.rotation.set(0.045 + 0.15 * surge, yaw, -0.06 - 0.045 * surge, 'YXZ');
      face.rotation.set(
        0.34 - 0.22 * lift + 0.073 * surge + 0.045 * sin(time * 0.12),
        orient - yaw + 0.032 + 0.14 * surge,
        0.12 - 0.23 * surge,
        'YXZ',
      );
      // The other arm braces the ribcage, opening up as the punch lands.
      guardElbow.set(1.43 + 0.42 * first, 1.06 + 0.28 * lift, 0.01 - 0.57 * first);
      guardWrist.set(
        1.69 + 0.21 * first,
        0.96 + 0.57 * drawBack - 0.22 * first,
        0.82 - 0.52 * first,
      );
      link(ward.upper, guardBase, guardElbow, 1.48);
      link(ward.lower, guardElbow, guardWrist, 1.48);
      ward.hand.position.copy(guardWrist);
      ward.hand.rotation.set(0.6, -0.89, 0.02 - 0.76 * first, 'YZX');
      ward.hand.scale.setScalar(1.35);
      ward.grasp(0.11 + 0.61 * lift - 0.34 * first + 0.13 * h);
      shoulder.set(
        torso.position.x - 1.24 * cos(yaw),
        2.18 - 0.32 * surge,
        torso.position.z + 1.24 * sin(yaw),
      );
      elbow.set(
        lerp(shoulder.x - 0.18, reach * 0.23, first),
        1.03 + 0.94 * drawBack - 0.24 * surge + 0.31 * h,
        shoulder.z + 0.21 + 0.44 * first,
      );
      const back = -1.45 - 0.76 * drawBack + 0.21 * lift;
      const raised = -0.33 - drawBack * 0.12;
      wrist.set(
        lerp(back * cos(viewAngle) + raised * sin(viewAngle), reach - 0.85, first) -
          0.56 * h +
          0.28 * second -
          0.71 * release,
        lerp(0.82 + 1.53 * drawBack + 0.31 * lift, 1.36 + vertical, first) +
          1.18 * h -
          0.27 * second +
          0.37 * release,
        lerp(raised * cos(viewAngle) - back * sin(viewAngle), 0.24, first) - 0.89 * release,
      );
      pitch = 0.42 + 1.13 * drawBack - 1.72 * first - 0.43 * h - 0.31 * second + 0.33 * release;
      roll = 1.24 + 0.16 * first + 0.5 * second;
      sway = -0.85 * (1 - first) - 0.14 * first;
      grip = 0.19 + 0.32 * drawBack + 0.46 * first - 0.34 * release;
      size = 1.54;
    } else {
      const cage = (0.56 + 0.12 * strength) * (1 - 0.31 * fade);
      torso.scale.set(cage, 0.79 * cage, cage);
      torso.position.set(-0.07, 0.14 + 0.05 * wind, -0.02);
      torso.rotation.set(0, 1.34 + 0.57 * (strike - reverse), 0.11 - 0.14 * strike, 'YXZ');
      const up = f.mode === 'rise' || f.mode === 'lift' || f.route === 'up';
      const down = f.mode === 'heavy' || f.mode === 'dive' || f.route === 'down';
      const sweep = f.mode === 'cross' || f.mode === 'snare' || (doubleCut && !f.stage);
      const mass = sweep ? 1.17 : down ? 1.43 : 1.29;
      // A full hand at point blank would hide both faces. Keep the
      // spectral forearm behind the shoulder and below the sight line.
      const room = damp(0.65, 1.66, reach);
      const height = up ? 0.46 : down ? 1.53 : 1.08;
      size = mass * (0.69 + 0.29 * room) * (0.58 + 0.42 * strength);
      shoulder.set(-0.14, height - 0.23, -0.51);
      elbow.set(
        -0.85 + 0.24 * wind + (0.1 + 0.21 * reach) * strike,
        0.64 + (height - 1.07) * 0.9 + 0.38 * wind + (down ? 0.13 : up ? -0.24 : 0.17) * strike,
        -0.67 + 0.31 * strike,
      );
      const arc = sin(PI * strike);
      uniforms.show.value *= 0.83 + 0.15 * room;
      const k = reach - (sweep ? 0.8 : 0.498) * size + 0.04;
      wrist.set(
        lerp(-0.48, k, strike) + 0.24 * over - 0.63 * fade,
        lerp(height + 0.12 * wind, 1.08 + vertical + (up ? -0.23 : down ? 0.18 : 0), strike) +
          (up ? -0.18 : down ? 0.21 : 0.18) * arc +
          (up ? 0.53 : down ? -0.53 : 0.07) * over,
        lerp(-0.64, sweep ? 0.32 : 0.216, strike) +
          0.18 * arc +
          (sweep ? 0.31 : 0) * over -
          0.48 * reverse -
          0.39 * fade -
          (1 - room) * 0.448,
      );
      pitch =
        (down ? 0.64 : up ? 0.08 : 0.57) * (1 - strike) +
        (up ? 0.72 : down ? -0.75 : -0.12) * strike;
      roll = up
        ? -0.1 + 1.12 * strike
        : down
          ? 1.17 - 0.17 * strike
          : sweep
            ? 1.73
            : 1.08 + 0.17 * strike;
      sway = -0.46 * (1 - strike) + (sweep ? 0.03 : -0.09) * strike - (1 - room) * 0.52;
      grip = 0.11 + (sweep ? 0.045 : 0.81) * damp(-4, 1, age) - 0.16 * fade;
      if (doubleCut) {
        roll += reverse * 1.92;
        pitch += reverse * (up ? 0.37 : -0.34);
        grip += reverse * (sweep ? 0.65 : -0.62);
      }
    }
    if (red) {
      // Low, lateral sweep at tick 18. Withdraw through an ascending arc
      // before the thrust at 31. Both contacts use the simulated range.
      const windup = damp(0, 11, t),
        sweep = damp(10, 22, t),
        pull = damp(21, 26, t);
      const thrust = damp(25, 31, t),
        exit = damp(35, 52, t);
      const cross = sweep * (1 - pull),
        low = damp(9, 17, t) * (1 - pull);
      const along =
        -0.95 - 0.76 * windup + 0.98 * sweep - 0.83 * pull + 1.61 * thrust - 1.38 * exit;
      const high = 1.41 + 0.99 * windup - 1.77 * low - 1.23 * pull + 0.23 * thrust + 0.48 * exit;
      const angle =
        -0.51 - 0.51 * windup + 1.34 * sweep - 0.47 * pull + 0.15 * thrust - 0.71 * exit;
      const tilt = 0.27 + 0.63 * windup - 0.91 * sweep - 0.14 * pull + 0.11 * thrust + 0.23 * exit;
      bottle.position.set(
        along,
        high + vertical * (low + thrust),
        -0.93 + 0.88 * cross + 0.78 * thrust - 0.58 * exit,
      );
      bottle.rotation.set(0.13, -angle, tilt, 'YXZ');
      sword.scale.x = 0.01 + damp(4, 12, t) * (1 - 0.91 * exit) * (1 - 0.29 * pull + 0.51 * thrust);
      wrist.set(-0.34, 0.12, -0.071).applyQuaternion(bottle.quaternion).add(bottle.position);
      elbow.set(
        shoulder.x - 0.86 + thrust * 0.86,
        1.14 + 0.39 * windup - 0.88 * low - 0.45 * pull,
        shoulder.z - 0.34,
      );
      pitch = tilt - 0.27;
      roll = 1.51;
      sway = -angle + 0.14;
      grip = 0.88;
      size = 1.19;
    }

    link(upper, shoulder, elbow, size);
    link(lower, elbow, wrist, size);
    hand.position.copy(wrist);
    hand.rotation.set(roll, sway, pitch, 'ZYX');
    hand.scale.setScalar(size);
    grasp(grip);
    commitPose();
  };
};
// Shared shape builder for jointed chakra figures. Shapes are tessellated
// once when the arena loads. Each return value owns its own matrix palette.
window.makeSpiritSculptor = function () {
  const V = THREE.Vector3;
  const { sin, cos, PI, min, max } = Math,
    tau = PI * 2;
  const joints = [],
    positions = [],
    tones = [],
    indices = [];
  function joint(parent, x = 0, y = 0, z = 0) {
    const obj = new THREE.Object3D();
    obj.position.set(x, y, z);
    obj.slot = joints.length;
    joints.push(obj);
    if (parent) parent.add(obj);
    return obj;
  }
  const basis = joint();
  function point(obj, tone, x, y, z) {
    positions.push(x, y, z);
    tones.push(obj.slot, tone);
  }
  // Sweep an elliptic cross section along a bone. Parallel transport keeps
  // a single seam on the inside of the bent ribs, horns and tapered talons.
  function tube(obj, tone, path, n = 12) {
    let v = new V(0, 0, 1);
    const centers = path.map((p) => new V(...p));
    path.forEach(([x, y, z, rx, ry = rx], i) => {
      const center = centers[i],
        last = centers[min(path.length - 1, i + 1)];
      const dir = new V().subVectors(last, centers[max(i - 1, 0)]).normalize();
      if (Math.abs(dir.dot(v)) > 0.998) v.set(0, 1, 0);
      const u = new V().crossVectors(v, dir).normalize();
      v.crossVectors(dir, u).normalize();
      const start = positions.length / 3;
      for (let j = 0; j < n; j++) {
        const p = center
          .clone()
          .addScaledVector(u, rx * cos((j * tau) / n))
          .addScaledVector(v, ry * sin((j * tau) / n));
        point(obj, tone, p.x, p.y, p.z);
        if (i) {
          const a = start + j,
            b = start + ((j + 1) % n);
          indices.push(a - n, b - n, a, b - n, b, a);
        }
      }
      for (let j = 1; j < n - 1; j++) {
        if (i === 0) indices.push(start, start + j + 1, start + j);
        if (i === path.length - 1) indices.push(start, start + j, start + j + 1);
      }
    });
  }
  function pad(obj, tone, x, y, z, rx, ry = rx, rz = rx) {
    const ring = [];
    for (let i = 0; i <= 9; i++) {
      const a = PI * (i / 9 - 0.5) * 0.992;
      ring.push([x, y + sin(a) * ry, z, rx * cos(a), rz * cos(a)]);
    }
    tube(obj, tone, ring, 14);
  }
  // Convex wedges for the mask plates. Outward bevels catch a sharp,
  // continuous rim light while deep overlaps break up the silhouette.
  function plate(obj, tone, outline, depth, bevel = 0.026) {
    const coords = outline.map((p) => new V(...p));
    const center = coords.reduce((q, v) => q.add(v), new V()).divideScalar(coords.length);
    let area = 0;
    const n = coords.length;
    for (let i = 0; i < n; i++) {
      const a = coords[i],
        b = coords[(i + 1) % n];
      area += a.x * b.y - a.y * b.x;
    }
    if (area < 0) coords.reverse();
    const ab = positions.length / 3;
    for (let r = 0; r < 3; r++) {
      for (let j = 0; j < n; j++) {
        const a = coords[j].clone();
        if (r === 0) a.z -= depth;
        if (r === 2) {
          a.lerp(center, 0.13);
          a.z += bevel;
        }
        point(obj, tone, a.x, a.y, a.z);
        const u = ab + r * n + j,
          w = ab + r * n + ((j + 1) % n);
        if (r) indices.push(u - n, w - n, u, w - n, w, u);
      }
    }
    for (let i = 1; i < n - 1; i++) {
      indices.push(ab, ab + i + 1, ab + i);
      const k = ab + 2 * n;
      indices.push(k, k + i, k + i + 1);
    }
  }
  return { joint, basis, pad, tube, plate, joints, positions, tones, indices };
};
