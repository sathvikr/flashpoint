'use strict';

// Cypress Falls. All distances are in metres, including the shoreline.
// Geometry is built once. Wind, water and the light shafts follow fight time.
window.makeCypressFalls = (scene, clock, wash, storm, output, stone, foliage) => {
  const T = THREE;
  const { sin, cos, pow, abs, PI, max, min, hypot } = Math;
  const tau = 2 * PI;
  const field = new T.Group();
  field.name = 'Cypress Falls';
  field.visible = false;
  scene.add(field);
  let seed = 381674;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const range = (lo, hi) => lo + (hi - lo) * rand();
  const mix = (a, b, f) => a.map((x, i) => x + (b[i] - x) * f);
  const tone = (a, t) => a.map((x) => x * t);
  const polar = (a, r, y = 0) => [sin(a) * r, y, -cos(a) * r];
  const add = (v, d) => v.map((x, i) => x + d[i]);
  const clamp01 = (x) => max(0, min(1, x));
  const smooth = T.MathUtils.smoothstep;
  const texture = (source, wrap = false) => {
    const t = new T.Texture(source);
    if (wrap) t.wrapS = t.wrapT = T.MirroredRepeatWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const horizon = texture(image.summits, true);
  const wind = { value: new T.Vector4() };
  const players = { value: new T.Vector4() };
  const common = {
    time: clock,
    storm,
    grain: { value: wash },
    wind,
    players,
    panorama: { value: horizon },
  };
  const header = `
    uniform sampler2D grain,panorama;
    uniform vec4 wind,players;
    uniform float time,storm;
    varying vec3 pt;
    varying vec2 st;
  `;
  const groundVertex = `void main(){
    st=uv;
    pt=position;
    gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
  }`;
  // Colours here are picked in display space, like the painted textures.
  const shader = (name, geometry, vertex, fragment, uniforms = {}, options = {}) => {
    const material = new T.ShaderMaterial({
      uniforms: { ...common, ...uniforms },
      vertexShader: header + vertex,
      fragmentShader:
        header +
        fragment +
        `
          gl_FragColor.rgb=mix(gl_FragColor.rgb,gl_FragColor.rgb*vec3(.42,.53,.73),storm);
          ${output}
        }`,
      ...options,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    field.add(mesh);
    return mesh;
  };
  const sky = shader(
    'The blue divide',
    new T.SphereGeometry(164, 54, 24),
    `void main(){
      pt=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(pt+cameraPosition,1.);
    }`,
    `void main(){
      vec3 dir=normalize(pt);
      float theta=atan(dir.x,-dir.z)/3.14159265;
      float h=asin(dir.y);
      // Mirror the ends of the plate behind the trees, without a mip seam.
      float u=.315+theta;
      float v=clamp(.192+1.47*h,.007,.997);
      vec3 view=texture2D(panorama,vec2(u,v)).rgb;
      view=mix(view,vec3(.057,.29,.71),smoothstep(.511,.714,h));
      view=mix(vec3(.38,.75,.828),view,smoothstep(-.089,.046,h));
      float sun=max(0.,dot(dir,normalize(vec3(-.41,1.,.45))));
      view+=vec3(1.,.88,.52)*(.16*pow(sun,9.)+2.8*pow(sun,190.));
      if(storm>.001){
        vec2 p=dir.xz/(.34+max(dir.y,0.));
        float a=.49*length(p)-time*.16;
        p=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
        vec3 stormPaint=texture2D(grain,p*.21).rgb;
        float depth=texture2D(grain,p*.36+.23*stormPaint.r+time*.023).g+.47*stormPaint.b;
        vec3 cloud=mix(vec3(.083,.121,.235),vec3(.54,.68,.96),smoothstep(.32,.88,depth));
        view=mix(view,cloud,storm*smoothstep(.018,.16,h));
      }
      gl_FragColor=vec4(view,1.);
    `,
    {},
    { side: T.BackSide, depthWrite: false },
  );
  sky.renderOrder = -15;
  sky.frustumCulled = false;

  // The combat rectangle is level. A small strip of ground outside it
  // rises into the sun, then drops into a pool. Keep the same shore
  // equation for water, banks, flowers, roots and stones.
  function radius(x, z) {
    const u = x / 12.65,
      v = z / 9.17;
    return (
      pow(u ** 6 + v ** 6, 1 / 6) + 0.016 * sin(1.3 * x + 0.93 * z) + 0.011 * sin(0.5 * x - 2.1 * z)
    );
  }
  function height(x, z) {
    const r = radius(x, z);
    return (
      smooth(r, 0.88, 0.987) * (0.094 + 0.063 * sin(x * 1.6 + z) + 0.027 * sin(z * 2)) -
      0.92 * smooth(r, 0.99, 1.055)
    );
  }
  // Bake contact and canopy shadows at a fixed world scale. Low ground
  // details are too small to warrant moving the character shadow map.
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 1024;
  const pen = atlas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, 1024, 1024);
  pen.setTransform(1024 / 28, 0, 0, 1024 / 21, 512, 512);
  function groundShade(x, z, w, h, amount) {
    pen.save();
    pen.translate(x, z);
    pen.scale(w, h);
    pen.globalAlpha = amount;
    const shade = pen.createRadialGradient(0, 0, 0.16, 0, 0, 1);
    shade.addColorStop(0, '#000');
    shade.addColorStop(0.6, '#0007');
    shade.addColorStop(1, '#0000');
    pen.fillStyle = shade;
    pen.fillRect(-1, -1, 2, 2);
    pen.restore();
  }
  const occlusion = new T.CanvasTexture(atlas);
  const land = new T.PlaneGeometry(27.6, 20.55, 164, 128);
  land.rotateX(-PI / 2);
  const points = land.attributes.position;
  for (let i = 0; i < points.count; i++) {
    points.setY(i, height(points.getX(i), points.getZ(i)));
  }
  const pattern = `
    float shore(vec2 p) {
      vec2 d=p/vec2(12.65,9.17);
      d=d*d*d;
      return pow(dot(d,d),.16667)+.016*sin(1.3*p.x+.93*p.y)+.011*sin(.5*p.x-2.1*p.y);
    }
  `;
  shader(
    'Sparring ground',
    land,
    groundVertex,
    pattern +
      `
    uniform sampler2D earth,grass,shadowMapField;
    void main(){
      vec2 p=pt.xz;
      float r=shore(p);
      vec3 paper=texture2D(grain,p*.36).rgb;
      vec4 fleck=texture2D(grain,p*vec2(1.32,2.21)).rgba;
      vec2 uv=vec2(p.x,-p.y)/vec2(24.2,16.7)+.5;
      float edge=max(abs(uv.x-.5),abs(uv.y-.5))*2.;
      vec3 ground=texture2D(earth,uv+.0017*(fleck.rg-.37)).rgb;
      float green=smoothstep(-.064,.034,ground.g-ground.r);
      ground*=mix(vec3(.937,1.02,1.13),vec3(.655,1.001,1.09),green);
      vec3 leaves=texture2D(grass,p*vec2(.12,.24)+.063*paper.rg).rgb;
      leaves=leaves*vec3(.72,.916,.57)+vec3(.004,.017,.131);
      float steppe=smoothstep(.85,1.02,edge+.068*(paper.g-.39)+.12*(fleck.r-.37));
      vec3 col=mix(ground,leaves,steppe);
      float dabs=smoothstep(.49,.524,paper.r+fleck.g*.31)-.43;
      col+=.14*(paper.g-.398)+.085*(fleck.r-.38)+.03*dabs+.025*(fleck.a-.5);
      // Clouds pass slowly across the clearing. Sharper cast leaf shapes
      // flutter at the margin, leaving the fighters against warm ground.
      vec2 leafUV=(p+vec2(-1.72,1.13))*.092;
      vec3 branches=texture2D(grain,leafUV).rgb;
      float opening=texture2D(grain,p*.29+vec2(-.018,.009)*time).b;
      float leaf=branches.r+.23*opening+.13*paper.g+.17*fleck.g;
      float crown=smoothstep(.49,.94,r+.156*sin(p.x*.67)-.04*p.y+.19*branches.g);
      float shade=smoothstep(.637,.718,leaf)*crown;
      float cloud=smoothstep(.42,.78,texture2D(grain,p*.036+vec2(.009,-.006)*time).r);
      col*=mix(vec3(1.),vec3(.58,.708,.807),.76*shade+.32*cloud);
      col+=vec3(.032,.03,.009)*(1.-crown);
      float canopy=1.-texture2D(shadowMapField,p/vec2(28.,-21.)+.5+.006*(fleck.rg-.35)).r;
      float rim=smoothstep(.77,1.,r)*.26;
      col*=mix(vec3(1.),vec3(.46,.61,.74),min(1.,canopy+rim));
      float moss=smoothstep(.977,1.021,r);
      col=mix(col,vec3(.142,.334,.227)*(.74+paper.g),moss);
      gl_FragColor=vec4(col,1.);
    `,
    {
      earth: { value: texture(image.meadow) },
      grass: { value: texture(image.turf, true) },
      shadowMapField: { value: occlusion },
    },
  );
  const pond = new T.PlaneGeometry(210, 210);
  pond.rotateX(-PI / 2);
  pond.translate(0, -0.304, 0);
  shader(
    'Glacier pool',
    pond,
    groundVertex,
    pattern +
      `
    void main(){
      vec2 p=pt.xz;
      vec3 dir=normalize(pt-cameraPosition);
      float distanceToBank=shore(p)-1.02;
      vec2 wave=texture2D(grain,p*.09+vec2(time*.022,-time*.018)).rg;
      vec2 ripple=texture2D(grain,p*vec2(.19,.46)+wave*.24+time*.041).rg;
      float foam=texture2D(grain,p*vec2(.52,1.39)+ripple*.27-vec2(0.,time*.073)).b;
      vec3 refl=reflect(dir,normalize(vec3(.059*(wave.x-.41),1.,.047*(ripple.y-.39))));
      float u=.315+atan(refl.x,-refl.z)/3.14159265;
      float v=min(.93,.185+1.33*refl.y);
      vec3 sky=texture2D(panorama,vec2(u,v)+.18*(ripple-.39)).rgb;
      float tint=clamp(.6*wave.x+.4*ripple.x+.04*foam,0.,1.);
      vec3 cyan=mix(vec3(.028,.359,.528),vec3(.035,.843,.846),tint);
      cyan=mix(cyan,sky,clamp(.51+dir.y,.18,.68));
      cyan+=.17*smoothstep(.53,.56,ripple.x);
      cyan+=vec3(.19,.435,.433)*(1.-smoothstep(.01,.18,distanceToBank));
      float w=distanceToBank+.017*(ripple.x-.4);
      float lip=1.-smoothstep(.004,.012,abs(w-.011));
      lip+=.77*(1.-smoothstep(.001,.004,abs(w-.026+.007*wave.x)));
      float sun=smoothstep(.572,.656,foam*.56+ripple.y*.44);
      vec3 color=mix(cyan,vec3(.885,.993,.991),clamp(lip+sun,0.,1.));
      gl_FragColor=vec4(mix(color,vec3(.418,.788,.863),smoothstep(24.,76.,length(p))),1.);
    `,
  );

  // Batch all painted surfaces with the same material. A crease is an
  // actual change of plane, with an independent ink value on each side.
  function batch() {
    const vertices = [],
      tones = [],
      coords = [],
      index = [];
    function point(p, color, u = 0, v = 0) {
      const idx = vertices.length / 3;
      vertices.push(...p);
      tones.push(...color);
      coords.push(u, v);
      return idx;
    }
    return {
      point,
      tri(a, b, c) {
        index.push(a, b, c);
      },
      quad(a, b, c, d) {
        index.push(a, b, c, a, c, d);
      },
      geometry() {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
        g.setAttribute('pigment', new T.Float32BufferAttribute(tones, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
        g.setIndex(index);
        return g;
      },
    };
  }
  const colorVertex = `attribute vec3 pigment;
    varying vec3 ink;
    void main(){
      pt=position; st=uv; ink=pigment;
      gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
    }`;
  // Fade the landscape through successively bluer planes. Nothing on
  // the bank should come between the lens and a cornered player.
  const atmosphere = `
    varying vec3 ink;
    vec3 mist(vec3 color){
      float d=distance(pt,cameraPosition);
      float blue=smoothstep(11.,55.,d);
      float haze=.072+.41*blue+.29*blue*(1.-smoothstep(-.51,2.44,pt.y));
      return mix(color,vec3(.438,.737,.865),haze);
    }
    bool occluding(){
      return dot(pt.xz,cameraPosition.xz-pt.xz)>-1. && length(pt.xz)>9.;
    }
  `;
  const crags = batch();
  const shadeLedge = [0.166, 0.255, 0.338],
    sunLedge = [0.979, 0.844, 0.609];
  function sandstone([x, y, z], rx, h, rz, heading, moss = 0.66) {
    if (hypot(x, z) < 16)
      groundShade(x + h * 0.21, z - h * 0.21, rx * 2 + 0.21 * h, rz * 2 + 0.18 * h, 0.91);
    const count = h > 2 ? 12 : 8;
    const peak = range(-0.14, 0.14);
    const off = range(-0.19, 0.19);
    const columns = [];
    const skew = range(-0.2, 0.2);
    for (let i = 0; i < count; i++) {
      const a = heading + ((i + range(-0.18, 0.18)) * tau) / count;
      const sx = sin(a),
        cz = cos(a);
      const px = Math.sign(sx) * pow(abs(sx), 0.52) * range(0.91, 1.06);
      const pz = Math.sign(cz) * pow(abs(cz), 0.52) * range(0.91, 1.06);
      const top = 1 + off * pz * 0.41 + range(-0.08, 0.05);
      const belt = range(0.22, 0.61);
      const cliff = (r, t, cut = 0) => [
        x + rx * (r * px + skew * t + cut * pz),
        y + h * t,
        z + rz * (r * pz + peak * t - cut * px),
      ];
      columns.push([
        cliff(1.18, -0.04),
        cliff(1.02, 0.17),
        cliff(range(0.87, 1), belt, 0.05),
        cliff(0.95, belt + 0.032, 0.04),
        cliff(0.86, top - 0.088, 0.11),
        cliff(0.75, top, 0.1),
      ]);
    }
    const tint = range(0.8, 1.14);
    const cap = crags.point(
      [x + rx * skew, y + h, z + rz * peak],
      mix(sunLedge, [0.66, 0.803, 0.214], moss),
      0,
      0,
    );
    for (let i = 0; i < count; i++) {
      const a = columns[i],
        b = columns[(i + 1) % count];
      const dx = a[4][0] - b[4][0],
        dz = a[4][2] - b[4][2];
      const lum = clamp01(0.38 + (0.61 * dx + 0.58 * dz) / max(0.001, hypot(dx, dz)));
      const col = tone(mix(shadeLedge, sunLedge, 0.11 + 0.81 * lum), tint);
      const top = mix(
        tone(sunLedge, 0.73 + 0.37 * lum),
        mix([0.23, 0.46, 0.23], [0.674, 0.831, 0.266], lum),
        moss,
      );
      const u = range(0, 1),
        span = hypot(dx, dz) / (h > 2 ? 3 : 1.55);
      function facet(v, clr, t) {
        return crags.point(v, clr, t, v[1] / (h > 2 ? 3.83 : 1.31));
      }
      for (let j = 0; j < 5; j++) {
        const dark = [0.603, 0.91, 0.48, 0.968, 0.94][j];
        const lower = tone(col, dark);
        const upper = j === 4 ? top : tone(col, [0.86, 0.8, 0.68, 1.08, 1][j]);
        crags.quad(
          facet(a[j], lower, u),
          facet(b[j], lower, u + span),
          facet(b[j + 1], upper, u + span),
          facet(a[j + 1], upper, u),
        );
      }
      crags.tri(cap, facet(a[5], top, u), facet(b[5], top, u + span));
    }
  }
  const cascades = [
    // bearing, distance, width at the lip, drop
    [1.54, 30, 9.6, 7.68],
    [-1.19, 32, 10.5, 8.6],
    [2.868, 33, 5.75, 5.34],
  ];
  const trees = [],
    hedges = [];
  for (const [a, r, width, h] of cascades) {
    for (let i = -6; i <= 6; i++) {
      const start = add(polar(a, r + 2.28, -0.64), polar(a + PI / 2, i * width * 0.149));
      const shoulder = abs(i) > 3;
      const high = h + (shoulder ? range(0.61, 3.8) : range(-0.42, 0.08));
      sandstone(start, width * range(0.123, 0.219), high, 2.63 * range(0.76, 1.23), a, 0.36);
      hedges.push([add(start, [0, high - 0.1, 0]), 2.6]);
      if (shoulder || i === -3) trees.push([add(start, [0, high - 0.3, 0]), range(0.55, 1.03)]);
      if (shoulder) {
        const step = add(start, polar(a, -range(2.31, 4.5)));
        sandstone(step, range(1.1, 2.83), high * range(0.37, 0.7), 2.24, a, 0.9);
        for (let j = 0; j < 3; j++) {
          const foot = add(step, [range(-1.91, 1.72), 0, range(-2.5, 2.5)]);
          sandstone(foot, range(0.59, 2), range(0.77, 2.8), range(0.93, 1.76), a);
        }
      }
    }
  }
  // Short wooded spits alternate with open water so the far mountains
  // pass in and out of view as a sidestep turns the camera.
  for (const [a, r, l, s] of [
    [-0.35, 23, 10, 1.18],
    [0.37, 19, 5, 0.62],
    [1.96, 23, 8, 1.1],
    [2.54, 28, 5, 0.94],
    [-2.56, 24, 7, 1.32],
    [-1.83, 20, 7, 0.93],
    [0.79, 45, 12, 0.66],
  ]) {
    for (let j = 0; j < l; j++) {
      const p = polar(a + (j - l * 0.5) * 0.11, r + range(-1.46, 1.66), -0.58);
      const high = range(1.06, 4.7) * s;
      sandstone(p, range(1.37, 2.91), high, range(1.56, 3.55), a, 0.96);
      const q = add(p, [0, high - 0.61, 0]);
      hedges.push([q, range(1.3, 2.5)]);
      if (j % 3 !== 2) trees.push([q, s * range(0.5, 1.21)]);
      for (let i = 0; i < 4; i++) {
        const tip = add(p, polar(a + range(-0.9, 0.9), -range(1.74, 4.6)));
        const sz = range(0.38, 1.28);
        sandstone(tip, sz * 1.35, sz, sz, a);
      }
    }
  }
  // Signed distance to the superellipse along a bearing.
  function shorePoint(a, t = 1) {
    const d = t / pow((sin(a) / 12.65) ** 6 + (cos(a) / 9.17) ** 6, 1 / 6);
    return polar(a, d);
  }
  const outcrops = [
    [-0.32, 1.33],
    [0.36, 0.78],
    [0.63, 0.28],
    [1.66, 0.72],
    [2.2, 1.28],
    [2.62, 0.38],
    [-2.99, 0.64],
    [-2.32, 1.05],
    [-1.76, 0.62],
    [-0.77, 0.76],
    [-0.101, 0.28],
  ];
  for (const [a, r] of outcrops) {
    const root = shorePoint(a, 1.013);
    for (let j = 0; j < 10; j++) {
      const point = add(root, [range(-1.63, 1.63) * r, -0.36, range(-1.63, 1.63) * r]);
      if (radius(point[0], point[2]) < 0.938) continue;
      const size = range(0.41, 1.12) * r;
      const h = 0.3 + size * range(0.44, 1.23);
      sandstone(point, size, h, size * 0.83, range(-0.6, 0.6), 0.75);
      if (j % 3 === 0) hedges.push([add(point, [0.03, h * 0.83, 0.08]), size * 0.68]);
    }
    if (r > 1) trees.push([add(root, [0, 0.2, 0]), r * 0.98]);
  }
  shader(
    'Watercut stone',
    crags.geometry(),
    colorVertex,
    atmosphere +
      `
    uniform sampler2D stone;
    void main(){
      if(occluding())discard;
      vec3 paper=texture2D(grain,vec2(pt.x+.73*pt.z,pt.y)*.24).rgb;
      vec3 rock=texture2D(stone,st+.085*paper.rg).rgb;
      vec3 color=ink*rock*vec3(1.03,1.13,1.3);
      color*=.84+.23*smoothstep(.281,.425,paper.g);
      color=mix(color,vec3(.11,.298,.346),.52*(1.-smoothstep(-.276,.092,pt.y)));
      color+=vec3(.26,.524,.52)*(1.-smoothstep(.03,.066,pt.y+.31+.038*paper.r));
      gl_FragColor=vec4(mist(color),1.);
    `,
    { stone: { value: stone } },
    { side: T.DoubleSide },
  );

  const wood = batch(),
    boughs = batch();
  const bark = [0.228, 0.151, 0.142],
    dry = [0.687, 0.541, 0.369];
  function shaft(start, end, r1, r2, base, light, n = 8) {
    const direction = new T.Vector3()
      .fromArray(end)
      .sub(new T.Vector3().fromArray(start))
      .normalize();
    const dx = new T.Vector3(0.83, 0.24, -0.53).cross(direction).normalize();
    const dy = dx.clone().cross(direction);
    const span = hypot(...start.map((v, i) => v - end[i]));
    let last;
    for (let j = 0; j <= n; j++) {
      const normal = dx
        .clone()
        .multiplyScalar(cos((tau * j) / n))
        .addScaledVector(dy, sin((tau * j) / n));
      const value = smooth(-0.41 * normal.x + 0.73 * normal.y + 0.65 * normal.z, -0.48, 0.76);
      const col = mix(base, light, value);
      const offset = normal.toArray();
      const foot = wood.point(add(start, tone(offset, r1)), tone(col, 0.84), j / n, 0);
      const head = wood.point(add(end, tone(offset, r2)), col, j / n, 0.41 * span);
      if (j) wood.quad(last[0], last[1], head, foot);
      last = [foot, head];
    }
  }
  // The painterly leaf clusters have individual branch pivots. Their
  // upper edges drift a little more than the sheltered lower leaves.
  function lobe(p, w, h, tint) {
    boughs.quad(
      boughs.point(p, tint, -w, -h),
      boughs.point(p, tint, w, -h),
      boughs.point(p, tint, w, h),
      boughs.point(p, tint, -w, h),
    );
  }
  function shrub(p, size, tint, n = 9) {
    for (let i = 0; i < n; i++) {
      const a = 2.4 * i;
      const lift = (i + 0.5) / n;
      const r = size * (1 - 0.67 * lift) * range(0.63, 1.19);
      const pos = add(p, polar(a, r, lift * size * 0.75));
      const w = size * range(0.47, 0.85);
      lobe(pos, w, w * range(0.51, 0.79), tone(tint, range(0.78, 0.93) + 0.32 * lift));
    }
  }
  for (const [p, size] of hedges) shrub(p, size, [0.82, 0.977, 0.78]);
  function cypress(start, scale, lean, spreading) {
    const bend = range(0.27, 0.81) * scale;
    const shoulder = add(start, polar(lean, bend, scale * 1.73));
    const crown = add(
      shoulder,
      polar(lean + range(-1, 1), bend * 1.1, (spreading ? 1.86 : 2.48) * scale),
    );
    if (hypot(start[0], start[2]) < 16) {
      for (let n = 0; n < 31; n++) {
        const dir = n * 2.4;
        const size = scale * (0.91 + 0.46 * sin(5 * n));
        groundShade(
          start[0] + scale * (2.2 + 2.8 * cos(dir)),
          start[2] + scale * (-2.32 + 2.84 * sin(dir)),
          size,
          0.78 * size,
          0.56,
        );
      }
      groundShade(
        start[0] + 1.77 * scale,
        start[2] - 1.86 * scale,
        2.85 * scale,
        3.12 * scale,
        0.51,
      );
    }
    const pine = spreading ? [1.09, 0.94, 0.52] : [0.55, 0.8, 0.94];
    const limb = (p, q, w, v) => shaft(p, q, w * scale, v * scale, bark, dry, 7);
    limb(add(start, [0, -0.39, 0]), shoulder, 0.39, 0.277);
    limb(shoulder, crown, 0.295, 0.142);
    for (let i = 0; i < 6; i++)
      limb(
        add(start, polar(i * 2.4, 0.72 * scale, -0.27)),
        mix(start, shoulder, 0.44),
        0.104,
        0.195,
      );
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + lean;
      const distance = spreading ? (i % 3 === 0 ? 2.86 : 2.31) : 1.64 - 0.088 * i;
      const source = mix(shoulder, crown, 0.11 + 0.107 * i);
      const joint = add(source, polar(a, 0.44 * distance * scale, scale * range(0.3, 0.85)));
      const tip = add(joint, polar(a + 0.23, 0.56 * distance * scale, 0.15 * scale));
      limb(source, joint, 0.174, 0.087);
      limb(joint, tip, 0.104, 0.041);
      const size = scale * (spreading ? 1.22 : 1.06 - 0.044 * i);
      shrub(tip, size, tone(pine, 0.83 + i * 0.044), 6);
      if (i % 2 === 0)
        limb(joint, add(joint, polar(a + 1.1, 0.58 * scale, 0.32 * scale)), 0.072, 0.031);
    }
    const peak = add(crown, polar(lean, 0.58 * scale, (spreading ? 0.75 : 1.26) * scale));
    limb(crown, peak, 0.121, 0.054);
    shrub(peak, scale * (spreading ? 1.93 : 1.12), tone(pine, 1.32));
  }
  trees.forEach(([p, s], i) => cypress(p, s, range(0, tau), i % 4 === 2 || s > 1));
  const canopy = shader(
    'Sunlit crowns',
    boughs.geometry(),
    `
    varying vec3 ink;
    attribute vec3 pigment;
    void main(){
      vec3 dir=normalize(cameraPosition-position);
      vec3 horizontal=normalize(vec3(dir.z,0.,-dir.x));
      vec3 vertical=cross(dir,horizontal);
      st=step(vec2(0.),uv);
      vec2 delta=uv;
      float phase=position.x*1.81+position.z*.43-time*1.49;
      delta.x+=abs(uv.y)*(.025+.045*st.y)*sin(phase);
      delta.y+=abs(uv.y)*.031*cos(phase*.71);
      pt=position+horizontal*delta.x+vertical*delta.y;
      // During a wide pullback, cull the entire foreground leaf card.
      // Cutting through a billboard per pixel leaves rectangles in the sky.
      if(dot(position.xz,cameraPosition.xz-position.xz)>-1. ||
         dot(position.xz,cameraPosition.xz)>.61*dot(cameraPosition.xz,cameraPosition.xz)){
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
      ink=pigment;
      gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
    }`,
    atmosphere +
      `
      uniform sampler2D canopy;
      void main(){
        vec4 leaf=texture2D(canopy,st);
        if(leaf.a<.43)discard;
        vec3 color=leaf.rgb*ink;
        color=mix(color,vec3(.079,.286,.284),.31*(1.-smoothstep(.45,3.12,pt.y)));
        gl_FragColor=vec4(mist(color),1.);
      `,
    { canopy: { value: foliage } },
    { side: T.DoubleSide },
  );
  canopy.frustumCulled = false;

  // A vermilion gate stands in the water beyond the clearing. The lintel
  // sweeps up at both ends. It gives players a fixed bearing during a warp.
  const shrine = batch();
  const red = [0.858, 0.201, 0.113],
    oxblood = [0.423, 0.09, 0.115];
  const slate = [0.111, 0.148, 0.21],
    brass = [0.971, 0.681, 0.322];
  function torii(a, r, s) {
    function local(x, y, z) {
      return add(polar(a, r - z * s, y * s), polar(a + PI / 2, x * s));
    }
    function panel(quad, color) {
      shrine.quad(...quad.map((v) => shrine.point(v, color)));
    }
    function beam(a, b, h, d, col, bend = 0) {
      const samples = bend ? 18 : 1;
      const section = (p) => {
        const x = a[0] + (b[0] - a[0]) * p;
        const y = a[1] + (b[1] - a[1]) * p + bend * pow(abs(2 * p - 1), 5);
        const z = a[2] + (b[2] - a[2]) * p;
        return [
          local(x, y, z + d),
          local(x, y, z - d),
          local(x, y + h, z - d),
          local(x, y + h, z + d),
        ];
      };
      let before = section(0);
      panel(before, tone(col, 0.61));
      for (let j = 1; j <= samples; j++) {
        const next = section(j / samples);
        for (let i = 0; i < 4; i++) {
          const k = (i + 1) % 4;
          panel([before[i], before[k], next[k], next[i]], tone(col, [0.35, 0.64, 1.21, 0.94][i]));
        }
        before = next;
      }
      panel(before, tone(col, 0.68));
    }
    for (const d of [-1, 1]) {
      const p = (height) => local(d * (2.14 - height * 0.041), height, 0);
      shaft(p(-0.39), p(4.04), 0.203 * s, 0.156 * s, oxblood, red, 16);
      for (const [height, w, h, col] of [
        [-0.39, 0.275, 0.71, slate],
        [0.29, 0.25, 0.046, brass],
        [0.342, 0.219, 0.07, oxblood],
        [2.98, 0.204, 0.073, brass],
        [3.92, 0.232, 0.115, slate],
        [4.02, 0.258, 0.09, red],
      ])
        shaft(p(height), p(height + h), w * s, w * s, tone(col, 0.54), col, 16);
      // Suspended rope with five folded paper streamers.
      const rope = (t) => local(d * t * 2.04, 2.36 + t * t * 0.58, 0.185);
      for (let j = 0; j < 15; j++)
        shaft(
          rope(j / 15),
          rope((j + 1) / 15),
          s * 0.059,
          s * 0.059,
          tone(brass, 0.56),
          [0.93, 0.825, 0.54],
          6,
        );
      for (const t of d < 0 ? [0, 0.36, 0.72] : [0.36, 0.72]) {
        const x = d * t * 2.04,
          y = 2.36 + t * t * 0.58;
        for (let j = 0; j < 3; j++) {
          const dx = j % 2 ? 0.123 : 0;
          const paper = [0, 1, 2, 3].map((k) =>
            local(
              x + ((k > 1 ? 0.123 - dx : dx) + (k === 0 || k === 3 ? -0.054 : 0.054)),
              y - 0.183 * (j + (k > 1 ? 1 : 0)),
              0.19 + 0.051 * (k > 1 ? 1 : 0),
            ),
          );
          panel(paper, j % 2 ? [0.826, 0.821, 0.833] : [1, 0.977, 0.844]);
        }
      }
    }
    beam([-2.74, 3.064, 0], [2.74, 3.064, 0], 0.201, 0.107, red);
    beam([-0.21, 3.226, 0], [0.21, 3.226, 0], 0.881, 0.081, red);
    beam([-2.955, 4.095, 0], [2.955, 4.095, 0], 0.192, 0.24, red, 0.24);
    beam([-3.098, 4.268, 0], [3.098, 4.268, 0], 0.066, 0.291, brass, 0.29);
    beam([-3.211, 4.331, 0], [3.211, 4.331, 0], 0.161, 0.328, slate, 0.334);
    beam([-0.349, 3.207, 0.151], [0.349, 3.207, 0.151], 0.97, 0.076, brass);
    beam([-0.298, 3.266, 0.213], [0.298, 3.266, 0.213], 0.86, 0.023, slate);
    for (let i = 0; i < 8; i++) {
      const arc = (j, k) => local(k * sin((PI * j) / 4), 3.682 + k * cos((PI * j) / 4), 0.245);
      panel([arc(i, 0.227), arc(i, 0.143), arc(i + 1, 0.143), arc(i + 1, 0.227)], brass);
    }
    panel(
      [
        local(0, 3.528, 0.251),
        local(0.083, 3.69, 0.251),
        local(0, 3.839, 0.251),
        local(-0.083, 3.69, 0.251),
      ],
      brass,
    );
  }
  torii(0.489, 15.76, 1.05);
  shader(
    'The lake gate',
    shrine.geometry(),
    colorVertex,
    atmosphere +
      `
    void main(){
      if(occluding())discard;
      float line=texture2D(grain,vec2(1.83*pt.x+.39*pt.z,pt.y*.63)).g;
      gl_FragColor=vec4(mist(ink*(.91+line*.18)),1.);
    `,
    {},
    { side: T.DoubleSide },
  );

  shader(
    'Cedar wood',
    wood.geometry(),
    colorVertex,
    atmosphere +
      `
    uniform sampler2D woodcut;
    void main(){
      if(occluding())discard;
      vec3 striation=texture2D(woodcut,st).rgb;
      gl_FragColor=vec4(mist(ink*striation*vec3(.94,1.07,1.23)),1.);
    `,
    { woodcut: { value: stone } },
    { side: T.DoubleSide },
  );

  // Build clusters, not an even carpet. A dry, cropped tuft inside the
  // clearing becomes a taller flowering fan on the damp outer bank.
  const sprouts = [];
  for (let i = 0; i < 562; i++) {
    const a = i * 2.399963;
    const t = 0.783 + 0.226 * pow(rand(), 0.52);
    const origin = shorePoint(a, t);
    const count = t > 0.84 ? 6 : 3;
    for (let j = 0; j < count; j++) {
      const x = origin[0] + range(-0.44, 0.44);
      const z = origin[2] + range(-0.44, 0.44);
      const r = radius(x, z);
      if (r > 1.031) continue;
      const bank = smooth(r, 0.77, 0.998);
      const size = range(0.089, 0.201) * (0.39 + 1.43 * bank);
      const y = height(x, z);
      if (y < -0.154) continue;
      sprouts.push(x, y - 0.022, z, size, range(0, tau), bank, rand(), rand());
      if (j === 0 && r > 0.898) groundShade(x, z, 0.27 + size * 1.2, size * 0.86, 0.46);
    }
  }
  for (let i = 0; i < 83; i++) {
    const x = range(-10.2, 10.2),
      z = range(-6.1, 6.1);
    if ((abs(x) < 3.8 && abs(z) < 2.23) || radius(x, z) < 0.52) continue;
    sprouts.push(x, -0.006, z, range(0.042, 0.087), rand() * tau, 0, rand(), rand());
  }
  const clump = batch();
  for (let j = 0; j < 8; j++) {
    const a = j * 2.4;
    const side = polar(a + PI / 2, range(0.026, 0.079));
    const start = polar(a, 0.027 * j);
    const distance = range(0.32, 0.81);
    const h = range(0.56, 1.16);
    const waist = polar(a, distance * 0.36, h * 0.53);
    const tip = polar(a, distance, h);
    const dim = [0.39, 0.5, 0.37],
      green = [0.853, 0.893, 0.46],
      light = [1.23, 1.11, 0.82];
    const mid = add(start, waist);
    const a0 = clump.point(add(start, side), dim, 0, 0);
    const a1 = clump.point(add(start, tone(side, -1)), dim, 0, 0);
    const a2 = clump.point(add(mid, tone(side, -0.62)), green, 0, 0.48);
    const a3 = clump.point(add(mid, tone(side, 0.73)), green, 0, 0.48);
    clump.quad(a0, a1, a2, a3);
    clump.tri(a2, a3, clump.point(add(start, tip), light, 0, 1));
  }
  const petals = batch();
  for (let i = 0; i < 4; i++) {
    const p = polar(4.81 * i, 0.29, 1.02 + 0.14 * i);
    const hue = i % 2 ? [1, 0.92, 0.764] : [1, 0.79, 0.19];
    const a = petals.point(p, hue, 1, 1);
    for (let j = 0; j < 4; j++) {
      const b = add(p, polar(1.57 * j, 0.101, 0.062));
      const c = add(p, polar(1.57 * j + 0.78, 0.136, 0.077));
      const d = add(p, polar(1.57 * j + 1.57, 0.101, 0.062));
      petals.quad(
        a,
        petals.point(b, hue, 1, 1),
        petals.point(c, hue, 1, 1),
        petals.point(d, hue, 1, 1),
      );
    }
  }
  function clusters(geometry, data) {
    const instance = new T.InstancedBufferGeometry();
    for (const [key, attr] of Object.entries(geometry.attributes)) instance.setAttribute(key, attr);
    instance.setIndex(geometry.index);
    const tuft = new T.InstancedInterleavedBuffer(new Float32Array(data), 8);
    instance.instanceCount = tuft.count;
    instance.setAttribute('basePosition', new T.InterleavedBufferAttribute(tuft, 4, 0));
    instance.setAttribute('growth', new T.InterleavedBufferAttribute(tuft, 4, 4));
    return instance;
  }
  const blooms = [];
  for (let i = 0; i < sprouts.length; i += 8) {
    if (sprouts[i + 7] < 0.13 && sprouts[i + 5] >= 0.42) blooms.push(...sprouts.slice(i, i + 8));
  }
  const instance = clusters(clump.geometry(), sprouts);
  const blades = shader(
    'Wildflower bank',
    instance,
    `
    attribute vec3 pigment;
    attribute vec4 basePosition,growth;
    varying vec3 ink;
    vec2 tread(vec2 p,vec2 foot) {
      vec2 delta=p-foot;
      float r=length(delta);
      return delta*2.4*(1.-smoothstep(.28,.73,r));
    }
    void main(){
      pt=basePosition.xyz;
      float stagger=1.72*pt.x+.64*pt.z;
      float drift=sin(time*2.2-stagger)+.43*cos(1.7*stagger-.77*time);
      float a=growth.x;
      vec3 v=position;
      v.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*v.xz;
      vec2 motion=vec2(.25+.22*drift,.11*sin(stagger-time*1.81));
      motion+=tread(pt.xz,players.xy)+tread(pt.xz,players.zw);
      vec2 blast=pt.xz-wind.xy;
      float d=length(blast);
      float impulse=max(0.,1.-abs(wind.z*8.-d)*1.7)*min(wind.w,2.)/(1.+d);
      motion+=blast*impulse;
      v.xz+=motion*uv.y*uv.y;
      v.y*=1.-.57*min(1.,dot(motion,motion));
      vec3 plant=mix(vec3(.773,.728,.308),vec3(.392,.765,.274),growth.y);
      plant=mix(plant,vec3(.222,.436,.29),.81*growth.z*growth.y);
      ink=plant*pigment;
      if(uv.x>.5){
        ink=growth.w<.036?vec3(.984,.571,.299):pigment;
      }
      pt+=v*basePosition.w;
      gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
    }`,
    atmosphere +
      `
      void main(){
        if(occluding())discard;
        gl_FragColor=vec4(mist(ink),1.);
      `,
    {},
    { side: T.DoubleSide },
  );
  const flowers = new T.Mesh(clusters(petals.geometry(), blooms), blades.material);
  flowers.name = 'Lakeside poppies';
  field.add(flowers);
  blades.frustumCulled = flowers.frustumCulled = false;
  occlusion.needsUpdate = true;

  // Split each fall into curtains with their own lip, throw and speed.
  // Equal increments of v are equal intervals of time in free fall.
  const stream = batch(),
    spray = batch(),
    surf = batch();
  for (const [a, r, w, h] of cascades) {
    const at = (x, y, d) => add(polar(a, r - d, y), polar(a + PI / 2, x));
    for (const [offset, width, drop, throwDist] of [
      [-0.58, 0.053, 0.915, 1.38],
      [-0.417, 0.17, 0.928, 2.15],
      [-0.284, 0.052, 0.956, 2.41],
      [-0.024, 0.443, 0.96, 3.21],
      [0.31, 0.17, 0.913, 2.68],
      [0.482, 0.056, 0.87, 1.84],
    ]) {
      const x0 = w * offset;
      const n = max(4, Math.round(width * 86));
      const m = 14;
      const tint = [rand(), throwDist, drop * h];
      const grid = [];
      for (let j = 0; j <= m; j++) {
        const t = j / m;
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const x = x0 + w * width * (u - 0.5) * (1 + 0.165 * t * t);
          const base = drop * h - 0.72 + 0.05 * sin(3 * x);
          const p = at(
            x,
            base - (base + 0.39) * t * t,
            lerpDepth(t) + 0.08 * sin(6.2 * x) + 0.046 * sin(2 * x),
          );
          const next = stream.point(p, tint, u, t);
          const k = grid.length;
          if (i && j) stream.quad(grid[k - n - 2], grid[k - n - 1], next, grid[k - 1]);
          grid.push(next);
        }
      }
      function lerpDepth(t) {
        return -0.85 + (1.59 + throwDist) * t + 0.91 * (1 - (1 - t) ** 7);
      }
      const runout = lerpDepth(1);
      const count = Math.round(w * width * 8 + 9);
      for (let i = 0; i < count; i++) {
        const p = at(
          x0 + range(-0.63, 0.63) * w * width,
          range(-0.32, 0.47),
          runout + range(-0.86, 1.13),
        );
        const s = range(0.31, 1.27);
        const color = [rand(), range(0.52, 1.38), rand()];
        spray.quad(
          spray.point(p, color, -s, -s),
          spray.point(p, color, s, -s),
          spray.point(p, color, s, s),
          spray.point(p, color, -s, s),
        );
      }
      for (let i = 0; i < 9; i++) {
        const p = at(x0 + range(-0.55, 0.55) * w * width, -0.286, runout + range(-1.15, 1.1));
        const s = range(1.03, 3.11);
        const col = [rand(), range(0.29, 0.72), rand()];
        surf.quad(
          ...[
            [-1, -1],
            [-1, 1],
            [1, 1],
            [1, -1],
          ].map(([x, z]) => surf.point(add(p, [x * s, 0, z * s]), col, x, z)),
        );
      }
    }
  }
  shader(
    'Falling water',
    stream.geometry(),
    colorVertex,
    atmosphere +
      `
    void main(){
      float x=st.x+ink.x;
      float age=st.y-(time*.443+.019*ink.y);
      vec2 fibres=texture2D(grain,vec2(x*2.2,age*.58)).rg;
      float streaks=texture2D(grain,vec2(x*5.61+fibres.x*.153,age*1.45)).b;
      float edge=min(st.x,1.-st.x);
      float feather=.023*(.12+st.y)*streaks;
      float breakup=smoothstep(.002,.043,edge-feather);
      if(edge<feather || (fibres.x<.21 && edge<.066))discard;
      float ripple=.71*fibres.g+.46*streaks;
      float flash=smoothstep(.544,.574,ripple);
      float blue=.72*fibres.r+.54*streaks;
      vec3 col=mix(vec3(.164,.52,.737),vec3(.421,.823,.919),smoothstep(.26,.57,blue));
      col=mix(col,vec3(.67,.927,.97),.53*smoothstep(.34,.51,ripple));
      col=mix(col,vec3(.941,.99,1.),max(.84*flash,.79*(1.-breakup)));
      float white=max(1.-smoothstep(.087,.23,st.y+.05*streaks),smoothstep(.854,1.05,st.y+.109*streaks));
      col=mix(col,vec3(.896,.988,1.),white);
      gl_FragColor=vec4(mist(col)*1.066,1.);
    `,
    {},
    { side: T.DoubleSide },
  );
  // Small billows at the foot of the waterfall lift and dissolve. Ripples
  // in the pool remain horizontal even on overhead camera cuts.
  const mistSheet = shader(
    'Veils of spray',
    spray.geometry(),
    `
    varying vec3 ink;
    attribute vec3 pigment;
    void main(){
      ink=pigment;
      float life=fract(pigment.x+pigment.y*time*.42);
      float size=(.38+.72*life)*sin(life*3.14159265);
      pt=position;
      pt.y+=.17+1.48*life-.34*life*life;
      pt.x+=.57*life+.18*sin(6.*life);
      vec4 eye=viewMatrix*vec4(pt,1.);
      eye.xy+=uv*size;
      st=sign(uv);
      gl_Position=projectionMatrix*eye;
    }`,
    atmosphere +
      `
    void main(){
      float life=fract(ink.x+ink.y*time*.42);
      float d=length(st);
      float noise=texture2D(grain,st*.19+ink.xy).g;
      float fade=1.-smoothstep(.47,.96,d-.14*noise);
      float lobe=1.-smoothstep(.514,.56,d-.18*noise);
      float opacity=(.3*fade+.21*lobe)*(1.-life);
      gl_FragColor=vec4(vec3(.783,.961,1.),opacity);
    `,
    {},
    { transparent: true, depthWrite: false },
  );
  mistSheet.frustumCulled = false;
  shader(
    'Racing foam',
    surf.geometry(),
    colorVertex,
    atmosphere +
      `
    void main(){
      float t=fract(ink.x+time*ink.y);
      float r=length(st);
      float fleck=texture2D(grain,pt.xz*.27+ink.xy+vec2(time*.015,0.)).r;
      float delta=abs(r-t+.16*(fleck-.42));
      float ripple=1.-smoothstep(.006,.041,delta);
      float foam=1.-smoothstep(.15,.76,r+.117*fleck);
      gl_FragColor=vec4(vec3(.769,.953,.991),(.85*ripple+.44*foam)*(1.-r));
    `,
    {},
    { transparent: true, depthWrite: false },
  );

  return (visible, b) => {
    field.visible = visible;
    if (!visible) return;
    const [a, c] = b.p;
    players.value.set(a.x / 143, a.z / 143, c.x / 143, c.z / 143);
    const mark = b.scars.at(-1);
    if (mark)
      wind.value.set(mark.x / 143, mark.z / 143, (clock.value * 60 - mark.born) / 60, mark.radius);
    else wind.value.w = 0;
  };
};
