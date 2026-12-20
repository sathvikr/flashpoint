'use strict';
// Kirin. The antlers, split lightning whiskers and fangs are sections of
// the same three-dimensional mesh. Its neck and tail follow the head down
// the strike path, with a delayed, travelling wave along the spine.
window.makeKirin = function (scene, rigs, camera) {
  const T = THREE,
    V = T.Vector3;
  const { sin, cos, atan2, min, max, PI } = Math;
  const ease = (a, b, v) => T.MathUtils.smoothstep(v, a, b);
  const { joint, basis, tube, pad, plate, joints, positions, tones, indices } =
    window.makeSpiritSculptor();
  const root = new T.Group();
  root.name = 'Kirin';
  root.visible = false;
  scene.add(root);
  const dark = 0,
    azure = 1,
    blue = 2,
    edge = 3,
    white = 4,
    iris = 5;
  const skull = joint(basis),
    jaw = joint(skull, 0, -0.135, -0.047);
  // Forward is +Z. The lower jaw has its own hinge, well back from the
  // upper incisors, so both rows stay visible at low camera angles.
  pad(skull, dark, 0, 0.084, -0.178, 0.742, 0.689, 0.855);
  pad(skull, azure, 0, 0.132, 0.236, 0.61, 0.508, 0.644);
  pad(skull, dark, 0, -0.118, 0.461, 0.459, 0.308, 0.754);
  tube(
    skull,
    azure,
    [
      [0, 0.296, 0.219, 0.318, 0.373],
      [0, 0.174, 0.689, 0.231, 0.29],
      [0, 0.114, 1.122, 0.164, 0.245],
      [0, 0.096, 1.376, 0.199, 0.344],
      [0, -0.02, 1.543, 0.131, 0.281],
    ],
    10,
  );
  tube(
    skull,
    dark,
    [
      [0, 0.17, 1.139, 0.136, 0.217],
      [0, 0.085, 1.427, 0.195, 0.353],
      [0, 0.015, 1.608, 0.099, 0.271],
    ],
    9,
  );
  tube(
    jaw,
    dark,
    [
      [0, 0, 0, 0.161, 0.398],
      [0, -0.191, 0.425, 0.162, 0.414],
      [0, -0.247, 0.94, 0.144, 0.322],
      [0, -0.218, 1.37, 0.132, 0.263],
      [0, -0.138, 1.518, 0.061, 0.189],
    ],
    11,
  );
  // Forward crest and electric ridge down the snout.
  tube(
    skull,
    azure,
    [
      [0, 0.338, 0.556, 0.182, 0.134],
      [0, 0.773, 0.126, 0.14, 0.131],
      [0, 1.112, -0.343, 0.077, 0.061],
      [0, 1.612, -1.037, 0.001],
    ],
    8,
  );
  tube(skull, edge, [
    [0, 1.603, -1.005, 0.012],
    [0, 0.621, 0.361, 0.065],
    [0, 0.276, 0.813, 0.076],
    [0, 0.196, 1.205, 0.038],
    [0, 0.211, 1.401, 0.028],
  ]);
  const whips = [];
  for (const s of [-1, 1]) {
    const wedge = (color, path, thickness = 0.06, depth = 0.016) =>
      plate(
        skull,
        color,
        path.map(([x, y, z]) => [s * x, y, z]),
        thickness,
        depth,
      );
    // Tall swept horns with a second, shorter fork.
    tube(
      skull,
      dark,
      [
        [s * 0.394, 0.443, -0.106, 0.222],
        [s * 0.603, 0.883, -0.373, 0.146],
        [s * 0.774, 1.26, -0.762, 0.092],
        [s * 0.912, 1.566, -1.401, 0.001],
      ],
      9,
    );
    tube(
      skull,
      blue,
      [
        [s * 0.5, 0.541, -0.136, 0.144],
        [s * 0.78, 0.992, -0.469, 0.064],
        [s * 1.049, 1.086, -0.923, 0.003],
      ],
      8,
    );
    tube(
      skull,
      edge,
      [
        [s * 0.462, 0.604, -0.008, 0.063],
        [s * 0.705, 1.094, -0.481, 0.044],
        [s * 0.888, 1.501, -1.27, 0.006],
      ],
      7,
    );
    // The mane is picked out as a broken cyan silhouette.
    for (let j = 0; j < 7; j++) {
      const a = j * PI * 0.178 - 0.62;
      const x = cos(a),
        y = sin(a),
        spread = 1.57 + 0.23 * sin(j * 2.41);
      tube(
        skull,
        j % 3 === 1 ? azure : dark,
        [
          [s * 0.371 * x, 0.17 + 0.37 * y, -0.381, 0.31],
          [s * 0.907 * x, 0.198 + 0.78 * y, -0.723, 0.247],
          [s * spread * x, 0.19 + spread * y, -1.394 + 0.27 * cos(j * 2.86), 0.001],
        ],
        8,
      );
    }
    wedge(
      azure,
      [
        [0.045, 0.413, 0.725],
        [0.371, 0.793, 0.258],
        [0.934, 0.876, -0.289],
        [0.589, 0.444, 0.194],
        [0.221, 0.237, 0.709],
      ],
      0.169,
      0.05,
    );
    wedge(
      edge,
      [
        [0.115, 0.338, 0.742],
        [0.438, 0.61, 0.475],
        [0.852, 0.748, 0.069],
        [0.527, 0.479, 0.429],
        [0.241, 0.234, 0.708],
      ],
      0.077,
      0.028,
    );
    wedge(
      dark,
      [
        [0.107, 0.234, 0.703],
        [0.62, 0.528, 0.381],
        [0.616, 0.178, 0.419],
        [0.309, 0.077, 0.633],
      ],
      0.133,
      0.055,
    );
    wedge(
      iris,
      [
        [0.232, 0.228, 0.737],
        [0.573, 0.384, 0.522],
        [0.502, 0.239, 0.599],
        [0.354, 0.172, 0.695],
      ],
      0.033,
    );
    wedge(
      white,
      [
        [0.285, 0.239, 0.75],
        [0.488, 0.331, 0.617],
        [0.437, 0.253, 0.665],
      ],
      0.014,
      0.007,
    );
    wedge(
      azure,
      [
        [0.275, 0.083, 0.664],
        [0.683, 0.191, 0.384],
        [0.891, 0.461, 0.056],
        [0.713, -0.218, 0.211],
        [0.499, -0.347, 0.442],
      ],
      0.278,
      0.06,
    );
    tube(
      skull,
      blue,
      [
        [s * 0.373, -0.04, 0.53, 0.151],
        [s * 0.776, 0.079, 0.171, 0.213],
        [s * 1.351, 0.33, -0.327, 0.004],
      ],
      9,
    );
    tube(
      skull,
      azure,
      [
        [s * 0.44, -0.12, 0.26, 0.154],
        [s * 0.93, -0.176, -0.11, 0.169],
        [s * 1.63, -0.091, -0.72, 0.003],
      ],
      8,
    );
    // Longer outer lip frames the teeth against dark sky.
    const top = [],
      bottom = [];
    for (let i = 0; i < 8; i++) {
      const u = i / 7;
      const z = 0.296 + u * 1.181;
      const x = 0.476 - 0.147 * u + 0.047 * cos(6 * u);
      const y = -0.237 + 0.255 * u + 0.039 * cos(u * 6);
      const fang = i === 0 || i === 5 ? 0.283 : 0.151 + 0.038 * sin(i * 1.624);
      top.push([s * x, y, z, 0.084]);
      bottom.push([s * (x - 0.064), -0.047 - 0.08 * u, z, 0.06]);
      tube(
        skull,
        i % 2 ? white : blue,
        [
          [s * x, y, z, 0.095],
          [s * (x - 0.013), y - 0.093, z + 0.029, 0.069],
          [s * (x - 0.05), y - fang * 1.32, z - 0.068, 0.002],
        ],
        8,
      );
      tube(
        jaw,
        i % 2 ? blue : edge,
        [
          [s * (x - 0.091), -0.126, z, 0.085],
          [s * (x - 0.072), -0.022, z + 0.029, 0.052],
          [s * (x - 0.047), fang * 0.95, z - 0.048, 0.003],
        ],
        7,
      );
    }
    tube(skull, dark, top);
    tube(jaw, azure, bottom);
    tube(
      skull,
      edge,
      top.map(([x, y, z]) => [x * 1.103, y + 0.046, z, 0.027]),
      7,
    );
    tube(
      jaw,
      azure,
      [
        [s * 0.18, -0.209, 0.973, 0.122],
        [s * 0.27, -0.48, 0.643, 0.088],
        [s * 0.41, -0.891, 0.052, 0.002],
      ],
      9,
    );
    pad(skull, dark, s * 0.234, 0.134, 1.494, 0.093, 0.066, 0.088);
    // Lightning whiskers kink sharply at the brow and then stream back.
    const whip = joint(skull, s * 0.289, 0.056, 1.35);
    whips.push(whip);
    const points = [
      [0, 0, 0, 0.051],
      [s * 0.39, 0.084, -0.054, 0.043],
      [s * 0.565, 0.194, 0.163, 0.038],
      [s * 1.03, 0.276, 0.118, 0.033],
      [s * 1.21, 0.233, -0.31, 0.029],
      [s * 1.591, 0.382, -0.381, 0.023],
      [s * 1.946, 0.617, -1.38, 0.001],
    ];
    tube(whip, edge, points, 7);
    tube(
      whip,
      white,
      points.map(([x, y, z, w]) => [x, y + 0.018, z + 0.021, w * 0.47]),
      6,
    );
    tube(
      skull,
      azure,
      [
        [s * 0.519, 0.244, -0.12, 0.214],
        [s * 0.91, 0.479, -0.35, 0.156],
        [s * 1.072, 0.763, -0.59, 0.046],
        [s * 1.226, 1.01, -0.928, 0.003],
      ],
      9,
    );
  }
  // The first vertebra sits inside the skull. Along each section pale
  // scales branch from a dark core into jagged, outward-pointing fins.
  const vertebrae = [];
  for (let i = 0; i < 17; i++) {
    const part = joint(basis);
    vertebrae.push(part);
    tube(
      part,
      dark,
      [
        [0, 0, -0.12, 0.96],
        [0, 0, 0.31, 1.089],
        [0, 0, 0.96, 0.91],
        [0, 0, 1.18, 0.84],
      ],
      14,
    );
    for (const s of [-1, 1]) {
      tube(
        part,
        i % 3 ? azure : blue,
        [
          [s * 0.808, 0.37, -0.01, 0.18],
          [s * 0.892, 0.541, 0.395, 0.214],
          [s * 0.762, 0.734, 0.853, 0.173],
          [s * 0.602, 1.11, 1.29, 0.022],
        ],
        7,
      );
      tube(
        part,
        blue,
        [
          [s * 0.6, -0.496, 0.19, 0.076],
          [s * 0.937, 0.009, 0.399, 0.064],
          [s * 0.946, 0.372, 0.808, 0.019],
        ],
        7,
      );
      tube(
        part,
        azure,
        [
          [s * 0.64, -0.138, 0.22, 0.194],
          [s * 1.138, 0.17, 0.996, 0.177],
          [s * 1.44, 0.482, 1.562, 0.001],
        ],
        8,
      );
    }
  }
  const palette = new Float32Array(16 * joints.length);
  const uniforms = {
    pose: { value: palette },
    clock: { value: 0 },
    show: { value: 1 },
    power: { value: 1 },
  };
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('part', new T.Float32BufferAttribute(tones, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const vertexShader = `
    uniform mat4 pose[${joints.length}];
    attribute vec2 part;
    varying vec3 p;
    varying vec3 n;
    varying vec3 eye;
    varying float kind;
    void main(){
      mat4 local=pose[int(part.x)];
      p=(local*vec4(position,1.)).xyz;
      kind=part.y;
      n=normalize(normalMatrix*(mat3(local)*normal));
      eye=-(modelViewMatrix*vec4(p,1.)).xyz;
      #ifdef TRACE
        eye-=n*.029;
      #endif
      gl_Position=projectionMatrix*vec4(-eye,1.);
    }`;
  const fragmentShader = `
    varying vec3 p;
    varying vec3 n;
    varying vec3 eye;
    varying float kind;
    uniform float clock;
    uniform float show;
    uniform float power;
    void main() {
      vec3 normalV=normalize(n);
      float a=abs(dot(normalV,normalize(eye)));
      vec3 ice=vec3(.14,.77,1.65);
      vec3 rim=vec3(.78,1.08,1.44);
      float light=dot(normalV,normalize(vec3(.1,.83,.42)));
      float lines=sin(10.*p.x+2.5*p.y+11.*p.z-.61*clock);
      vec3 c=mix(vec3(.002,.006,.021),vec3(.009,.087,.196),smoothstep(.43,.49,light));
      if(kind>.5)c=mix(vec3(.011,.078,.21),ice*.74,smoothstep(.125,.185,light));
      if(kind>1.5)c=mix(vec3(.014,.268,.53),ice,smoothstep(.034,.052,light));
      c+=ice*pow(1.-a,2.8)*.47;
      c+=ice*smoothstep(.94,.99,lines)*.034;
      c=mix(c,rim,1.-smoothstep(.11,.246,a));
      c=mix(c,ice,.13*power);
      if(kind>2.5)c=rim;
      if(kind>3.5)c=vec3(1.18,1.28,1.36);
      if(kind>4.5)c=vec3(2.21,.003,.018);
      float alpha=show;
      #ifdef TRACE
        c=mix(ice,rim,a);
        alpha*=.59+.25*power;
      #endif
      gl_FragColor=vec4(c,alpha);
      #include <colorspace_fragment>
    }`;
  function layer(order, props) {
    const mat = new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      ...props,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    root.add(mesh);
  }
  layer(3.1, {
    depthWrite: true,
    colorWrite: false,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
  });
  layer(3.2, {});
  layer(3.3, { defines: { TRACE: 1 }, blending: T.AdditiveBlending, side: T.BackSide });
  // The glare at each eye is carried on the vertex palette. One short
  // trailing wisp follows its brow, like the red line in a discharge.
  const flashes = new T.BufferGeometry(),
    verts = [],
    params = [],
    faces = [];
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const start = verts.length / 3;
      const u = i / 17,
        side = sign * (0.371 + u * 0.95);
      for (let j = 0; j < 4; j++) {
        verts.push(side, 0.258 + 0.763 * u, 0.741 - 0.35 * u);
        params.push(j === 1 || j === 2 ? 1 : -1, j < 2 ? -1 : 1, u);
      }
      faces.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }
  flashes.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  flashes.setAttribute('spark', new T.Float32BufferAttribute(params, 3));
  flashes.setIndex(faces);
  const glints = new T.Mesh(
    flashes,
    new T.ShaderMaterial({
      uniforms,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform mat4 pose[${joints.length}];
      attribute vec3 spark;
      varying vec3 ray;
      void main(){
        vec4 p=modelViewMatrix*pose[${skull.slot}]*vec4(position,1.);
        float u=spark.z;
        p.xy+=spark.xy*(u==0.?vec2(.67,.29):vec2(.148,.101)*(1.-.56*u));
        p.z+=.084;
        ray=spark;
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      uniform float show;
      uniform float power;
      varying vec3 ray;
      void main(){
        float d=length(ray.xy);
        float a=pow(max(0.,1.-d),2.);
        a+=.62*(1.-smoothstep(.01,.106,abs(ray.y)))*(1.-abs(ray.x));
        gl_FragColor=vec4(vec3(1.66,.014,.027),show*(1.-ray.z)*a*(1.26+.27*power));
        #include <colorspace_fragment>
      }`,
    }),
  );
  glints.frustumCulled = false;
  glints.renderOrder = 3.6;
  root.add(glints);
  // Side branches change course every four frames while each root stays
  // pinned to its own vertebra. Taper off instead of ending in square caps.
  const cloud = new T.BufferGeometry(),
    tips = [],
    seeds = [],
    tris = [];
  for (let j = 0; j < 15; j++) {
    const bone = vertebrae[(j * 7) % 12];
    for (let i = 0; i <= 17; i++) {
      const start = tips.length / 3;
      for (const direction of [-1, 1]) {
        tips.push(0, 0, 0.4);
        seeds.push(j, i, direction, bone.slot);
      }
      if (i) tris.push(start - 2, start - 1, start, start - 1, start + 1, start);
    }
  }
  cloud.setIndex(tris);
  cloud.setAttribute('position', new T.Float32BufferAttribute(tips, 3));
  cloud.setAttribute('branch', new T.Float32BufferAttribute(seeds, 4));
  const filaments = new T.Mesh(
    cloud,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform mat4 pose[${joints.length}];
      uniform float clock;
      attribute vec4 branch;
      varying vec2 taper;
      varying float energy;
      void main(){
        vec4 q=modelViewMatrix*pose[int(branch.w)]*vec4(position,1.);
        float j=branch.x;
        float u=branch.y/17.;
        float tick=floor(clock*.27+j*.36);
        float k=tick*32.+j*4.02;
        float angle=3.14159*mod(j,2.)+.73*sin(k);
        vec2 d=vec2(cos(angle),sin(angle));
        vec2 n=vec2(-d.y,d.x);
        float amp=4.87+2.98*cos(1.39*j);
        float bend=sin(5.*u+2.31*j)*.74;
        float noise=sin(174.13*u+k*41.)*.29+sin(18.8*u+k*3.61)*.138;
        float s=u+.021*sin(231.*u-k*26.);
        float thickness=(1.-u)*(.112+.041*cos(j*12.169));
        q.xy+=d*amp*s+n*((bend+noise)*smoothstep(0.,.17,u)+thickness*branch.z);
        gl_Position=projectionMatrix*q;
        taper=vec2(u,branch.z);
        energy=.72+.27*cos(k*.64);
      }`,
      fragmentShader: `
      varying vec2 taper;
      varying float energy;
      uniform float show;
      void main(){
        float core=1.-smoothstep(.06,.51,abs(taper.y));
        vec3 ice=mix(vec3(.074,.61,.967),vec3(.95,1.,1.),core);
        gl_FragColor=vec4(ice,energy*(1.-taper.x)*show);
        #include <colorspace_fragment>
      }`,
    }),
  );
  filaments.frustumCulled = false;
  filaments.material.forceSinglePass = true;
  filaments.renderOrder = 3.7;
  root.add(filaments);
  const a = new V(),
    b = new V(),
    dir = new V(),
    zAxis = new V(0, 0, 1);
  function spine(out, i, t, side) {
    const shift = i * 0.71;
    const delayed = t - shift;
    const drop = ease(18, 36, delayed);
    const dive = ease(27, 40, delayed);
    const approach = ease(-8, 17, delayed);
    const roll = i * 0.536 - 1.56 + t * 0.034;
    const bend = ease(0, 6, i);
    const x =
      side *
      (-3.48 +
        1.65 * approach +
        1.83 * drop +
        bend * (3.72 * sin(roll) - 0.24 * shift) -
        0.71 * min(i, 5) -
        0.4 * (1 - bend));
    const y =
      7.35 -
      2.32 * approach +
      0.24 * sin(0.24 * delayed) -
      4.16 * drop +
      i * 0.54 +
      0.81 * bend * sin(0.78 * roll) +
      0.58 * (1 - dive);
    const z = -2.46 + 1.21 * approach + 1.25 * dive - 0.37 * i + bend * (1.51 * cos(roll) - 0.34);
    return out.set(x, y, z);
  }
  return function animateKirin(duel, time) {
    root.visible = false;
    const f = duel.p[0].id === 2 ? duel.p[0] : duel.p[1];
    if (
      f.id !== 2 ||
      !rigs[2].root.visible ||
      duel.portrait ||
      duel.rewind ||
      duel.cut ||
      f.mode !== 'kirin' ||
      !f.focusPoint
    )
      return;
    const t = f.t + (duel.stop ? 0 : time - duel.time);
    const show = ease(-1, 6, t) * (1 - ease(36, 46, t));
    if (show < 0.005) return;
    root.visible = true;
    const target = f.focusPoint;
    root.position.set(target.x / 143, (target.y || 0) / 143, target.z / 143);
    const x = camera.position.x - root.position.x,
      z = camera.position.z - root.position.z;
    root.rotation.y = atan2(x, z);
    const side = f.face;
    const p = ease(19, 34, t);
    const yaw = side * (1.29 - 0.18 * ease(-2, 15, t) - 0.87 * p);
    const pitch = 0.907 + 0.093 * sin(0.22 * t) + 0.494 * p;
    const lift = ease(-7, 15, t);
    const size = (1.31 + 0.21 * lift) * (1 - 0.29 * ease(31, 40, t));
    spine(skull.position, 0, t, side);
    skull.position.x += side * 0.4 * ease(18, 34, t);
    skull.scale.setScalar(size);
    skull.rotation.set(pitch, yaw, side * (0.12 - 0.2 * sin(t * 0.24)), 'YXZ');
    jaw.rotation.x = 0.29 + 0.45 * lift + 0.058 * sin(0.51 * t) - 0.47 * ease(27, 35, t);
    for (let i = 0; i < whips.length; i++) {
      whips[i].rotation.set(
        0.2 * sin(0.21 * t + i),
        0.12 * sin(0.28 * t + i),
        0.21 * sin(0.37 * t + i),
      );
    }
    a.copy(skull.position);
    for (let i = 0; i < vertebrae.length; i++) {
      const section = vertebrae[i];
      spine(b, i + 1, t, side);
      section.position.copy(a);
      dir.subVectors(b, a);
      const radius = (1 - i * 0.053) * 0.582 * size;
      section.scale.set(radius, radius, max(0.001, dir.length()));
      section.quaternion.setFromUnitVectors(zAxis, dir.normalize());
      section.rotateZ(0.27 * sin(t * 0.08 + i * 0.23));
      a.copy(b);
    }
    basis.updateMatrixWorld(true);
    for (let i = 0; i < joints.length; i++) joints[i].matrixWorld.toArray(palette, i * 16);
    uniforms.show.value = show;
    uniforms.power.value = 0.24 + 0.61 * p + 0.14 * sin(time * 0.48);
    uniforms.clock.value = time;
  };
};
