'use strict';
// Solid attacks, shock fronts and debris are generated in the arena. Bloom,
// speed lines and ink flashes are drawn at their projected positions.
// Keep the shadow map and focal depth on the same two bodies the victim sees.
function duelFocusRig(b, rigs, f) {
  return rigs.mirror && b.mirror?.caster === f && mirrorVictimView(b) ? rigs.mirror : rigs[f.id];
}

window.makeEffects3D = function (scene, camera, rigs) {
  const T = THREE,
    V = T.Vector3,
    up = new V(0, 1, 0),
    meter = 143;
  const { sin, cos, max, min, pow, abs, sqrt } = Math;
  const sphere = new T.SphereGeometry(1, 48, 26);
  const tubes = new T.CylinderGeometry(1, 1, 1, 16, 1, true);
  const ring = new T.TorusGeometry(1, 0.014, 4, 64);
  const rock = new T.DodecahedronGeometry(1);
  const blue = 0x43ddff,
    yellow = 0xffdf14;
  const ease = (lo, hi, v) => T.MathUtils.smoothstep(v, lo, hi);
  const hand = new V(),
    line = new V(),
    aim = new V(),
    point = new V();
  const pools = new Map(),
    sprites = [];
  const spark = { position: new V(), color: new T.Color(), intensity: 0 };
  const light = new T.PointLight(0x71dcff, 0, 1.85, 1);
  scene.add(light);
  // Both bodies have the attacker's id. Resolve the victim separately
  // so a blade, palm or chain follows the copy while Itachi moves away.
  function opposingRig(b, id) {
    if (b.mirror?.target.id === id && rigs.mirror) return rigs.mirror;
    return rigs[b.p.find((f) => f.id !== id).id];
  }
  function opposingBody(b, id) {
    return opposingRig(b, id).root;
  }
  function take(type, factory) {
    if (!pools.has(type)) pools.set(type, { items: [], index: 0 });
    const pool = pools.get(type);
    if (pool.index === pool.items.length) {
      const m = factory();
      scene.add(m);
      pool.items.push(m);
    }
    const mesh = pool.items[pool.index++];
    mesh.visible = true;
    mesh.quaternion.identity();
    mesh.scale.setScalar(1);
    return mesh;
  }
  function simple(shape, name, tint, alpha) {
    const mesh = take(
      name,
      () =>
        new T.Mesh(
          shape,
          new T.MeshBasicMaterial({
            transparent: true,
            side: T.DoubleSide,
            depthWrite: false,
          }),
        ),
    );
    mesh.material.color.setHex(tint);
    mesh.material.opacity = alpha;
    mesh.material.forceSinglePass = true;
    mesh.renderOrder = 5;
    return mesh;
  }
  function beam(p, end, r, color, alpha) {
    line.subVectors(end, p);
    const mesh = simple(tubes, 'streak', color, alpha);
    mesh.position.copy(p).lerp(end, 0.5);
    mesh.scale.set(r, line.length(), r);
    mesh.quaternion.setFromUnitVectors(up, line.normalize());
  }
  const ballVertex = [
    'varying vec3 pos; varying vec3 eye;',
    'void main(){pos=-normalize(modelViewMatrix[3].xyz);eye=normalMatrix*normal;',
    'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  ].join('\n');

  // Two competing currents curl around the core. Their turbulence moves
  // continuously on the sphere while the brightest highlight faces the eye.
  const ballFragment = `
    uniform float time, fade, kind, surge;
    varying vec3 pos, eye;
    float rand(vec2 p) {
      vec3 h = fract(p.xyx*vec3(.1031,.1059,.1127));
      h += dot(h,h.yzx+33.33);
      return fract((h.x+h.y)*h.z);
    }
    float field(vec2 p) {
      vec2 cell=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(rand(cell),rand(cell+vec2(1,0)),f.x),
                 mix(rand(cell+vec2(0,1)),rand(cell+1.),f.x),f.y);
    }
    void main() {
      vec3 n=normalize(eye);
      vec3 right=normalize(cross(vec3(0.,1.,0.),pos));
      vec2 p=vec2(dot(n,right),dot(n,cross(pos,right)));
      float a=atan(p.y,p.x);
      float r=length(p);
      float theta=a+2.64*r-time*1.13;
      vec2 v=vec2(sin(theta),cos(theta))*r;
      float plume=field(v*4.2+time*.36)+.4*field(v*12.-time*.57);
      float lobe=sin(4.*theta+plume*1.76);
      float q=r+.043*lobe+.065*(plume-.63);
      float luminous=1.-smoothstep(.32,.76,q-.18*surge);
      float inner=1.-smoothstep(.16,.39,q);
      float haze=.5+.5*cos(q*24.+lobe*2.+plume*3.+time*4.);
      float gust=sin(5.*theta+1.2*plume+cos(9.*q+time));
      float spray=smoothstep(.76,.86,gust)*(.28+.72*haze);
      float edge=smoothstep(.91,.995,q);
      float glint=smoothstep(.95,.995,r);
      float weave=sin(14.*q-3.*a+3.*plume+time*3.);
      float highlights=smoothstep(.925,.993,weave)*smoothstep(.42,.89,r);
      vec3 deep=vec3(.003,.105,.925), bright=vec3(.0,.91,1.);
      if(kind>.5){
        deep=vec3(.048,.01,.75);
        bright=vec3(.21,.67,1.);
      }
      if(kind>1.5){
        deep=vec3(1.,.073,.001);
        bright=vec3(1.,.73,.005);
      }
      vec3 base=mix(deep,bright,clamp(.22+.62*plume+.25*haze-.64*edge,0.,1.));
      float shine=luminous*.92+.19*inner+.31*spray+.42*highlights+.67*glint;
      gl_FragColor=vec4(mix(base,vec3(1.),clamp(shine,0.,1.)),fade);
      #include <colorspace_fragment>
    }`;
  const vortexPalettes = [
    [0x0075ff, 0x17eaff, 0xf1ffff],
    [0x6b31ff, 0x70ddff, 0xfffaff],
    [0xff8513, 0xffef2e, 0xffffe8],
    [0x880525, 0xff3a15, 0xffcc8b],
  ].map((row) => row.map((col) => new T.Color(col)));
  // Broken, tapered brush strokes skimming the sphere in several planes.
  // The same geometry continues behind the ball and in front of the palm.
  function vortex(p, r, t, kind, fade, surge) {
    const [deep, bright, white] = vortexPalettes[kind];
    const size = r * (1 + surge * 0.31);
    const twist = kind === 1 ? -1 : 1;
    for (let j = 0; j < 12; j++) {
      const outer = j > 6;
      const slant = 2.4 * j + t * 0.034;
      const wobble = (outer ? 0.57 : 0.88) * sin(1.1 * j + t * 0.067);
      const phase = 2.87 * j + t * (0.123 + 0.014 * (j % 5)) * twist;
      const sweep = outer ? 2.1 : 3.66;
      const radius = outer ? 1.09 + 0.55 * noise(j) : 1.01;
      const radial = outer ? 0.33 : 0.047;
      const pulse = 0.76 + 0.24 * sin(t * 0.22 + j * 5);
      const w = r * (outer ? 0.049 : 0.074) * pulse;
      const opacity = fade * (outer ? 0.74 : 0.97);
      lateral.set(cos(slant), sin(slant), 0).applyQuaternion(camera.quaternion);
      normal
        .set(-sin(slant) * cos(wobble), cos(slant) * cos(wobble), sin(wobble))
        .applyQuaternion(camera.quaternion);
      for (let i = 0; i <= 18; i++) {
        const s = i / 18,
          a = phase + sweep * s;
        const arc = sin(s * pi);
        const rough = 0.05 * cos(j + t * 0.58 + 19 * s) + 0.027 * sin(27 * s + t * 0.47 + j * 3);
        const dist = radius + radial * (1 - s) ** 2 + rough * (outer ? 1 : 0.58);
        tangent.copy(lateral).multiplyScalar(cos(a)).addScaledVector(normal, sin(a));
        offset.copy(p).addScaledVector(tangent, size * dist);
        const thick = w * arc * (0.86 + s * 0.33 + rough * 3.8);
        pair(
          !i,
          offset,
          tangent,
          -thick,
          thick * 0.68,
          j % 4 ? bright : deep,
          0.18 * opacity * arc,
          white,
          opacity * arc,
        );
      }
    }
  }
  function launchOrb(
    p,
    r,
    t,
    golden = false,
    alpha = 1,
    special = false,
    divine = false,
    surge = 0,
  ) {
    if (r < 0.002) return;
    const kind = golden ? 2 : divine ? 1 : 0;
    const ball = take(
      'core',
      () =>
        new T.Mesh(
          sphere,
          new T.ShaderMaterial({
            vertexShader: ballVertex,
            fragmentShader: ballFragment,
            uniforms: {
              time: { value: 0 },
              kind: { value: 0 },
              fade: { value: 1 },
              surge: { value: 0 },
            },
            transparent: true,
            depthWrite: true,
          }),
        ),
    );
    ball.renderOrder = 5;
    const u = ball.material.uniforms;
    u.time.value = t * 0.112;
    u.fade.value = alpha;
    u.kind.value = kind;
    u.surge.value = surge;
    ball.position.copy(p);
    ball.scale.setScalar(r);
    if (special) {
      vortex(p, r, t, kind, alpha, surge);
      sprites.push({ kind: 'vortex', p: p.clone(), r, palette: kind, alpha, surge });
    } else {
      sprites.push({
        kind: 'light',
        p: p.clone(),
        color: golden ? '#ffa209' : '#44cdff',
        size: r * 3.4,
        alpha: alpha * 0.39,
      });
    }
    if (r > 0.072) {
      light.position.copy(p);
      light.color.setHex(golden ? yellow : divine ? 0x8099ff : 0x63efff);
      light.intensity = max(light.intensity, r * (special ? 4.5 + surge * 4 : 2.8) * alpha);
    }
  }
  function shield(p, r, fade, tint) {
    const shell = take(
      'shell',
      () =>
        new T.Mesh(
          sphere,
          new T.ShaderMaterial({
            uniforms: { tint: { value: new T.Color() }, fade: { value: 1 } },
            vertexShader: ballVertex,
            fragmentShader: [
              'uniform vec3 tint;uniform float fade; varying vec3 eye;',
              'void main(){float f=pow(1.-abs(normalize(eye).z),2.6);',
              'gl_FragColor=vec4(mix(tint,vec3(1.),f),(.045+.93*f)*fade);',
              '#include <colorspace_fragment>',
              '}',
            ].join('\n'),
            transparent: true,
            depthWrite: false,
          }),
        ),
    );
    shell.position.copy(p);
    shell.scale.setScalar(r);
    shell.material.uniforms.fade.value = fade;
    shell.material.uniforms.tint.value.setHex(tint);
    shell.renderOrder = 8;
    return shell;
  }
  function debris(base, u, size, n, seed) {
    const chunks = take('rubble', () => {
      const inst = new T.InstancedMesh(rock, new T.MeshLambertMaterial({ flatShading: true }), 36);
      inst.frustumCulled = false;
      return inst;
    });
    chunks.count = n;
    const bit = new T.Object3D(),
      tint = new T.Color();
    for (let i = 0; i < n; i++) {
      const j = seed + i,
        angle = tau * noise(j),
        h = (0.4 + 1.9 * noise(j + 12)) * size;
      const d = (0.23 + (1.4 + noise(j + 4) * 2) * u) * size;
      bit.position.set(
        base.x + d * cos(angle),
        base.y + max(0, h * (3.9 * u - 4.8 * u * u)),
        base.z + d * sin(angle),
      );
      bit.rotation.set(j * 5 + u * 7, 12 * u, j + 6 * u);
      const r = size * (0.035 + 0.095 * noise(j + 42)) * (1 - ease(0.56, 1, u));
      bit.scale.set(r, r * (0.29 + 0.62 * noise(j + 51)), r * 0.69);
      bit.updateMatrix();
      chunks.setMatrixAt(i, bit.matrix);
      chunks.setColorAt(i, tint.setHex(i % 2 ? 0x846243 : 0x50412f));
    }
    chunks.instanceMatrix.needsUpdate = true;
    chunks.instanceColor.needsUpdate = true;
  }
  function wind(p, r, tint, fade, j) {
    const wake = simple(ring, 'wake', tint, fade);
    wake.rotation.set(pi / 2 + 0.1 * sin(j), 0, j * 2);
    wake.position.copy(p);
    wake.position.y += 0.07 + 0.14 * j;
    wake.scale.set(r, r * (1 - 0.025 * j), r * 2.5);
  }
  // One translucent, depth-tested batch. A ribbon consists of successive
  // edge pairs, so smoke rings, weapon trails and embers can pass behind rigs.
  const capacity = 32768;
  const xyz = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
  const rgba = new T.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  const faces = new T.BufferAttribute(new Uint16Array(capacity * 3), 1).setUsage(
    T.DynamicDrawUsage,
  );
  const strips = new T.BufferGeometry();
  strips.setAttribute('position', xyz);
  strips.setAttribute('color', rgba);
  strips.setIndex(faces);
  const strokes = new T.Mesh(
    strips,
    new T.MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      side: T.DoubleSide,
      depthWrite: false,
      fog: false,
    }),
  );
  strokes.material.forceSinglePass = true;
  strokes.frustumCulled = false;
  strokes.renderOrder = 6;
  scene.add(strokes);
  const goldEdge = new T.Color(0xffbb22),
    lemon = new T.Color(0xfff540),
    hot = new T.Color(0xffffee),
    aqua = new T.Color(0x63eeff),
    brushBlue = new T.Color(0x387cde);
  const normal = new V(),
    offset = new V(),
    start = new V(),
    end = new V(),
    span = new V(),
    lateral = new V(),
    forward = new V(),
    tangent = new V(),
    tip = new V();
  let vertices = 0,
    indices = 0;
  function pair(
    first,
    center,
    direction,
    left,
    right,
    color,
    alpha,
    other = color,
    opacity = alpha,
  ) {
    if (vertices + 2 > capacity) return;
    const i = vertices;
    xyz.setXYZ(
      i,
      center.x + left * direction.x,
      center.y + left * direction.y,
      center.z + left * direction.z,
    );
    xyz.setXYZ(
      i + 1,
      center.x + right * direction.x,
      center.y + right * direction.y,
      center.z + right * direction.z,
    );
    rgba.setXYZW(i, color.r, color.g, color.b, alpha);
    rgba.setXYZW(i + 1, other.r, other.g, other.b, opacity);
    if (!first) {
      faces.array[indices++] = i - 2;
      faces.array[indices++] = i - 1;
      faces.array[indices++] = i;
      faces.array[indices++] = i - 1;
      faces.array[indices++] = i + 1;
      faces.array[indices++] = i;
    }
    vertices += 2;
  }
  function commitStrips() {
    strokes.visible = indices > 0;
    if (!indices) return;
    strips.setDrawRange(0, indices);
    // A single weapon slash generally uses less than 3% of this buffer.
    // Upload just the affected prefixes, retaining room for simultaneous casts.
    xyz.clearUpdateRanges();
    rgba.clearUpdateRanges();
    faces.clearUpdateRanges();
    xyz.addUpdateRange(0, vertices * 3);
    rgba.addUpdateRange(0, vertices * 4);
    faces.addUpdateRange(0, indices);
    xyz.needsUpdate = rgba.needsUpdate = faces.needsUpdate = true;
  }

  // Incomplete annuli. Their planes are inclined to the actual flight path,
  // leaving a trailing crescent as the shinobi reappears.
  function pulseRing(p, dir, age, seed, size, edge = goldEdge, core = lemon) {
    if (age < 0 || age >= 10) return;
    const u = age / 10;
    const fade = pow(1 - u, 0.87);
    const radius = size * (0.25 + 1.05 * sqrt(1 - (1 - u) ** 2));
    forward.copy(dir);
    if (forward.lengthSq() < 0.001) forward.set(1, 0, 0);
    lateral.crossVectors(up, forward);
    if (lateral.lengthSq() < 0.001) lateral.set(1, 0, 0);
    lateral.normalize();
    forward.addScaledVector(lateral, 0.65 * sin(seed)).normalize();
    lateral.crossVectors(up, forward);
    if (lateral.lengthSq() < 0.001) lateral.set(1, 0, 0);
    lateral.normalize();
    // Give the ring an elliptical cant even at a perfect side view.
    lateral.applyAxisAngle(up, 0.56 * (cos(seed) > 0 ? 1 : -1));
    normal.crossVectors(lateral, forward).normalize();
    if (normal.lengthSq() < 0.01) normal.set(0, 1, 0);
    for (let j = 0; j < 6; j++) {
      for (let i = 0; i <= 18; i++) {
        const v = i / 18;
        const a = seed + (tau * ((j % 3) + 0.88 * v)) / 3 + u * 0.85;
        const d = sin(v * pi),
          w = (0.005 + 0.076 * d * d * (1 + 0.45 * cos(a * 8 + age))) * size;
        tangent.copy(lateral).multiplyScalar(cos(a)).addScaledVector(normal, sin(a));
        offset
          .copy(p)
          .addScaledVector(tangent, radius + 0.009 * sin(a * 12 + seed) * d)
          .addScaledVector(forward, 0.14 * u + 0.033 * sin(a * 5 + age * 0.4));
        if (j < 3) pair(!i, offset, tangent, -w, w * 0.22, edge, d * fade * 0.85, core, d * fade);
        else pair(!i, offset, tangent, -0.018 * d, 0.014 * d, hot, d * fade);
      }
    }
  }

  // Receding wisps lag behind the instantaneous core. The arcs have genuine
  // world depth, so the side-by-side and orbit cameras see different paths.
  function flashPath(e, p, to, time) {
    const age = max(0, time - e.born);
    const dance = e.attack === 'dance';
    if (age > (dance ? 8 : 15)) return;
    span.subVectors(to, p);
    const distance = span.length();
    if (distance < 0.06) span.set(1, 0, 0);
    span.normalize();
    pulseRing(p, span, age, e.seed, 0.72);
    pulseRing(to, span, age - 1.55, e.seed + 3.2, 0.93);
    const flash = 1 - ease(0.7, 3.7, age);
    const fade = (1 - ease(1, dance ? 8 : 14, age)) ** 2;
    lateral.crossVectors(span, up);
    if (lateral.lengthSq() < 0.001) lateral.set(1, 0, 0);
    lateral.normalize();
    normal.crossVectors(lateral, span).normalize();
    for (let j = 0; j < 4; j++) {
      const theta = e.seed + j * 1.7;
      const bias = j ? 0.054 + 0.057 * j : 0;
      const a = (age / 15) * (0.52 + noise(e.seed + j) * 0.36);
      for (let i = 0; i <= 20; i++) {
        const u = i / 20,
          t = lerp(a, 1, u);
        const envelope = sin(u * pi);
        const angle = theta + t * 4.6 + age * 0.18;
        const r = bias * sin(t * pi) * (1 + 0.08 * age);
        offset
          .copy(p)
          .lerp(to, t)
          .addScaledVector(lateral, r * cos(angle))
          .addScaledVector(normal, r * sin(angle) + (0.117 * sin(t * pi) * age) / 12);
        const w = envelope * (j === 0 ? 0.011 + 0.025 * flash : 0.005 + j * 0.0017);
        pair(
          !i,
          offset,
          normal,
          -w,
          w * 0.61,
          j === 0 ? hot : goldEdge,
          0.9 * fade,
          j === 0 ? hot : lemon,
          0.58 * fade,
        );
      }
    }
    if (flash > 0.01) {
      light.position.copy(p).lerp(to, ease(0, 2.6, age));
      light.color.setHex(0xffce38);
      light.intensity = max(light.intensity, 0.75 * flash);
    }
    if (dance) {
      // The remote end may pass behind the lens. Keep the world-space
      // trail, but concentrate its bloom on the moving core and landing.
      const heat = ease(0.8, 2.5, age) * (1 - ease(2.9, 4.9, age));
      if (flash > 0.01)
        sprites.push({
          kind: 'light',
          p: p.clone().lerp(to, ease(0, 2.6, age)),
          size: 0.89,
          color: '#ffcf17',
          alpha: 0.78 * flash,
        });
      if (heat > 0.01) {
        glint(to, 0.063, 0.97, lemon, heat);
        sprites.push({ kind: 'light', p: to, size: 0.62, color: '#fff35d', alpha: 0.74 * heat });
      }
      return;
    }
    sprites.push({ kind: 'flashPath', p, to, age, flash, fade, seed: e.seed });
  }

  // The first point is the launch. Each subsequent point is a collision-
  // resolved tick, including turns around the rival and slides along a wall.
  // Sample simulation time rather than drawing a chord between render frames.
  function stepPoint(e, t, out) {
    const i = Math.floor(t);
    const a = e.path[i - 1] || e;
    const b = e.path[i] || a;
    return out
      .set(lerp(a.x, b.x, t - i), lerp(a.y ?? e.y, b.y ?? e.y, t - i), lerp(a.z, b.z, t - i))
      .divideScalar(meter);
  }
  function stepWake(e, p, age) {
    if (!e.path?.length) return;
    const tinted = e.zigzag && e.actorId;
    const edge = tinted ? (e.actorId === 1 ? lilac : brushBlue) : goldEdge;
    const core = tinted ? aqua : lemon;
    const head = min(age, e.path.length);
    const since = age - head;
    const fade = 1 - ease(0, 8, since);
    const launch = ease(0, 2, age) * (1 - ease(2, 5, age));
    const land = ease(13, 16, head) * (1 - ease(0, 4, since));
    const tip = stepPoint(e, head, new V());
    span.subVectors(stepPoint(e, 1, end), p).normalize();
    pulseRing(p, span, age - 1, e.seed, 0.85, edge, core);
    if (since > 0) {
      span.subVectors(tip, stepPoint(e, head - 1, start)).normalize();
      pulseRing(tip, span, since, e.seed + 2.1, 0.94, edge, core);
    }
    if (!fade) return;
    const tail = max(0, age - (e.zigzag ? 19 : 11));
    const length = head - tail;
    const run = ease(0, 3, length) * fade;
    // A vertical strip becomes edge-on under a high camera. Rotate the
    // strip toward the view around each segment's travel direction.
    const tilt = e.zigzag ? ease(0.28, 0.8, -camera.getWorldDirection(forward).y) : 0;
    const widthAxis = tilt ? normal : up;
    // The depth-tested ribbon and fine streamers share the existing
    // stroke batch. Form each cross section in the local path frame.
    for (let j = 0; j < 7 && run > 0; j++) {
      const phase = e.seed + j * 2.4;
      const bias = j < 3 ? 0 : noise(phase) * 0.46;
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        const t = tail + (bias + u * (1 - bias)) * length;
        stepPoint(e, t, offset);
        const envelope = sin(pi * u) * (0.33 + u);
        const power = min(1, 1.33 * envelope) * run;
        if (tilt || j > 2) {
          stepPoint(e, max(0, t - 0.45), start);
          stepPoint(e, min(head, t + 0.45), end);
          tangent.subVectors(end, start).normalize();
          lateral.crossVectors(tangent, up);
          if (tilt) normal.copy(up).lerp(lateral, tilt).normalize();
        }
        if (j < 2) {
          const h = (j ? 1 : -1) * 0.17 * power;
          pair(!i, offset, widthAxis, 0, h, edge, 0.76 * power, edge, 0);
        } else if (j === 2) {
          pair(!i, offset, widthAxis, -0.037 * power, 0.029 * power, core, power, hot, power);
        } else {
          const angle = phase + (0.2 + bias * 0.33) * t - age * 0.08;
          const r = (j % 2 ? 0.19 : 0.34) * envelope;
          offset.addScaledVector(lateral, cos(angle) * r).addScaledVector(up, sin(angle) * r);
          const w = power * (0.01 + 0.005 * sin(phase + t * 2.1));
          pair(!i, offset, widthAxis, -w, 0.54 * w, edge, power, core, power);
        }
      }
    }
    for (let j = 0; j < 12; j++) {
      const u = (noise(j + e.seed) + 0.079 * age) % 1;
      const a = 2.4 * j + e.seed;
      const r = 0.11 + 0.44 * u;
      const t = head - u * length;
      const flash = run * sin(pi * u);
      stepPoint(e, t, offset);
      offset.x += cos(a) * r;
      offset.z += sin(a) * r;
      offset.y += sin(a * 3) * r + 0.15 * u;
      if (!(j % 3)) glint(offset, 0.013, 0.09 + 0.08 * noise(j), core, flash);
      else {
        stepPoint(e, max(0, t - 1.4), start);
        stepPoint(e, t, end);
        tangent.subVectors(end, start);
        pair(true, offset, up, 0, 0, hot, 0);
        offset.addScaledVector(tangent, -0.27);
        pair(false, offset, up, -0.013, 0.009, edge, flash, hot, flash);
        offset.addScaledVector(tangent, -0.76);
        pair(false, offset, up, 0, 0, lemon, 0);
      }
    }
    if (tinted) return;
    if (launch) {
      glint(p, 0.051, 0.93, lemon, launch);
      sprites.push({ kind: 'light', p, size: 0.86, color: '#ffbb05', alpha: 0.85 * launch });
    }
    const burn = ease(0, 2.5, age) * (1 - ease(0, 3.2, since));
    if (!burn) return;
    const beat = max(launch, land);
    if (light.intensity < 0.65) {
      light.position.copy(tip);
      light.color.setHex(0xffcd32);
      light.intensity = burn * (0.82 + 0.38 * beat);
    }
    sprites.push({ kind: 'stepFlare', p: tip, age, beat, burn, run });
  }

  // Follow the hidden body through each tick of the dash, including wall
  // stops and collisions. Once Minato appears, leave the flare in his wake.
  const dashEnds = new WeakMap();
  function dashWake(e, p, b, age) {
    if (e.guarded) return stepWake(e, p, age);
    const runner = b.p.find((f) => f.id === 0);
    if (!runner) return;
    const moving = runner.mode === 'dash' && !runner.tagged;
    let tail = dashEnds.get(e);
    if (!tail) {
      tail = { tip: new V(), settled: false };
      dashEnds.set(e, tail);
    }
    const to = tail.tip;
    // A Flash Dance lunge traverses its lane in five ticks. Follow the
    // actual rig, including its curved approach, until the blade connects.
    const travelling = e.pursuit
      ? runner.dance?.chasing && runner.t >= 4 && runner.t <= runner.contactTick
      : moving && (runner.flashStep || runner.t < 1);
    if (e.pursuit) age *= 1.6;
    if (!tail.settled) {
      if (travelling) to.copy(rigs[0].root.position);
      else {
        to.set(
          runner.lastX ?? runner.x,
          runner.lastY ?? runner.y,
          runner.lastZ ?? runner.z,
        ).divideScalar(meter);
        tail.settled = true;
      }
      to.y += 125 / meter;
    }
    const seed = e.seed;
    const ending = 1 - ease(8.25, 15.9, age);
    const lift = 1 - ease(0.69, 3.5, age);
    const land = ease(6.85, 8, age) * (1 - ease(8.4, 11.84, age));
    const size = to.distanceTo(p);
    const run = ease(0.01, 0.96, size);
    if (size > 0.03) span.subVectors(to, p).normalize();
    else span.set(e.axis.x * e.dir, 0, e.axis.z * e.dir).normalize();
    pulseRing(p, span, age, seed, 0.91);
    if (!travelling) pulseRing(to, span, (age - 7.58) * 1.21, seed + 2.1, 0.98);
    lateral.crossVectors(span, up);
    if (lateral.lengthSq() < 0.001) lateral.set(1, 0, 0);
    lateral.normalize();
    normal.crossVectors(lateral, span).normalize();
    const drift = ease(7.5, 16, age) * 0.83;
    const power = 0.75 + 0.25 * max(lift, land);
    for (let j = 0; run > 0 && j < 9; j++) {
      const theta = seed + j * 2.4;
      const startT = drift + (1 - drift) * (j < 2 ? 0 : 0.29 * noise(seed + j));
      const radius = j < 2 ? 0 : run * (0.11 + 0.21 * noise(seed + j * 3));
      for (let i = 0; i <= 18; i++) {
        const v = i / 18;
        const t = lerp(startT, 1, v);
        const w = sin(pi * v);
        const angle = theta + 3.21 * t - age * 0.18;
        const d = radius * w * (1 + 0.55 * (1 - ending));
        offset
          .copy(p)
          .lerp(to, t)
          .addScaledVector(lateral, d * cos(angle))
          .addScaledVector(normal, d * sin(angle) + 0.056 * w);
        const width = w * (j === 0 ? 0.068 * power : j === 1 ? 0.016 : j % 2 ? 0.021 : 0.032);
        const opacity = ending * w * run;
        if (j === 1) pair(!i, offset, normal, -width, width, hot, opacity);
        else
          pair(
            !i,
            offset,
            normal,
            -width,
            width * 0.36,
            goldEdge,
            0.13 * opacity,
            j ? lemon : hot,
            0.94 * opacity,
          );
      }
    }
    // Give a depth-on approach readable motion even when the projected
    // launch and arrival nearly overlap in the camera.
    for (let j = 0; j < 14; j++) {
      const a = seed + j * 2.4;
      const rise = (noise(j + 0.4 * seed) + age * 0.063) % 1;
      const r = 0.29 + rise * 0.41;
      offset
        .copy(p)
        .lerp(to, 1 - 0.91 * rise)
        .addScaledVector(lateral, r * cos(a))
        .addScaledVector(normal, r * sin(a));
      glint(offset, 0.012, 0.073 + 0.04 * noise(j), lemon, ending * sin(pi * rise));
    }
    if (light.intensity < 0.65) {
      light.position.copy(to);
      light.color.setHex(0xffcd32);
      light.intensity = ending * (0.83 + 0.35 * max(lift, land));
    }
    sprites.push({ kind: 'dashWake', p, to, age, lift, land, ending, drift, seed, run });
  }

  const flashBeats = ['cross', 'kick', 'rise', 'finish'];
  function bladeMode(f) {
    if (f.id === 5 && f.mode === 'barrage') return f.cleave ? null : 'tag';
    if (f.mode === 'dance') return ['cross', 'step', 'rise', 'heavy'][f.slice];
    if (f.id === 4 && ['cross', 'arc', 'absorb'].includes(f.mode)) return 'tag';
    if (f.id === 4 && ['wheel', 'dive'].includes(f.mode)) return 'kick';
    if (f.id === 3 && f.mode === 'jab') return 'tag';
    if (f.id === 3 && f.mode === 'air') return 'cross';
    if (f.mode === 'chain') {
      const kick =
        (f.route === 'up' && f.stage === 1) ||
        (f.route === 'down' && f.stage === 0) ||
        (f.route === 'air' && (f.stage === 2 || (f.stage === 3 && f.id === 3)));
      if (kick) return 'kick';
      if ((f.id === 3 || !f.id) && !f.finisher && f.stage % 2 !== f.slice) return 'tag';
      if (f.id === 1 && (!f.stage || f.finisher)) return 'jab';
      return f.route === 'up' ? 'rise' : 'cross';
    }
    if (f.mode !== 'barrage' || f.id === 1 || f.id === 3) return f.mode;
    return flashBeats[f.slice];
  }
  function contactPoint(rig, move, out) {
    if (move === 'tag') return out.set(-0.021, -0.066, 0).applyMatrix4(rig.bones.handL.matrixWorld);
    const foot = move === 'kick' || move === 'air';
    if (foot) return out.set(0, -0.049, 0.09).applyMatrix4(rig.bones.footR.matrixWorld);
    if (rig.sword) {
      if (move === 'super')
        return out.set(0, -0.11, 0.04).applyMatrix4(rig.bones.handL.matrixWorld);
      return out.set(0, 0.74, 0).applyMatrix4(rig.sword.matrixWorld);
    }
    if (rig.staff && ['cross', 'heavy', 'finish', 'step'].includes(move))
      return out.set(0, 0.965, 0).applyMatrix4(rig.staff.matrixWorld);
    if (rig.kunai?.visible && ['cross', 'heavy', 'step', 'rise'].includes(move))
      return out.set(0, 0.281, 0).applyMatrix4(rig.kunai.matrixWorld);
    return out.set(0, -0.096, 0.028).applyMatrix4(rig.bones.handR.matrixWorld);
  }
  // Measure the sweep on the posed weapon in world space. Its former
  // positions must stay behind when the camera tracks or the wielder turns.
  // Time is in simulation ticks, independent of display refresh rate.
  const sweeps = new WeakMap();
  const samples = Array.from({ length: 25 }, () => ({ edge: new V(), axis: new V() }));
  function sweepCurve(out, key, a, b, c, d, t) {
    // Non-uniform cubic Hermite. Repeated end knots yield one-sided
    // derivatives even if one of the rendered frames took longer.
    const dt = c.time - b.time;
    const left = (t * (1 - t) ** 2 * dt) / (c.time - a.time);
    const right = (t * t * (t - 1) * dt) / (d.time - b.time);
    const v = t * t * (3 - 2 * t);
    return out
      .copy(b[key])
      .multiplyScalar(1 - v - right)
      .addScaledVector(c[key], v + left)
      .addScaledVector(d[key], right)
      .addScaledVector(a[key], -left);
  }
  function weaponSweep(f, rig, dt, time) {
    if (dt < -7 || dt > 4.8) return;
    const move = bladeMode(f);
    const foot = move === 'kick' || move === 'air';
    const staff = rig.staff && ['cross', 'heavy', 'finish'].includes(move);
    const palm = move === 'tag';
    const weapon =
      foot || palm ? null : staff || rig.sword || (rig.kunai?.visible && move !== 'jab');
    const pivot = foot
      ? rig.bones.shinR
      : palm
        ? rig.bones.foreArmL
        : staff
          ? rig.bones.handL
          : weapon
            ? rig.bones.handR
            : rig.bones.foreArmR;
    const edge = contactPoint(rig, move, tip);
    if (rig.sword && !foot && !palm) edge.set(0, 0.856, 0).applyMatrix4(rig.sword.matrixWorld);
    let trail = sweeps.get(f);
    if (!trail) {
      trail = { points: [], spare: [] };
      sweeps.set(f, trail);
    }
    const points = trail.points;
    const head = points[points.length - 1];
    // A warp, a discontinuous sample or a different move starts a new
    // path. Never draw a bridge across opponents during a cross-up.
    if (
      head &&
      (trail.move !== move ||
        dt < head.dt ||
        time < head.time ||
        time - head.time > 3 ||
        head.root.distanceToSquared(rig.root.position) > 1.1)
    ) {
      while (points.length) trail.spare.push(points.pop());
    }
    trail.move = move;
    const dance = f.mode === 'dance';
    const lifetime = dance ? 5.65 : weapon ? 4.65 : foot ? 3.75 : 2.94;
    while (points.length > 1 && points[1].time <= time - lifetime) trail.spare.push(points.shift());
    // Resampling a paused frame is idempotent. Retain at most four
    // intervals per tick while always using the exact current tip.
    if (
      points.length &&
      (head.time === time || (points.length > 1 && time - points[points.length - 2].time <= 0.25))
    )
      trail.spare.push(points.pop());
    const knot = trail.spare.pop() || { edge: new V(), axis: new V(), root: new V() };
    knot.time = time;
    knot.dt = dt;
    knot.root.copy(rig.root.position);
    knot.edge.copy(edge);
    knot.axis.setFromMatrixPosition(pivot.matrixWorld).sub(edge).normalize();
    points.push(knot);
    if (points.length < 2) return;
    const strength = ease(-4.6, -1, dt) * (1 - ease(0.65, 4.8, dt));
    if (strength < 0.01) return;
    const duration = min(lifetime, time - points[0].time);
    let segment = 1;
    let length = 0;
    for (let i = 0; i < samples.length; i++) {
      const at = time - duration * (1 - i / (samples.length - 1));
      while (segment < points.length - 1 && points[segment].time < at) segment++;
      const a = points[max(0, segment - 2)],
        b = points[segment - 1],
        c = points[segment],
        d = points[min(points.length - 1, segment + 1)];
      const t = (at - b.time) / (c.time - b.time);
      const sample = samples[i];
      sweepCurve(sample.edge, 'edge', a, b, c, d, t);
      sweepCurve(sample.axis, 'axis', a, b, c, d, t).normalize();
      if (i) length += sample.edge.distanceTo(samples[i - 1].edge);
      sample.distance = length;
    }
    const alpha = strength * ease(0.065, weapon ? 0.84 : 0.42, length);
    if (alpha < 0.01) return;
    const hue = f.id === 4 ? brass : f.id === 1 ? aqua : f.id ? lilac : lemon;
    const bladeWidth = dance ? (f.slice === 3 ? 0.31 : 0.226) : rig.kunai ? 0.166 : 0.255;
    const width = (weapon ? bladeWidth : foot ? 0.152 : 0.088) * alpha;
    if (dance) glint(edge, 0.022, 0.147, lemon, alpha);
    if (f.id === 2 && weapon && bladeFireMoves.has(f.mode)) {
      // Sample the actual curving tip path after a slash, with the emission
      // strongest just behind the blade. Never join two separate swings.
      for (let i = 0; i < samples.length; i++) {
        const { edge, axis, distance } = samples[i];
        const u = distance / length;
        const w = alpha * Math.sqrt(sin(pi * u)) * (0.81 + 0.23 * sin(14 * u - time * 0.31));
        fireBase.copy(edge).addScaledVector(axis, 0.12);
        ink.edge(fireBase, axis, 0.32 * w, i / (samples.length - 1), 0.43, 0.96 * w);
      }
      firePlane();
      for (let j = 1; j < samples.length; j += 2) {
        const { edge, axis } = samples[j];
        const seed = noise(75 + 4.1 * j);
        const u = j / samples.length;
        const heat = alpha * sin(pi * u);
        fireBase.copy(edge).addScaledVector(axis, 0.21 * seed);
        flameHook(
          fireBase,
          fireUp,
          fireRight,
          (0.44 + 0.62 * seed) * heat,
          0.12 * heat,
          0.47 * sin(j),
          j % 4 === 1 ? 4.5 : -3.6,
          time * 0.24 + j,
          seed,
          heat,
        );
      }
    }
    // Ink wash, an almost white cutting edge and one broken dry line.
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < samples.length; i++) {
        const { edge, axis, distance } = samples[i];
        const u = distance / length;
        const taper = Math.sqrt(sin(pi * u)) * (0.46 + 0.54 * u);
        const w = width * taper;
        const fade = alpha * ease(0, 0.28, u);
        if (layer === 0)
          pair(
            !i,
            edge,
            axis,
            w,
            0,
            f.id === 4 ? cinder : f.id ? brushBlue : goldEdge,
            0,
            hue,
            0.75 * fade,
          );
        if (layer === 1) pair(!i, edge, axis, -0.014 * taper, 0.012 * taper, hot, 0.96 * fade);
        if (layer === 2) {
          const offset = w * (1.18 + 0.21 * sin(u * 8));
          pair(
            !i,
            edge,
            axis,
            offset,
            offset + 0.009 * taper,
            hue,
            0.62 * fade * ease(0.33, 0.51, u),
          );
        }
      }
    }
    sprites.push({
      kind: 'light',
      p: edge.clone(),
      color: f.id === 4 ? '#ff8124' : f.id === 1 ? '#49dafb' : f.id ? '#bd92ff' : '#ffc430',
      size: foot ? 0.21 : 0.29,
      alpha: 0.65 * alpha,
    });
  }
  // Tongues of chakra rise independently around the fighter. Each curl has
  // a soft interior and a flickering knife-edge on its windward side.
  function aura(root, heat, time, tint, runner) {
    if (heat < 0.01) return;
    const palette = tint === 0xff3a15 ? 3 : tint === 0x50e7ff ? 0 : tint === 0xb073ff ? 1 : 2;
    const [deep, bright, white] = vortexPalettes[palette];
    const phase = time * 0.09;
    const trailX = runner ? 3.5 * clamp((runner.x - runner.lastX) / meter, -1, 1) : 0;
    const trailZ = runner ? 3.5 * clamp((runner.z - runner.lastZ) / meter, -1, 1) : 0;
    for (let j = 0; j < 21; j++) {
      const cycle = (noise(j * 6.52) + time * (0.013 + 0.014 * noise(j))) % 1;
      const bank = j * 2.4 + phase * 0.16;
      const flow = 1.05 + 0.52 * noise(j + 32);
      const speed = phase * flow;
      const height = 0.44 + 1.22 * noise(j + 2.8);
      const gate = sin(pi * cycle) * heat;
      const base = cycle * 0.94 + 0.075;
      const width = 0.035 + 0.083 * noise(j * 37);
      const sweep = noise(j + 1.3) > 0.45 ? 1 : -1;
      for (let band = 0; band < 2; band++) {
        for (let i = 0; i <= 16; i++) {
          const u = i / 16;
          const y = base + height * u;
          const angle = bank + 0.37 * sin(y * 5 - speed * 1.15) + sweep * 0.47 * u;
          const curl = sin(8 * u - speed + j);
          const dist =
            0.29 + 0.24 * u + 0.15 * cycle + 0.068 * curl + 0.06 * sin(12 * u - speed * 1.6);
          const flake = sin(pi * u) ** 0.74 * (1 - u * 0.61) * (0.76 + 0.29 * curl);
          const thickness = width * flake;
          offset.set(dist * cos(angle), y, dist * sin(angle)).add(root.position);
          // Trail the actual path through turns. The streaks shorten as
          // the fighter brakes or hits the stage boundary.
          if (runner) {
            const tail = u * u * flow;
            offset.x -= trailX * tail;
            offset.z -= trailZ * tail;
            offset.y -= height * u * 0.63;
          }
          tangent.set(-sin(angle), 0, cos(angle)).multiplyScalar(sweep);
          const opacity = gate * flake * (1 - ease(1.24, 2.49, y) * 0.78);
          if (band)
            pair(
              !i,
              offset,
              tangent,
              thickness * 0.21,
              thickness * 0.46,
              bright,
              opacity * 0.84,
              white,
              opacity * 0.57,
            );
          else
            pair(
              !i,
              offset,
              tangent,
              -thickness,
              thickness * 0.28,
              deep,
              0.058 * opacity,
              bright,
              0.63 * opacity,
            );
        }
      }
    }
  }

  // Bend the bright core behind the shoulders. The opaque body masks it
  // from either camera seat. The streaks below circle in front in 3D.
  function chargePlume() {
    const sheet = new T.PlaneGeometry(2, 1, 12, 1);
    sheet.translate(0, 0.5, 0);
    const pos = sheet.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, -0.42 + 0.72 * pos.getX(i) ** 2);
    const mesh = new T.Mesh(
      sheet,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          phase: { value: 0 },
          heat: { value: 0 },
          boost: { value: 0 },
          divine: { value: false },
        },
        vertexShader: `
          varying vec2 v;
          void main(){
            v=position.xy;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader: `
          varying vec2 v;
          uniform float phase,heat,boost;
          uniform bool divine;
          float hash(vec2 p){
            vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
            q+=dot(q,q.yzx+33.33);
            return fract((q.x+q.y)*q.z);
          }
          float billow(vec2 p){
            vec2 i=floor(p), f=fract(p);
            f=f*f*(3.-2.*f);
            return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                       mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y)-.5;
          }
          void main(){
            // The broad currents lean away from the waist, then sharpen
            // into split tips. Advect the details faster than the envelope.
            float y=v.y;
            float x=v.x/(.8+.4*y);
            float bend=billow(vec2(x*4.,y*4.8-phase));
            float curl=x+.23*bend+.049*sin(y*13.-phase*2.8+x*7.);
            float flame=billow(vec2(curl*10.,y*4.3-phase*1.55));
            float fleck=billow(vec2(curl*27.+flame,y*10.-phase*2.6));
            float wave=billow(vec2(x*12.+bend,y*22.-phase*2.55));
            float grain=billow(vec2(curl*58.+wave,y*31.-phase*3.17));
            float r=length(vec2(curl,(y-.41)*1.69));
            float d=.59-r+.41*flame+.24*fleck+.11*bend+.15*wave+.088*grain;
            float edge=smoothstep(-.055,.016,d);
            float body=smoothstep(-.019,.42,d);
            float spark=smoothstep(.07,.115,d)*(1.-smoothstep(.115,.16,d));
            float halo=(1.-smoothstep(.38,.96,r))*(.84+.54*flame+.23*wave);
            vec3 blue=divine?vec3(.28,.037,1.):vec3(.001,.136,1.);
            vec3 cyan=divine?vec3(.39,.77,1.):vec3(.004,.97,1.);
            vec3 col=mix(blue,cyan,clamp(edge*.54+body*.85,0.,1.));
            col=mix(col,vec3(.94,1.,1.),clamp(body*body+.4*spark+.15*grain+boost*(.36*edge+.25*spark),0.,1.));
            float fade=smoothstep(.0,.26,y)*(1.-smoothstep(.72,1.,y));
            fade*=1.-smoothstep(.78,1.,abs(v.x));
            gl_FragColor=vec4(col,heat*fade*min(1.,.64*halo+edge*.49+.25*body));
            #include <colorspace_fragment>
          }`,
      }),
    );
    mesh.name = 'Charge plume';
    mesh.renderOrder = 4;
    return mesh;
  }
  function chargeGround() {
    const mesh = new T.Mesh(
      sigilPlane,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { phase: { value: 0 }, heat: { value: 0 }, tint: { value: new T.Color() } },
        vertexShader: `
          varying vec2 v;
          void main(){
            v=position.xy;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader: `
          varying vec2 v;
          uniform float phase,heat;
          uniform vec3 tint;
          void main(){
            float r=length(v);
            float a=atan(v.y,v.x);
            float wave=fract(phase);
            float arc=.5+.5*sin(a*5.+phase*12.5664+sin(3.*a));
            float d=r-.21-.76*wave-.026*arc;
            float ring=(1.-smoothstep(.0,.026,abs(d)))*arc*sin(wave*3.14159);
            float core=1.-smoothstep(.04,.8,r);
            gl_FragColor=vec4(mix(tint,vec3(1.),ring+.12*core),heat*min(.9,.58*core+ring));
            #include <colorspace_fragment>
          }`,
      }),
    );
    mesh.name = 'Charge footprint';
    mesh.renderOrder = 2;
    return mesh;
  }
  // Paired, opposing pressure rings leave the body visible through the burst.
  // The launch repeats them closer together for M M K in one render frame.
  function chargeRings(p, age, divine, launch) {
    const tint = divine ? lilac : aqua;
    const edge = divine ? silver : brushBlue;
    const delay = launch ? 2 : 6;
    pulseRing(p, axial.set(0.22, 1, 0), age, 0, 1.43, edge, tint);
    pulseRing(p, axial.set(-0.16, 1, 0), age - delay, pi, 1.22, tint, hot);
    if (launch && age < 8)
      sprites.push({
        kind: 'light',
        p: p.clone(),
        color: divine ? '#bd9aff' : '#44eaff',
        size: 1.66 + 0.09 * age,
        alpha: 0.81 * (1 - ease(0, 8, age)),
      });
  }
  function charging(f, root, t, time, primed) {
    // A single hold winds up with the stance. Double taps peak immediately
    // and again six ticks later, even at full meter or after letting go.
    const divine = f.id === 1;
    const surge = primed ? 1 - ease(0, 3, min(t, abs(t - 6))) : 1 - ease(0, 9, abs(t - 13));
    const heat = primed ? 1 : ease(-2, 10, t);
    const pulse = sin(0.37 * t);
    const boost = primed ? 0.63 + 0.37 * surge : 0;
    const scale = 0.72 + 0.28 * heat + 0.085 * surge + 0.028 * pulse + 0.4 * boost;
    const flame = take('charge plume', chargePlume);
    const u = flame.material.uniforms;
    flame.position.copy(root.position);
    flame.rotation.y = Math.atan2(
      camera.position.x - root.position.x,
      camera.position.z - root.position.z,
    );
    flame.scale.set(1.13 * scale, (divine ? 2.95 : 2.44) * scale, scale);
    u.phase.value = (divine ? 0.074 : 0.101) * time + 7.2 * f.id + (primed ? t * 0.093 : 0);
    u.heat.value = heat;
    u.boost.value = boost;
    u.divine.value = divine;
    if (!f.airborne) {
      const floor = take('charge ground', chargeGround);
      floor.rotation.x = -pi / 2;
      floor.position.copy(root.position).y += 0.026;
      floor.scale.setScalar(1.24 * scale);
      floor.material.uniforms.phase.value = t / (primed ? 12 : 23);
      floor.material.uniforms.heat.value = heat;
      floor.material.uniforms.tint.value.setHex(divine ? 0xa177ff : 0x00ccff);
      if (t < 22) dust(root.position, t / 22, 0.94 + 0.51 * boost, 83 + f.id);
    }
    if (primed) {
      centre.copy(root.position).y += 0.53 + 0.034 * t;
      chargeRings(centre, t, divine, false);
    }

    const tint = divine ? lilac : aqua;
    const height = (divine ? 2.59 : 2.12) * (1 + 0.27 * boost);
    const wind = time * (divine ? 0.026 : 0.043);
    // Luminous brush streaks rise at different speeds, split off above
    // the shoulders, then taper to fine points. All share the strip draw.
    for (let i = 0; i < 37; i++) {
      const u = (noise(i + 19) + t * (0.017 + 0.036 * noise(i + 5))) % 1;
      const a = i * 2.4 + wind;
      const radius = (0.29 + noise(i + 15) * 0.29 + u * u * 0.61) * scale;
      const long = i < 15;
      const width = long ? 0.044 + 0.033 * noise(i) : 0.009;
      const size = long ? 0.46 + 0.45 * noise(i + 42) : 0.11 + 0.32 * noise(i);
      const fade = heat * sin(pi * u);
      const steps = long ? 10 : 2;
      for (let j = 0; j <= steps; j++) {
        const v = j / steps;
        const angle = a + (long ? v * 0.71 + 0.18 * sin(7 * v - time * 0.19 + i) : 0);
        const r = radius + v * v * (long ? 0.15 : 0.22);
        const h = u * (height - size * 0.53) + size * v;
        offset.set(r * cos(angle), h, r * sin(angle)).add(root.position);
        tangent.set(-sin(angle), 0, cos(angle));
        const w = width * sin(pi * v) * (1.31 - v);
        pair(!j, offset, tangent, -w, w, tint, long ? 0 : fade, hot, 0.97 * fade);
      }
      if (i % 3 === 0) glint(offset, 0.011, 0.061, tint, fade);
    }
    // Short radial needles break through the slower vertical currents.
    // Aim around the body instead of across the face.
    camera.getWorldDirection(aim);
    for (let i = 0; i < 24; i++) {
      const u = (noise(i + 62) + t * (0.026 + 0.044 * noise(i))) % 1;
      const angle = i * 2.4 + 0.7 * wind;
      const lift = 0.85 * sin(6.9 * i);
      axial.set(cos(angle), lift, sin(angle)).normalize();
      tangent.crossVectors(axial, aim).normalize();
      const length = (0.21 + 0.53 * noise(34 + i)) * (1 - u);
      const alpha = heat * sin(pi * u);
      offset.copy(root.position).addScaledVector(up, height * (0.39 + noise(i + 42) * 0.21));
      offset.addScaledVector(axial, (0.19 + 1.16 * u) * scale);
      pair(true, offset, tangent, 0, 0, tint, 0);
      offset.addScaledVector(axial, length * 0.77);
      pair(false, offset, tangent, -0.016, 0.011, tint, alpha, hot, alpha);
      offset.addScaledVector(axial, length * 0.23);
      pair(false, offset, tangent, 0, 0, hot, 0);
    }
    centre.copy(root.position).y += height * 0.51;
    sprites.push({
      kind: 'light',
      p: centre.clone(),
      color: divine ? '#a398ff' : '#14caff',
      size: 1.42 * scale,
      alpha: heat * (0.47 + 0.14 * surge + 0.045 * pulse + 0.12 * boost),
    });
  }

  // Ground seals and the time dial are analytic drawings. The outer ring
  // coincides with the true hit radius. Antialias in screen pixels so the
  // small planted markers remain visible through a low camera angle.
  const sigilPlane = new T.PlaneGeometry(2, 2);
  const silver = new T.Color(0xe3efff),
    lilac = new T.Color(0xb88dff),
    jade = new T.Color(0x4cffc5);
  const centre = new V(),
    axial = new V(),
    speck = new V(),
    facingX = new V(),
    facingY = new V();
  function sigil(p, r, kind, time, alpha, force = 0, vertical = false) {
    if (alpha < 0.01 || r <= 0.005) return;
    const mesh = take(
      'sigil',
      () =>
        new T.Mesh(
          sigilPlane,
          new T.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: T.DoubleSide,
            uniforms: {
              style: { value: 0 },
              phase: { value: 0 },
              alpha: { value: 1 },
              force: { value: 0 },
            },
            vertexShader: `
        varying vec2 xy;
        void main(){xy=position.xy*1.18;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
            fragmentShader: `
        uniform float style,phase,alpha,force;
        varying vec2 xy;
        const float turn=6.283185307;
        float line(float d,float width,float px){
          return 1.-smoothstep(width,width+px,abs(d));
        }
        float repeatAngle(float angle,float n){
          return abs(fract(angle*n/turn+.5)-.5)*turn/n;
        }
        float hand(float a,float r,float width,float len,float px){
          return line(r*repeatAngle(a,1.),width*(1.-.67*r),px)*(1.-smoothstep(len,len+px,r));
        }
        void main(){
          float r=length(xy);
          float a=atan(xy.y,xy.x);
          float px=clamp(fwidth(r),.003,.067);
          float spin=a+phase;
          bool clock=style>1.5;
          bool blade=style<.5;
          float rim=line(r-.993,.009,px);
          float trim=line(r-.913,.004,px);
          float inner=line(r-.696,.006,px);
          float ticks=repeatAngle(spin,clock?60.:36.);
          float hour=repeatAngle(spin,12.);
          float compass=repeatAngle(spin,4.);
          float small=line(ticks,.004,px)*line(r-.871,.025,px);
          float large=line(hour,.009,px)*line(r-.819,.079,px);
          float diamond=abs(r-.91)+compass*.91;
          float facet=line(diamond-.097,.012,px);
          float core=line(diamond,.062,px);
          float light=max(max(rim,inner),max(large,facet));
          float details=max(trim,max(small,core));
          float haze=exp(-14.*abs(r-.975))+.18*exp(-22.*abs(r-.73));
          vec3 low=vec3(.32,.08,1.);
          vec3 high=vec3(.31,.89,1.);
          float inside=1.-smoothstep(.89,1.,r);
          float floorLight=.16+.24*force;
          if(blade){
            low=vec3(1.,.15,.002);
            high=vec3(1.,.84,.019);
            float rays=repeatAngle(a-phase*.6,3.);
            float wing=line(rays*r,.029,px)*line(r-.48,.38,px);
            float hook=line(r-.51+.126*sin(3.*(a-phase*.6)),.02,px);
            light=max(light,max(wing,hook));
            floorLight=.41;
          }else if(clock){
            low=vec3(.031,.431,.63);
            high=vec3(.33,1.,.79);
            if(style>2.5){low=vec3(.011,.147,.81);high=vec3(.23,.86,1.);}
            float minute=hand(a-phase*14.,r,.017,.76,px);
            float h=hand(a-phase*2.-1.17,r,.031,.51,px);
            float pin=line(r-.069,.025,px);
            details=max(details,max(pin,max(minute,h)));
            floorLight=.085;
          }else{
            float pointer=abs(r-.58)+.73*repeatAngle(a-phase*1.41,4.);
            light=max(light,line(pointer-.148,.011,px));
            details=max(details,line(r-fract(phase*.81),.014,px)*inside);
          }
          float shine=clamp(.49+.26*sin(a*4.-phase*3.)+.27*force,0.,1.);
          vec3 color=mix(low,high,clamp(shine+.37*light,0.,1.));
          color=mix(color,clock&&style<2.5?vec3(1.,.82,.31):vec3(1.,1.,.94),max(details*.94,light*.62));
          float opacity=max(max(light,details),.64*haze+floorLight*inside);
          gl_FragColor=vec4(color,alpha*clamp(opacity,0.,1.));
          #include <colorspace_fragment>
        }`,
          }),
        ),
    );
    mesh.material.forceSinglePass = true;
    mesh.position.copy(p);
    mesh.scale.setScalar(1.18 * r);
    if (vertical) mesh.quaternion.copy(camera.quaternion);
    else mesh.rotation.x = -pi * 0.5;
    mesh.renderOrder = 4;
    const u = mesh.material.uniforms;
    u.style.value = kind;
    u.phase.value = time;
    u.alpha.value = alpha;
    u.force.value = force;
    return mesh;
  }

  // Light catches the edges of this sphere. A pair of moving lozenge
  // bands follows its latitudes without running across Whis's eyes.
  function divineShell(position, life, time, parry = 0) {
    const shell = take(
      'aeon',
      () =>
        new T.Mesh(
          sphere,
          new T.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { phase: { value: 0 }, fade: { value: 1 }, pulse: { value: 0 } },
            vertexShader: `
        varying vec3 n,v,local;
        void main(){
          local=position;
          n=normalMatrix*normal;
          vec4 mv=modelViewMatrix*vec4(position,1.);
          v=-mv.xyz;
          gl_Position=projectionMatrix*mv;
        }`,
            fragmentShader: `
        varying vec3 n,v,local;
        uniform float phase,fade,pulse;
        float edge(float v,float w){return 1.-smoothstep(w,w+max(.001,fwidth(v)),abs(v));}
        void main(){
          vec3 p=normalize(local);
          float incidence=clamp(dot(normalize(n),normalize(v)),0.,1.);
          float rim=1.-incidence;
          float a=atan(p.x,p.z);
          float h=p.y+.052*cos(a*2.+phase);
          float t=phase+.73*p.y;
          float slope=abs(fract(2.86479*a+.31*t)-.5);
          float band=abs(h+.345);
          float diam=edge(band+slope*.257-.111,.006);
          float facet=edge(band+slope*.257,.042);
          float trim=edge(band-.137,.004)+edge(band-.157,.002);
          float upper=edge(h-.714,.003)+edge(h-.741,.004);
          float swirl=sin(4.7*p.y-2.*a+phase+3.*rim);
          float streak=pow(max(0.,cos(9.*rim+1.5*a-phase)),12.);
          float phaseEdge=sin(3.*a+5.*rim-phase*.61);
          vec3 tint=mix(vec3(.29,.15,.99),vec3(.08,.934,1.),.5+.5*swirl);
          tint=mix(tint,vec3(1.,.44,.76),.64*max(0.,phaseEdge));
          float enamel=max(upper*.73,max(diam,trim*.71));
          float glint=smoothstep(.68,.96,rim)+rim*streak*.49;
          vec3 color=mix(tint,vec3(.95,1.,1.),clamp(glint+pulse*.48+.61*enamel,0.,1.));
          color=mix(color,vec3(1.,.78,.19),facet);
          float opacity=.056+.16*rim+.62*rim*rim+.13*streak*rim+.17*pulse;
          opacity=max(opacity,.65*enamel+.97*facet);
          gl_FragColor=vec4(color,fade*min(1.,opacity));
          #include <colorspace_fragment>
        }`,
          }),
        ),
    );
    shell.renderOrder = 8;
    shell.position.copy(position).y += 1.08;
    const size = 1.168 + 0.014 * sin(time * 0.12) + 0.037 * parry;
    shell.scale.setScalar(size);
    const u = shell.material.uniforms;
    u.phase.value = time * 0.046;
    u.fade.value = ease(0, 11, life);
    u.pulse.value = parry;
    orbitMotes(shell.position, size, time, 15, u.fade.value, silver, false);
  }
  // Small diamond glints share a single draw with the brush ribbons.
  function glint(p, w, h, color, alpha) {
    const q = camera.quaternion;
    facingX.set(1, 0, 0).applyQuaternion(q);
    facingY.set(0, 1, 0).applyQuaternion(q);
    for (let j = 0; j < 2; j++) {
      const a = j ? facingX : facingY,
        b = j ? facingY : facingX;
      const reach = j ? h * 0.61 : h;
      speck.copy(p).addScaledVector(a, -reach);
      pair(true, speck, b, 0, 0, color, 0);
      pair(false, p, b, -w, w, color, alpha, hot, alpha);
      speck.copy(p).addScaledVector(a, reach);
      pair(false, speck, b, 0, 0, hot, 0);
    }
  }
  function orbitMotes(p, r, time, count, alpha, color, heal) {
    for (let j = 0; j < count; j++) {
      const d = (noise(17 + j) + time * (0.009 + 0.011 * noise(j))) % 1;
      const h = 2 * d - 1;
      const a = j * 2.4 + time * (heal ? -0.047 : 0.018);
      const radius = r * (heal ? 0.75 + noise(j + 2.4) * 0.44 : sqrt(max(0, 1 - h * h)));
      offset.set(radius * cos(a), r * h, radius * sin(a)).add(p);
      const w = 0.021 + 0.043 * noise(j + 38);
      glint(offset, w * 0.21, w, color, alpha * sin(pi * d));
    }
  }

  // Thin, silver rises communicate a poised evasive stance. On the actual
  // sidestep they lean in the direction the shoulder is moving.
  function instinct(root, f, time) {
    const strength = sin(pi * clamp((f.dodge || 0) / 14, 0, 1));
    const motion = new V(f.x - f.lastX, 0, f.z - f.lastZ);
    if (!Number.isFinite(motion.x + motion.z)) motion.set(0, 0, 0);
    motion.clampLength(0, 12);
    axial.set(1, 0, 0).applyQuaternion(root.quaternion);
    for (let j = 0; j < 17; j++) {
      const cycle = (noise(j + 9) + time * (0.014 + 0.009 * noise(j))) % 1;
      const angle = j * 2.4 + time * 0.021;
      const r = 0.29 + 0.2 * noise(j + 38);
      const length = 0.26 + 0.57 * noise(j + 25);
      for (let i = 0; i <= 14; i++) {
        const v = i / 14,
          arc = sin(v * pi);
        const a = angle + v * 0.82 + 0.25 * sin(7 * v - time * 0.14);
        const radius = r + 0.075 * sin(4 * v + j) + strength * v * 0.19;
        const h = cycle * 1.54 + v * length;
        offset
          .set(cos(a) * radius, h, sin(a) * radius)
          .add(root.position)
          .addScaledVector(axial, (f.dodgeSide || 1) * strength * 0.33 * v)
          .addScaledVector(motion, -0.046 * v * cycle);
        tangent.set(cos(a), 0.08, sin(a));
        const w = (j % 3 ? 0.026 : 0.071) * arc;
        const alpha = arc * sin(cycle * pi) * (0.56 + 0.37 * strength);
        pair(!i, offset, tangent, -w, w * 0.2, lilac, 0.07 * alpha, silver, alpha);
      }
    }
    centre.copy(root.position).y += 1;
    orbitMotes(centre, 0.71, time, 13, 0.58, silver, true);
  }

  // The wake opens from Whis's free palm. Resolve it in the plane
  // orthogonal to the strike, including when a shot came from the air.
  function instinctPalm(f, rig, b, t) {
    const at = t - f.contactTick;
    const power = ease(-4, -0.5, at) * (1 - ease(0, 5, at));
    if (power < 0.01 || f.broken) return;
    const foe = opposingBody(b, f.id);
    hand.set(0, -0.054, 0).applyMatrix4(rig.bones.handR.matrixWorld);
    end.copy(foe.position).addScaledVector(up, 1.19);
    // At arm's length the palm can cross the opponent's centre. Follow
    // the shoulder line there to keep the wave from flipping on impact.
    const distance = hand.distanceTo(end);
    const far = ease(0.34, 1.46, distance);
    forward.set(0, 0, 1).applyQuaternion(rig.root.quaternion);
    forward.lerp(aim.subVectors(end, hand).normalize(), far).normalize();
    lateral.crossVectors(up, forward);
    if (lateral.lengthSq() < 0.001) lateral.set(1, 0, 0);
    lateral.normalize();
    normal.crossVectors(forward, lateral);
    const wave = ease(-3, 0, at);
    const spread = ease(-2.5, 4, at);
    const radius = 0.08 + 0.28 * wave + 0.65 * spread;
    centre.copy(hand).lerp(end, wave);
    glint(hand, 0.036, 0.23, silver, power);
    sprites.push({
      kind: 'light',
      p: hand.clone(),
      color: '#78efff',
      alpha: 0.67 * power,
      size: 0.58,
    });
    // Curved, tapered silver edges wrap the leading pressure front.
    for (let j = 0; j < 7; j++) {
      const spin = 2.4 * j + 0.22 * at;
      const r = radius * (0.83 + 0.37 * noise(j * 17));
      for (let i = 0; i <= 16; i++) {
        const v = i / 16,
          curve = sin(pi * v);
        const angle = spin + v * (1.25 + noise(j * 23));
        tangent.copy(lateral).multiplyScalar(cos(angle)).addScaledVector(normal, sin(angle));
        offset
          .copy(centre)
          .addScaledVector(tangent, r * (1 - 0.19 * v))
          .addScaledVector(forward, (0.27 * curve - 0.48 * v) * r);
        const width = (0.028 + 0.076 * curve) * wave;
        pair(!i, offset, tangent, -width, 0.012, aqua, 0, hot, power * curve);
      }
      glint(offset, 0.012, 0.083, silver, power);
    }
    if (!far) return;
    // Longer-range reversals leave a cone of streaks between the fighters.
    for (let j = 0; j < 12; j++) {
      const angle = 2.4 * j;
      tangent.copy(lateral).multiplyScalar(cos(angle)).addScaledVector(normal, sin(angle));
      const tail = 0.45 + 0.55 * noise(j * 31);
      for (let i = 0; i <= 8; i++) {
        const v = i / 8;
        const u = 1 - tail * (1 - v);
        offset
          .copy(hand)
          .lerp(centre, u)
          .addScaledVector(tangent, radius * (0.29 + 0.58 * u * u));
        const width = sin(pi * v) * (j % 3 ? 0.018 : 0.05);
        pair(!i, offset, tangent, -width, width, hot, far * power * wave, aqua, 0);
      }
    }
  }

  // Rotate fragments around the original contact plane, independent of
  // the defender's new depth and the camera's orbit.
  function deflect(e, p, u) {
    const parry = e.type === 'shield';
    const fade = (1 - u) ** 1.32;
    const growth = 1 - (1 - u) ** 3;
    const size = (parry ? 0.32 : 0.25) + (parry ? 1.24 : 0.87) * growth;
    const sign = e.dir || 1;
    axial.set((e.axis?.x ?? 1) * sign, 0, (e.axis?.z ?? 0) * sign);
    lateral.crossVectors(up, axial).normalize();
    const tint = parry ? aqua : silver;
    for (let j = 0; j < 11; j++) {
      const rotation = (e.seed || 0) * 0.7 + j * 2.4 + u * 2.05;
      const reach = 0.74 + noise(j + 89) * 1.57;
      for (let i = 0; i <= 18; i++) {
        const t = i / 18,
          arc = sin(t * pi);
        const angle = rotation + t * reach;
        const d = size * (0.44 + 0.67 * noise(j + 9) + t * 0.17);
        tangent.copy(lateral).multiplyScalar(cos(angle)).addScaledVector(up, sin(angle));
        offset
          .copy(p)
          .addScaledVector(tangent, d)
          .addScaledVector(axial, (t - 0.5) * size * (parry ? 0.52 : 1.46));
        const w = (0.013 + 0.066 * noise(j * 5)) * arc;
        pair(
          !i,
          offset,
          tangent,
          -w,
          w * 0.26,
          parry ? lilac : silver,
          0.14 * fade,
          hot,
          arc * fade,
        );
      }
      glint(offset, 0.018, 0.068, tint, fade);
    }
    if (parry) {
      for (let j = 0; j < 26; j++) {
        const a = j * 2.4 + u * 0.48;
        offset
          .copy(p)
          .addScaledVector(lateral, size * cos(a))
          .addScaledVector(up, size * sin(a))
          .addScaledVector(axial, -0.53 * noise(37 + j) * growth);
        glint(offset, 0.024, 0.12 * noise(j + 3), j % 3 ? lilac : hot, fade);
      }
    }
    sprites.push({
      kind: 'light',
      p,
      color: parry ? '#89e4ff' : '#e8ebff',
      size: parry ? 0.8 : 0.45,
      alpha: fade * 0.58,
    });
  }

  // The minute hand winds back several revolutions behind Whis.
  const rewindPhase = (u) => 1 - (1 - u) ** 3;
  function timeReturn(p, u, time, mini) {
    const fade = ease(0, 0.11, u) * (1 - ease(0.66, 1, u));
    const pull = rewindPhase(u);
    const r = mini ? 1.13 - 0.65 * pull : 0.54 + 0.79 * pull;
    if (fade < 0.001) return;
    centre.copy(p).addScaledVector(camera.getWorldDirection(axial), 0.42);
    centre.y += 0.19;
    const dial = sigil(centre, r, 2, 1.55 * pull, 0.95 * fade, 1, true);
    if (dial) dial.rotateY(0.25);
    if (mini) {
      // Leave gold hour marks as the dial contracts.
      for (let j = 0; j < 12; j++) {
        const a = (j * pi) / 6 - 1.55 * pull;
        tangent.set(cos(a), sin(a), 0).applyQuaternion(camera.quaternion);
        offset.copy(centre).addScaledVector(tangent, r + 0.16 + 0.24 * (1 - pull));
        glint(offset, 0.016, j % 3 ? 0.072 : 0.18, goldEdge, fade);
      }
    }
    centre.copy(p);
    centre.y = max(0.037, p.y - 125 / meter + 0.037);
    sigil(centre, 1.13, 2, pull * 1.9, 0.89 * fade);
    orbitMotes(p, r, time, 39, fade, jade, true);
    for (let j = 0; j < 7; j++) {
      const v = (u * 1.91 + noise(j * 4.3)) % 1;
      const a = j * 2.4 - pull * 8;
      const d = (0.62 + 0.5 * noise(j + 11)) * (1 - 0.34 * v);
      offset.copy(p).addScaledVector(up, -0.58 + v * 1.98);
      offset.x += d * cos(a);
      offset.z += d * sin(a);
      const w = 0.042 + 0.023 * noise(j + 1);
      const alpha = sin(v * pi) * fade;
      for (let k = 0; k < 2; k++) {
        speck
          .copy(offset)
          .addScaledVector(facingX, 1.1 * k * w)
          .addScaledVector(facingY, -w);
        pair(true, speck, facingX, -0.17 * w, 0.19 * w, jade, alpha);
        speck.addScaledVector(facingY, w).addScaledVector(facingX, -0.87 * w);
        pair(false, speck, facingX, -0.34 * w, 0.26 * w, hot, alpha);
        speck.addScaledVector(facingY, w).addScaledVector(facingX, 0.87 * w);
        pair(false, speck, facingX, -0.17 * w, 0.19 * w, aqua, alpha);
      }
    }
    for (let j = 0; j < 7; j++) {
      const a = 2.4 * j - u * 6.87;
      for (let i = 0; i <= 32; i++) {
        const v = i / 32,
          arc = sin(v * pi);
        tangent.set(cos(a - 3.8 * v), 0, sin(a - 3.8 * v));
        offset
          .copy(p)
          .addScaledVector(tangent, (0.52 + 0.47 * noise(j + 1)) * (1 - 0.36 * v))
          .addScaledVector(up, -0.92 + 0.16 * j + v * 1.62);
        pair(
          !i,
          offset,
          up,
          -0.046 * arc,
          0.007 * arc,
          jade,
          0,
          j % 3 ? jade : hot,
          arc * fade * 0.95,
        );
      }
    }
    sprites.push({ kind: 'light', p, color: '#1bfeb4', size: 1.23, alpha: fade * 0.23 });
  }

  // Each erased seal winds with the main dial and folds into a single mote.
  function unseal(p, u, age, size) {
    const fade = ease(0, 0.09, u) * (1 - ease(0.62, 1, u));
    if (fade < 0.01) return;
    const shrink = ease(0.14, 0.9, u);
    // Five flying blades can overlap while the fan is still opening.
    const r = (size < 1 ? 0.22 : size > 1 ? 0.31 : 0.43) * (1 - shrink);
    if (size > 1) p.addScaledVector(camera.getWorldDirection(axial), -0.31);
    if (size === 1) p.y += 0.21 * shrink;
    sigil(p, r, 2, 1.55 * rewindPhase(age / 46), fade * 0.86, 0.65, size !== 1);
    orbitMotes(p, r, age * 2, 7, fade, aqua, true);
    glint(p, 0.023, 0.078 + 0.145 * shrink, aqua, fade);
    sprites.push({
      kind: 'light',
      p,
      color: '#40deff',
      size: 0.19 + r,
      alpha: fade * (size < 1 ? 0.35 : 0.56),
    });
  }

  // Walk back from Minato's rendered position through the part of the path
  // he has already traversed. Uniform spacing keeps the clock marks legible
  // across both short footfalls and the long gaps left by instant warps.
  const rewindPoints = Array.from({ length: 41 }, () => new V());
  function rewindTrail(rewind, sub) {
    const { path, t, cursor, lastCursor, duration } = rewind;
    if (!path?.length || !Number.isFinite(cursor)) return;
    const head = clamp(lerp(lastCursor ?? cursor, cursor, sub), 0, path.length - 1);
    const age = t + sub;
    const alpha = ease(0, 2.1, age) * (1 - ease(duration - 4, duration, age));
    if (alpha < 0.001) return;
    centre.copy(rigs[rewind.pose.id].root.position).y += 0.072;
    const phase = 1.55 * rewindPhase(age / 46);
    sigil(centre, 0.64, 3, phase, 0.69 * alpha);
    start.copy(centre).y += 0.805;
    orbitMotes(start, 0.69, age * 2, 14, alpha, aqua, true);
    rewindPoints[0].copy(start);
    const limit = max(0, Math.floor(head - (path.length - 1) * 0.28));
    const spacing = 0.091;
    let n = 0,
      length = 0;
    camera.getWorldDirection(forward);
    for (let j = Math.ceil(head) - 1; j >= limit && n < rewindPoints.length - 1; j--) {
      const q = path[j];
      end.set(q.x / meter, q.y / meter + 0.877, q.z / meter);
      const d = end.distanceTo(start);
      if (d < 0.00001) continue;
      // A sudden reversal leaves a short wake instead of folding the same
      // ribbon back across the fighter.
      span.subVectors(end, start).normalize();
      lateral.crossVectors(span, forward);
      if (n && (tangent.dot(span) < -0.55 || normal.dot(lateral) < -0.12)) break;
      if (!n) normal.copy(lateral).normalize();
      tangent.copy(span);
      while ((n + 1) * spacing <= length + d && n < rewindPoints.length - 1) {
        n++;
        rewindPoints[n].copy(start).lerp(end, (n * spacing - length) / d);
      }
      length += d;
      start.copy(end);
    }
    if (n < 2) return;
    const strength = alpha * ease(1, 8, n);
    span.subVectors(rewindPoints[min(n, 8)], rewindPoints[0]);
    normal.crossVectors(span, forward);
    if (normal.lengthSq() < 0.002) normal.copy(up);
    normal.normalize();
    if (normal.y < 0) normal.negate();
    // Two crisp winding edges, a translucent fill and four finer filaments.
    for (let j = 0; j < 7; j++) {
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          envelope = sin(pi * u);
        const a = age * 0.26 + i * 0.18;
        const bend = sin(a) * 0.098 * envelope;
        const h = 0.109 * (1 - u) + 0.014;
        const side = j % 2 ? 1 : -1;
        const d = j < 3 ? h : (j < 5 ? 0.24 : 0.41) + 0.082 * sin(a + j);
        offset.copy(rewindPoints[i]).addScaledVector(normal, bend + (j ? side * d : 0));
        const fade = strength * (1 - u) * (j < 3 ? 1 : 1 - ease(0.39, 0.68 + j * 0.05, u));
        if (!j) pair(!i, offset, normal, -h, h, brushBlue, fade * 0.2, aqua, fade * 0.56);
        else {
          const w = (j < 3 ? 0.023 : 0.013) * (0.2 + envelope);
          pair(!i, offset, normal, -w, w, aqua, fade * 0.9, hot, fade);
        }
      }
    }
    // The tick marks ride the curve, disappearing into the moving dial.
    for (let i = 1; i < n; i += 2) {
      const major = i % 6 === 1;
      const u = i / n;
      const a = age * 0.26 + i * 0.18;
      const fade = strength * (1 - u * u);
      const height = 0.098 * sin(a) * sin(pi * u) + 0.109 * (1 - u) + 0.014;
      tangent.subVectors(rewindPoints[i + 1], rewindPoints[i - 1]).normalize();
      offset.copy(rewindPoints[i]).addScaledVector(normal, height);
      pair(true, offset, tangent, -0.009, 0.009, aqua, fade);
      offset.addScaledVector(normal, major ? 0.121 : 0.052);
      pair(false, offset, tangent, -0.006, 0.006, hot, fade);
      if (major) glint(offset, 0.014, 0.083, aqua, fade);
    }
  }

  // The contact area stays locked in the arena while its caster turns.
  // Each pulse collapses ahead of the following beat, exposing the floor
  // seal between strikes. Higher targets still meet the full beam.
  const columnBody = new T.CylinderGeometry(1, 1, 1, 64, 1, true);
  const contactTimes = typeof pillarHits === 'undefined' ? [12, 21, 30, 39] : pillarHits;
  const contactRadius = (typeof PILLAR_RADIUS === 'undefined' ? 147 : PILLAR_RADIUS) / meter;
  function pillar(target, t, time) {
    if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.z)) return;
    const radius = contactRadius;
    const finish = contactTimes[contactTimes.length - 1];
    if (t >= finish + 17) return;
    centre.set(target.x / meter, 0.043, target.z / meter);
    let pulseIndex = 0;
    while (pulseIndex + 1 < contactTimes.length && t >= contactTimes[pulseIndex + 1] - 2.45)
      pulseIndex++;
    const last = pulseIndex === contactTimes.length - 1;
    const beat = t - contactTimes[pulseIndex];
    const power = ease(-2.2, 0, beat) * (1 - ease(0.53, last ? 10 : 6.1, beat));
    const fade = ease(-0.5, 3.5, t) * (1 - ease(finish + 3, finish + 17, t));
    const warn = t < contactTimes[0] ? ease(0, contactTimes[0], t) : power;
    sigil(centre, radius, 1, time * 0.04, fade, warn);
    for (let j = 0; j < 28; j++) {
      const a = j * 2.399 - time * 0.046;
      const u = (noise(j) + time * (0.014 + 0.023 * noise(j + 7))) % 1;
      const r = radius * (0.94 + 0.105 * noise(j + 4) + 0.13 * power * u);
      const h = 0.27 + 0.47 * warn + power * 2.34;
      offset.set(r * cos(a), h * u, r * sin(a)).add(centre);
      const w = 0.022 + 0.048 * noise(j + 17);
      glint(offset, w * 0.27, w * (0.88 + power * 3.4), j % 4 ? aqua : hot, fade * sin(u * pi));
    }
    if (power < 0.001) return;
    const mesh = take(
      'column',
      () =>
        new T.Mesh(
          columnBody,
          new T.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: T.DoubleSide,
            uniforms: { pulse: { value: 0 }, clock: { value: 0 }, finalHit: { value: 0 } },
            vertexShader: `
        varying vec3 ray,n;varying vec2 st;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          n=normalMatrix*normal;ray=-p.xyz;st=uv;
          gl_Position=projectionMatrix*p;
        }`,
            fragmentShader: `
        varying vec3 ray,n;varying vec2 st;
        uniform float pulse,clock,finalHit;
        void main(){
          float edge=1.-abs(dot(normalize(n),normalize(ray)));
          float h=st.y;
          float angle=st.x*6.2831853;
          float ray1=sin(angle*17.+h*3.-clock*.38+.42*sin(angle*11.));
          float ray2=sin(angle*29.+h*5.+clock*.61);
          float stream=pow(max(0.,ray1),18.)+.31*pow(max(0.,ray2),6.);
          float crest=pow(max(0.,cos(angle*4.-h*21.+clock*1.2)),11.);
          float feet=exp(-h*18.);
          float flare=clamp(stream*.56+crest*.54+edge*.94+feet,0.,1.);
          vec3 col=mix(vec3(.19,.079,.97),vec3(.05,.93,1.),.5+.5*sin(angle*3.+h*6.-clock*.15));
          col=mix(col,vec3(1.,.86,.37),finalHit*crest);
          col=mix(col,vec3(.91,1.,1.),smoothstep(.52,1.,flare));
          gl_FragColor=vec4(col,pulse*(.09+.78*flare*flare)*(1.-smoothstep(.79,1.,h)));
          #include <colorspace_fragment>
        }`,
          }),
        ),
    );
    mesh.material.forceSinglePass = true;
    mesh.renderOrder = 5;
    const u = mesh.material.uniforms;
    u.pulse.value = power;
    u.clock.value = time * 0.55;
    u.finalHit.value = last ? 1 : 0;
    mesh.position.copy(centre).y += 3.82;
    mesh.scale.set(radius * 0.92, 7.72, radius * 0.92);
    for (let j = 0; j < 16; j++) {
      const angle = j * 2.399 - time * 0.067;
      const dist = radius * (0.28 + 0.82 * noise(j * 41 + 3));
      const h = 2.8 + 3.41 * noise(j + 73);
      for (let i = 0; i <= 18; i++) {
        const v = i / 18,
          a = angle + v * (j % 3 ? 0.58 : 3.77);
        tangent.set(cos(a), 0, sin(a));
        offset
          .copy(centre)
          .addScaledVector(tangent, dist * (1.08 - 0.28 * v))
          .addScaledVector(up, h * v);
        const w = (1 - v) * (0.044 + 0.1 * noise(j));
        pair(
          !i,
          offset,
          tangent,
          -w,
          w * 0.14,
          j % 2 ? lilac : aqua,
          0.04 * power,
          hot,
          power * (0.69 - 0.47 * v),
        );
      }
    }
    light.position.copy(centre).y += 0.79;
    light.color.setHex(0x8fefff);
    light.intensity = max(light.intensity, 1.47 * power);
    sprites.push({
      kind: 'light',
      p: centre.clone(),
      size: 1.84,
      color: '#6fdfff',
      alpha: power * 0.68,
    });
  }

  function staffCast(f, rig, b, t, time) {
    const isClock = f.mode === 'nova';
    const charge = b.cut
      ? ease(0, 26, 38 - b.cut)
      : 1 - ease(isClock ? 15 : 39, isClock ? 27 : 52, t);
    hand.set(0, 0.98, 0).applyMatrix4(rig.staff.matrixWorld);
    // Gather power between the raised fingers and the staff grip. The
    // close camera crops the staff head during this part of both casts.
    if (b.cut) {
      const v = clamp((38 - b.cut + time - b.time) / 38, 0, 1);
      hand.set(0, -0.098, 0.014).applyMatrix4(rig.bones.handR.matrixWorld);
      hand.lerp(rig.staff.getWorldPosition(point), 0.23);
      const size = 0.124 + 0.089 * charge;
      const dial = sigil(
        hand,
        size,
        isClock ? 2 : 1,
        isClock ? 1.17 * v : time * 0.059,
        charge,
        charge,
        true,
      );
      if (dial) dial.rotateY(0.39);
      camera.getWorldDirection(axial);
      centre.copy(hand).addScaledVector(axial, 0.09);
      const slant = time * 0.057;
      for (let j = 0; j < 5; j++) {
        const a = slant + j * 2.4;
        for (let i = 0; i <= 24; i++) {
          const q = i / 24,
            d = sin(q * pi);
          const angle = a + 1.86 * q;
          const r = size * (1.47 + 0.22 * sin(j + v * 4) - 0.31 * q);
          tangent
            .set(cos(angle), sin(angle), 0.48 * sin(angle * 2))
            .applyQuaternion(camera.quaternion);
          offset.copy(centre).addScaledVector(tangent, r);
          pair(
            !i,
            offset,
            tangent,
            -0.014 * d,
            0.003 * d,
            isClock ? jade : lilac,
            0,
            hot,
            charge * d * 0.94,
          );
        }
      }
      light.position.copy(hand);
      light.color.setHex(isClock ? 0x40ffcc : 0xa08eff);
      light.intensity = max(light.intensity, 0.27 * charge);
    }
    if (charge > 0.01) {
      glint(hand, 0.016, 0.166 * charge, isClock ? jade : aqua, charge);
      sprites.push({
        kind: 'light',
        p: hand.clone(),
        color: isClock ? '#4cffe1' : '#9875ff',
        size: 0.48,
        alpha: 0.92 * charge,
      });
      orbitMotes(hand, 0.194, time, 15, charge, isClock ? jade : lilac, false);
    }
    if (!isClock && !b.cut) pillar(f.focusPoint, t, time);
  }
  // Each lightning branch has a persistent direction, a flickering spine,
  // a tapering white core, and a second ribbon for the coloured corona.
  const boltDir = new V(),
    boltSide = new V(),
    boltEdge = new V(),
    boltTip = new V();
  function lightning(origin, radius, time, alpha, count = 13) {
    if (alpha < 0.002) return;
    const k = Math.floor(time * 0.6);
    for (let j = 0; j < count; j++) {
      const a = (6.283 * j) / count + 0.34 * sin(j * 1.93 + time * 0.09);
      boltDir.set(cos(a), sin(a), 1.15 * sin(j * 5.6 + time * 0.047)).normalize();
      boltSide.crossVectors(boltDir, camera.getWorldDirection(aim)).normalize();
      const length = radius * (0.4 + 0.6 * noise(j * 31 + k));
      for (let layer = 0; layer < 2; layer++) {
        for (let i = 0; i <= 9; i++) {
          const q = i / 9;
          const flicker = (noise(j * 29 + i * 83 + k * 3) - 0.5) * 0.3;
          boltTip
            .copy(origin)
            .addScaledVector(boltDir, q * length)
            .addScaledVector(boltSide, i ? length * flicker : 0);
          const width = (layer ? 0.01 : 0.029) * (1 - q * 0.94) * Math.min(1, radius * 2);
          const power = alpha * (1 - q * 0.63);
          pair(
            !i,
            boltTip,
            boltSide,
            -width,
            width,
            layer ? hot : brushBlue,
            power * (layer ? 1 : 0.57),
            layer ? aqua : lilac,
            power * 0.81,
          );
          if (layer && i === 6 && !(j % 3)) glint(boltTip, 0.007, 0.054, aqua, power);
        }
      }
    }
    glint(origin, 0.04 * radius, 0.38 * radius, hot, alpha);
    sprites.push({
      kind: 'light',
      p: origin.clone(),
      color: '#54bcff',
      alpha: 0.63 * alpha,
      size: Math.min(0.48, radius * 0.59),
    });
  }
  function eyeMark(p, age, fade) {
    sprites.push({ kind: 'eye', p: p.clone(), age, alpha: fade });
  }
  const soot = new T.Color(0x0e0616),
    violetEdge = new T.Color(0x8646c1);
  const plum = new T.Color(0x381757);
  const flameTip = new T.Color(0xe8380c);
  const ember = new V(),
    gust = new V(),
    bank = new V();
  const cinder = new T.Color(0xff3908),
    garnet = new T.Color(0xbb1738);
  const blackInk = new T.Color(0x060412),
    violetAsh = new T.Color(0xbf68ff);

  // Each tongue has its own curved spine in world space. Store pressure, a
  // seed and distance along the stroke so the burning grain flows up the curl.
  // Batch the fire on the ground, sword and projectiles in a single draw.
  function amaterasuBrush() {
    // Allow a simultaneous hit, projectile and three overlapping fields
    // from Sasuke, Itachi and an active double.
    const limit = 24576;
    const shape = new T.BufferGeometry();
    const pos = new T.BufferAttribute(new Float32Array(limit * 3), 3).setUsage(T.DynamicDrawUsage);
    const pen = new T.BufferAttribute(new Float32Array(limit * 4), 4).setUsage(T.DynamicDrawUsage);
    const idx = new T.BufferAttribute(new Uint16Array(limit * 3), 1).setUsage(T.DynamicDrawUsage);
    shape.setAttribute('position', pos);
    shape.setAttribute('ink', pen);
    shape.setIndex(idx);
    const mat = new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      depthWrite: true,
      uniforms: { clock: { value: 0 } },
      vertexShader: `
        attribute vec4 ink;
        varying vec4 stroke;
        void main(){
          stroke = ink;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec4 stroke;
        uniform float clock;
        float hash(vec2 p){
          vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
          h+=dot(h,h.yzx+33.33);
          return fract((h.x+h.y)*h.z);
        }
        float grain(vec2 p){
          vec2 c=floor(p),q=fract(p);
          q=q*q*(3.-2.*q);
          return mix(mix(hash(c),hash(c+vec2(1.,0.)),q.x),
                     mix(hash(c+vec2(0.,1.)),hash(c+1.),q.x),q.y);
        }
        void main(){
          float x=stroke.x, seed=stroke.z;
          vec2 flow=vec2(x*2.4,stroke.y*12.-clock*1.36) + seed*29.;
          float ridge=grain(flow);
          float flakes=grain(flow*3.7+ridge*1.42);
          float edge=abs(x)+(ridge-.5)*.51+(flakes-.5)*.38;
          float aa=clamp(fwidth(x)*.65,.065,.23);
          float alpha=1.-smoothstep(.86-aa,.86+aa,edge);
          if(alpha*stroke.w<.08)discard;
          // Broken purple veins inside an almost pure black silhouette.
          float line=grain(flow*vec2(4.,1.43)+vec2(.63*ridge,0.));
          float fleck=smoothstep(.63,.90,line)*smoothstep(.43,.79,flakes);
          float veil=smoothstep(.41,.74,ridge)*(.31+.69*flakes);
          vec3 paint=vec3(.0018,.0007,.0045)+veil*vec3(.019,.002,.041)
                        +fleck*vec3(.35,.044,.68);
          paint*=1.-.83*smoothstep(.54,.86,edge);
          gl_FragColor=vec4(paint,alpha*stroke.w);
          #include <colorspace_fragment>
        }`,
    });
    mat.forceSinglePass = true;
    const mesh = new T.Mesh(shape, mat);
    mesh.name = 'Amaterasu';
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.visible = false;
    scene.add(mesh);
    let v = 0,
      n = 0;
    function edge(p, dir, width, s, seed, alpha) {
      if (v + 2 > limit) return;
      pos.setXYZ(v, p.x - dir.x * width, p.y - dir.y * width, p.z - dir.z * width);
      pos.setXYZ(v + 1, p.x + dir.x * width, p.y + dir.y * width, p.z + dir.z * width);
      pen.setXYZW(v, -1, s, seed, alpha);
      pen.setXYZW(v + 1, 1, s, seed, alpha);
      if (s > 0) {
        idx.setXYZ(n, v - 2, v - 1, v);
        idx.setXYZ(n + 3, v - 1, v + 1, v);
        n += 6;
      }
      v += 2;
    }
    function finish(time) {
      mesh.visible = n > 0;
      shape.setDrawRange(0, n);
      if (n) {
        mat.uniforms.clock.value = time / 10;
        for (const attr of [pos, pen, idx]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, attr === idx ? n : attr.itemSize * v);
          attr.needsUpdate = true;
        }
      }
      v = n = 0;
    }
    return { edge, finish };
  }
  const ink = amaterasuBrush();
  const fireRight = new V(),
    fireUp = new V(),
    fireDepth = new V();
  const fireBase = new V(),
    fireCurl = new V(),
    fireNormal = new V(),
    fireAxis = new V();
  function firePlane() {
    fireRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    fireUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    fireDepth.set(0, 0, 1).applyQuaternion(camera.quaternion);
  }

  // Integrate a changing tangent instead of shearing a vertical ribbon.
  // The entire tip bends past horizontal and hooks back under its own weight.
  function flameHook(base, axis, side, height, width, lean, turn, phase, seed, alpha, loose = 0) {
    const steps = loose === 1 ? 14 : 24;
    const stride = height / steps;
    fireCurl.copy(base);
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      const wave = sin(9 * s - phase);
      const a =
        lean +
        turn * ease(0.39 * (1 - loose), 1.13, s) +
        wave * (0.61 - 0.33 * loose) +
        0.17 * sin(18 * s - phase * 1.53);
      const x = sin(a),
        y = cos(a);
      if (i) fireCurl.addScaledVector(axis, stride * y).addScaledVector(side, stride * x);
      fireNormal.copy(side).multiplyScalar(y).addScaledVector(axis, -x);
      const pressure = (1 - s) ** 0.68 * (1 + 0.22 * wave + 0.15 * cos(29 * s - phase * 1.87));
      const root = 1 - loose * (1 - ease(0, 0.29, s));
      ink.edge(fireCurl, fireNormal, width * pressure * root, s, seed, alpha);
    }
  }

  function blackFlame(p, radius, height, heat, time, count = 24) {
    if (heat < 0.005 || height < 0.005) return;
    firePlane();
    for (let j = 0; j < count; j++) {
      const seed = noise(53.1 * j + 62);
      const ph = time * (0.096 + 0.038 * seed) + 1.77 * j;
      const a = j * 2.39996 + 0.14 * sin(ph * 0.54);
      const d = sqrt(noise(35.7 * j + 3.8));
      const x = cos(a),
        z = sin(a);
      fireBase.set(radius * d * x * 0.82, 0.016, radius * d * z * 0.82).add(p);
      const front = x * fireDepth.x + z * fireDepth.z;
      const dir = clamp((x * fireRight.x + z * fireRight.z) * 3, -1, 1);
      // Shorter foreground tongues leave room for the two fighters' faces.
      const h =
        height *
        (1.02 + 0.71 * seed) *
        (0.89 + 0.17 * sin(ph)) *
        (1 - 0.41 * ease(-0.2, 0.61, front));
      const w = radius * (0.135 + 0.13 * seed);
      const sway = 0.15 * dir + 0.18 * sin(0.75 * ph);
      const coil = j % 4 ? -dir * (3.32 + 2.32 * sin(ph * 0.48)) : dir * 0.7;
      flameHook(fireBase, up, fireRight, h, w, sway, coil, ph, seed, heat);
      const lift = (time * (0.015 + 0.011 * seed) + noise(j + 13.55)) % 1;
      fireBase
        .addScaledVector(up, h * (0.34 + lift * 0.62))
        .addScaledVector(fireRight, dir * radius * lift * (0.39 + 0.32 * sin(ph)));
      flameHook(
        fireBase,
        fireUp,
        fireRight,
        h * 0.33,
        w * 0.45,
        -sway,
        -coil,
        ph,
        seed,
        heat * sin(pi * lift),
        1,
      );
      if (j % 3 === 0) glint(fireBase, w * 0.038, w * 0.127, violetAsh, heat * sin(pi * lift));
    }
  }

  // A bristling ball of short curled strokes expands from a single point,
  // then the outer hooks tear away as independent slivers of burning ash.
  function blackFlameBurst(p, size, u, time) {
    const fade = 1 - ease(0.33, 0.98, u);
    if (fade < 0.004) return;
    firePlane();
    const radius = size * (0.46 + 0.54 * ease(-0.04, 0.23, u));
    const scatter = ease(0.02, 0.83, u);
    const life = ease(0, 0.18, u) * (1 - ease(0.55, 1, u));
    for (let j = 0; j < 28; j++) {
      const seed = noise(j * 18.6 + 0.6);
      const a = 2.4 * j + u * 0.74;
      const dir = j % 2 ? 1 : -1;
      const peel = ease(0.18 + 0.4 * seed, 1, u);
      const phase = 0.152 * time + 1.37 * j;
      fireAxis.copy(fireUp).multiplyScalar(sin(a)).addScaledVector(fireRight, cos(a));
      bank.copy(fireRight).multiplyScalar(-sin(a)).addScaledVector(fireUp, cos(a));
      fireBase
        .copy(p)
        .addScaledVector(fireAxis, radius * (peel * 1.35 + seed * 0.23))
        .addScaledVector(fireDepth, size * (seed * 0.32 - 0.04))
        .addScaledVector(up, peel * 0.64);
      const length = radius * (0.81 + 0.87 * seed) * (1 - peel * 0.52);
      const width = radius * (0.12 + 0.18 * seed) * (1 - peel * 0.79);
      flameHook(
        fireBase,
        fireAxis,
        bank,
        length,
        width,
        0.26 * dir,
        dir * (3.2 + 2.59 * sin(phase * 0.38)),
        phase,
        seed,
        fade,
        ease(0.22, 0.84, peel),
      );
      // Lighter slivers unfurl faster than the main mass and scatter.
      fireBase
        .addScaledVector(fireAxis, radius * (0.43 + scatter * (0.97 + seed)))
        .addScaledVector(bank, 0.3 * dir * size);
      if (life > 0.01)
        flameHook(
          fireBase,
          fireAxis,
          bank,
          radius * (0.25 + seed * 0.39),
          radius * (0.022 + seed * 0.065),
          dir * 0.5,
          dir * (2 + 3 * seed),
          0.8 * phase,
          1 - seed,
          life,
          1,
        );
      if (j % 3 === 0 && u < 0.32) {
        // A few straight cuts punch through the silhouette before it uncoils.
        const cut = radius * (1.22 + seed) * ease(-0.22, 0.14, u);
        const alpha = 1 - ease(0.04, 0.32, u);
        ink.edge(p, bank, width * 0.33, 0, seed, alpha);
        fireCurl.copy(p).addScaledVector(fireAxis, cut);
        ink.edge(fireCurl, bank, 0, 1, seed, alpha);
      }
    }
  }

  // Jet, palm-to-target slash and splinters share the same tapered cut.
  function blackJet(origin, tail, scale, heat, time) {
    firePlane();
    fireAxis.subVectors(tail, origin).normalize();
    bank.crossVectors(fireDepth, fireAxis);
    if (bank.lengthSq() < 0.0001) bank.copy(fireUp);
    else bank.normalize();
    for (let j = 0; j < 13; j++) {
      const seed = noise(j * 4.31 + 22.3);
      const ph = time * 0.171 + 2.4 * j;
      const reach = j < 3 ? 1 : 0.16 + 0.74 * seed;
      const lane = 0.036 * (j % 2 ? -1 : 1) * j;
      const breadth = scale * (j < 3 ? 0.12 : 0.044 + 0.052 * seed);
      for (let i = 0; i <= 19; i++) {
        const s = i / 19;
        const warp = 0.043 * sin(s * 12 - ph) + 0.023 * sin(s * 26 - ph * 0.78);
        fireCurl
          .copy(origin)
          .lerp(tail, s * reach)
          .addScaledVector(bank, scale * (warp + (0.36 + 0.69 * s) * lane))
          .addScaledVector(up, scale * s * s * seed * 0.21);
        ink.edge(fireCurl, bank, breadth * (1 - s) ** 0.79, s, seed, heat);
      }
    }
  }

  function inferno(p, radius, height, heat, time, count) {
    if (heat < 0.005) return;
    bank.set(1, 0, 0).applyQuaternion(camera.quaternion);
    for (let j = 0; j < count; j++) {
      const ph = time * 0.132 + j * 1.41;
      const a = j * 2.396 + 0.23 * sin(ph * 0.55);
      const d = Math.sqrt(noise(j + 19.2)) * 0.97;
      const h =
        height * (0.6 + 0.7 * noise(73 * j)) * (1.23 - 0.66 * d) * (0.89 + 0.14 * sin(ph * 1.6));
      const w = radius * (0.134 + noise(j + 67) * 0.127);
      const base = d * radius;
      const drift = sin(j * 7.5) * 0.29 + 0.14;
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const curl = u * (0.18 * sin(ph - 6 * u) + 0.061 * sin(13 * u - ph * 2) + drift);
        const r = base + radius * curl;
        const width = w * (1 - u) ** 0.77 * (1 + 0.37 * sin(12 * u - ph));
        ember.set(r * cos(a), u * h + 0.029, r * sin(a)).add(p);
        ember.addScaledVector(bank, curl * radius * 0.74);
        pair(!i, ember, bank, -width, width, goldEdge, heat, flameTip, heat);
      }
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const curl = u * (0.18 * sin(ph - 6 * u) + 0.061 * sin(13 * u - ph * 2) + drift);
        const r = base + radius * curl;
        const width = w * (1 - u) ** 0.77 * (1 + 0.37 * sin(12 * u - ph));
        ember.set(r * cos(a), u * h + 0.03, r * sin(a)).add(p);
        ember.addScaledVector(bank, curl * radius * 0.74);
        pair(!i, ember, bank, width * 0.35, width * 1.16, hot, 0.5 * heat, goldEdge, heat * 0.82);
      }
      const v = (noise(j * 31.1) + time * 0.02) % 1;
      ember
        .set(cos(a) * base * (1 + v * 0.56), h * (0.16 + 1.35 * v), sin(a) * base * (1 + v * 0.56))
        .add(p);
      glint(ember, 0.012 * radius, 0.033 * radius, lemon, sin(pi * v) * heat);
    }
  }
  function flameField(zone, time) {
    const p = new V(zone.x / meter, 0.012, zone.z / meter);
    const u = zone.age;
    if (zone.type === 'rift') {
      p.y += zone.y / meter + 1;
      const cut = ease(7, 11, u),
        width = 0.7 + 0.87 * cut,
        fade = 1 - ease(11, 15, u);
      const blade = simple(sphere, 'tear', 0x190739, fade);
      blade.position.copy(p);
      blade.quaternion.copy(camera.quaternion);
      blade.rotateZ(-0.71);
      blade.scale.set(width, 0.022 + 0.072 * cut, 0.042);
      sprites.push({ kind: 'rift', p, cut, alpha: fade });
      return;
    }
    const size = fieldRadius / meter;
    const flare = 1 - ease(2, 26, u) + 0.27 * ease(35, 48, zone.wait);
    const heat = 1 - ease(zone.life - 23, zone.life, u);
    // The reach remains fixed even as the flames break into smaller wisps.
    const pool = simple(sphere, 'ashes', 0x130722, 0.85 * heat);
    pool.name = 'Amaterasu field';
    pool.scale.set(size, 0.034, size);
    pool.position.copy(p);
    burntEdge(p, size, time, heat);
    blackFlame(p, size, (0.86 + 0.91 * flare) * heat, heat, time);
    if (zone.id === 3 && u < 22) {
      p.y += 0.97;
      blackFlameBurst(p, 0.91, u / 22, time);
    }
  }
  function burntEdge(p, size, time, heat) {
    for (let j = 0; j < 6; j++) {
      const a = time * 0.019 + j * 1.0472;
      for (let i = 0; i <= 18; i++) {
        const s = i / 18;
        const angle = a + s * 1.43;
        const width = size * (0.046 + 0.09 * noise(i + 9 * j)) * sin(s * pi);
        const r = size * (0.8 + 0.28 * s + 0.022 * sin(17 * s - time * 0.21));
        bank.set(cos(angle), 0, sin(angle));
        ember.copy(p).addScaledVector(bank, r);
        ember.y += 0.03;
        pair(!i, ember, bank, -1.45 * width, width, blackInk, heat, plum, heat * 0.85);
      }
    }
  }
  // The satellites start on the paving and spiral towards the gravity
  // core. The same irregular stones are scattered again by the impact.
  const stoneShape = new T.DodecahedronGeometry(1, 0);
  const grit = stoneShape.attributes.position;
  const tints = [];
  for (let i = 0; i < grit.count; i++) {
    const x = grit.getX(i),
      y = grit.getY(i),
      z = grit.getZ(i);
    const v = 0.81 + 0.29 * noise(Math.round(31 * x + 44 * y - 21 * z));
    grit.setXYZ(i, x * v, y * v, z * v);
    const n = stoneShape.attributes.normal.getY(i);
    const lum = n > 0.54 ? 0.82 : n > -0.14 ? 0.46 : 0.215;
    tints.push(lum, lum, lum);
  }
  stoneShape.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  stoneShape.computeVertexNormals();
  function satellite(j, p, r, t, alpha) {
    const slab = simple(stoneShape, 'satellite', j % 4 ? 0x9b8375 : 0x725e58, alpha);
    slab.name = 'satellite';
    slab.material.vertexColors = true;
    slab.material.depthWrite = alpha > 0.94;
    slab.position.copy(p);
    slab.scale.set(r, 0.67 * r, r * (0.64 + 0.51 * noise(j + 2)));
    slab.rotation.set(j + t * 0.067, j * 0.8 + t * 0.07, t * 0.04);
  }
  // Object-space strata. A warped cellular distance field breaks the
  // outer crust into tightly fitting plates, edged by hot fissures.
  function meteorCore(p, r, t, drop) {
    const mesh = take(
      'crust',
      () =>
        new T.Mesh(
          sphere,
          new T.ShaderMaterial({
            uniforms: { heat: { value: 0 } },
            vertexShader: `
        varying vec3 at,n;
        void main(){
          at=position;
          n=normalMatrix*normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
            fragmentShader: `
        varying vec3 at,n;
        uniform float heat;
        vec3 hash(vec3 p){
          return fract(sin(vec3(dot(p,vec3(13.,71.,123.)),dot(p,vec3(81.,25.,97.)),dot(p,vec3(31.,42.,12.))))*4588.44);
        }
        void main(){
          vec3 pos=at*5.4+.09*sin(at.zxy*24.)+.043*sin(at.yxz*51.);
          vec3 cell=floor(pos),f=fract(pos);
          float nearest=9.,second=9.,seed=0.;
          for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
            vec3 g=vec3(float(x),float(y),float(z));
            vec3 id=hash(cell+g);
            vec3 d=g+.18+.64*id-f;
            float dist=dot(d,d);
            if(dist<nearest){second=nearest;nearest=dist;seed=id.x;}
            else second=min(second,dist);
          }
          float edge=second-nearest;
          vec3 normal=normalize(n);
          float lit=dot(normal,normalize(vec3(-.6,.88,.2)))+(seed-.5)*.34;
          float layer=step(-.13,lit)*.37+step(.35,lit)*.42+step(.68,lit)*.21;
          vec3 col=mix(vec3(.037,.022,.035),vec3(.43,.356,.285),layer)*(.6+.54*seed);
          col*=.71+.29*smoothstep(0.,.11,edge);
          col*=.79+.21*hash(floor(pos*34.)).x;
          col+=vec3(.36,.28,.21)*step(.05,edge)*step(edge,.087)*layer;
          float crack=1.-smoothstep(.009,.03+.032*heat,edge);
          col=mix(col,mix(vec3(.012,.009,.021),vec3(1.,.18,.018),heat),crack);
          col+=vec3(1.,.31,.03)*heat*exp(-edge*12.)*.5;
          col=mix(col,vec3(.03,.012,.02),1.-smoothstep(.09,.2,normal.z));
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`,
          }),
        ),
    );
    mesh.position.copy(p);
    mesh.scale.setScalar(r);
    mesh.rotation.set(0.026 * t, 0.046 * t, 0.012 * t);
    mesh.material.uniforms.heat.value = 0.13 + 0.9 * ease(13, 29, t);
    if (drop > 0.01) inferno(p, r, drop * 2, 0.88 * drop, t, 19);
    return mesh;
  }
  function heavenfall(f, t, time) {
    if (f.meteors) {
      for (let i = 0; i < f.meteors.length; i++) fallingRock(f, t, time, f.meteors[i], i);
    } else fallingRock(f, t, time, f.focusPoint, 0);
  }
  function fallingRock(f, t, time, focus, index) {
    if (!focus || f.broken) return;
    const p = new V(focus.x / meter, 0.028, focus.z / meter);
    const strike = f.meteors ? meteorMoves[index] : f.move;
    const radius = strike[3] / meter;
    const hit = strike[0];
    const at = t - hit;
    if (f.meteors && at >= 26) return;
    // The shadow sweeps out the full hitbox as the rock falls. The centre
    // never follows a fighter who has already jumped clear of the strike.
    if (at < 3) {
      const fall = clamp((t - 6) / (hit - 6), 0, 1) ** 2;
      const fade = ease(0, 5, t) * (1 - ease(0, 3, at));
      const patch = simple(sphere, 'umbra', 0x200d2d, fade * (0.24 + 0.51 * fall));
      patch.position.copy(p);
      patch.scale.set(radius, 0.013, radius);
      const rim = simple(ring, 'ember rim', 0xff862e, fade * (0.36 + 0.54 * fall));
      rim.rotation.x = pi / 2;
      rim.position.copy(p);
      rim.scale.setScalar(radius);
      for (let i = 0; i < 18; i++) {
        const a = 2.4 * i + time * 0.03;
        const height = ((time * 0.043 + noise(i)) % 1) * (0.4 + 0.8 * fall);
        offset.set(cos(a) * radius, height, sin(a) * radius).add(p);
        glint(offset, 0.012, 0.062, brass, fade);
      }
      if (t >= (f.meteors ? 4 : 12)) {
        const intact = 1 - ease(0, 3, at);
        const core = p.clone();
        if (f.meteors) {
          // Fan the two trailing bodies across the sky, then bring each
          // down into its own marked circle on the simulation's hit tick.
          const drift = (index === 0 ? 0 : index === 1 ? -7.6 : 7.2) * (1 - fall);
          core.x += f.aim.x * drift;
          core.z += f.aim.z * drift;
          core.y = radius * 0.68 * intact + (1 - fall) * (7.6 + 1.1 * index);
        } else core.y = 1.21 * intact + (1 - fall) * 6.74;
        const size = f.meteors ? 0.87 * ease(4, 12, t) : 0.81;
        const meteor = meteorCore(core, radius * size * intact, t + index * 6, fall);
        meteor.name = 'Heavenfall';
      }
    }
    if (at < 0) return;
    // Burst even on a miss. All fragments are ballistic and use the same
    // seed at the same locked point after a rollback.
    const elapsed = clamp(at / (f.meteors ? 26 : f.move[2] - hit), 0, 1);
    const burst = 1 - ease(0, 12, at);
    debris(p, elapsed, f.meteors ? 2.18 : 1.24, 33, 513 + index * 67);
    if (burst) {
      inferno(p, radius * (1.2 - burst * 0.33), (f.meteors ? 4.6 : 2.7) * burst, burst, time, 24);
      spark.position.copy(p).y = 0.87;
      spark.color.setHex(0xff9924);
      spark.intensity = 1.55 * burst;
    }
    for (let i = 0; i < 6; i++) {
      const d = radius * (0.61 + 1.3 * Math.sqrt(elapsed));
      offset.set(p.x + d * cos(i * 1.05), 0, p.z + d * sin(i * 1.05));
      dust(offset, elapsed, 1.22, i * 3.18);
    }
  }
  function gravityWell(p, t, time) {
    const collect = ease(-9, 17, t),
      drop = ease(21, 30, t);
    const h = 1.24 + 2.03 * collect - 2.26 * drop;
    const r = 0.14 + 1.12 * collect;
    p.y = h;
    meteorCore(p, r, t, drop);
    for (let j = 0; j < 47; j++) {
      const n = noise(48 * j + 6);
      const u = ease(-10 + 12 * n, 12 + 13 * n, t);
      const a = 2.4 * j + 2 * u + 0.05 * time;
      const y = (j / 47) * 2 - 1;
      const d = lerp(1 + n * 1.5, r * Math.sqrt(1 - y * y) * 0.99, u);
      ember.set(p.x + d * cos(a), lerp(-0.23, h + r * y, u), p.z + d * sin(a));
      satellite(
        j,
        ember,
        (0.14 + 0.27 * noise(j + 8)) * u * (1 - 0.83 * ease(0.52, 1, u)),
        time,
        1,
      );
    }
    for (let j = 0; j < 12; j++) {
      const a = 2.4 * j + 0.06 * time;
      const d = 1.2 + noise(2.9 * j) * 1.43;
      for (let i = 0; i <= 17; i++) {
        const u = i / 17,
          v = a + 1.76 * u;
        const len = d * (1 - u) + r * 0.84 * u;
        ember.set(p.x + len * cos(v), h * u, p.z + len * sin(v));
        gust.set(cos(v), 0, sin(v));
        pair(!i, ember, gust, 0, 0.054 * sin(pi * u), lilac, 0.38, hot, 0.85);
      }
    }
  }
  // A closed, rolling head for airborne fire and a vertical column at
  // contact. Sample the folds in local space, so turning the camera never
  // changes which side is peeling away or reverses the spiralling motion.
  function fireVolume(column, dragon = false) {
    const mesh = new T.Mesh(
      dragon ? new T.CylinderGeometry(1, 1, 1, 40, 44, true) : column ? flameBank : sphere,
      new T.ShaderMaterial({
        transparent: true,
        // The molten body occludes the far side of the Amaterasu spiral.
        depthWrite: dragon,
        defines: dragon ? { DRAGON: 1 } : {},
        uniforms: {
          phase: { value: 0 },
          tail: { value: 0 },
          heat: { value: 0 },
          spent: { value: 0 },
          column: { value: column },
        },
        vertexShader: `
          uniform float phase, tail;
          uniform bool column;
          varying vec3 plume;
          varying vec3 viewing;
          void main() {
            vec3 p=position;
            float y=p.y+(column?.5:0.);
            float a=atan(p.x,p.z+.00001);
            float twist=3.*a+5.*y-phase*2.;
            float roll=sin(twist)+.46*sin(7.*a+9.*y-phase*3.1);
            float wave=.09*roll+.035*sin(13.*a+phase*4.-7.*y);
            #ifdef DRAGON
              float h=.5-p.y;
              float r=min(1.,h*5.)*(1.-.48*h)*(1.-h*h);
              p.xz*=r*(.96+wave+.067*sin(a*3.+h*29.+phase));
              p.y=.82-h*tail;
              y=1.-2.*h;
            #else
            if(column){
              float flare=pow(1.-y,5.)+.69*pow(y,3.);
              p.xz*=.73+wave*1.58+.42*flare+.068*sin(17.*y-phase*3.);
              p.y=y*(1.+.09*roll);
              p.xz+=y*y*vec2(.17*sin(phase+4.*y),.24*sin(phase*.6));
            }else{
              float trail=max(0.,-y);
              p*=1.+wave*(1.-abs(y));
              p.xz*=1.+(-.27+.2*roll)*trail*min(1.,tail);
              p.y-=trail*tail*(.84+.46*roll*(1.-trail));
            }
            #endif
            plume=vec3(position.x,y,position.z);
            viewing=normalMatrix*normal;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          }`,
        fragmentShader: `
          uniform float phase, heat, spent;
          uniform bool column;
          varying vec3 plume;
          varying vec3 viewing;
          float hash(vec2 p){
            vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
            q+=dot(q,q.yzx+33.33);
            return fract((q.x+q.y)*q.z);
          }
          float cell(vec2 p){
            vec2 i=floor(p), f=fract(p);
            f=f*f*(3.-2.*f);
            return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
              mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y)-.5;
          }
          void main(){
            float y=plume.y;
            float h=column?y:1.-abs(y-.15)*.68;
            float a=(column?.45:-1.33)*y+phase*(column?.24:.92);
            vec2 d=mat2(cos(a),sin(a),-sin(a),cos(a))*plume.xz;
            vec2 c=vec2((d.x+.56*d.y)*(column?5.2:3.1),y*3.1-phase*1.56);
            float arc=cell(c*.56-.46*d);
            vec2 q=c+vec2(1.33*arc+.79*sin(8.*y-phase*2.1+3.*d.x),1.56*arc);
            float fold=cell(q);
            float swirl=cell(q*vec2(2.6,2.)+1.4*fold+vec2(0.,-phase*.62));
            float flicker=cell(q*vec2(7.6,5.)+1.6*swirl+vec2(0.,-phase*1.94));
            float gust=cell(vec2(plume.x*9.+plume.z*7.+arc*2.,y*6.-phase*3.)+swirl);
            float turbulence=.49*fold+.38*swirl+.2*flicker+.24*arc+.2*gust;
            float edge=1.-abs(normalize(viewing).z);
            float v=column?.74-.38*h-.89*edge:.24+.48*h-.70*edge;
            v+=turbulence-.82*spent;
            float mask=column?.78-y+.86*turbulence:1.08+min(y,0.)+.58*turbulence;
            mask-=.73*spent+.19*edge;
            #ifdef DRAGON
              float helix=sin(3.*atan(plume.x,plume.z)+y*14.+phase*3.+3.*fold);
              v+=.17*helix+.16+.11*(1.-edge)+.11*y;
              mask+=.22*helix+.06;
            #endif
            float alpha=heat*smoothstep(-.018,.015,mask)*(column?.92:1.);
            if(alpha<.002)discard;
            vec3 col=mix(vec3(.23,.003,.0003),vec3(.94,.028,.0003),smoothstep(-.08,.0,v));
            col=mix(col,vec3(1.,.098,.0004),smoothstep(.048,.096,v));
            col=mix(col,vec3(1.,.355,.001),smoothstep(.195,.22,v));
            col=mix(col,vec3(1.,.838,.004),smoothstep(.36,.39,v));
            col=mix(col,vec3(1.,1.,.89),smoothstep(.7,.78,v));
            gl_FragColor=vec4(col,alpha);
            #include <colorspace_fragment>
          if(column)gl_FragColor.rgb*=alpha;
          }`,
      }),
    );
    // Preserve coverage from the arena pass. Fighters read as dark
    // silhouettes through the brightest part, then emerge as it cools.
    if (column) {
      const mat = mesh.material;
      mat.blending = T.CustomBlending;
      mat.blendSrc = T.DstAlphaFactor;
      mat.blendDst = T.OneMinusSrcAlphaFactor;
      mat.blendSrcAlpha = T.ZeroFactor;
      mat.blendDstAlpha = T.OneFactor;
    }
    mesh.name = dragon ? 'Inferno breath' : column ? 'Flame column' : 'Rolling fireball';
    mesh.frustumCulled = false;
    mesh.renderOrder = dragon ? 4 : 5;
    return mesh;
  }
  const fireJet = new V(),
    fireAcross = new V(),
    fireLift = new V(),
    fireTangent = new V();
  function fireSphere(p, r, time, fade, axis = up, tail = 0) {
    if (r < 0.008 || fade <= 0) return;
    const sun = take('rolling fireball', () => fireVolume(false));
    sun.position.copy(p);
    sun.scale.setScalar(r);
    sun.quaternion.setFromUnitVectors(up, axis);
    const u = sun.material.uniforms;
    u.phase.value = time * 0.127;
    u.heat.value = fade;
    u.tail.value = tail / r;
    if (light.intensity < r * fade * 3.1) {
      light.position.copy(p);
      light.color.setHex(0xff7209);
      light.intensity = r * fade * 3.1;
    }
    sprites.push({
      kind: 'light',
      p: p.clone(),
      size: r * 2.2,
      color: '#ff7305',
      alpha: fade * 0.28,
    });
    if (r < 0.14 || !tail) return;
    // Three staggered sheets trail the projectile, widening and breaking
    // into hot slivers as their ends roll off the main body.
    fireAcross.crossVectors(axis, up);
    if (fireAcross.lengthSq() < 0.001) fireAcross.set(1, 0, 0);
    fireAcross.normalize();
    fireLift.crossVectors(axis, fireAcross);
    for (let j = 0; j < 9; j++) {
      const age = (noise(j + 43) + time * 0.041) % 1;
      const reach = (r + tail) * (0.58 + noise(16 + j) * 0.84);
      const theta = j * 2.4 + time * 0.17;
      for (let i = 0; i <= 22; i++) {
        const v = i / 22;
        const a = theta + v * (2.1 + noise(89 + j) * 1.2);
        const d = r * (0.57 + 0.3 * sin(v * pi) + 0.14 * sin(v * 9 - j - time * 0.28));
        fireTangent.copy(fireAcross).multiplyScalar(cos(a)).addScaledVector(fireLift, sin(a));
        ember
          .copy(p)
          .addScaledVector(fireTangent, d)
          .addScaledVector(axis, r * 0.42 - reach * v);
        ember.y += v * v * r * (j % 3 ? 0.21 : 0.68);
        const w = r * sin(v * pi) * (j % 3 ? 0.17 : 0.36) * (1.3 - v);
        const opacity = fade * (1 - 0.45 * v);
        pair(!i, ember, fireTangent, -w, w, lemon, opacity, flameTip, opacity);
      }
      ember
        .copy(p)
        .addScaledVector(fireTangent, r * (0.9 + age * 0.82))
        .addScaledVector(axis, -reach * age);
      ember.y += r * age * age;
      glint(ember, 0.018 * r, 0.09 * r, lemon, fade * sin(pi * age));
    }
  }
  function fireBreath(from, to, r, time) {
    fireJet.subVectors(to, from);
    const length = fireJet.length();
    if (length < 0.01) fireJet.copy(up);
    else fireJet.multiplyScalar(1 / length);
    fireSphere(to, r, time, 1, fireJet, max(0, length - r));
  }

  const smokeDark = new T.Color(0x1d0e13),
    smokeSun = new T.Color(0xa62f0c),
    smokeMid = new T.Color(),
    smokeRim = new T.Color();
  // A detached roll cools from the outside in. Its jagged silhouette
  // breaks into a thin lip and a curling, dark underside.
  function fireScroll(p, size, spin, turn, fade, cooling) {
    smokeMid.copy(goldEdge).lerp(smokeDark, cooling);
    smokeRim.copy(lemon).lerp(smokeSun, cooling);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i <= 34; i++) {
        const t = i / 34;
        const a = spin + turn * t * 7.55;
        const r = size * (0.14 + 0.86 * t ** 1.68);
        const edge = sin(t * 26 + spin) + 0.67 * sin(t * 59 - spin * 2);
        const width = size * sin(pi * t) * (0.092 + t * 0.18) * (1 + 0.19 * edge);
        fireTangent.copy(fireAcross).multiplyScalar(cos(a)).addScaledVector(fireLift, sin(a));
        ember.copy(p).addScaledVector(fireTangent, r);
        if (pass)
          pair(!i, ember, fireTangent, -width, -width * 0.52, smokeRim, fade, smokeMid, fade);
        else
          pair(
            !i,
            ember,
            fireTangent,
            -width,
            width,
            smokeMid,
            fade,
            cooling > 0.46 ? smokeDark : flameTip,
            fade,
          );
      }
    }
  }
  function flameBurst(p, u, time, seed, tall) {
    const rise = ease(0, 0.27, u);
    const spread = 1 - (1 - u) ** 3;
    const spent = ease(0.49, 0.91, u);
    const heat = 1 - ease(0.61, 0.9, u);
    const base = new V(p.x, max(0.025, p.y - 2), p.z);
    const width = (tall ? 1.08 : 1.27) * (0.33 + 0.67 * spread) * (1 - 0.6 * spent);
    const height = p.y - base.y + 0.26 + rise * (tall ? 3.46 : 2.42);
    if (heat > 0) {
      const plume = take('fire column', () => fireVolume(true));
      plume.position.copy(base);
      plume.scale.set(width, height, width);
      const uniforms = plume.material.uniforms;
      uniforms.phase.value = time * 0.114;
      uniforms.spent.value = spent;
      uniforms.heat.value = heat;
      const lightPool = take('fire footprint', makeFirelight);
      lightPool.position.copy(base);
      lightPool.material.uniforms.size.value.set(3.4 * width, 0, 3.4 * width, 0);
      lightPool.material.uniforms.heat.value = heat * 0.63;
      const flash = 1 - ease(0.14, 0.34, u);
      if (flash > 0) fireSphere(p, 0.56 + ease(0, 0.22, u) * 0.41, time, flash);
      spark.position.copy(p);
      spark.color.setHex(0xff7507);
      spark.intensity = 2.1 * heat;
      sprites.push({
        kind: 'light',
        p: p.clone(),
        color: '#ff8e04',
        size: 2.84 * width,
        alpha: 0.25 * heat,
      });
    }
    if (tall) {
      // Thin shear bands turn edge-on as each successive ring climbs.
      for (let j = 0; j < 3; j++) {
        const lift = ease(0.06 + 0.036 * j, 0.39, u);
        const fade = lift * (1 - ease(0.48 + j * 0.05, 0.87, u));
        const r = width * (0.59 + 0.81 * lift);
        for (let i = 0; i <= 48; i++) {
          const v = i / 48;
          const a = (1.85 * v + 0.57 * j + u * 2.9) * pi;
          const w = 0.043 * sin(v * pi);
          ember.set(r * cos(a), lift * (0.54 + j * 0.62) + v * 0.19, r * sin(a)).add(base);
          pair(!i, ember, up, -w, w, smokeSun, fade, goldEdge, fade);
        }
      }
    }
    const fade = 1 - ease(0.63, 1, u);
    fireAcross.set(1, 0, 0).applyQuaternion(camera.quaternion);
    fireLift.set(0, 1, 0).applyQuaternion(camera.quaternion);
    for (let j = 0; j < 15; j++) {
      const k = seed + j * 21.4;
      const a = 2.4 * j + seed * 0.2;
      const turn = j % 2 ? 1 : -1;
      const progress = ease(noise(k) * 0.24, 0.95, u);
      const d = (0.28 + 1.17 * sqrt(progress)) * (0.79 + 0.39 * noise(k + 1));
      const lift = (0.42 + 3.1 * noise(k + 6)) * sqrt(progress);
      const size = (0.21 + 0.31 * noise(k + 3)) * sin(pi * progress);
      if (size < 0.008) continue;
      const cooling = ease(0.11, 0.4, u - (j % 3 ? 0.28 : 0) - 0.14 * noise(k + 4));
      gust.set(d * cos(a), lift + 0.19 * sin(a + 7 * u), d * sin(a)).add(base);
      fireScroll(gust, size, a + turn * 3 * u, turn, fade, cooling);
    }
    for (let j = 0; j < 62; j++) {
      const k = seed + 43.2 * j;
      const a = j * 2.4 + seed;
      const velocity = 0.38 + 0.89 * noise(k + 1);
      const h = (0.55 + noise(k + 3) * 4) * u;
      const d = (0.26 + 2.4 * spread) * velocity;
      ember.set(d * cos(a), max(0.02, h + p.y * (1 - u) - 1.31 * u * u), d * sin(a)).add(base);
      const w = (0.007 + 0.018 * noise(k + 7)) * (1 - 0.43 * u);
      if (j % 6) {
        pair(true, ember, fireAcross, 0, 0, flameTip, 0);
        ember.y += w * 1.28;
        pair(false, ember, fireAcross, -w * 0.58, w * 0.64, lemon, fade, goldEdge, fade);
        ember.y += w * 2.9;
        ember.x += w * cos(a);
        pair(false, ember, fireAcross, 0, 0, hot, fade);
      } else {
        pair(true, ember, fireAcross, 0, 0, smokeDark, 0);
        ember.y += w * 3;
        pair(false, ember, fireAcross, -w, w * 1.4, smokeSun, fade, smokeDark, fade);
        ember.x += w;
        ember.y += w * 2;
        pair(false, ember, fireAcross, 0, 0, smokeDark, 0);
      }
    }
    if (base.y < 0.1) debris(base, u, 0.73, 21, seed);
  }
  function jutsuBurst(e, p, u, time) {
    const type = e.type;
    const fade = 1 - ease(0.27, 0.97, u);
    if (type === 'planetBurst') {
      p.y = 0.022;
      for (let j = 0; j < 33; j++) {
        const a = 2.4 * j,
          v = 0.63 + noise(j * 9 + 1);
        const d = (0.44 + 2.03 * u) * v;
        ember.set(d * cos(a), 0.14 + v * sin(pi * (0.24 + 0.9 * u)), d * sin(a)).add(p);
        satellite(j, ember, (0.1 + 0.275 * noise(71 * j)) * fade, time, fade);
      }
    }
    if (type === 'fireballBurst') return flameBurst(p, u, time, e.seed, e.color === colors[2]);
    if (type === 'diveBurst' || type === 'burialBurst' || type === 'blazeBurst') {
      p.y += 0.17;
      blackFlameBurst(p, type === 'blazeBurst' ? 0.98 : 1.24, u, time);
      if (type === 'diveBurst') {
        p.y = 0.03;
        blackFlame(p, 0.87, 2.5 * fade, fade, time, 18);
      }
    }
    if (type === 'susanooBurst' || type === 'planetBurst' || type === 'riftBurst') {
      const r = type === 'riftBurst' ? 0.56 : 1.7;
      for (let j = 0; j < 3; j++) {
        const rim = simple(ring, 'violetShock', j ? 0x9454f5 : 0xffdeff, fade * 0.93);
        rim.position.copy(p);
        rim.scale.setScalar(r * (0.34 + u * (1.5 + j * 0.39)));
        rim.rotation.set(1.43 + j * 0.12, 0.18 * sin(j), 0);
      }
      lightning(p, r * 1.88, time, fade, 12);
    }
  }
  const bladeFireMoves = new Set([
    'jab',
    'cross',
    'rise',
    'arc',
    'wheel',
    'dive',
    'heavy',
    'finish',
    'brand',
    'lift',
    'chain',
  ]);
  // The heat follows the blade's world transform. A rake of black flame
  // reaches past the point, even when the rival isn't there to be struck.
  function blazeBlade(f, rig, b, t, time) {
    const second = f.mode === 'chain' && !f.finisher;
    const finish = second ? f.move[1] : f.contactTick;
    const heat =
      ease(f.contactTick - 6, f.contactTick - 1, t) * (1 - ease(finish + 1, finish + 9, t));
    if (heat < 0.01 || bladeMode(f) === 'kick') return;
    const edge = new V(0, 0.83, 0).applyMatrix4(rig.sword.matrixWorld);
    const guard = new V(0, 0.12, 0).applyMatrix4(rig.sword.matrixWorld);
    // Narrow the crest when the fighters overlap so the reaction and
    // the outline of the rib cage still read through a close-up hit.
    const gap = rig.root.position.distanceTo(opposingBody(b, f.id).position);
    const scale = heat * (0.69 + 0.31 * ease(1.04, 2.3, gap));
    blackJet(edge, guard, 0.44 * scale, heat, time);
    const at = t - f.contactTick;
    const length = (f.mode === 'jab' ? 0.67 : f.mode === 'cross' ? 0.76 : 0.93) * scale;
    for (let j = 0; j < 18; j++) {
      const seed = noise(j + 22.1);
      const u = j / 17;
      const ph = j * 2.39 + time * 0.19;
      const turn = (j % 3 ? 1 : -1) * (3.76 + 1.53 * sin(ph * 0.45));
      fireBase
        .copy(guard)
        .lerp(edge, u)
        .addScaledVector(fireDepth, 0.08 * cos(ph));
      fireAxis.copy(fireUp).multiplyScalar(j % 4 === 0 ? -0.76 : 1);
      flameHook(
        fireBase,
        fireAxis,
        fireRight,
        length * (0.26 + 0.79 * u) * (0.73 + 0.69 * seed),
        scale * (0.045 + u * 0.1),
        sin(ph) * 0.27,
        turn,
        ph,
        seed,
        heat,
      );
    }
    if (at > -2 && at < 7) {
      if (f.mode === 'brand' || f.mode === 'finish')
        blackFlameBurst(edge, 0.59 * length, (at + 2) / 9, time);
      else {
        const scatter = (at + 2) / 9;
        for (let j = 0; j < 7; j++) {
          const a = 2.4 * j + scatter * 0.77;
          const d = length * (0.46 + 0.87 * scatter);
          fireBase
            .copy(edge)
            .addScaledVector(fireUp, d * sin(a))
            .addScaledVector(fireRight, d * cos(a));
          flameHook(
            fireBase,
            fireUp,
            fireRight,
            d * 0.41,
            length * 0.075,
            a,
            2.3,
            time * 0.23 + j,
            noise(j * 8.7),
            sin(pi * scatter),
            1,
          );
        }
      }
    }
  }
  function swordArts(f, rig, b, t, time) {
    const m = f.mode;
    if (!f.move || b.cut || b.rewind) return;
    const at = t - f.contactTick;
    const power = ease(-6, -1, at) * (1 - ease(1, 8, at));
    if ((m === 'snare' || m === 'planet') && at < 1) {
      const p =
        m === 'planet' && f.focusPoint
          ? new V(f.focusPoint.x / meter, 0, f.focusPoint.z / meter)
          : opposingBody(b, f.id)
              .position.clone()
              .sub(rig.root.position)
              .clampLength(0, f.move[3] / meter)
              .add(rig.root.position);
      gravityWell(p, m === 'planet' ? t : t - 11, time);
    } else if (m === 'amaterasu' || m === 'burial') {
      if (f.focusPoint && at < 0) {
        const p = new V(f.focusPoint.x / meter, 0.032, f.focusPoint.z / meter);
        burntEdge(p, fieldRadius / meter, -time * 2, 0.88);
        blackFlame(p, 0.95, 0.37 * ease(0, 10, t), 0.93, time, 16);
      }
      if (f.focusPoint && at > -4 && at < 9) {
        const from = new V(0, -0.08, 0.03).applyMatrix4(rig.bones.handL.matrixWorld);
        const end = new V(f.focusPoint.x / meter, 1.06, f.focusPoint.z / meter);
        const front = from.clone().lerp(end, ease(-4, 0, at));
        from.lerp(end, ease(-1, 9, at));
        blackJet(front, from, 0.59 * power, 0.96 * power, time);
      }
      const eye = new V(0.041, 0.008, 0.09).applyMatrix4(rig.bones.head.matrixWorld);
      sprites.push({
        kind: 'light',
        p: eye,
        color: '#ff174c',
        size: 0.21,
        alpha: 1 - ease(0, 8, at),
      });
    } else if (m === 'fireball' && !f.connected && at <= 1 && f.focusPoint) {
      const mouth = new V(0, -0.047, 0.132).applyMatrix4(rig.bones.head.matrixWorld);
      const target = opposingBody(b, f.id)
        .position.clone()
        .sub(rig.root.position)
        .clampLength(0, f.move[3] / meter)
        .add(rig.root.position);
      target.y += 1.11;
      const u = ease(2, 12, t);
      const center = mouth.clone().lerp(target, u);
      fireBreath(mouth, center, 0.1 + 0.62 * u, time);
    } else if (rig.sword && bladeFireMoves.has(m)) blazeBlade(f, rig, b, t, time);
  }
  // The near end follows the palm even as the elbow folds. The far end
  // follows the victim only on contact, so a miss never appears to connect.
  function universalPull(f, rig, b, t) {
    // Madara holds the field through the capture. Sasuke releases his
    // shorter pull as soon as the target enters his melee string.
    const caught = f.mode === 'throw';
    const age = t;
    if (caught) t += GRAB_CONTACT;
    const release = caught ? GRAB_CONTACT + 39 : f.connected ? 16 : 9;
    const power =
      ease(1, 7, t) * (1 - ease(release, caught ? GRAB_CONTACT + THROW_TICKS : release + 5, t));
    if (power < 0.01) return;
    hand.set(0, -0.065, 0).applyMatrix4(rig.bones.handL.matrixWorld);
    const target = opposingRig(b, f.id);
    if (caught) target.bones.chest.getWorldPosition(end);
    else end.copy(target.root.position).addScaledVector(up, 1.14);
    forward.subVectors(end, hand);
    const reach = forward.length();
    if (reach < 0.08) forward.set(0, 0, 1).applyQuaternion(rig.root.quaternion);
    else forward.normalize();
    hand.addScaledVector(forward, 0.11 * power);
    lateral.crossVectors(up, forward);
    if (lateral.lengthSq() < 0.001) lateral.set(1, 0, 0);
    lateral.normalize();
    normal.crossVectors(forward, lateral).normalize();
    const core = simple(sphere, 'gravity core', 0x210636, power);
    core.name = 'Gravity core';
    core.position.copy(hand);
    core.scale.setScalar((0.085 + 0.016 * cos(t * 0.73)) * power);
    light.position.copy(hand);
    light.color.setHex(0xab60ff);
    light.intensity = 1.16 * power;
    sprites.push({
      kind: 'light',
      p: hand.clone(),
      color: '#ae46ff',
      size: 0.43,
      alpha: 0.45 * power,
    });
    tip.set(0.041, 0.012, 0.096).applyMatrix4(rig.bones.head.matrixWorld);
    glint(tip, 0.012, 0.111, lilac, power);

    // A contracting pair of split wavefronts and a low spiral in the dust.
    for (let j = 0; j < 3; j++) {
      const ground = j === 2;
      const u = (t * 0.112 + j * 0.5) % 1;
      const radius = (0.105 + 0.56 * (1 - u) ** 2) * (ground ? 2.6 : 1);
      const fade = power * sin(pi * u);
      for (let k = 0; k < 3; k++) {
        for (let i = 0; i <= 18; i++) {
          const v = i / 18,
            a = k * 2.0944 + v * 1.92 + t * 0.19 + j;
          if (ground) tangent.set(cos(a), 0, sin(a));
          else tangent.copy(lateral).multiplyScalar(cos(a)).addScaledVector(normal, sin(a));
          offset.copy(hand).addScaledVector(tangent, radius * (1 + v * 0.24));
          if (ground) offset.y = 0.03 + 0.19 * u * v;
          else offset.addScaledVector(forward, (1 - u) * (0.41 + 0.16 * sin(a * 2)));
          const w = (ground ? 0.078 : 0.034) * sin(v * pi);
          pair(!i, offset, tangent, -w * 0.24, w, hot, fade, lilac, 0.14 * fade);
        }
      }
    }
    if ((!caught && !f.connected) || t < 9) return;
    // Accelerating filaments wind from the opponent to the palm in a cone.
    const spread = ease(0.18, 0.86, reach);
    const catchPower = power * ease(8, 11, t) * (caught ? 0.67 + 0.33 * spread : spread);
    const aperture = caught ? 0.6 + 0.4 * spread : 1;
    for (let j = 0; j < 18; j++) {
      const d = ((t - 9) * 0.093 + noise(j * 53)) % 1;
      const wide = j % 3 === 0;
      for (let i = 0; i <= 14; i++) {
        const v = i / 14,
          u = min(1, max(0, d * 1.51 - (wide ? 0.52 : 0.23) * v));
        const a = 2.4 * j + 2.3 * u * u + t * 0.09;
        const radius = (0.51 + 0.43 * noise(j * 71)) * (1 - u ** 2) * aperture + 0.05;
        tangent.copy(lateral).multiplyScalar(cos(a)).addScaledVector(normal, sin(a));
        offset
          .copy(end)
          .lerp(hand, u * u)
          .addScaledVector(tangent, radius);
        const w = (wide ? 0.094 : 0.021) * sin(pi * v) * sin(pi * u);
        pair(
          !i,
          offset,
          tangent,
          -w * 0.13,
          w,
          wide ? lilac : silver,
          catchPower,
          violetEdge,
          0.02,
        );
      }
    }
    if (caught) {
      span.subVectors(end, hand).normalize();
      if (age < 18) pulseRing(end, span, 10 - (age % 9), 3, 0.68, violetEdge, lilac);
      if (age >= 39) {
        pulseRing(hand, span, age - 39, 1, 0.98, violetEdge, lilac);
        glint(hand, 0.105 * power, 0.74 * power, lilac, power);
        sprites.push({ kind: 'light', p: hand.clone(), color: '#c49bff', size: 1.9, alpha: power });
      }
    }
  }
  // Telegraph the fixed capture radius even if the target escapes it.
  // Debris spirals inward until contact, then drops on an unsuccessful cast.
  function prisonWarning(f, t) {
    const fade = ease(0, 4, t) * (1 - ease(f.move[1], f.move[1] + 9, t));
    if (!f.focusPoint || fade <= 0) return;
    const center = new V(f.focusPoint.x / meter, 0.044, f.focusPoint.z / meter);
    const radius = PRISON_RADIUS / meter;
    const mark = simple(ring, 'Gravity warning', 0xe7aeff, fade);
    mark.name = 'Gravity warning';
    mark.position.copy(center);
    mark.rotation.x = pi / 2;
    mark.scale.setScalar(radius);
    const pull = ease(0, f.move[0], t);
    const collapse = ease(f.move[1], f.move[1] + 9, t);
    const core = simple(sphere, 'Gravity nucleus', 0x160822, fade);
    core.position.copy(center).y += (0.49 + 2.09 * pull) * (1 - collapse);
    core.scale.setScalar(0.229 * fade * (0.48 + 0.52 * pull));
    for (let j = 0; j < 22; j++) {
      const seed = noise(78.74 * j + 9);
      const rise = ease(8 * seed, 20 + 7 * seed, t);
      const a = j * 2.4 + 1.91 * rise;
      const reach = radius * (0.74 + 0.23 * seed) * (1 - rise * 0.76 + collapse * 0.48);
      ember.copy(center);
      ember.x += reach * cos(a);
      ember.z += reach * sin(a);
      ember.y += (0.07 + (0.35 + noise(j * 5) * 2.26) * rise) * (1 - collapse);
      satellite(j, ember, (0.048 + seed * 0.137) * fade, t, fade);
      if (j % 3) continue;
      for (let i = 0; i <= 20; i++) {
        const u = i / 20;
        const angle = a + 0.68 * u;
        const r = radius * (1 - u * 0.46);
        gust.set(cos(angle), 0, sin(angle));
        ember.copy(center).addScaledVector(gust, r);
        ember.y += 0.017 + pull * u * u * 0.75;
        pair(!i, ember, gust, 0, 0.084 * sin(pi * u), violetAsh, fade * 0.51, hot, fade);
      }
    }
  }
  function sasuke(f, rig, b, t, time) {
    if (f.mode === 'prison') {
      if (b.planetAge == null && !b.cut && !b.rewind) prisonWarning(f, t);
      return;
    }
    if (f.mode === 'inferno') {
      if (!b.cut && !b.rewind) chargeFlame(f, rig, b, t, time);
      return;
    }
    if (f.mode === 'pull' && !b.cut && !b.rewind) return universalPull(f, rig, b, t);
    swordArts(f, rig, b, t, time);
    if (f.mode === 'kirin') {
      const fist = new V(0, -0.09, 0).applyMatrix4(rig.bones.handL.matrixWorld);
      if (t < 34) lightning(fist, 0.48, time, 0.91, 9);
      if (!b.cut && f.focusPoint) {
        const strike = new V(f.focusPoint.x / meter, 0.047, f.focusPoint.z / meter);
        const fade = 1 - ease(36, 51, t);
        if (t < 34) {
          const mark = simple(ring, 'kirinWarning', 0x7feaff, fade);
          mark.rotation.x = pi / 2;
          mark.scale.setScalar(KIRIN_RADIUS / meter);
          mark.position.copy(strike);
        }
        if (t > 26 && fade > 0) {
          strike.y = 0.59;
          lightning(strike, 3.65, time, ease(26, 34, t) * fade, 25);
          sprites.push({
            kind: 'chidori',
            p: strike,
            heat: ease(26, 34, t) * fade,
            contact: true,
          });
        }
      }
    }
    const cast = b.cut && b.action === f;
    const power = cast ? ease(0, 27, 38 - b.cut) : 1;
    const contact =
      b.phantomAge != null
        ? b.phantomAge >= 16 && b.phantomAge < 23
        : b.stop && b.beat?.attacker === 2;
    if (f.mode === 'super') {
      hand.set(0, -0.114, 0.041).applyMatrix4(rig.bones.handL.matrixWorld);
      const heat = power * (1 - ease(20, 37, t));
      lightning(hand, (contact ? 1.62 : cast ? 0.55 : 0.84) * heat, time, heat, contact ? 26 : 15);
      if (heat > 0.01) {
        sprites.push({ kind: 'chidori', p: hand.clone(), heat, contact });
        const mesh = simple(sphere, 'bolt', 0xfaffff, 0.98 * heat);
        mesh.position.copy(hand);
        mesh.scale.setScalar(0.092 * heat);
        light.position.copy(hand);
        light.color.setHex(0x72ccff);
        light.intensity = 1.2 * heat;
      }
    } else if (f.mode === 'nova' || f.mode === 'step' || f.mode === 'barrage') {
      hand.set(0.041, 0.012, 0.091).applyMatrix4(rig.bones.head.matrixWorld);
      const heat = power * (1 - ease(f.move[1], f.move[2], t));
      glint(hand, 0.009, 0.071, lilac, heat);
      sprites.push({
        kind: 'light',
        p: hand.clone(),
        color: '#c77bff',
        alpha: 0.45 * heat,
        size: 0.108,
      });
      if (f.mode === 'barrage' && rig.sword) {
        tip.set(0, 0.73, 0).applyMatrix4(rig.sword.matrixWorld);
        lightning(tip, 0.29, time, heat, 5);
      }
    }
  }
  function exchangeGate(p, e, u, time) {
    const fade = (1 - u) ** 1.8;
    const far = end.set(e.toX, e.toY, e.toZ).divideScalar(meter);
    span.subVectors(far, p);
    normal.crossVectors(span, up).normalize();
    for (let j = 0; j < 3; j++) {
      const height = (j - 1) * 0.19;
      for (let i = 0; i <= 28; i++) {
        const v = i / 28;
        const a = 3.14 * v,
          lift = sin(a);
        boltTip
          .copy(p)
          .addScaledVector(span, v)
          .addScaledVector(normal, 0.18 * lift * cos(8 * v + j + u * 6))
          .addScaledVector(up, height + lift * (0.26 + j * 0.06) * sin(7 * v + u * 8));
        const w = fade * (0.01 + 0.023 * lift);
        pair(!i, boltTip, up, -w, w, lilac, 0.18 * fade, hot, 0.76 * fade);
      }
    }
    for (let j = 0; j < 3; j++) {
      const arc = simple(ring, 'swap ring', j === 1 ? 0xefeaff : 0x9f64ff, fade * (0.92 - 0.2 * j));
      arc.position.copy(p);
      arc.quaternion.copy(camera.quaternion);
      arc.rotateZ(0.17 * (j - 1) + u);
      arc.scale.set(0.31 + 0.46 * u + j * 0.067, 0.74 + 0.49 * u + j * 0.08, 1);
    }
    for (let j = 0; j < 15; j++) {
      const a = 6.283 * (noise(j * 9) + u * 0.17);
      boltTip
        .copy(p)
        .addScaledVector(up, (0.9 + 0.68 * u) * sin(a))
        .addScaledVector(normal, 0.83 * cos(a));
      glint(boltTip, 0.01, 0.084, lilac, fade);
    }
    sprites.push({
      kind: 'light',
      p: p.clone(),
      size: 0.98,
      color: '#ac70ff',
      alpha: 0.55 * fade,
    });
  }
  // The flight path is presentation-only. Clear its samples across rewinds,
  // round changes or a corrected flight state instead of bridging the jump.
  const flightPath = [];
  const crowCenter = new V(),
    crowDir = new V(),
    crowSide = new V(),
    joint = new V(),
    wing = new V(),
    wingWrist = new V(),
    heading = new V();
  const raven = new T.Color(0x282139),
    quill = new T.Color(0x47395b);
  function crow(pos, dir, size, beat, alpha) {
    crowSide.crossVectors(dir, up).normalize();
    // Body, neck, head, hooked beak and fan tail, all in travel space.
    function body(first, x, y, w, hue) {
      joint
        .copy(pos)
        .addScaledVector(dir, x * size)
        .addScaledVector(up, y * size);
      pair(first, joint, up, -w * size, w * size, blackInk, alpha, hue, alpha);
    }
    body(true, -0.57, 0.01, 0.064, soot);
    body(false, -0.23, -0.02, 0.049, blackInk);
    body(false, -0.04, 0, 0.129, raven);
    body(false, 0.14, 0.029, 0.132, blackInk);
    body(false, 0.24, 0.116, 0.102, raven);
    body(false, 0.34, 0.123, 0.079, soot);
    body(false, 0.4, 0.105, 0.04, blackInk);
    body(false, 0.52, 0.06, 0, blackInk);
    for (const side of [-1, 1]) {
      const lift = sin(beat) * 0.88 + 0.22,
        tipAngle = sin(beat - 0.91) * 0.97 + 0.12;
      wing
        .copy(crowSide)
        .multiplyScalar(side * cos(lift))
        .addScaledVector(up, sin(lift));
      pair(true, pos, dir, -0.24 * size, 0.17 * size, blackInk, alpha, soot, alpha);
      joint
        .copy(pos)
        .addScaledVector(wing, 0.419 * size)
        .addScaledVector(dir, 0.057 * size);
      pair(false, joint, dir, -0.223 * size, 0.127 * size, blackInk, alpha, raven, alpha);
      wing
        .copy(crowSide)
        .multiplyScalar(side * cos(tipAngle))
        .addScaledVector(up, sin(tipAngle));
      const wrist = wingWrist.copy(joint);
      joint.addScaledVector(wing, 0.29 * size).addScaledVector(dir, -0.102 * size);
      pair(false, joint, dir, -0.224 * size, 0.102 * size, soot, alpha, blackInk, alpha);
      for (let k = 0; k < 6; k++) {
        const s = k / 5;
        joint.copy(wrist).addScaledVector(wing, 0.18 * size);
        const d = (0.042 - s * 0.29) * size;
        pair(true, joint, dir, d - 0.087 * size, d + 0.074 * size, blackInk, alpha, raven, alpha);
        joint.addScaledVector(wing, (0.442 - s * 0.38) * size);
        const spread = d - (0.23 + 0.1 * s) * size;
        pair(false, joint, dir, spread, spread + 0.012 * size, blackInk, alpha, soot, alpha);
      }
      // Split tail and ember eye.
      pair(true, pos, crowSide, -size * 0.089, size * 0.089, blackInk, alpha);
      joint.copy(pos).addScaledVector(dir, -0.58 * size);
      pair(false, joint, crowSide, 0, side * 0.162 * size, blackInk, alpha);
    }
    joint
      .copy(pos)
      .addScaledVector(dir, 0.304 * size)
      .addScaledVector(up, 0.156 * size);
    glint(joint, 0.015 * size, 0.049 * size, garnet, alpha);
  }
  function feather(p, a, scale, alpha) {
    wing.set(cos(a), sin(a), 0.33).normalize().applyQuaternion(camera.quaternion);
    crowSide.set(-sin(a), cos(a), 0.1).normalize().applyQuaternion(camera.quaternion);
    for (let i = 0; i <= 7; i++) {
      const v = i / 7;
      const w = sin(pi * v) * scale;
      joint
        .copy(p)
        .addScaledVector(wing, (v - 0.5) * scale)
        .addScaledVector(crowSide, v * v * scale * 0.21);
      pair(!i, joint, crowSide, -0.17 * w, (i === 3 ? 0.03 : 0.106) * w, soot, alpha, quill, alpha);
    }
  }
  // Between the two crow bursts, a handful of rising feathers identify
  // the target even when all three silhouettes overlap. Follow its recoil.
  function mirrorFeathers(mirror, time) {
    const rig = rigs.mirror;
    rig.bones.hips.getWorldPosition(centre);
    const pulse = ease(0, 5, mirror.copy.flash);
    rig.doubleRim.value = 0.71 + 0.12 * sin(0.23 * time) + 0.48 * pulse;
    for (let i = 0; i < 11; i++) {
      const u = (noise(i * 27) + time * 0.032) % 1;
      const theta = 2.4 * i + 2.85 * u + 0.05 * time;
      const d = 0.34 + 0.22 * noise(i) + 0.21 * u * u;
      crowCenter.set(d * cos(theta), -0.77 + u * 1.86, d * sin(theta)).add(centre);
      const alpha = sin(pi * u);
      feather(crowCenter, i + 4.1 * u, 0.13 + noise(i + 8) * 0.11, alpha);
      if (i % 2) glint(crowCenter, 0.011, 0.043, garnet, alpha);
    }
    if (pulse) {
      // Brief matching glints on the actual body signal the loss of HP
      // without interrupting its pose or telegraphing a second hit.
      rigs[mirror.target.id].bones.chest.getWorldPosition(centre);
      orbitMotes(centre, 0.48, time, 14, pulse, garnet, true);
    }
  }
  function flyingCrows(f, b, time, root) {
    const landing = f.mode === 'reform';
    const expand = landing ? 1 - ease(0, 9, f.t) : ease(-1, 6, f.flight);
    const previous = flightPath[0];
    if (
      previous &&
      (previous.f !== f ||
        previous.tick > b.time ||
        previous.tick + 6 < b.time ||
        (!landing && f.flight < previous.flight))
    )
      flightPath.length = 0;
    crowDir.set(f.x - f.lastX, 0, f.z - f.lastZ);
    if (!(crowDir.lengthSq() > 0.001)) crowDir.set(b.axis.x * f.face, 0, b.axis.z * f.face);
    crowDir.normalize();
    if (!flightPath.length || flightPath[0].tick !== b.time) {
      flightPath.unshift({
        f,
        tick: b.time,
        flight: f.flight,
        p: root.position.clone(),
        dir: crowDir.clone(),
      });
      if (flightPath.length > 25) flightPath.pop();
    }
    for (let j = 0; j < 16; j++) {
      const a = j * 2.4 + time * 0.027,
        s = j === 0 ? 0 : 0.21 + noise(j + 48) * 0.46;
      const sample = flightPath[min(flightPath.length - 1, Math.floor(j * 0.6))];
      crowCenter.copy(root.position).lerp(sample.p, expand);
      crowCenter.x += s * cos(a) * expand;
      crowCenter.z += s * sin(a) * expand;
      crowCenter.y += 1.09 + (0.58 * sin(j * 8.36) + 0.096 * cos(time * 0.25 + j)) * expand;
      if (!j) crowCenter.addScaledVector(crowDir, 0.41 * expand);
      heading.copy(sample.dir).applyAxisAngle(up, 0.31 * sin(time * 0.091 + j));
      // Keep the local heading intact while the wing joints are evaluated.
      crow(
        crowCenter,
        heading,
        (0.262 + 0.121 * noise(j + 2) + (j === 0 ? 0.16 : 0)) * (0.43 + 0.57 * expand),
        time * (0.24 + 0.09 * noise(j)) + j * 2.29,
        min(1, expand * 2),
      );
    }
    for (let i = 0; i < 32; i++) {
      const v = (time * 0.031 + noise(i + 48)) % 1;
      const sample = flightPath[Math.floor(v * (flightPath.length - 1))];
      crowCenter.copy(sample.p);
      crowCenter.x += 0.69 * sin(i * 38 + v * 1.7);
      crowCenter.z += 0.52 * cos(i * 5 + v * 2);
      crowCenter.y += (1 - v) * (1.26 + 0.61 * sin(i));
      feather(crowCenter, i + v * 6, 0.116 + 0.093 * noise(i), sin(pi * v) * expand);
    }
  }
  // The birds take the long way around the captive while the player changes
  // sides. Keep the orbit in the original attack frame during that crossing.
  function crowAmbush(f, rig, b, t) {
    const caught = f.mode === 'throw';
    const age = caught ? GRAB_CONTACT + t : t;
    const fade = ease(1, 8, age) * (1 - (caught ? ease(33, 46, t) : ease(10, 22, t)));
    if (!fade) return;
    const face = f.throwCrossed ? -f.face : f.face;
    if (f.grip) forward.set(f.grip.dx, 0, f.grip.dz);
    else forward.set(b.axis.x * face, 0, b.axis.z * face);
    lateral.crossVectors(up, forward);
    start.copy(rig.root.position).y += 1.04;
    centre.copy(opposingBody(b, f.id).position).y += 1.06;
    const spread = caught ? ease(4, 15, t) * (1 - ease(21, 32, t)) : 0;
    if (spread) {
      // Against the wall, finish the orbit back on the starting side.
      const returnArc = f.throwCrossed ? 0 : ease(18, 29, t);
      for (let j = 0; j < 16; j++) {
        const side = j % 2 ? -1 : 1;
        const u = ease(6 + 6 * noise(j + 31), 23 + 7 * noise(j + 8), t);
        const a = pi * (u + returnArc);
        const r = 0.71 + 0.61 * noise(j + 22);
        crowCenter
          .copy(centre)
          .addScaledVector(forward, -r * cos(a))
          .addScaledVector(lateral, side * r * sin(a))
          .lerp(start, 1 - spread);
        crowCenter.y += (0.82 * sin(j * 2.4) + 0.22 * sin(j + 2 * a)) * spread;
        crowDir
          .copy(forward)
          .multiplyScalar(sin(a))
          .addScaledVector(lateral, side * cos(a));
        crowDir.y = 0.28 * cos(j + 2 * a);
        crow(
          crowCenter,
          crowDir.normalize(),
          (0.24 + 0.19 * noise(j + 5)) * (0.58 + 0.42 * spread),
          t * (0.34 + 0.08 * noise(j)) + j * 2.1,
          min(1, spread * 2.1),
        );
      }
    }
    start.lerp(centre, spread);
    for (let j = 0; j < 28; j++) {
      const v = (age * 0.026 + noise(j + 23)) % 1;
      const a = 2.4 * j + age * 0.15;
      const r = (0.24 + 0.34 * noise(j)) * (1 + 1.4 * spread);
      crowCenter.set(r * sin(a), 1.9 * v - 0.96, r * cos(a)).add(start);
      feather(crowCenter, j + 4 * v, 0.105 + noise(j + 27) * 0.13, fade * sin(pi * v));
    }
    if (caught && t >= 37) {
      rig.bones.handL.getWorldPosition(tip);
      const flash = ease(37, 42, t) * (1 - ease(43, 46, t));
      glint(tip, 0.046 * flash, 0.37 * flash, garnet, flash);
      sprites.push({ kind: 'light', p: tip.clone(), color: '#ff1936', size: 0.53, alpha: flash });
    }
  }
  function scatterCrows(p, u, time, reveal) {
    const count = reveal ? 15 : 8;
    // The displacement burst completes in six ticks. Loose feathers trail it.
    const phase = ease(0, reveal ? 6 / 28 : 0.86, u);
    for (let j = 0; j < count; j++) {
      const a = j * 2.4;
      crowDir.set(cos(a), 0, sin(a));
      crowCenter
        .copy(p)
        .addScaledVector(crowDir, (0.19 + phase * 1.53) * (0.39 + 0.79 * noise(j * 31)));
      crowCenter.y += 0.55 * sin(j * 0.94) + u * (0.18 + 1.42 * noise(j * 3));
      crow(
        crowCenter,
        crowDir,
        0.214 + noise(j) * 0.21,
        time * 0.34 + j * 2,
        1 - ease(0.09, 0.82, u),
      );
    }
    for (let i = 0; i < 37; i++) {
      const a = i * 2.4 + u;
      const d = (0.23 + u * 1.31) * (0.74 + noise(i));
      crowCenter
        .set(d * cos(a), 0.4 * sin(i * 6.1) + sin(pi * u) * noise(i) * 1.48, d * sin(a))
        .add(p);
      feather(crowCenter, i + u * 6, 0.126 + 0.11 * noise(i), 1 - u);
    }
  }
  // Same pierced steel star in flight and in the ground. Each quadrant
  // has a dark trailing face and a sharpened blue-white leading bevel.
  const starGeometry = (() => {
    const positions = [],
      colors = [];
    const steel = new T.Color(0x19213d),
      ridge = new T.Color(0x5b73ae);
    function triangle(a, b, c, tint) {
      positions.push(...a, ...b, ...c);
      for (let j = 0; j < 3; j++) colors.push(tint.r, tint.g, tint.b);
    }
    for (let k = 0; k < 4; k++) {
      const angle = (k * pi) / 2;
      const polar = (a, r, z) => [r * cos(angle + a), r * sin(angle + a), z];
      for (const side of [-1, 1]) {
        const left = polar(-pi / 4, 0.076, 0),
          right = polar(pi / 4, 0.076, 0);
        const tip = polar(0.11, 0.208, 0),
          edge = polar(0.017, 0.083, 0.012 * side);
        triangle(left, tip, edge, steel);
        triangle(edge, tip, right, silver);
        for (let i = 0; i < 6; i++) {
          const a = ((i - 3) * pi) / 12;
          const a1 = polar(a, 0.025, 0.008 * side),
            a2 = polar(a + pi / 12, 0.025, 0.008 * side);
          triangle(edge, a1, a2, steel);
          triangle(a1, a2, polar(a, 0.025, -0.008 * side), aqua);
          if (!i) triangle(left, a1, edge, ridge);
          if (i === 5) triangle(right, a2, edge, ridge);
        }
      }
    }
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    return shape;
  })();
  function lightningStar(pos, fade) {
    const star = simple(starGeometry, 'lightning star', 0xffffff, fade);
    star.name = 'Lightning shuriken';
    star.material.vertexColors = true;
    star.material.depthWrite = true;
    star.position.copy(pos);
    return star;
  }
  function airborneStar(time) {
    const star = lightningStar(point, 1);
    // Bank relative to the direction of flight, then rotate in the blade plane.
    axial.copy(up).applyAxisAngle(aim, 0.57);
    star.quaternion.setFromUnitVectors(normal.set(0, 0, 1), axial);
    star.rotateZ(time * 0.42);
    end.copy(point).addScaledVector(aim, -0.86);
    pair(true, end, axial, 0, 0, brushBlue, 0);
    pair(false, point, axial, -0.039, 0.028, brushBlue, 0.36, aqua, 0.96);
    lightning(point, 0.36, time, 0.92, 6);
  }
  function groundedStar(a, time) {
    const angle = a.x * 0.03 + a.z * 0.014;
    const fade = ease(0, 21, a.life ?? 21);
    const entry = 1 - ease(0, 11, time - a.born);
    centre.set(a.x / meter, 0.106, a.z / meter);
    const star = lightningStar(centre, fade);
    star.rotation.set(-0.43 + entry * 0.12, angle, 0.17, 'YXZ');
    star.scale.setScalar(0.76 + 0.24 * fade + 0.19 * entry);
    const pulse = 0.5 + 0.5 * sin(time * 0.12 + angle);
    tip.set(0, 0.193, 0).applyQuaternion(star.quaternion).add(centre);
    glint(tip, 0.011, 0.074 + 0.054 * pulse, aqua, fade);
    if (entry > 0.01) lightning(centre, 0.33, time, entry * fade, 4);
    centre.y = 0.023;
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i <= 12; i++) {
        const u = i / 12,
          phase = angle + 2.0944 * j + u * 1.87 + 0.042 * time;
        tangent.set(cos(phase), 0, sin(phase));
        offset.copy(centre).addScaledVector(tangent, 0.265 + 0.15 * entry);
        const w = sin(u * pi) * (0.025 + 0.019 * pulse);
        pair(!i, offset, tangent, -w, 0.011, brushBlue, 0.13 * fade, aqua, 0.93 * fade);
      }
    }
  }
  function shuriken(pos, dir, time) {
    const axis = new V(0, 1, 0).applyAxisAngle(dir, 0.41).normalize();
    const rim = simple(ring, 'star', 0x101627, 0.94);
    rim.position.copy(pos);
    rim.scale.setScalar(0.041);
    rim.quaternion.setFromUnitVectors(new V(0, 0, 1), axis);
    for (let k = 0; k < 4; k++) {
      wing.copy(dir).applyAxisAngle(axis, k * pi * 0.5 + time * 0.41);
      joint.copy(pos).addScaledVector(wing, 0.029);
      crowSide.crossVectors(axis, wing);
      pair(true, joint, crowSide, -0.04, 0.04, blackInk, 1, silver, 0.98);
      joint.addScaledVector(wing, 0.049);
      pair(false, joint, crowSide, -0.017, 0.026, soot, 0.99, brushBlue, 0.94);
      joint.addScaledVector(wing, 0.097);
      pair(false, joint, crowSide, 0.031, 0.031, silver, 0.96);
    }
    joint.copy(pos).addScaledVector(dir, -0.64);
    pair(true, joint, up, 0, 0, garnet, 0);
    pair(false, pos, up, -0.022, 0.022, garnet, 0.74, silver, 0.93);
    glint(pos, 0.009, 0.092, silver, 0.92);
  }
  function finishingCast(e, p, u, time, b) {
    const rig = rigs[e.attackerId],
      f = b.p.find((actor) => actor.id === e.attackerId);
    if (!rig?.root.visible || f?.mode !== 'chain' || !f.finisher) return;
    const fire = e.attackerId === 3;
    if (fire) p.set(0, -0.039, 0.153).applyMatrix4(rig.bones.head.matrixWorld);
    else p.set(0, -0.093, 0.067).applyMatrix4(rig.bones.handR.matrixWorld);
    const target = new V(e.toX, e.toY, e.toZ).divideScalar(meter);
    const tip = p.clone().lerp(target, ease(0.16, 1, u));
    if (!fire) {
      launchOrb(tip, 0.078 + 0.161 * u, time, false, 1, true, e.attackerId === 1);
      return;
    }
    fireBreath(p, tip, 0.052 + 0.54 * u, time);
  }

  // A passing strike opens a local spiral just in front of the struck surface.
  // Only an impact emits this effect. Holding phase never modifies the rig.
  const brass = new T.Color(0xff9c3f),
    iris = new T.Color(0x39204e),
    foldPoint = new V(),
    radial = new V(),
    foldCenter = new V();
  function aperture(p, radius, turn, fade, travel = false) {
    if (fade < 0.003) return;
    const fadeIn = fade * (travel ? 1 : 0.87);
    const q = camera.quaternion;
    foldCenter
      .set(0, 0, min(0.38, 0.21 + radius * 0.15))
      .applyQuaternion(q)
      .add(p);
    const arms = travel ? 8 : 5;
    for (let j = 0; j < arms; j++) {
      const base = turn + (tau * j) / arms;
      const length = radius * (0.83 + 0.26 * noise(j + 38));
      for (let layer = 0; layer < 3; layer++) {
        const sweep = (travel ? 4.46 : 5.05) + 0.31 * noise(j);
        for (let i = 0; i <= 28; i++) {
          const u = i / 28;
          const a = base - u * sweep;
          radial.set(cos(a), sin(a), 0).applyQuaternion(q);
          const size = length * (0.039 + u * u);
          const w = size * (travel ? 0.16 : 0.149) * sin(pi * u);
          foldPoint.copy(foldCenter).addScaledVector(radial, size);
          // Fade out against the floor, with a thin broken secondary streak.
          const alpha = fadeIn * ease(0.03, 0.44, foldPoint.y);
          if (layer === 0)
            pair(!i, foldPoint, radial, -w * 1.19, w, iris, 0.81 * alpha, flameTip, 0.53 * alpha);
          else if (layer === 1)
            pair(!i, foldPoint, radial, 0.76 * w, 1.18 * w, brass, alpha, hot, alpha);
          else {
            const skip = alpha * ease(0.17, 0.34, u) * (1 - ease(0.75, 0.91, u));
            pair(!i, foldPoint, radial, 1.61 * w, 1.74 * w, brass, skip, hot, skip * 0.26);
          }
        }
      }
      if (foldPoint.y > 0.12) glint(foldPoint, 0.009 * radius, 0.065 * radius, brass, fadeIn);
    }
    sprites.push({
      kind: 'light',
      p: foldCenter.clone(),
      size: 0.45 * radius,
      color: '#ff9437',
      alpha: 0.48 * fadeIn,
    });
  }

  // The shaft and its smaller thorns use tapered, twisting rings. A broken
  // blonde ridge cuts down one side of the dark striated bark.
  const thorn = (() => {
    const positions = [],
      colors = [];
    const tint = new T.Color();
    function branch(height, scale, bend, angle) {
      const rows = [
        [0, 1],
        [0.19, 0.92],
        [0.48, 0.67],
        [0.71, 0.52],
        [0.82, 0.32],
        [1, 0],
      ];
      function vertex(i, row, color) {
        const [u, w] = rows[row];
        const a = (i * tau) / 12 + 0.31 * u;
        const r = w * scale * 0.118 * (1 + 0.16 * sin(7 * i + row));
        const lean = scale * (bend * u * u + 0.055 * sin(7.5 * u));
        positions.push(
          lean * cos(angle) + r * cos(a),
          height + u * scale,
          lean * sin(angle) + r * sin(a),
        );
        colors.push(color.r, color.g, color.b);
      }
      for (let i = 0; i < 12; i++) {
        for (let j = 0; j + 1 < rows.length; j++) {
          const split = (i + 1) % 5 === 0 && j > 1;
          tint.setHex(split ? 0xffd28b : i % 3 ? 0xa5683f : 0x543038);
          tint.multiplyScalar((0.36 + 0.72 * noise(i)) * (0.75 + j * 0.13));
          vertex(i, j, tint);
          vertex(i, j + 1, tint);
          vertex(i + 1, j + 1, tint);
          vertex(i, j, tint);
          vertex(i + 1, j + 1, tint);
          vertex(i + 1, j, tint);
        }
      }
    }
    branch(0, 1, 0.05, 0);
    branch(0.28, 0.43, 0.68, 1.18);
    branch(0.34, 0.33, 0.65, 4.69);
    branch(0.58, 0.25, 0.71, 2.77);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    return geo;
  })();
  const bark = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const stakePose = new T.Object3D();
  function lance(p, dir, age) {
    const shaft = take('lance', () => new T.Mesh(thorn, bark));
    shaft.name = 'Wood lance';
    const reach = min(1.23, 0.32 + age * 0.18);
    shaft.position.copy(p).addScaledVector(dir, -reach);
    shaft.scale.set(0.79, reach, 0.79);
    shaft.quaternion.setFromUnitVectors(up, dir);
    shaft.rotateY(age * 0.25);
    glint(p, 0.014, 0.097, brass, 0.96);
    normal.crossVectors(dir, up).normalize();
    lateral.crossVectors(normal, dir);
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i <= 13; i++) {
        const u = i / 13;
        const a = 2.4 * j - age * 0.18 + 2.5 * u;
        radial.copy(normal).multiplyScalar(cos(a)).addScaledVector(lateral, sin(a));
        tip
          .copy(p)
          .addScaledVector(dir, -u * reach * 1.84)
          .addScaledVector(radial, 0.216 * u);
        const w = 0.014 * sin(pi * u);
        pair(!i, tip, radial, -w, w, brass, 0.92 * (1 - u), hot, 0.74 * (1 - u));
      }
    }
  }
  // Clip the same line used for collision against all four walls. The
  // endpoints stay on the arena perimeter even when the aim is diagonal.
  function forestEdge(x, z, dx, dz) {
    const alongX = dx ? (sign(dx) * STAGE_HALF - x) / dx : Infinity;
    const alongZ = dz ? (sign(dz) * STAGE_DEPTH - z) / dz : Infinity;
    return min(alongX, alongZ) / meter;
  }
  const splitBark = new T.Color(0x35151a);
  const rootSpacing = 0.56;
  // Leave a window through the foreground roots for each silhouette.
  // Only the local camera changes the visible height, never the hit area.
  function rootClearance(p, body) {
    const dx = camera.position.x - body.x,
      dz = camera.position.z - body.z;
    const distance = max(0.001, Math.hypot(dx, dz));
    const x = p.x - body.x,
      z = p.z - body.z;
    const front = (dx * x + dz * z) / distance;
    const side = abs(dx * z - dz * x) / distance;
    return 1 - 0.98 * ease(-0.68, -0.06, front) * (1 - ease(0.59, 1.15, side));
  }
  function forestLine(f, b, t, trees) {
    const caster = rigs[f.id].root.position,
      target = opposingBody(b, f.id).position;
    const { x, z, line } = f.focusPoint;
    centre.set(x / meter, 0.025, z / meter);
    forward.set(line.x, 0, line.z);
    lateral.crossVectors(forward, up);
    let lo = -forestEdge(x, z, -line.x, -line.z);
    let hi = forestEdge(x, z, line.x, line.z);
    if (b.prism && b.prismKit) {
      // Clip both arms of the eruption from the caster's end of the line.
      const origin = ((f.x - x) * line.x + (f.z - z) * line.z) / meter;
      const edge = (d) => {
        const wall = b.prismWall(f, { x: x + d * meter * line.x, z: z + d * meter * line.z });
        return wall ? lerp(origin, d, wall.t) : d;
      };
      lo = edge(lo);
      hi = edge(hi);
    }
    const [hit, end, recovery, width] = f.move;
    const fade = 1 - ease(end + 1, recovery - 3, t);
    // A split in the floor shows the aim before the palm lands.
    const windup = ease(0, hit - 3, t) * fade;
    const segments = max(4, Math.ceil((hi - lo) / 0.28));
    for (let i = 0; i <= segments; i++) {
      point
        .copy(centre)
        .addScaledVector(forward, lerp(lo, hi, i / segments))
        .addScaledVector(lateral, (noise(i + 32) - 0.5) * 0.23);
      const w = windup * (0.057 + noise(i + 137) * 0.115);
      pair(!i, point, lateral, -w, w, splitBark, windup, brass, windup);
    }

    // Two staggered rows share one draw call. The first row punches up
    // through the seam, the second splits away in shorter angled roots.
    const n = max(3, Math.ceil((hi - lo) / rootSpacing));
    for (let j = 0; j < 2 * n; j++) {
      const main = j < n;
      const side = (j % n) % 2 === (main ? 1 : 0) ? -1 : 1;
      const along = lerp(
        lo,
        hi,
        ((j % n) + (main ? 0.24 : 0.76) + 0.34 * (noise(j + 7) - 0.5)) / n,
      );
      const cross =
        (side * (main ? 0.13 + 0.28 * noise(j + 45) : 0.54 + 0.36 * noise(j + 101)) * width) /
        meter;
      const pose = stakePose;
      pose.position.copy(centre).addScaledVector(forward, along).addScaledVector(lateral, cross);
      if (b.prism && b.prismWall(f, { x: pose.position.x * meter, z: pose.position.z * meter })) continue;
      pose.position.x = clamp(pose.position.x, -STAGE_HALF / meter, STAGE_HALF / meter);
      pose.position.z = clamp(pose.position.z, -STAGE_DEPTH / meter, STAGE_DEPTH / meter);
      const peak = hit + (main ? 0 : 1.2) + 1.1 * noise(j + 21);
      const rise = ease(peak - 3.8, peak + 0.6, t);
      const fall = 1 - ease(end + 3.5 * noise(j + 13), recovery - 4 + 2 * noise(j), t);
      const growth =
        rise *
        fall *
        min(rootClearance(pose.position, caster), rootClearance(pose.position, target));
      if (main && windup && t < hit + 2)
        glint(pose.position, 0.024, 0.24, brass, windup * (1 - rise));
      if (growth < 0.003) continue;
      const height = (main ? 4.6 + 2.05 * noise(j + 17) : 2.2 + 2.6 * noise(j + 57)) * growth;
      const size = (main ? 1.67 : 1.05) * (0.75 + 0.51 * noise(j + 11)) * sqrt(growth);
      pose.position.y = -0.08;
      tip
        .copy(up)
        .addScaledVector(forward, 0.56 * (noise(j + 19) - 0.5))
        .addScaledVector(lateral, side * (main ? 0.08 : 0.22 + 0.31 * noise(j + 34)))
        .normalize();
      pose.quaternion.setFromUnitVectors(up, tip);
      pose.rotateY(j * 2.4);
      pose.scale.set(size, height, size);
      pose.updateMatrix();
      trees.setMatrixAt(trees.count++, pose.matrix);
      if (t < end) {
        // Fragments of the bright inner wood streak up with the first thrust.
        if (main && height > 1) {
          const flash = 1 - ease(hit, end, t);
          point.copy(pose.position).addScaledVector(tip, height * 0.18);
          point.addScaledVector(lateral, side * size * 0.16);
          pair(true, point, forward, -0.046, 0.072, brass, 0, hot, 0);
          point.addScaledVector(tip, height * 0.38);
          pair(false, point, forward, -0.036, 0.05, brass, 0.25 * flash, hot, 0.88 * flash);
          point.addScaledVector(tip, height * 0.52);
          pair(false, point, forward, 0, 0, brass, 0);
        }
        tip.multiplyScalar(height).add(pose.position);
        glint(tip, 0.027, 0.26, brass, growth * (1 - ease(hit, end, t)));
      }
    }
    trees.instanceMatrix.needsUpdate = true;
    if (t >= hit - 1 && t < recovery - 3) {
      const u = (t - hit + 1) / (recovery - hit - 2);
      debris(centre, u, 1.05, 26, 232);
      for (let i = 0; i < 6; i++) {
        tip.copy(centre).addScaledVector(forward, lerp(lo, hi, (i + 0.5) / 6));
        dust(tip, u, 1.35, 77 + i);
      }
    }
  }
  function thicket(f, b, t) {
    const focus = f.focusPoint;
    if (!focus || f.broken || (focus.line ? t >= f.move[2] - 2 : t < 12 || t >= 46)) return;
    const trees = take('forest', () => {
      // Two rows over the longest possible corner-to-corner cast.
      const capacity =
        2 * Math.ceil((2 * Math.hypot(STAGE_HALF, STAGE_DEPTH)) / (meter * rootSpacing));
      const mesh = new T.InstancedMesh(thorn, bark, capacity);
      mesh.name = 'Rising thicket';
      mesh.frustumCulled = false;
      return mesh;
    });
    trees.count = 0;
    if (focus.line) return forestLine(f, b, t, trees);
    centre.set(f.focusPoint.x / meter, 0.02, f.focusPoint.z / meter);
    const axis = f.aim || b.axis;
    forward.set(axis.x * f.face, 0, axis.z * f.face);
    lateral.crossVectors(forward, up);
    const growth = ease(12, 19, t),
      fall = 1 - ease(29, 46, t);
    for (let j = 0; j < 24; j++) {
      const along = (j % 8) / 7,
        across = (Math.floor(j / 8) - 0.94) * 0.63;
      const h = 16 + 5 * along + 2 * noise(j);
      const lift = ease(h - 1.7, h + 4.7, t);
      const taper = 1 - ease(31 + 6 * noise(j), 45, t);
      const height = (1.31 + 1.56 * noise(17 + j)) * lift * taper;
      const size = (0.63 + 0.48 * noise(j)) * (1 + abs(across));
      const pose = stakePose;
      pose.position
        .copy(centre)
        .addScaledVector(forward, (along - 0.5) * 3.06 + 0.31 * (noise(j + 7) - 0.5))
        .addScaledVector(lateral, across + 0.37 * (noise(j + 27) - 0.5));
      glint(pose.position, 0.038, 0.193 * growth, brass, growth * fall * (1 - lift));
      if (height < 0.01) continue;
      pose.position.y = -0.083;
      tip
        .copy(up)
        .addScaledVector(forward, 0.22 + 0.41 * noise(j + 29))
        .addScaledVector(lateral, 0.78 * across + 0.48 * (noise(j + 12) - 0.5))
        .normalize();
      pose.quaternion.setFromUnitVectors(up, tip);
      pose.rotateY(j * 2.4);
      pose.scale.set(size * lift * taper, height, size * lift * taper);
      pose.updateMatrix();
      trees.setMatrixAt(trees.count++, pose.matrix);
      tip.multiplyScalar(height).add(pose.position);
      glint(tip, 0.021, 0.154, brass, fall * (1 - ease(20, 31, t)));
    }
    trees.instanceMatrix.needsUpdate = true;
    if (t > 16 && t < 42) {
      const u = (t - 16) / 26;
      debris(centre, u, 0.94, 25, 232);
      if (u < 0.72) groundBlast(centre, u / 0.72, 0.69, 87);
      for (const sign of [-1, 1]) {
        tip.copy(centre).addScaledVector(forward, 1.1 * sign);
        dust(tip, u, 1.42, sign + 10);
      }
    }
  }
  // Follow the casting wrist, shoot into the opponent's chest, then pull
  // slack back into the hand. Alternate the link planes along the curve.
  const ironLink = new T.TorusGeometry(0.039, 0.009, 5, 12);
  const chainPose = new T.Object3D();
  function bindingLinks() {
    return take('snare', () => {
      const mesh = new T.InstancedMesh(
        ironLink,
        new T.MeshLambertMaterial({ color: 0x68748e, flatShading: true }),
        96,
      );
      mesh.name = 'Binding links';
      mesh.frustumCulled = false;
      return mesh;
    });
  }
  function placeLink(links, j) {
    chainPose.position.copy(point).lerp(tip, 0.5);
    line.subVectors(tip, point);
    chainPose.scale.set(1, max(0.47, line.length() * 15.7), 1);
    chainPose.quaternion.setFromUnitVectors(up, line.normalize());
    chainPose.rotateY(j % 2 ? 1.22 : -0.4);
    chainPose.updateMatrix();
    links.setMatrixAt(j, chainPose.matrix);
    point.copy(tip);
  }
  function chainGrab(f, rig, b, t) {
    const caught = f.mode === 'throw';
    const cast = caught ? 1 - ease(40, 46, t) : ease(1, GRAB_CONTACT, t) * (1 - ease(11, 23, t));
    if (cast < 0.01) return;
    const links = bindingLinks();
    const target = opposingRig(b, f.id);
    rig.bones.handR.getWorldPosition(start);
    forward.set(b.axis.x * f.face, 0, b.axis.z * f.face);
    lateral.crossVectors(up, forward);
    // The coil follows the torso through the lift and slam. On a miss,
    // the chain falls short and returns without binding the opponent.
    target.bones.chest.getWorldPosition(centre);
    axial.copy(up).transformDirection(target.bones.chest.matrixWorld);
    const reach = grabReach(f.id, b.sixPaths) / meter;
    if (!caught && rig.root.position.distanceTo(target.root.position) > reach) {
      centre.copy(rig.root.position).addScaledVector(forward, reach);
      centre.y += 1.16;
      axial.copy(up);
    }
    normal.crossVectors(lateral, axial).normalize();
    lateral.crossVectors(axial, normal).normalize();
    end.copy(centre).addScaledVector(normal, -0.255).addScaledVector(axial, -0.27);
    const taut = caught ? ease(3, 13, t) : 0;
    const swing = (0.34 * (1 - taut) + 0.29 * (1 - cast)) * cast;
    const curl = caught ? ease(0, 10, t) * (1 - ease(36, 42, t)) : 0;
    const turns = 1.96;
    const wrap = Math.ceil(turns * curl * 25);
    const capacity = links.instanceMatrix.count - wrap;
    const lead = min(capacity, Math.ceil((start.distanceTo(end) * cast + 1.6 * swing) / 0.08));
    links.count = lead + wrap;
    point.copy(start);
    for (let j = 0; j < lead; j++) {
      const u = (j + 1) / lead;
      const bow = sin(pi * u) * swing;
      tip
        .copy(start)
        .lerp(end, u * cast)
        .addScaledVector(lateral, bow)
        .addScaledVector(up, -bow * 0.69);
      placeLink(links, j);
      if (j % 7 === 2) glint(tip, 0.011, 0.074, silver, cast);
    }
    for (let j = 0; j < wrap; j++) {
      const u = ((j + 1) * curl) / wrap;
      const angle = tau * turns * u;
      tip
        .copy(centre)
        .addScaledVector(normal, -0.255 * cos(angle))
        .addScaledVector(lateral, 0.365 * sin(angle))
        .addScaledVector(axial, -0.27 + 0.42 * u);
      placeLink(links, lead + j);
      if (j % 6 === 3) glint(tip, 0.012, 0.081, silver, 0.7 + 0.3 * sin(j + t * 0.5));
    }
    links.instanceMatrix.needsUpdate = true;
    glint(point, 0.022, 0.19, brass, cast);
    if (caught && t >= 39) {
      centre.y = 0.04;
      pulseRing(centre, up, t - 39, 4, 1.03, brass, silver);
    }
  }
  function snare(f, rig, b, t) {
    if (t < 4 || t > 24) return;
    const links = bindingLinks();
    const rival = opposingBody(b, f.id);
    const pull = ease(4, 11, t) * (1 - ease(14, 24, t));
    rig.bones.handR.getWorldPosition(start);
    end.copy(rival.position).y += 1.08;
    forward.subVectors(end, start);
    const reach = min(2.49, forward.length());
    forward.normalize();
    lateral.crossVectors(forward, up).normalize();
    const curl = ease(8, 13, t) * (1 - ease(15, 23, t));
    const length = pull * reach + curl * 2.2;
    const n = (links.count = Math.min(54, Math.ceil(length / 0.085)));
    point.copy(start);
    for (let j = 0; j < n; j++) {
      const u = (j + 1) / n;
      const z = u * length;
      const a = (z - pull * reach) / 0.35;
      const bend = sin(pi * u) * (1 - pull);
      if (a <= 0) {
        tip
          .copy(start)
          .addScaledVector(forward, z - u * 0.26 * curl)
          .addScaledVector(lateral, 0.32 * bend)
          .addScaledVector(up, -0.41 * bend);
      } else {
        tip
          .copy(start)
          .addScaledVector(forward, reach * pull - 0.29 * cos(a) * curl)
          .addScaledVector(lateral, 0.39 * sin(a) * curl)
          .addScaledVector(up, 0.043 * a * curl);
      }
      placeLink(links, j);
      if (j % 7 === 3) glint(tip, 0.009, 0.067, silver, 0.93 * pull);
    }
    links.instanceMatrix.needsUpdate = true;
    glint(point, 0.018, 0.16, brass, pull);
  }
  // Wrapped surfaces keep the crest readable along the attack axis and from
  // the side. The lower, hotter roll overtakes the tall one at ground level.
  const flameBank = new T.CylinderGeometry(1, 1, 1, 128, 18, true);
  function makeMajestic(silhouette) {
    const mesh = new T.Mesh(
      flameBank,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          size: { value: new T.Vector4() },
          phase: { value: 0 },
          roll: { value: 0 },
          spent: { value: 0 },
        },
        vertexShader: `
        uniform vec4 size;
        uniform float phase, roll, spent;
        varying vec3 flow;
        void main() {
          float x=position.x, h=position.y+.5, side=position.z;
          float a=phase+roll*4.;
          float billow=sin(13.*x-4.*h+a)+.5*sin(28.*x+2.*h-a*1.7);
          float curl=sin(7.*h-a*1.8+billow*.7);
          float edge=smoothstep(.86,1.,abs(x));
          float lift=(1.-.32*x*x-.35*edge)*(1.+.064*billow);
          float y=h*size.y*(1.47-.47*roll)*lift;
          float lateral=x*size.x*(.95+.13*h-.05*roll)+.25*h*curl+.18*edge*billow;
          float wide=.96+.21*billow+.15*curl+.33*sin(3.14*h)+roll*.57;
          float z=side*size.z*wide-size.w*x*x-.28*h*h*size.y;
          z+=side*size.z*(.48+.33*sin(x*21.+a*1.4))*max(0.,1.-h*4.);
          z+=.23*size.z*curl+.13*roll;
          flow=vec3(x,h,side);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(lateral,y-.055,z,1.);
        }`,
        fragmentShader: `
        uniform float phase, roll, spent;
        varying vec3 flow;
        float hash(vec2 p) {
          vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float billow(vec2 p) {
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
            mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y)-.5;
        }
        void main() {
          float x=flow.x, h=flow.y, t=phase+roll*4.;
          // Lift the turbulent folds and carry them sideways into both wings.
          vec2 p=vec2(x*8.+flow.z*1.52,h*4.15-t*1.37);
          p.x*=1.-.32*h;
          p.x+=sin(x*14.+h*7.-t*2.)*.26;
          float turn=billow(p*.65);
          p+=vec2(.82*turn+.19*sin(12.*h-3.*t+5.*x),turn*.8);
          float cloud=billow(p);
          float fold=billow(p*vec2(2.83,1.94)+cloud*1.5+vec2(0.,-t));
          float tongue=billow(p*vec2(5.9,3.4)+fold*2.+vec2(0.,-2.*t));
          float heat=.67-h+.48*cloud+.26*fold+.144*tongue+.15*turn;
          heat+=.055*sin(x*12.-t*1.6);
          heat-=.09*x*x+.23*smoothstep(.91,1.,abs(x))+.6*spent+.41*spent*billow(p*1.6);
          float opacity=smoothstep(-.035,.008,heat)*(1.-smoothstep(.91,1.,h));
          opacity*=1.-smoothstep(.6,1.,spent);
          if(opacity<.002) discard;
          float v=heat+.04+.089*roll+.18*cloud+.08*tongue;
          vec3 col=mix(vec3(.54,.014,.001),vec3(1.,.091,.001),smoothstep(.0,.065,v));
          col=mix(col,vec3(1.,.245,.003),smoothstep(.14,.22,v));
          col=mix(col,vec3(1.,.59,.013),smoothstep(.31,.39,v));
          col=mix(col,vec3(1.,.841,.125),smoothstep(.49,.57,v));
          col=mix(col,vec3(1.,.99,.76),smoothstep(.72,.89,v));
          opacity*=1.-roll*.38;
          gl_FragColor=vec4(col,opacity);
          #include <colorspace_fragment>
          if(roll<.5) gl_FragColor.rgb*=opacity;
        }`,
      }),
    );
    // The compositor stores fighter coverage in destination alpha. Let
    // the tall bank silhouette visible rigs, then wash them in gold.
    if (silhouette) {
      const mat = mesh.material;
      mat.blending = T.CustomBlending;
      mat.blendSrc = T.DstAlphaFactor;
      mat.blendDst = T.OneMinusSrcAlphaFactor;
      mat.blendSrcAlpha = T.ZeroFactor;
      mat.blendDstAlpha = T.OneFactor;
    }
    mesh.frustumCulled = false;
    mesh.name = 'Majestic Destroyer Flame';
    return mesh;
  }
  function makeFirelight() {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(2, 2, 36, 1),
      new T.ShaderMaterial({
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        uniforms: { size: { value: new T.Vector4() }, heat: { value: 1 } },
        vertexShader: `
        uniform vec4 size;
        varying vec2 v;
        void main(){
          v=position.xy;
          float z=-size.w*v.x*v.x-size.z*v.y;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(v.x*size.x,.028,z,1.);
        }`,
        fragmentShader: `
        uniform float heat;
        varying vec2 v;
        void main(){
          float light=(1.-smoothstep(.48,1.,abs(v.x)))*(1.-smoothstep(.0,1.,abs(v.y)));
          gl_FragColor=vec4(1.,.26,.008,light*light*heat);
          #include <colorspace_fragment>
        }`,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
  }
  // A single molten core grows a pair of wings. Black flames roll over the
  // advancing front, peel off behind it, then split into cinders on impact.
  function flameControl(base, along, across, width, height, depth, bow, age, time, fade) {
    const grow = ease(0, 8, age);
    const heat = 1 - ease(0.08, 0.94, fade);
    const spread = ease(2, 19, age);
    const y = 1.24 - 0.3 * grow + 0.29 * spread;
    const center = base.clone();
    center.y += y;
    const size = min(1.59, 0.39 + 0.99 * grow + 0.25 * spread);
    const core = size * (1 - 0.64 * fade);
    fireSphere(center, core, time, heat, along, 0.83 * grow);
    // Interleaved bands turn with the core instead of facing the camera.
    // Their spirals tear open into separate hooks as the front widens.
    for (let j = 0; j < 6; j++) {
      const seed = noise(37.6 * j + 6);
      const angle = 2.4 * j + time * 0.14;
      for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        const a = angle + 2.41 * u;
        const arc = 0.16 + 3.09 * u;
        const r = core * (1.12 + 0.09 * sin(19 * u - angle));
        tangent.copy(across).multiplyScalar(cos(a)).addScaledVector(up, sin(a));
        bank.copy(across).multiplyScalar(-sin(a)).addScaledVector(up, cos(a));
        fireBase
          .copy(center)
          .addScaledVector(tangent, r * sin(arc))
          .addScaledVector(along, r * cos(arc));
        const thick = core * (0.077 + 0.17 * seed) * sin(pi * u) * (0.86 + 0.34 * sin(a + u * 24));
        ink.edge(fireBase, bank, thick, u, seed, heat * ease(0, 3, age));
      }
    }
    firePlane();
    for (let j = 0; j < 44; j++) {
      const seed = noise(91.33 * j + 17);
      const ph = 2.4 * j + time * 0.142;
      const side = j % 2 ? -1 : 1;
      const x = side * (0.056 + 0.91 * noise(j * 6.3 + 15));
      const life = (time * (0.021 + seed * 0.014) + noise(j * 7.41)) % 1;
      const layer = j % 3 ? -1 : 1;
      const outer = 1 - x * x * 0.41;
      const drift = 0.14 * sin(ph) + 0.55 * life;
      const reach = lerp(size, width, spread) * x;
      const lap = sin(pi * life);
      fireBase
        .copy(center)
        .addScaledVector(across, reach + side * drift)
        .addScaledVector(
          along,
          layer * (1.28 + 0.72 * seed) * depth - bow * x * x - 2.48 * life * life * spread,
        );
      fireBase.y += height * (0.49 * seed - 0.29 + life * 0.22) * outer;
      const twist = side * (3.64 + 2.08 * sin(ph * 0.41));
      const alpha = (0.48 + 0.52 * lap) * heat;
      const long = grow * outer * (1.53 + 1.46 * seed) * (0.34 + 0.66 * lap);
      const thick = grow * (0.14 + 0.18 * seed) * lap;
      flameHook(
        fireBase,
        up,
        fireRight,
        long,
        thick,
        x * 0.49,
        twist,
        ph,
        seed,
        alpha,
        life * 0.83,
      );
      if (j % 2 === 0) {
        fireBase.y += 0.11 + seed * 0.45 + 0.48 * life;
        fireBase.addScaledVector(along, (-0.53 - life * 1.04) * spread);
        flameHook(
          fireBase,
          fireUp,
          fireRight,
          long * 0.51,
          thick * 0.57,
          -x * 0.42,
          -twist,
          ph,
          seed,
          lap * heat,
          1,
        );
      }
    }
    // Detached rolls stay in the spent section of the wave.
    fireAcross.copy(fireRight);
    fireLift.copy(fireUp);
    for (let j = 0; j < 25; j++) {
      const seed = noise(17.8 * j);
      const x = noise(j + 43) * 2 - 1;
      const life = (time * 0.027 + seed) % 1;
      const r = (0.12 + seed * 0.39) * spread * sin(pi * life);
      const spin = 2.4 * j + time * 0.092;
      if (r < 0.008) continue;
      fireBase
        .copy(center)
        .addScaledVector(across, x * width + 0.42 * sin(spin))
        .addScaledVector(along, -depth * 1.26 - bow * x * x - 3.3 * life * spread);
      fireBase.y += height * (life * 0.81 - 0.29) + 0.12 * sin(spin);
      fireScroll(fireBase, r, spin, j % 2 ? -1 : 1, heat, ease(0.19, 0.66, life + fade));
    }
  }
  function majestic(s, time, sub, fade = 0) {
    const age = s.age + sub;
    const shape = majesticProfile(age);
    const rise = ease(0, 5, age);
    const width = shape.width / meter,
      height = (shape.height / meter) * (0.35 + 0.65 * rise);
    const bow = shape.bow / meter,
      depth = (shape.depth / meter) * (0.36 + 0.64 * rise);
    const angle = Math.atan2(s.vx, s.vz);
    const forward = new V(sin(angle), 0, cos(angle));
    const across = new V(forward.z, 0, -forward.x);
    const base = new V(s.x + sub * s.vx, s.y - 164, s.z + sub * s.vz).divideScalar(meter);
    const blaze = s.mode === 'inferno' || s.inferno;
    const spent = ease(0.13, 1, fade);
    const heat = 1 - ease(0.21, 0.95, fade);
    if (blaze) flameControl(base, forward, across, width, height, depth, bow, age, time, fade);
    for (let roll = 0; roll <= 1; roll++) {
      const bank = take(roll ? 'majestic spray' : 'majestic bank', () => makeMajestic(!roll));
      bank.position.copy(base).y += 0.99 * (1 - rise);
      bank.rotation.y = angle;
      bank.renderOrder = 4 + roll;
      const u = bank.material.uniforms;
      u.size.value.set(width, height, depth, bow);
      u.roll.value = roll;
      u.spent.value = spent + (blaze ? 0.15 + 0.21 * (1 - rise) : 0);
      u.phase.value = time * 0.083;
    }
    const glow = take('majestic ground', makeFirelight);
    glow.position.copy(base);
    glow.rotation.y = angle;
    glow.material.uniforms.size.value.set(width * 1.32, 0, depth * 4.8, bow * 1.74);
    glow.material.uniforms.heat.value = 1.48 * heat * rise;
    spark.position.copy(base).y += 0.9;
    spark.color.setHex(0xff810d);
    spark.intensity = 2.3 * heat;
    bank.set(1, 0, 0).applyQuaternion(camera.quaternion);
    for (let j = 0; j < 84; j++) {
      const seed = noise(j * 3.91 + 31);
      const x = 2 * noise(j * 7.31 + 4) - 1;
      const u = (time * (0.018 + 0.017 * seed) + noise(j + 155)) % 1;
      const side = j % 2 ? 1 : -1;
      ember
        .copy(base)
        .addScaledVector(across, width * x * (0.82 + 0.45 * u))
        .addScaledVector(forward, side * depth * (0.9 + seed) - bow * x * x - u * u * 1.3);
      ember.y += 0.99 * (1 - rise) + height * (0.12 + 1.32 * u) * (1 - 0.25 * x * x);
      if (blaze) ember.addScaledVector(forward, -u * u * (0.2 + seed * 2.57) * ease(6, 28, age));
      const d = (0.005 + 0.021 * seed) * sin(pi * u) * (0.4 + 0.6 * rise) * (blaze ? 1.64 : 1);
      if (j % 7 === 1) glint(ember, d * 0.6, d * 3.2, lemon, heat);
      gust.copy(ember).addScaledVector(across, x * d * 2);
      gust.y += d * (2 + seed * 5);
      pair(true, gust, bank, 0, 0, brass, 0);
      pair(false, ember, bank, -d, d, lemon, heat, hot, heat);
      gust.copy(ember);
      gust.y -= d * 1.6;
      pair(false, gust, bank, 0, 0, flameTip, heat);
    }
    for (let j = -2; j <= 2; j++) {
      const x = j * 0.36;
      const p = base
        .clone()
        .addScaledVector(across, width * x)
        .addScaledVector(forward, -bow * x * x);
      p.y += height * 0.39 + 0.99 * (1 - rise);
      sprites.push({ kind: 'light', p, size: height * 0.91, color: '#ff7113', alpha: 0.21 * heat });
    }
  }
  // The fire's head tracks its collision center. While Sasuke exhales,
  // aim the back of the jet at the mouth, then let the tail peel away.
  function dragonFlame(s, time, sub, spent = 0) {
    const age = s.age + sub;
    const heat = 1 - ease(0.06, 0.92, spent);
    if (!heat) return;
    // Let a point-blank hit finish igniting while the spent jet collapses.
    const growth = ease(0, 7, age + spent * (s.life || 0));
    const r = (DRAGON_RADIUS / meter) * (0.32 + 0.68 * growth) * (1 + 0.37 * spent);
    const center = new V(s.x + sub * s.vx, s.y + sub * s.vy, s.z + sub * s.vz).divideScalar(meter);
    const direction = new V(s.vx, s.vy, s.vz);
    const distance = min(5.38, (direction.length() * age) / meter + 0.33);
    direction.normalize();
    const tail = center.clone().addScaledVector(direction, -distance);
    const detach = ease(13, 23, age);
    if (detach < 1 && rigs[2]?.bones?.head) {
      hand.set(0, -0.052, 0.127).applyMatrix4(rigs[2].bones.head.matrixWorld);
      // Never pull a cast back to a moving, interrupted or swapped fighter.
      tail.lerp(hand, (1 - detach) * (1 - ease(0.36, 1.08, hand.distanceTo(tail))));
    }
    const length = max(0.4, tail.distanceTo(center));
    if (center.distanceToSquared(tail) > 1e-6) direction.subVectors(center, tail).normalize();
    const reach = (0.82 * r + length) * (1 - 0.89 * ease(0, 0.88, spent));
    const jet = take('dragon breath', () => fireVolume(false, true));
    jet.position.copy(center);
    jet.quaternion.setFromUnitVectors(up, direction);
    jet.scale.setScalar(r);
    const u = jet.material.uniforms;
    u.phase.value = time * 0.17;
    u.heat.value = heat;
    u.spent.value = spent * 0.46;
    u.tail.value = reach / r;

    // Two tongues of Amaterasu wind around the hot center in its actual
    // plane of flight. Thin torn ribbons and sparks shed from the ridges.
    fireAcross.set(1, 0, 0).applyQuaternion(jet.quaternion);
    fireLift.set(0, 0, 1).applyQuaternion(jet.quaternion);
    const twist = 3.9 + reach * 1.1;
    for (let j = 0; j < 20; j++) {
      const seed = noise(12.4 * j + 78);
      const phase = (j < 2 ? j * pi : j * 2.4) - time * 0.21;
      const dark = j < 2 || j % 3 === 0;
      const root = j < 2 ? 0.035 : seed * 0.51;
      const span = j < 2 ? 0.91 : 0.19 + 0.29 * noise(j * 2.4);
      const steps = j < 2 ? 56 : 19;
      for (let i = 0; i <= steps; i++) {
        const v = i / steps;
        const h = root + v * span;
        const a = phase + twist * h + 0.135 * sin(h * 19 - time * 0.31 + j);
        const turn = 0.12 * sin(16 * h + 5 * seed + time * 0.32);
        const radius = r * min(1, h * 5) * (1 - 0.48 * h) * (1 - h * h);
        const d = radius * (1.12 + turn + (j < 2 ? 0 : v * 0.77) + spent * 1.13);
        fireTangent.copy(fireAcross).multiplyScalar(cos(a)).addScaledVector(fireLift, sin(a));
        ember
          .copy(center)
          .addScaledVector(direction, 0.82 * r - reach * h)
          .addScaledVector(fireTangent, d);
        bank.copy(fireAcross).multiplyScalar(-sin(a)).addScaledVector(fireLift, cos(a));
        bank.addScaledVector(direction, 0.7).normalize();
        const width =
          radius *
          (j < 2 ? 0.44 : 0.098 + seed * 0.132) *
          (1 + 0.29 * sin(29 * h - phase)) *
          sin(pi * v) ** 0.61;
        if (dark) ink.edge(ember, bank, width, v, seed, heat);
        else pair(!i, ember, bank, -width, width, flameTip, heat, v < 0.35 ? hot : lemon, heat);
      }
    }
    fireAxis.copy(direction).negate();
    for (let j = 0; j < 8; j++) {
      const seed = noise(13.2 * j + 7);
      const h = 0.17 + seed * 0.28;
      const a = pi * j + twist * h - time * 0.21;
      fireTangent.copy(fireAcross).multiplyScalar(cos(a)).addScaledVector(fireLift, sin(a));
      ember
        .copy(center)
        .addScaledVector(direction, 0.82 * r - reach * h)
        .addScaledVector(fireTangent, r * (1.03 - h * 0.53 + spent));
      flameHook(
        ember,
        fireAxis,
        fireTangent,
        min(0.49 * reach, r * (0.72 + seed)),
        r * 0.137,
        0.14,
        1.21,
        time * 0.43 + j,
        seed,
        heat,
      );
    }
    firePlane();
    for (let j = 0; j < 30; j++) {
      const seed = noise(52.1 * j + 4);
      const v = (seed + time * 0.037) % 1;
      const a = j * 2.4 - v * 3.11;
      const d = r * (0.84 + 0.99 * v + spent * 1.74);
      ember
        .copy(center)
        .addScaledVector(direction, (0.27 - v * 0.98) * reach)
        .addScaledVector(fireAcross, cos(a) * d)
        .addScaledVector(fireLift, sin(a) * d);
      ember.y += v * v * 0.47;
      const w = (0.008 + seed * 0.015) * sin(pi * v);
      if (j % 4 === 0) glint(ember, w, w * 5, hot, heat);
      gust.copy(ember).addScaledVector(direction, -w * (7 + seed * 7));
      pair(true, gust, fireUp, 0, 0, flameTip, 0);
      pair(false, ember, fireUp, -w, w, lemon, heat, hot, heat);
    }
    const floor = take('dragon ground', makeFirelight);
    floor.position.copy(center).addScaledVector(direction, 0.82 * r - 0.45 * reach).y = 0;
    floor.rotation.y = Math.atan2(direction.x, direction.z);
    floor.material.uniforms.size.value.set(1.87 * r, 0, 0.63 * reach + r, 0);
    floor.material.uniforms.heat.value = heat * max(0, 1.56 - 0.69 * center.y);
    spark.position.copy(center);
    spark.color.setHex(0xff7e0a);
    spark.intensity = 2.4 * heat;
    sprites.push({
      kind: 'light',
      p: center,
      size: 2.22 * r,
      color: '#ff750a',
      alpha: 0.26 * heat,
    });
  }
  function vortexFlame(p, dir, time, age) {
    const r = 0.29 + 0.439 * ease(0, 6, age);
    fireSphere(p, r, time, 1, dir, min(2.21, age * 0.22));
  }
  function phaseArts(f, rig, b, t, time) {
    const m = f.mode;
    if (m === 'heavy') snare(f, rig, b, t);
    if (m === 'nova' && !b.cut) thicket(f, b, t);
    if (m === 'absorb' || m === 'fan') {
      const warp = m === 'fan';
      const fade = ease(0, 4, t) * (1 - ease(warp ? 4 : 10, warp ? 7 : 15, t));
      // Start the distortion at the hole in the mask. A grab follows
      // the reaching palm into contact with the other fighter.
      hand.set(-0.046, 0.005, 0.114).applyMatrix4(rig.bones.head.matrixWorld);
      if (!warp) hand.lerp(rig.bones.handL.getWorldPosition(aim), ease(4, 10, t));
      aperture(hand, 0.11 + (warp ? 0.73 : 0.42) * fade, -t * 0.4, fade);
    }
  }
  // The hand follows the pose, but the pressure front stays where the
  // escape fired. Split the rim so both bodies read through the wave.
  function almightyPush(p, u, seed) {
    const travel = 1 - (1 - u) ** 2;
    // Hit the edge of the escape radius at frame 12, then drift and fade.
    const radius = (PUSH_RADIUS / meter) * (0.11 + 1.12 * travel);
    const fade = 1 - ease(0.29, 1, u);
    for (let j = 0; j < 3; j++) {
      const r = radius * (1 - 0.14 * j);
      const tilt = [0.07, -0.42, 0.57][j];
      const phase = seed + j * 2.4 + travel * (j === 1 ? -0.91 : 0.62);
      for (let k = 0; k < 10; k++) {
        for (let i = 0; i <= 16; i++) {
          const v = i / 16;
          const angle = phase + (tau / 5) * ((k % 5) + v * 0.91);
          const arc = sin(pi * v);
          const strength = fade * arc * (j ? 0.68 : 1);
          const width = (j ? 0.093 : 0.18) * arc * (1 + 0.26 * sin(angle * 11));
          tangent.set(cos(angle), tilt * sin(angle + seed), sin(angle)).normalize();
          offset.copy(p).addScaledVector(tangent, r * (1 + 0.027 * arc));
          if (k < 5) pair(!i, offset, tangent, -width, 0, violetEdge, 0, lilac, 0.89 * strength);
          else pair(!i, offset, tangent, 0, width * 0.24, hot, strength, silver, strength);
        }
      }
    }
    for (let j = 0; j < 28; j++) {
      const a = seed + j * 2.4;
      const rise = noise(seed + j) - 0.34;
      tangent.set(cos(a), rise, sin(a)).normalize();
      normal.set(-sin(a), 0.56, cos(a));
      const speed = 0.86 + 0.19 * noise(j + 7);
      const w = (j % 4 ? 0.017 : 0.04) * fade;
      offset.copy(p).addScaledVector(tangent, radius * (speed - 0.54));
      pair(true, offset, normal, 0, 0, violetEdge, 0);
      offset.copy(p).addScaledVector(tangent, radius * (speed - 0.09));
      pair(false, offset, normal, -w, w, lilac, fade, hot, fade);
      offset.copy(p).addScaledVector(tangent, radius * speed);
      pair(false, offset, normal, 0, 0, hot, fade);
      if (j % 5 === 0 && p.y < 0.95) {
        offset.set(p.x + radius * cos(a), 0, p.z + radius * sin(a));
        dust(offset, u, 0.86, a);
      }
    }
  }
  function limboCast(f, rig, b, t, time) {
    if (f.mode === 'repulse' && !b.cut && !b.rewind) {
      const power = 1 - ease(3, 9, t);
      if (!power) return;
      hand.set(0, -0.066, 0).applyMatrix4(rig.bones.handL.matrixWorld);
      glint(hand, 0.039, 0.32, lilac, power);
      sprites.push({
        kind: 'light',
        p: hand.clone(),
        color: '#b793ff',
        size: 0.58,
        alpha: 0.64 * power,
      });
      return;
    }
    if (!b.cut && f.mode === 'nova') heavenfall(f, t, time);
    if (f.cleave || (f.mode !== 'fan' && f.mode !== 'barrage')) return;
    const age = b.cut ? (38 - b.cut) * 0.23 : t;
    const weight = ease(0, 8, age) * (1 - ease(10, 18, age));
    const eye = new V(0.035, 0.009, 0.109).applyMatrix4(rig.bones.head.matrixWorld);
    glint(eye, 0.011 * weight, 0.102, lilac, weight);
    sprites.push({ kind: 'light', p: eye, color: '#b793ff', size: 0.19, alpha: weight });
    if (!b.cut && weight > 0) {
      const p = rig.bones.chest.getWorldPosition(new V());
      orbitMotes(p, 0.75, time, 27, weight, lilac, false);
    }
  }
  function chargeFlame(f, rig, b, t, time) {
    const release = f.move[0];
    const heat = b.cut
      ? 0.52 * ease(0, 20, 38 - b.cut)
      : ease(1, release - 1, t) * (1 - ease(release, release + 4, t));
    hand.set(0, -0.052, 0.242).applyMatrix4(rig.bones.head.matrixWorld);
    fireSphere(hand, 0.24 * heat, time, heat);
    if ((f.id === 5 ? !b.majesticWave : f.mode !== 'inferno') || b.cut || t < release) return;
    const shot = b.shots.find((s) => s.type === 'majestic' && s.owner === f && s.age < 19);
    if (!shot) return;
    // The breath fans out from the mouth and feeds the moving wall. Break
    // the connection at the source as Madara settles back into his stance.
    const tail = ease(10, 18, t - release);
    if (tail >= 1) return;
    const width = majesticProfile(shot.age).width / meter;
    hand.set(0, -0.052, 0.115).applyMatrix4(rig.bones.head.matrixWorld);
    end.set(shot.x, shot.y, shot.z).divideScalar(meter);
    end.y -= 0.47 * ease(2, 11, shot.age);
    aim.set(shot.vx, 0, shot.vz).normalize();
    lateral.crossVectors(aim, up);
    for (let j = 0; j < 19; j++) {
      const fan = 2 * noise(87 + j * 45) - 1;
      const h = noise(6 + 53 * j) - 0.55;
      for (let i = 0; i <= 16; i++) {
        const u = lerp(tail, 1, i / 16);
        const a = 4.2 * j + 11 * u - time * 0.31;
        ember
          .copy(hand)
          .lerp(end, u)
          .addScaledVector(lateral, u * u * width * (0.42 * fan + 0.035 * sin(a)));
        ember.y += u * (0.092 * sin(a * 1.6) + h * u * 1.26);
        gust
          .copy(up)
          .multiplyScalar(cos(j * 2.4))
          .addScaledVector(lateral, sin(j * 2.4));
        const w = (0.024 + u * 0.176) * (0.8 + 0.2 * sin(a)) * sin((pi * i) / 16);
        pair(
          !i,
          ember,
          gust,
          -w,
          w,
          j % 3 ? lemon : hot,
          0.98 * (1 - tail),
          brass,
          0.73 * (1 - tail),
        );
      }
    }
  }

  function fighter(f, b, time) {
    const rig = rigs[f.id],
      root = rig.root;
    if (f.id === 3 && !b.cut && (f.flight || f.mode === 'reform')) flyingCrows(f, b, time, root);
    if (!root.visible || !f.move || b.cut || b.rewind) sweeps.delete(f);
    const t = f.t + (!b.cut && !b.stop ? time - b.time : 0);
    const grabbing = b.sixPaths && !b.cut && !b.rewind && (f.mode === 'grab' || f.mode === 'throw');
    if (grabbing && f.id === 3 && (root.visible || f.mode === 'throw')) crowAmbush(f, rig, b, t);
    if (!root.visible) return;
    if (grabbing && f.id === 1 && b.spatialKit) staffGate(f, rig, b, t);
    if (grabbing && f.id === 4) chainGrab(f, rig, b, t);
    if (grabbing && f.id === 5) universalPull(f, rig, b, t);
    // Keep target indicators and debris on the impact face. Leave the
    // simulation's locked aim untouched if Whis moves before contact.
    if (b.prism && b.prismKit && f.id !== 1 && f.focusPoint && f.move) {
      const cast = Object.create(f);
      cast.focusPoint = b.prismTarget(f, f.focusPoint);
      if (f.meteors) cast.meteors = f.meteors.map((p) => b.prismTarget(f, p));
      f = cast;
    }
    if (f.id === 2) sasuke(f, rig, b, t, time);
    if (f.id === 4) phaseArts(f, rig, b, t, time);
    if (f.id === 5) limboCast(f, rig, b, t, time);
    if ((f.id === 4 || f.id === 5) && f.mode === 'super') chargeFlame(f, rig, b, t, time);
    if (f.id === 3 && ['barrage', 'super'].includes(f.mode)) {
      const u = ease(0, 7, t) * (1 - ease(f.move[0], f.move[0] + 6, t));
      hand.set(0.042, 0.012, 0.105).applyMatrix4(rig.bones.head.matrixWorld);
      glint(hand, 0.007, 0.096, garnet, u);
      sprites.push({
        kind: 'light',
        p: hand.clone(),
        color: '#ff1b09',
        size: 0.185,
        alpha: u * 0.91,
      });
    }
    if (f.illusion && !b.cut) {
      const age = ILLUSION_TICKS - f.illusion;
      const fade = ease(-1, 6, age) * ease(0, 18, f.illusion);
      centre.copy(root.position).y += 1.05;
      for (let i = 0; i < 15; i++) {
        const a = time * 0.07 + i * 2.4;
        offset.copy(centre).addScaledVector(up, 0.82 * sin(i * 7 + time * 0.036));
        offset.x += 0.68 * cos(a);
        offset.z += 0.68 * sin(a);
        glint(offset, 0.012, 0.059, lilac, fade);
      }
      eyeMark(rig.bones.head.getWorldPosition(centre).addScaledVector(up, 0.64), age, fade);
    }
    const cast = f.id === 1 && (f.mode === 'barrage' || f.mode === 'nova');
    if (f.chargeReady && !f.veil && !b.cut && !b.rewind) {
      const age = f.chargeReady - 1 + (b.stop ? 0 : time - b.time);
      charging(f, root, age, time, true);
    } else if (f.mode === 'charge') charging(f, root, t, time, false);
    if (f.id && f.chakraRush && t < 12) {
      centre.copy(root.position).y += 0.82;
      chargeRings(centre, t, f.id === 1, true);
    }
    if (!f.id && (f.mode === 'grab' || f.mode === 'throw')) grabBlade(f, rig, b, t);
    if (f.id === 1) {
      if (b.timeKit && f.mode === 'fan' && !b.cut && !b.rewind)
        whisFocus(rig, ease(0, 7, t) * (1 - ease(10, 21, t)), false, t * 0.11);
      if (b.timeKit && b.rewind?.mini) {
        const u = (b.rewind.t + time - b.time) / b.rewind.duration;
        whisFocus(rig, 1 - ease(0.72, 1, u), true, rewindPhase(u));
      }
      if (!b.timeKit && f.barrier > 0 && !b.cut) {
        // Pulse the shell on Whis, even when several projectiles connect
        // together. The individual sparks stay at their impact points.
        const impact = b.fx.findLast((e) => e.barrierHit);
        const pulse = impact ? 1 - ease(0, 7, time - impact.born) : 0;
        divineShell(root.position, f.barrier, time, pulse);
      }
      if (!f.suppressed && (f.dodge > 0 || f.mode === 'guard')) instinct(root, f, time);
      if (f.mode === 'riposte' && !b.cut && !b.rewind) instinctPalm(f, rig, b, t);
      if (cast) staffCast(f, rig, b, t, time);
    }
    const special = !cast && f.id !== 3 && specials.includes(f.mode) && !!f.move;
    const flashCombo = !f.id && f.mode === 'barrage';
    const powered = special && t < f.move[1] + 9 && (!flashCombo || b.cut || f.slice === 3);
    if (powered || f.mode === 'dash' || (!f.id && f.mode === 'step' && t < 15)) {
      const heat = powered
        ? b.cut
          ? ease(0, 26, 38 - b.cut)
          : 1 - ease(f.move[1], f.move[1] + 9, t)
        : f.chakraRush
          ? 1
          : 0.48;
      aura(
        root,
        heat * (f.id ? 1 : 0.61),
        time,
        [0xffb007, 0x50e7ff, 0xb073ff, 0xff3a15, 0xff9343, 0xcabaff][f.id],
        f.chakraRush ? f : null,
      );
    }
    if (f.id < 2 && special && (!flashCombo || b.cut || f.slice === 3)) {
      const charging = b.cut > 0;
      const u = charging ? (38 - b.cut + time - b.time) / 38 : 1;
      const fade = 1 - ease(f.move[1] + 1, f.move[1] + 10, t);
      const gold = flashCombo && charging;
      if (f.id) {
        hand.set(0, 0.98, 0).applyMatrix4(rig.staff.matrixWorld);
        if (charging)
          hand.lerp(rig.bones.handL.getWorldPosition(aim), 0.85 * (1 - ease(0.77, 1, u)));
      } else {
        hand.set(0, -0.094, 0.016).applyMatrix4(rig.bones.handR.matrixWorld);
        hand.add(
          point
            .set(0, charging ? -0.04 : 0.056, charging ? 0.055 : 0.107)
            .applyQuaternion(root.quaternion),
        );
        if (charging) {
          const gather = 1 - ease(0.47, 0.79, u);
          hand.lerp(rig.bones.handL.getWorldPosition(aim), gather * 0.41);
        }
      }
      // On the attack close-up the camera can pass to the far side of
      // the target. Push the vortex just clear of the coat's depth surface.
      if (!f.id && (b.impactSide || (flashCombo && f.slice === 3)) && b.stop) {
        aim.subVectors(camera.position, hand).normalize();
        hand.addScaledVector(aim, 0.14 + (b.impactSide ? 0.11 * ease(2, 15, 26 - b.stop) : 0));
      }
      const scale =
        (0.96 + 0.04 * sin(time * 0.59)) *
        (charging ? (gold ? 0.82 : 0.61) : flashCombo ? 1.12 : 1);
      const struck = !charging && b.stop && b.beat?.attacker === f.id && !b.beat?.guard;
      const surge = struck ? (b.impactSide ? 1 - ease(7, 19, b.stop) : 1 - ease(6, 12, b.stop)) : 0;
      launchOrb(
        hand,
        (gold ? 0.102 : f.mode === 'nova' ? 0.252 : 0.176) *
          ease(0.04, 0.68, u) *
          fade *
          scale *
          (1 + surge * 0.28),
        time,
        gold,
        fade,
        true,
        !!f.id,
        surge,
      );
      if (struck && !f.id) {
        const elapsed = time - b.beat.at;
        const delay = b.impactSide ? 17 : 4;
        if (elapsed > delay)
          sprites.push({
            kind: 'detonate',
            p: hand.clone(),
            elapsed: elapsed - delay,
            close: !!b.impactSide,
          });
      }
      if (charging) {
        sprites.push({
          kind: 'charge',
          p: hand.clone(),
          color: gold ? '#ffaf13' : '#2dceff',
          u,
        });
      }
    } else if ((f.id !== 1 || f.suppressed) && guarding(f)) {
      const bubble = shield(root.position, 0.81, 0.98, 0x28d8ff);
      bubble.position.y += 1;
      bubble.scale.y = 1.04;
    } else if (f.mark) {
      sprites.push({
        kind: 'mark',
        p: rig.bones.head.getWorldPosition(new V()).addScaledVector(up, f.id ? 0.58 : 0.42),
      });
    }
    if (
      !cast &&
      !(f.id && f.mode === 'step') &&
      !(f.id === 4 && ['heavy', 'absorb'].includes(f.mode)) &&
      f.move &&
      !ranged.includes(f.mode) &&
      ![
        'kirin',
        'amaterasu',
        'susanoo',
        'planet',
        'burial',
        'fireball',
        'inferno',
        'prison',
        'snare',
        'pull',
        'repulse',
        'riposte',
        'grab',
        'throw',
      ].includes(f.mode) &&
      f.mode !== 'super' &&
      f.mode !== 'nova' &&
      !b.cut
    ) {
      const t0 = f.mode === 'chain' && f.slice ? f.move[1] : f.contactTick;
      if (f.mode === 'tag') {
        const heat = ease(-3, -0.15, t - t0) * (1 - ease(0.1, 3.5, t - t0));
        if (heat > 0.001) {
          contactPoint(rig, 'tag', hand);
          glint(hand, 0.017, 0.106, lemon, heat);
          sprites.push({
            kind: 'light',
            p: hand.clone(),
            color: '#ffb30c',
            size: 0.24,
            alpha: 0.78 * heat,
          });
        }
      } else if (b.staffBranch?.(f)) {
        if (!b.rewind && !b.staffRecall) staffArc(f, rig, t);
      } else if (
        b.spatialRecall &&
        f.id === 1 &&
        f.mode === 'chain' &&
        f.route !== 'air' &&
        (f.stage === 0 || f.stage === 2)
      ) {
        if (!b.rewind) echoChops(f, rig, t);
      } else if (!(flashCombo && f.slice === 3)) weaponSweep(f, rig, t - t0, time);
    }
  }

  function bladeObject() {
    return take('kunai', () => {
      const copy = rigs[0].kunai.clone();
      copy.traverse((m) => {
        if (m.name === 'Cast shadow') m.visible = false;
      });
      return copy;
    });
  }
  const bladeFrustum = new T.Frustum();
  const viewProjection = new T.Matrix4();
  const markerBounds = new T.Sphere(new V(), 0.85);
  const drawnBlades = new Set();
  // Project the same interpolated position as the flying weapon itself.
  function bladeScreen(target, sub) {
    centre.set(
      (target.x + (target.vx ?? 0) * sub) / meter,
      target.y == null ? 0.21 : (target.y + (target.vy ?? 0) * sub) / meter,
      (target.z + (target.vz ?? 0) * sub) / meter,
    );
    return project(centre);
  }
  // Separate radii also let both commands point at one blade. Keep a
  // readable silhouette at the far edge of the arena and over bright paving.
  function swapRing(target, rival, sub, time) {
    if (!target) return;
    const screen = bladeScreen(target, sub);
    if (!screen) return;
    const marker = take(
      'swap preview',
      () =>
        new T.Mesh(
          sigilPlane,
          new T.ShaderMaterial({
            transparent: true,
            depthTest: false,
            depthWrite: false,
            uniforms: { rival: { value: false }, phase: { value: 0 } },
            vertexShader: `
        varying vec2 xy;
        void main(){
          xy=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
            fragmentShader: `
        uniform bool rival;
        uniform float phase;
        varying vec2 xy;
        void main(){
          float r=length(xy);
          float px=clamp(fwidth(r),.005,.08);
          float arc=abs(r-.76)-.045;
          float spokes=min(abs(xy.x),abs(xy.y));
          float point=max(.48-r+spokes*1.63,r-.76);
          float d=rival ? max(arc,.18-spokes) : min(arc,point);
          float shine=pow(max(0.,dot(xy,vec2(cos(phase),sin(phase)))),5.);
          vec3 tint=rival ? vec3(.64,.17,1.) : vec3(.85,.69,1.);
          float stroke=1.-smoothstep(0.,px,d);
          float opacity=1.-smoothstep(.048,.05+px,d);
          vec3 color=mix(vec3(.069,.015,.14),tint+shine,stroke);
          gl_FragColor=vec4(color,.96*opacity);
          #include <colorspace_fragment>
        }`,
          }),
        ),
    );
    marker.name = rival ? 'Rival swap' : 'Self swap';
    marker.position.copy(centre);
    marker.quaternion.copy(camera.quaternion);
    const size = min(33, max(18, 0.32 * screen.k)) / screen.k;
    marker.scale.setScalar(size * (rival ? 1.42 : 1));
    marker.renderOrder = 12;
    marker.material.uniforms.rival.value = rival;
    marker.material.uniforms.phase.value = 0.084 * time * (rival ? -1 : 1);
  }
  // The reusable stamp echoes the four points of the palm seal. Dark ink
  // keeps it legible on sunlit ground while the gold moves over the relief.
  function sealMesh() {
    const mesh = new T.Mesh(
      sigilPlane,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { phase: { value: 0 }, stamp: { value: 0 } },
        vertexShader: `
          varying vec2 v;
          void main(){
            v=position.xy;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader: `
          varying vec2 v;
          uniform float phase,stamp;
          void main(){
            float r=length(v);
            float px=clamp(.65*fwidth(r),.001,.036);
            float a=atan(v.y,v.x+.00001);
            float x=min(abs(v.x),abs(v.y)), y=max(abs(v.x),abs(v.y));
            // Four tapered brush arcs. The smaller streaks break off like
            // dry ink at the end of each stroke.
            float turn=fract(a*.63662+.5);
            float edge=r-.744-.032*turn-.004*sin(59.*a);
            float rim=max(abs(edge)-.056*(1.-turn),.078-x);
            float trim=max(abs(r-.843+.019*turn)-.008,.198-x);
            float spear=max(abs(y+.84*x-.54)-.096+.22*x,x-.247);
            float stone=abs(y-.735)+x-.103;
            float core=abs(x+y-.199)-.041;
            float d=min(min(rim,trim),min(core,min(stone,spear)));
            float ink=1.-smoothstep(.016-px,.028+px,d);
            float gold=1.-smoothstep(-px,px,d);
            float glint=pow(max(0.,cos(a*2.-phase)),12.);
            float sparks=1.-smoothstep(.02,.076,abs(x+y-.048));
            float wave=exp(-55.*abs(r-.95+.73*stamp))*stamp;
            float halo=(.24+.34*glint+.35*stamp)*exp(-16.*abs(edge));
            vec3 hue=mix(vec3(1.,.25,.002),vec3(1.,.91,.092),.5+.5*cos(a*4.+phase));
            vec3 col=mix(vec3(.065,.009,.004),hue,gold);
            float flash=gold*(.54*glint+.42*stamp);
            float accent=clamp(max(flash,sparks)+wave,0.,1.);
            col=mix(mix(vec3(1.,.48,.003),col,ink),vec3(1.,1.,.69),accent);
            float coverage=max(max(.95*ink,sparks),halo+.57*wave);
            gl_FragColor=vec4(col,min(1.,coverage)*(1.-smoothstep(.94,1.,r)));
            #include <colorspace_fragment>
          }`,
      }),
    );
    mesh.name = 'Flying Raijin ground seal';
    mesh.renderOrder = 4;
    return mesh;
  }
  function groundSeal(seal, time) {
    const age = max(0, time - seal.born);
    const stamp = 1 - ease(0, 21, age);
    const pulse = 0.5 + 0.5 * sin(age * 0.084);
    const mesh = take('groundSeal', sealMesh);
    mesh.position.set(seal.x / meter, 0.025, seal.z / meter);
    mesh.rotation.x = -pi * 0.5;
    mesh.scale.setScalar(0.94 + 0.19 * stamp);
    mesh.material.uniforms.phase.value = age * 0.051;
    mesh.material.uniforms.stamp.value = stamp;
    // The floating gold motes stay visible when looking low across the floor.
    for (let i = 0; i < 12; i++) {
      const angle = i * 2.4 + age * 0.022;
      const u = (noise(i + 5) + age * 0.017) % 1;
      const r = 0.62 - 0.18 * u + 0.16 * stamp;
      offset.set(r * cos(angle), u * (0.52 + 0.85 * stamp), r * sin(angle)).add(mesh.position);
      glint(offset, 0.011 + stamp * 0.01, 0.045 + stamp * 0.12, goldEdge, sin(pi * u));
    }
    glint(mesh.position, 0.037, 0.18 + 0.06 * pulse + 0.61 * stamp, lemon, 0.96);
    sprites.push({
      kind: 'light',
      p: mesh.position.clone(),
      color: '#ffb310',
      size: 0.56 + 0.84 * stamp,
      alpha: 0.25 + 0.09 * pulse + 0.5 * stamp,
    });
  }
  function plantedBlades(anchors, time) {
    if (!anchors?.length) return;
    bladeFrustum.setFromProjectionMatrix(
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    drawnBlades.clear();
    // Reserve space for attack trails in the shared strip buffer even if
    // every throw in a long match is still on the field.
    const sparks = min(8, Math.floor(384 / anchors.length));
    for (let i = anchors.length - 1; i >= 0; i--) {
      const a = anchors[i];
      markerBounds.center.set(a.x / meter, 0.22, a.z / meter);
      if (!bladeFrustum.intersectsSphere(markerBounds)) continue;
      // Identical landings share one mesh and glow. Do not merge targets.
      const star = a.owner?.id === 2;
      const key = (star ? 'star' : 'kunai') + a.x + ',' + a.z;
      if (drawnBlades.has(key)) continue;
      drawnBlades.add(key);
      if (star) groundedStar(a, time);
      else if (rigs[0]?.kunai) plantedBlade(a, time, sparks);
    }
  }
  function plantedBlade(a, time, sparks) {
    const blade = bladeObject();
    const fade = ease(0, 21, a.life ?? 21);
    const entry = 1 - ease(0, 16, time - a.born);
    const angle = a.x * 0.03 + a.z * 0.014;
    const pulse = 0.5 + 0.5 * sin(time * 0.088 + angle);
    const scale = (1.14 + 0.14 * entry) * (0.75 + 0.25 * fade);
    axial.set(0.33 * cos(angle), -1, 0.33 * sin(angle)).normalize();
    centre.set(a.x / meter, 0.036, a.z / meter);
    blade.position.copy(centre).addScaledVector(axial, -0.218 * scale);
    blade.quaternion.setFromUnitVectors(up, axial);
    blade.rotateY(0.62 * angle);
    blade.scale.setScalar(scale);
    sigil(
      centre,
      0.422 + entry * 0.148,
      0,
      0.019 * time + angle,
      fade * (0.82 + 0.18 * pulse),
      entry,
    );
    const tip = centre.clone().addScaledVector(axial, -0.365 * scale);
    sprites.push({
      kind: 'light',
      p: tip,
      color: '#ffab08',
      size: 0.255,
      alpha: fade * (0.57 + 0.19 * pulse),
    });
    sprites.push({
      kind: 'light',
      p: centre.clone(),
      color: '#ffae11',
      size: 0.54,
      alpha: fade * (0.31 + 0.33 * entry),
    });
    glint(tip, 0.012, 0.08 + 0.098 * pulse, lemon, fade);
    for (let j = 0; j < sparks; j++) {
      const d = (noise(j + angle) + time * (0.016 + 0.011 * noise(j))) % 1;
      const radius = 0.27 * (1 - 0.6 * d);
      const v = angle + j * 2.4 + time * 0.039;
      offset.set(cos(v) * radius, 0.55 * d, sin(v) * radius).add(centre);
      glint(offset, 0.008, 0.034 + entry * 0.057, goldEdge, fade * sin(pi * d));
    }
  }
  // This is the visual handoff from the right wrist to the opponent's
  // chest. It never spawns a second hit, mark or usable ground blade.
  // The two mouths of the same fold use one phase clock. The inner sky
  // streams in opposite directions while the outer gold dial holds steady.
  function makeStaffGate() {
    const glass = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: { phase: { value: 0 }, polarity: { value: 1 }, strength: { value: 1 } },
      vertexShader: `
        varying vec2 dial;
        void main() {
          dial = position.xy * 1.33;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 dial;
        uniform float phase, polarity, strength;
        float ink(float d, float width) {
          float px = max(.001,fwidth(d)*.63);
          return 1.-smoothstep(width-px,width+px,abs(d));
        }
        void main() {
          float r = length(dial);
          float a = atan(dial.y,dial.x+.00001);
          float v = a + polarity * (.103*phase + 3.5*r);
          float curl = .5+.5*cos(4.*v+1.6*sin(3.*v-3.7*r));
          float spin = .5+.5*cos(11.*v-4.*r+.19*phase);
          float edge = smoothstep(.12,1.,r);
          vec3 sky = vec3(.008,.002,.048) + edge *
            (vec3(.036,.082,.42)*curl + vec3(.14,.026,.29)*spin*curl);
          // A thin band of stars is drawn into the vanishing point.
          float sector = (a/6.2831853+.5)*76.;
          float seed = fract(sin(floor(sector)*7.753)*486.9);
          vec2 star = vec2((fract(sector)-.5)*r*3.,fract(r-seed+polarity*phase*.047)-.5);
          sky += vec3(.7,.92,1.)*edge*(1.-smoothstep(.008,.054,length(star)))*step(.32,seed);
          float rim = r-.879;
          float arc = smoothstep(-.34,-.08,cos(3.*a-phase*.135));
          float lines = ink(rim,.024) + .87*ink(r-.948,.007) +
            arc*ink(r-.817,.008) + .64*ink(r-.69-.058*curl,.004)*spin;
          float dialAngle = a + phase*.016;
          float jewel = abs(r-1.026) + 1.7*abs(sin(4.*dialAngle))*.25;
          float gold = (1.-smoothstep(.037,.051,jewel)) +
            ink(r-1.025,.008)*smoothstep(.065,.22,abs(sin(4.*dialAngle)));
          float glow = exp(-abs(rim)*12.);
          float body = 1.-smoothstep(.868,.897,r);
          vec3 tint = mix(vec3(.03,.63,1.2),sky,body);
          tint += vec3(.026,.51,.98)*glow + vec3(1.6,2.3,2.8)*lines;
          tint = mix(tint,vec3(2.3,1.49,.51),clamp(gold,0.,1.));
          gl_FragColor = vec4(tint, strength*min(1.,body+glow+.87*lines+gold));
          #include <colorspace_fragment>
        }`,
    });
    glass.forceSinglePass = true;
    const gate = new T.Mesh(new T.PlaneGeometry(2, 2), glass);
    gate.renderOrder = 4;
    return gate;
  }
  // Three.js starts its cylinder at +Z. With six sides the panel normals
  // land on k * pi/3, exactly matching the apothem used by collision.
  function makePrism() {
    const material = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        phase: { value: 0 },
        strength: { value: 1 },
        surge: { value: 0 },
        contact: { value: new T.Vector3() },
        pulse: { value: 1 },
        iris: { value: new T.Vector4() },
        irisAxis: { value: new T.Vector2() },
      },
      vertexShader: `
        varying vec2 panel;
        varying vec3 world;
        void main() {
          panel = vec2(uv.x * 6., uv.y);
          world = (modelMatrix * vec4(position, 1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
        }`,
      fragmentShader: `
        varying vec2 panel;
        varying vec3 world;
        uniform float phase, strength, surge, pulse;
        uniform vec3 contact;
        uniform vec4 iris;
        uniform vec2 irisAxis;
        float stroke(float dist, float width) {
          float px = clamp(fwidth(dist)*.65,.0007,.03);
          return 1.-smoothstep(width-px,width+px,abs(dist));
        }
        void main() {
          float x = abs(fract(panel.x)-.5);
          float y = abs(panel.y-.5);
          float post = .5-x, rim = .5-y;
          float wave = .5+.5*cos(6.2831853*panel.x-phase*3.);
          float tide = panel.y+.05*wave;
          // Narrow cut-glass bevels flank each joint. The pair of gold
          // diamonds echoes the floating jewels on the staff gate.
          float jewel = x*1.38+abs(rim-.069);
          float crest = stroke(jewel-.059,.004)+1.-smoothstep(.022,.029,jewel);
          float gilt = max(crest, stroke(rim-.069,.003)*smoothstep(.05,.08,x));
          gilt += stroke(post-.033,.003)*smoothstep(.32,.49,y);
          float lattice = stroke(post,.007)+stroke(rim-.01,.006)+
            stroke(rim-.032,.002)*smoothstep(.03,.13,x);
          float flank = post-.022-.28*rim;
          float facet = 1.-smoothstep(-.016,.071,flank);
          float fold = stroke(flank,.0018)*(1.-smoothstep(.23,.48,rim));
          float edgelight = exp(-rim*16.)+exp(-post*27.);
          float sheen = pow(.5+.5*cos(tide*6.2831853-phase*2.2),13.);
          float sweep = smoothstep(.955,.998,cos(panel.x*2.0944-phase*4.+panel.y*.7));
          float d = distance(world, contact);
          float wavefront = d-pulse*2.3;
          float impact = (stroke(wavefront,.019)+.56*stroke(wavefront+.19,.007)
            +exp(-abs(wavefront)*5.)+.76*exp(-d*1.9))*(1.-pulse);
          vec3 glass = mix(vec3(.24,.1,.89), vec3(.038,.84,1.16),
            clamp(.67*panel.y+.24*wave+.34*sheen,0.,1.));
          glass += vec3(.2,.38,.45)*(edgelight+.23*facet+.5*sweep);
          glass = mix(glass,vec3(1.2,1.93,2.5),clamp(lattice+fold+impact,0.,1.));
          glass = mix(glass,vec3(1.67,.88,.19),min(1.,gilt));
          // Near panels are a veil. Keep both silhouettes and hit sparks
          // legible even when the eye is just outside the enclosure.
          float veil = gl_FrontFacing ? .27 : 1.;
          float alpha = (.105+.1*sheen+.075*sweep+.11*facet+.24*edgelight+.21*surge)*veil;
          alpha += (lattice+gilt+.45*fold)*(.23+.68*veil)+impact*.87;
          // Cut a small aperture in the actual glass, including its lattice.
          // An offset on the adjoining face lets a shot enter at a corner.
          if (iris.w > .001) {
            vec3 p = world - iris.xyz;
            float edge = length(p) - iris.w;
            float turn = atan(p.y, dot(p.xz, vec2(-irisAxis.y,irisAxis.x))+.00001);
            float blades = cos(6.*(turn - phase*1.92) + 5.*edge);
            float giltArc = stroke(edge-.095,.013) * smoothstep(-.4,.1,blades);
            float jewel = stroke(edge-.132,.024) * smoothstep(.88,.997,blades);
            float lip = stroke(edge,.026) + .38*exp(-abs(edge)*13.);
            float gleam = smoothstep(.0,.12,iris.w);
            float opening = smoothstep(-.035,.002,edge);
            glass = mix(glass,vec3(.46,1.57,2.1),min(lip,1.)*gleam);
            glass = mix(glass,vec3(2.9,1.45,.34),min(1.,giltArc+jewel)*gleam);
            alpha = alpha*opening + (lip+giltArc+jewel)*gleam;
          }
          gl_FragColor = vec4(glass,strength*min(1.,alpha));
          #include <colorspace_fragment>
        }`,
    });
    material.forceSinglePass = true;
    const r = 2 / sqrt(3);
    const mesh = new T.Mesh(new T.CylinderGeometry(r, r, 1, 6, 1, true), material);
    mesh.name = 'Divine Prism';
    mesh.renderOrder = 3;
    return mesh;
  }

  function divinePrism(b, time) {
    const cage = b.prism;
    const sub = b.stop || b.rewind ? 0 : time - b.time;
    const t = cage.age + sub;
    const left = cage.life - sub;
    const r = cage.radius / meter;
    const fade = ease(0, 10, left);
    const rise = ease(-2, 10, t);
    const h = 2.63 * (1 - (1 - rise) ** 2) + 0.32 * sin(rise * pi) + 0.41 * (1 - fade);
    const wall = take('prism', makePrism);
    wall.scale.set(r, h, r);
    wall.position.set(cage.x / meter, h / 2, cage.z / meter);
    const uniforms = wall.material.uniforms;
    uniforms.phase.value = t * 0.04;
    uniforms.strength.value = fade;
    uniforms.surge.value = 1 - ease(5, 18, t) + 1 - fade;
    const hit = b.fx.findLast((e) => e.type === 'prismHit' && e.t <= t);
    uniforms.pulse.value = hit ? clamp((hit.t + sub) / hit.life, 0, 1) : 1;
    if (hit) uniforms.contact.value.set(hit.x, hit.y, hit.z).divideScalar(meter);
    const port = b.fx.findLast((e) => e.type === 'prismPort' && e.t >= e.lead && e.t <= t);
    if (port) {
      const age = port.t + sub;
      const size = port.size * ease(port.lead, port.lead + 4, age) *
        (1 - ease(port.life - 9, port.life, age));
      uniforms.iris.value.set(port.x / meter, port.y / meter, port.z / meter, size);
      uniforms.irisAxis.value.set(port.wallX, port.wallZ);
    } else uniforms.iris.value.w = 0;
    // Paint the footprint in the same ribbon batch as the other glints.
    for (let i = 0; i <= 6; i++) {
      const a = ((i + 0.5) * pi) / 3;
      tangent.set(cos(a), 0, sin(a));
      offset.copy(wall.position).addScaledVector(tangent, (r * 2) / sqrt(3));
      offset.y = 0.034;
      pair(!i, offset, tangent, -0.42, 0, lilac, 0, aqua, fade * 0.52);
    }
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) * pi) / 3;
      tangent.set(cos(a), 0, sin(a));
      offset.copy(wall.position).addScaledVector(tangent, (r * 2) / sqrt(3));
      offset.y = h;
      const light = 0.55 + 0.33 * sin(i + t * 0.09) + uniforms.surge.value;
      glint(offset, 0.035, 0.19 + 0.19 * light, goldEdge, fade * min(1, light));
      for (let j = 0; j < 5; j++) {
        const u = (t * 0.022 + i * 0.31 + j * 0.62) % 1;
        const spread = 0.08 + 0.75 * (1 - fade);
        tip.copy(offset).addScaledVector(tangent, spread * cos(13 * j + 3 * u));
        tip.y = u * h;
        glint(tip, 0.011, 0.046 + 0.105 * (1 - fade), aqua, sin(pi * u) * fade);
      }
    }
  }

  function prismDeflect(e, p, u) {
    // The hex seal is flush with the struck panel. Return six splinters
    // toward the attacker so even an edge-on block has a clear cue.
    normal.set(e.wallX, 0, e.wallZ);
    if (e.outside) normal.negate();
    lateral.crossVectors(up, normal);
    const fade = 1 - ease(0.15, 1, u);
    const reach = 1 - (1 - u) ** 3;
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i <= 6; i++) {
        const a = i * pi / 3;
        tangent.copy(lateral).multiplyScalar(cos(a)).addScaledVector(up, sin(a));
        offset.copy(p).addScaledVector(tangent, 0.09 + 0.79 * reach + j * 0.094);
        pair(!i, offset, tangent, j ? -0.02 : -0.12, 0.01, aqua, 0, j ? goldEdge : hot, fade);
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = i * pi / 6;
      const r = (0.48 + 0.51 * noise(i + 17)) * reach;
      offset.copy(p).addScaledVector(lateral, cos(a) * r)
        .addScaledVector(normal, -reach * (i % 2 ? 0.7 : 1.24));
      offset.y += sin(a) * r - 0.48 * u * u;
      glint(offset, 0.032 * fade, 0.18 * fade, i % 2 ? aqua : goldEdge, fade);
    }
    glint(p, 0.11, 0.85, hot, fade);
    sprites.push({ kind: 'light', p, color: '#70ecff', alpha: fade, size: 1.38 });
  }

  function whisFocus(rig, fade, clock, phase) {
    if (fade < 0.01) return;
    const orb = new V(0, 0.98, 0).applyMatrix4(rig.staff.matrixWorld);
    glint(orb, 0.035, 0.49, clock ? jade : aqua, fade);
    sprites.push({
      kind: 'light',
      p: orb,
      color: clock ? '#31ffcf' : '#48ddff',
      size: 1.12,
      alpha: fade * 0.79,
    });
    sigil(orb, 0.21 + 0.17 * fade, clock ? 2 : 1, phase, fade, 0.82, true);
  }

  // The two directional strings strike with different limbs. Select the
  // same point for the trail and the impact, even during a two-hit link.
  function staffEdge(mode, route, stage, slice) {
    if (mode !== 'chain') {
      if (mode === 'cross' && route === 'down') return 'kick';
      if (mode === 'finish' && route === 'up') return 'jab';
      return mode;
    }
    if (stage === 3) return 'finish';
    if (route === 'up') {
      if (stage === 1) return slice ? 'jab' : 'cross';
      return slice ? 'kick' : 'jab';
    }
    return (stage === 1) !== !!slice ? 'kick' : 'cross';
  }

  function staffArc(f, rig, t) {
    const chain = f.mode === 'chain';
    const high = f.route === 'up';
    const slice = chain && !f.finisher && t >= 8;
    const dt = t - (slice ? 9 : f.contactTick);
    const fade = ease(-3.5, -0.6, dt) * (1 - ease(0.1, 4, dt));
    if (!fade) return;
    const move = staffEdge(f.mode, f.route, f.stage, slice);
    const sweep = !high && !(chain && (f.finisher || (f.stage !== 1 && !slice)));
    const radius = f.finisher ? 1.46 : move === 'jab' ? 0.79 : 1.08;
    contactPoint(rig, move, hand);
    forward.set(0, 0, 1).applyQuaternion(rig.root.quaternion);
    lateral.set(1, 0, 0).applyQuaternion(rig.root.quaternion);
    if (sweep) tangent.copy(lateral).multiplyScalar(move === 'kick' ? 1 : -1);
    else tangent.copy(up).multiplyScalar(high ? 1 : -1);
    // A tapering crescent with parallel wisps, almost horizontal on a
    // trip and crossing the full height of the body on the uppercut.
    const tint = high ? aqua : lilac;
    for (let j = 0; j < 3; j++) {
      const r = radius * (1 - j * 0.1);
      for (let i = 0; i <= 26; i++) {
        const v = i / 26;
        const a = (sweep ? 2.45 : 1.83) * v + j * 0.08;
        const edge = sin(v * pi);
        normal.copy(forward).multiplyScalar(cos(a)).addScaledVector(tangent, -sin(a));
        offset.copy(hand).addScaledVector(forward, 0.12 - radius).addScaledVector(normal, r);
        if (sweep) offset.y += (0.13 + 0.07 * j) * edge;
        else offset.addScaledVector(lateral, (slice ? -1 : 1) * edge * (0.16 + 0.08 * j));
        offset.y = max(0.035, offset.y);
        const w = (j ? 0.036 : 0.18) * r * edge * (1 - 0.6 * v);
        pair(!i, offset, normal, -w, 0, tint, 0, j === 1 ? goldEdge : hot, fade * edge);
        if (i === 6 + 4 * j) glint(offset, 0.015, 0.102, tint, fade);
      }
    }
    glint(hand, 0.029, 0.27, tint, fade);
  }

  // A corkscrew rises with the launch, while a low sweep skates
  // outward over the tiles. Keep both anchored to the hit in world space.
  function staffWake(p, high, finish, age) {
    const u = age / (finish ? 15 : 9);
    if (u < 0 || u >= 1) return;
    const fade = 1 - ease(0.24, 1, u);
    const travel = 1 - (1 - u) ** 2;
    const reach = finish ? 1.64 : 1;
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i <= 32; i++) {
        const v = i / 32;
        const q = (0.33 + 0.67 * travel) * v;
        const a = j * tau / 3 + (high ? 4.65 * q : 1.86 * v) + travel;
        const dy = high ? reach * (q * 1.72 + u * 0.65) - 0.55 : 0;
        const radius = high ? 0.35 + 0.24 * reach * sin(q * pi) : reach * (0.38 + 1.15 * travel);
        tangent.set(cos(a), 0, sin(a));
        offset.copy(p).addScaledVector(tangent, radius);
        offset.y = high ? max(0.04, p.y + dy) : 0.049 + 0.07 * sin(v * pi);
        const width = sin(v * pi) * reach;
        pair(!i, offset, tangent, -0.137 * width, 0, high ? aqua : lilac, 0, hot, fade * min(1, width));
        if (i % 8 === 6) glint(offset, 0.023, 0.18 * reach, j ? goldEdge : hot, fade);
      }
    }
    if (!finish || high) return;
    // Fractured points kick up only at the actual landing, not the
    // descending staff hit. They retract as the ring clears the victim.
    for (let i = 0; i < 16; i++) {
      const a = i * tau / 16;
      tangent.set(cos(a), 0, sin(a));
      lateral.crossVectors(up, tangent);
      offset.copy(p).addScaledVector(tangent, 0.22 + travel * 0.68);
      offset.y = 0.035;
      const h = (0.33 + 0.75 * noise(i + 73)) * fade;
      pair(true, offset, lateral, -0.11, 0.11, lilac, 0.22, aqua, 0.22);
      offset.addScaledVector(tangent, 0.34).y += h * 0.42;
      pair(false, offset, lateral, -0.055, 0.055, lilac, fade, hot, fade);
      offset.addScaledVector(tangent, 0.56 * h).y += h * 0.58;
      pair(false, offset, lateral, 0, 0, hot, fade);
    }
  }

  // The cut lives in the plane of Whis's knife hand. Lead with the
  // actual edge of the palm, then peel two progressively finer echoes
  // away from its arc. Derive all three from pose time so hit-stop and
  // rollback can resample the same frame without retaining a stale path.
  function echoChops(f, rig, t) {
    if (t < 3 || t > 14) return;
    hand.set(0, -0.1, -0.045).applyMatrix4(rig.bones.handR.matrixWorld);
    forward.set(0, 0, 1).applyQuaternion(rig.root.quaternion);
    for (const reverse of [false, true]) {
      const dt = t - (reverse ? 9 : 6);
      const strength = ease(-3, -0.4, dt) * (1 - ease(0.1, 3.6, dt));
      if (!strength) continue;
      tangent.set(0.71, f.stage === 0 ? -0.71 : 0.71, 0).applyQuaternion(rig.root.quaternion);
      if (reverse) tangent.negate();
      lateral.crossVectors(forward, tangent).normalize();
      for (let j = 0; j < 3; j++) {
        const fade = strength * (j ? 0.54 - j * 0.11 : 1);
        const tint = j === 2 ? lilac : j ? jade : aqua;
        for (let i = 0; i <= 24; i++) {
          const q = i / 24;
          const a = 1.44 * q + 0.1 * j;
          const arc = sin(pi * q);
          offset
            .copy(hand)
            .addScaledVector(tangent, -sin(a) * (0.82 - 0.09 * j))
            .addScaledVector(forward, (cos(a) - 1) * 0.78 + 0.12 - j * 0.05)
            .addScaledVector(lateral, (reverse ? -1 : 1) * (0.038 + 0.097 * j) * arc);
          normal.copy(forward).multiplyScalar(cos(a)).addScaledVector(tangent, -sin(a));
          const w = (j ? 0.045 : 0.115) * arc * (1 - q * 0.65);
          pair(!i, offset, normal, -w, w * 0.23, tint, 0, j ? tint : hot, arc * fade);
        }
      }
      glint(hand, 0.021, 0.19, reverse ? jade : aqua, strength);
    }
  }

  // An entrance that folds inward and a taller exit that opens on the
  // far side. Keep the centres just behind the victim in camera space.
  function rivalGates(e, from, to, age, directed) {
    camera.getWorldDirection(forward);
    for (const exit of [false, true]) {
      const pole = exit ? -1 : 1;
      const open = exit
        ? ease(0.6, 3, age) * (1 - ease(6, e.life, age))
        : (0.78 + 0.22 * ease(0, 1, age)) * (1 - ease(2, 9, age));
      if (open < 0.01) continue;
      const gate = take('staffGate', makeStaffGate);
      const launch = directed && exit && (e.route === 'up' || e.route === 'down');
      if (launch) {
        // Mouth in the floor under a launcher, overhead on a drop.
        const high = e.route === 'up';
        gate.position.copy(to);
        gate.position.y = high ? 0.045 : to.y + 0.72;
        gate.rotation.x = high ? -pi / 2 : pi / 2;
        gate.scale.setScalar(1.41 * sqrt(open));
      } else {
        gate.position.copy(exit ? to : from).addScaledVector(forward, 0.42);
        gate.quaternion.copy(camera.quaternion);
        gate.rotateY(pole * 0.43);
        gate.rotateX(e.route === 'up' ? 0.24 : e.route === 'down' ? -0.24 : 0);
        gate.scale.set(1.18 * open, 1.55 * sqrt(open), 1);
      }
      const uniforms = gate.material.uniforms;
      uniforms.phase.value = 1.8 * age;
      uniforms.polarity.value = pole;
      uniforms.strength.value = (exit ? 0.69 : 0.88) * min(1, open * 2);
      // Motes fall into the first mouth and stream out of the second.
      for (let i = 0; i < 18; i++) {
        const v = (i * 0.618 + age * 0.084) % 1;
        const a = i * 2.4 + pole * 0.73 * v;
        const d = exit ? v : 1 - v;
        const radius = (0.49 + 0.42 * d) * open;
        if (launch) offset.set(radius * cos(a), radius * sin(a), 1.77 * d);
        else offset.set(radius * cos(a), 1.3 * radius * sin(a), 0.21 + 0.26 * d);
        offset.applyQuaternion(gate.quaternion).add(gate.position);
        const edge = launch && e.route === 'down' ? lilac : aqua;
        glint(offset, 0.014, launch ? 0.22 : i % 4 ? 0.06 : 0.15, i % 4 ? edge : goldEdge, open * sin(v * pi));
      }
    }
    // Three ticks of travel. A pair of thin light trails join the
    // mouths above and below Whis without masking his hand.
    const fade = 1 - ease(3, 7, age);
    if (!fade) return;
    span.subVectors(to, from).normalize();
    normal.crossVectors(span, forward);
    if (normal.lengthSq() < 0.01) normal.copy(up);
    normal.normalize();
    for (const sign of [-1, 1]) {
      for (let i = 0; i <= 24; i++) {
        const v = i / 24;
        const q = v * ease(-1, 3, age);
        const bow = sin(q * pi);
        const w = 0.044 * sin(v * pi);
        offset
          .copy(from)
          .lerp(to, q)
          .addScaledVector(normal, sign * (0.23 + 0.53 * bow));
        pair(!i, offset, normal, -w, w, aqua, 0, hot, fade * sin(v * pi));
      }
    }
  }

  // A single counterclockwise dial travels with the recorded hit pose.
  // Clock ticks disappear into the fighter in the order the hits unwind.
  function rivalRecall(e, from, to, age) {
    const phase = ease(0, e.duration, age);
    const fade = ease(-1, 2, age) * (1 - ease(e.duration, e.life, age));
    const body = rigs[e.targetId].root;
    if (!body.visible || fade < 0.01) return;
    camera.getWorldDirection(forward);
    if (age <= e.duration) centre.copy(body.position).addScaledVector(up, 99 / meter);
    else centre.copy(to);
    centre.addScaledVector(forward, 0.48);
    const radius = (e.stage === 3 ? 1.12 : 0.97) * (0.77 + 0.23 * fade);
    const dial = sigil(centre, radius, 2, 1.29 * phase, 0.96 * fade, 1, true);
    if (dial) dial.rotateY(0.16 * e.dir);
    for (let i = 0; i < 12; i++) {
      const a = (i * pi) / 6 + phase * pi * 0.84;
      const v = (i * 0.618 + phase * 1.8) % 1;
      tangent.set(cos(a), sin(a), 0).applyQuaternion(camera.quaternion);
      offset.copy(centre).addScaledVector(tangent, radius + 0.3 * (1 - v));
      glint(offset, 0.016, i % 3 ? 0.084 : 0.17, i % 3 ? jade : goldEdge, sin(pi * v) * fade);
    }

    const path = e.path;
    if (!path || path.length < 2) return;
    // Sample in the simulation's own reverse order. Keep the trail
    // along the lower edge of the pose, clear of the echoed bodies.
    span.subVectors(to, from).normalize();
    normal.crossVectors(span, forward);
    if (normal.lengthSq() < 0.01) normal.copy(up);
    normal.normalize();
    if (normal.y > 0) normal.negate();
    const head = phase * (path.length - 1);
    function trace(q) {
      const k = min(path.length - 2, Math.floor(q));
      const a = path[k],
        b = path[k + 1];
      offset.set(lerp(a.x, b.x, q - k), lerp(a.y, b.y, q - k) + 99, lerp(a.z, b.z, q - k));
      offset.divideScalar(meter).addScaledVector(normal, 0.44);
    }
    for (let i = 0; i <= 32; i++) {
      const v = i / 32;
      const arch = sin(v * pi);
      trace(v * head);
      pair(!i, offset, normal, -0.058 * arch, 0.012 * arch, jade, 0, hot, arch * fade);
    }
    for (let i = 1; i < 16; i++) {
      const at = (i / 16) * (path.length - 1);
      if (at >= head) break;
      trace(at);
      const alpha = fade * ease(at, at + 1, head);
      const major = i % 4 === 0;
      pair(true, offset, span, -0.008, 0.008, jade, alpha);
      offset.addScaledVector(normal, major ? 0.14 : 0.067);
      pair(false, offset, span, -0.004, 0.004, major ? goldEdge : hot, alpha);
      if (major) glint(offset, 0.012, 0.06, goldEdge, alpha);
    }
  }

  // Both gate mouths stay at the recorded positions, independent of the
  // next attack or a camera turn. A rewind draws the same path as clock ticks.
  function staffTransit(e, from, u, age) {
    const to = new V(e.toX, e.toY, e.toZ).divideScalar(meter);
    const recall = e.type === 'whisRecall';
    const tint = recall ? jade : aqua;
    const advance = rewindPhase(u);
    const slope = e.route === 'up' ? 1 : e.route === 'down' ? -1 : 0;
    camera.getWorldDirection(forward);
    for (const exit of [false, true]) {
      const open = exit ? ease(0, 0.18, u) * (1 - ease(0.51, 1, u)) : 1 - ease(0.13, 0.72, u);
      if (open < 0.01) continue;
      const pole = exit ? -1 : 1;
      centre.copy(exit ? to : from).addScaledVector(forward, exit ? 0.49 : 0.04);
      if (recall) {
        const radius = (e.stage === 3 ? 1.04 : 0.75) * (exit ? 0.82 + 0.18 * advance : open);
        const clock = sigil(centre, radius, 2, advance * 1.12, open * 0.89, 1, true);
        if (clock) clock.rotateY(pole * 0.24);
      } else {
        const gate = take('staffGate', makeStaffGate);
        gate.position.copy(centre);
        gate.quaternion.copy(camera.quaternion);
        gate.rotateY(pole * 0.69);
        gate.rotateX(slope * 0.44);
        gate.scale.set(1.12 * open, 1.32 * sqrt(open), 1);
        const uniforms = gate.material.uniforms;
        uniforms.phase.value = age;
        uniforms.polarity.value = pole;
        uniforms.strength.value = (exit ? 0.63 : 0.85) * min(1, open * 1.9);
      }
      glint(centre, 0.031, 0.48, tint, open);
      orbitMotes(centre, 0.73, age * 2, 14, open, tint, recall);
    }
    span.subVectors(to, from);
    const d = span.length();
    if (d < 0.05) return;
    span.normalize();
    normal.crossVectors(span, forward);
    if (normal.lengthSq() < 0.001) normal.copy(up);
    normal.normalize();
    lateral.crossVectors(span, normal).normalize();
    const glow = 1 - ease(0.15, 0.76, u);
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i <= 26; i++) {
        const q = i / 26;
        const a = j * 2.094 + q * 4.1 + age * 0.25;
        const arch = sin(pi * q);
        const w = (j ? 0.02 : 0.051) * arch;
        offset.copy(from).lerp(to, q);
        offset.y += arch * 0.23 * slope;
        offset.addScaledVector(normal, (0.42 - 0.31 * q) * sin(a));
        offset.addScaledVector(lateral, (0.42 - 0.31 * q) * cos(a));
        pair(!i, offset, normal, -w, w, tint, 0, hot, arch * glow);
        if (recall && !j && i % 2 === 0) {
          tip.copy(from).lerp(to, q).addScaledVector(normal, 0.32);
          glint(tip, 0.012, 0.095, goldEdge, arch * glow);
        }
      }
    }
  }

  function staffGate(f, rig, b, t) {
    const caught = f.mode === 'throw';
    const charge = caught
      ? 1 - ease(39, THROW_TICKS, t)
      : ease(0, GRAB_CONTACT, t) * (1 - ease(10, 19, t));
    if (charge <= 0) return;
    const orb = new V(0, 0.98, 0).applyMatrix4(rig.staff.matrixWorld);
    sprites.push({ kind: 'light', p: orb, color: '#48ddff', size: 1.15, alpha: 0.72 * charge });
    glint(orb, 0.031, 0.46, aqua, charge);
    if (!caught) return;
    const target = opposingBody(b, 1).position;
    for (let exit = 0; exit < 2; exit++) {
      const sign = exit ? -1 : 1;
      const open = exit
        ? ease(15, 24, t) * (1 - ease(39, 45, t))
        : ease(0, 8, t) * (1 - ease(18, 24, t));
      if (open < 0.01) continue;
      const mouth = take('staffGate', makeStaffGate);
      const y = exit ? GATE_HEIGHT / meter : 0.041;
      mouth.position.set(target.x, y, target.z);
      mouth.rotation.x = -Math.PI / 2;
      const size = (exit ? 1.08 : 1.02) * open;
      mouth.scale.setScalar(1.33 * size);
      const uniforms = mouth.material.uniforms;
      uniforms.phase.value = t;
      uniforms.polarity.value = sign;
      uniforms.strength.value = min(1, open * 3);
      // Sweep two arcs of light from the moving staff into the rim.
      const tether = open * (1 - (exit ? ease(25, 35, t) : ease(8, 17, t)));
      const center = new V(),
        axis = new V();
      if (tether > 0.001) {
        for (let side of [-1, 1]) {
          for (let j = 0; j <= 28; j++) {
            const u = j / 28,
              arch = sin(Math.PI * u);
            const angle = sign * (t * 0.21 + u * 1.61);
            center.copy(orb).lerp(mouth.position, u);
            center.x += side * cos(angle) * u * size * 0.88;
            center.z += side * sin(angle) * u * size * 0.88;
            center.y += sign * arch * 0.35;
            axis
              .subVectors(camera.position, center)
              .cross(line.subVectors(center, orb))
              .normalize();
            const w = 0.016 * tether * (0.54 + arch);
            pair(!j, center, axis, -w, w, aqua, tether * 0.91, hot, tether);
          }
        }
      }
      // Stretched motes show the direction of travel through each opening.
      for (let i = 0; i < 27; i++) {
        const u = (i * 0.618 + t * 0.064) % 1,
          angle = 2.4 * i + 0.6 * u;
        const d = size * (0.72 + 0.18 * sin(71 * i));
        center.set(
          target.x + d * cos(angle),
          y + sign * (exit ? u : 1 - u) * (0.65 + 0.42 * cos(i)),
          target.z + d * sin(angle),
        );
        const alpha = sin(Math.PI * u) * open;
        glint(center, 0.009, i % 3 ? 0.055 : 0.145, aqua, alpha);
      }
    }
  }
  function grabBlade(f, rig, b, t) {
    const caught = f.mode === 'throw';
    if ((!caught && t < 6) || t >= 18 || b.cut || b.rewind || !rig.kunai) return;
    const rival = b.p.find((r) => r.id !== f.id);
    const target = b.mirror?.target.id === f.id ? rigs.mirror : rigs[rival.id];
    const axis = f.axis ?? b.axis;
    aim.set(axis.x * f.face, 0, axis.z * f.face);
    const reach = grabReach(f.id) / meter;
    if (
      target?.root.visible &&
      target.bones?.chest &&
      (caught || target.root.position.distanceTo(rig.root.position) <= reach + 0.03)
    ) {
      target.bones.chest.getWorldPosition(centre);
      centre.y += 0.041;
    } else {
      centre.copy(rig.root.position).addScaledVector(aim, reach).y += 1.22;
    }
    // Keep the tip just inside the robe even while the victim recoils.
    centre.addScaledVector(aim, -0.46);
    if (!caught) {
      rig.kunai.getWorldPosition(point);
      point.lerp(centre, min(1, (t - 6) / (GRAB_CONTACT - 6)));
      point.addScaledVector(aim, max(0, t - GRAB_CONTACT) * 0.39);
      bladeWake({ mode: 'shot', age: t - 6 }, t, 1 - ease(14, 18, t));
      return;
    }
    const blade = bladeObject();
    blade.position.copy(centre);
    blade.quaternion.setFromUnitVectors(up, aim);
    blade.rotateY(1.7);
    blade.scale.setScalar(1.29);
    const flare = 1 - ease(0, 8, min(t, 18 - t));
    tip.copy(centre).addScaledVector(aim, -0.17);
    glint(tip, 0.012 + 0.012 * flare, 0.079 + 0.096 * flare, lemon, 1);
    sprites.push({
      kind: 'light',
      p: tip.clone(),
      color: '#ffc010',
      size: 0.27 + 0.17 * flare,
      alpha: 0.41 + 0.51 * flare,
    });
  }

  function bladeWake(s, time, fade = 1) {
    const blade = bladeObject();
    const single = s.mode === 'shot';
    blade.position.copy(point);
    blade.scale.setScalar(1.29 * fade);
    blade.quaternion.setFromUnitVectors(up, aim);
    blade.rotateY(time * 0.17);
    normal.crossVectors(aim, up);
    if (normal.lengthSq() < 0.001) normal.set(1, 0, 0);
    normal.normalize();
    lateral.crossVectors(normal, aim).normalize();
    const length = min(single ? 1.74 : 1.21, ((s.age ?? 0) + 0.25) * 0.27);
    const strength = (single ? 1 : 0.76) * fade;
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i <= 14; i++) {
        const v = i / 14;
        const arc = sin(pi * v);
        const a = time * 0.34 - 4.7 * v + j * 2.1;
        const w = j ? 0.014 * arc : 0.019 * (1 - v) + 0.041 * arc;
        const r = j ? 0.103 * (1 - 0.43 * v) : 0;
        offset
          .copy(point)
          .addScaledVector(aim, -0.148 - length * v)
          .addScaledVector(lateral, r * cos(a))
          .addScaledVector(normal, r * sin(a));
        pair(
          !i,
          offset,
          lateral,
          -w,
          w * 0.63,
          goldEdge,
          0.18 * arc * fade,
          j ? lemon : hot,
          strength * (1 - v),
        );
      }
    }
    for (let i = 0; i < 5; i++) {
      const v = (time * 0.12 + noise(i)) % 1;
      offset
        .copy(point)
        .addScaledVector(aim, -length * v)
        .addScaledVector(lateral, 0.29 * (noise(i + 7) - 0.5));
      glint(offset, 0.006, 0.034, lemon, sin(pi * v) * fade);
    }
  }

  function blackOrb(age, time) {
    const orb = simple(sphere, 'black orb', 0x0c0918, 1);
    orb.position.copy(point);
    orb.scale.setScalar(0.128);
    const halo = simple(ring, 'orb edge', 0xc4acff, 0.89);
    halo.position.copy(point);
    halo.quaternion.copy(camera.quaternion);
    halo.scale.set(0.132, 0.132, 0.26);
    normal.crossVectors(aim, up).normalize();
    lateral.crossVectors(aim, normal).normalize();
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const a = 2.094 * j + time * 0.29 - 4 * u;
        const r = 0.11 * (1 - u);
        tangent.copy(lateral).multiplyScalar(cos(a)).addScaledVector(normal, sin(a));
        offset
          .copy(point)
          .addScaledVector(aim, -u * min(1.63, age * 0.25))
          .addScaledVector(tangent, r);
        pair(
          !i,
          offset,
          tangent,
          -0.53 * r,
          0.14 * r,
          lilac,
          0.21 * (1 - u),
          silver,
          0.82 * (1 - u),
        );
      }
    }
  }
  function projectile(s, time, sub) {
    if (s.type === 'dragon') return dragonFlame(s, time, sub);
    if (s.type === 'majestic') return majestic(s, time, sub);
    point.set(s.x + s.vx * sub, s.y + s.vy * sub, s.z + s.vz * sub).divideScalar(meter);
    aim.set(s.vx, s.vy, s.vz).normalize();
    if (s.type === 'vortex') return vortexFlame(point, aim, time, s.age + sub);
    if (s.type === 'lance') return lance(point, aim, s.age + sub);
    if (s.id === 5) return blackOrb(s.age + sub, time);
    if (s.id === 3) {
      if (s.mode === 'blackfire') {
        const length = min(3.27, 0.32 + (s.age + sub) * 0.182);
        end.copy(point).addScaledVector(aim, -length);
        blackJet(point, end, 0.78, 1, time);
        blackFlameBurst(point, 0.31 + 0.04 * sin(time * 0.41), 0.32, time);
      } else shuriken(point, aim, time);
      return;
    }
    if (s.id === 2) {
      if (s.shuriken) return airborneStar(time);
      lightning(point, 0.34, time, 1, 7);
      end.copy(point).addScaledVector(aim, -0.78);
      beam(point, end, 0.02, 0xb2e8ff, 0.93);
      return;
    }
    if (s.id) {
      launchOrb(point, s.assist ? 0.09 : 0.114, time, false, 1, false, true);
      normal.crossVectors(aim, up);
      if (normal.lengthSq() < 0.001) normal.set(1, 0, 0);
      normal.normalize();
      lateral.crossVectors(aim, normal).normalize();
      for (let j = 0; j < 3; j++) {
        const reach = min(1.67, ((s.age ?? 0) + 0.38) * 0.23);
        for (let i = 0; i <= 24; i++) {
          const v = i / 24,
            phase = j * 2.0944 + v * 6.3 + time * 0.19;
          const radius = 0.161 * (1 - v * 0.81);
          tangent.copy(normal).multiplyScalar(cos(phase)).addScaledVector(lateral, sin(phase));
          offset
            .copy(point)
            .addScaledVector(tangent, radius)
            .addScaledVector(aim, -v * reach);
          pair(
            !i,
            offset,
            tangent,
            -0.024,
            0.012,
            j ? lilac : aqua,
            0.14 * (1 - v),
            hot,
            0.81 * (1 - v),
          );
        }
        glint(offset, 0.009, 0.057, silver, 0.61);
      }
      const tail = point.clone().addScaledVector(aim, -min(1.4, (s.age ?? 0) * 0.26));
      beam(tail, point, 0.04, blue, 0.83);
      beam(tail, point, 0.018, 0xffffee, 0.93);
      sprites.push({
        kind: 'light',
        p: point.clone(),
        color: '#ffffff',
        size: s.assist ? 0.086 : 0.116,
        alpha: 0.91,
      });
      return;
    } else bladeWake(s, time);
    sprites.push({
      kind: 'light',
      p: point.clone(),
      color: '#ff9b04',
      size: 0.29,
      alpha: 0.68,
    });
  }

  // Shock fronts have broken edges. Ground-hugging streaks race ahead
  // of the airborne spray, leaving gaps between recognizable brush marks.
  function groundBlast(p, u, size, seed) {
    const speed = 1 - (1 - u) ** 2;
    const r = (0.29 + speed * 3.88) * size;
    const fade = (1 - u) ** 1.5;
    for (let j = 0; j < 16; j++) {
      const angle = seed + j * 2.4 + speed * (j % 2 ? 1.3 : 2.1);
      const span = 0.38 + noise(j + 14) * 1.36;
      const dist = r * (0.67 + noise(j + 531) * 0.58);
      const height = 0.12 + 0.53 * noise(j + 659);
      const width = 0.05 + 0.11 * noise(j + 923);
      for (let i = 0; i <= 15; i++) {
        const t = i / 15,
          a = angle + t * span;
        const arc = sin(pi * t);
        const d = dist * (1 - 0.12 * t + 0.016 * sin(t * 20 + j));
        const lift = 0.046 + height * arc * arc * (0.3 + speed) * (0.9 + 0.13 * sin(13 * t + j));
        offset.set(cos(a) * d, lift, sin(a) * d).add(p);
        tangent.set(cos(a), 0.25 + 1.5 * t, sin(a)).normalize();
        const w = width * arc * (1 + 0.23 * cos(t * 14 + j));
        pair(!i, offset, tangent, -w, w * 0.32, j % 3 ? aqua : hot, 0, hot, fade * arc);
      }
    }
    for (let j = 0; j < 58; j++) {
      const angle = seed + j * 2.41;
      const d = r * (0.44 + noise(j + 14) * 0.82);
      const lift = noise(j) * size;
      const dx = cos(angle),
        dz = sin(angle);
      const len = 0.17 + 0.92 * noise(j + 716);
      tangent.set(-dz, 0.51, dx);
      for (let i = 0; i <= 2; i++) {
        const dist = d + i * 0.5 * len;
        offset.set(dx * dist, 0.057 + lift * speed * (0.9 + 0.52 * i), dz * dist).add(p);
        const w = i === 1 ? 0.012 + 0.021 * noise(j + 3) : 0;
        pair(!i, offset, tangent, -w, w, aqua, 0.41 * fade, hot, 0.91 * fade);
      }
    }
  }

  const dustQuad = new T.PlaneGeometry(2, 2);
  // A bank of overlapping scalloped puffs. Billboard planes still use
  // the scene depth buffer so a trailing foot can clear the dust.
  function dust(p, u, size, seed) {
    const cloud = take(
      'cloud',
      () =>
        new T.Mesh(
          dustQuad,
          new T.ShaderMaterial({
            vertexShader: `
        varying vec2 v;
        void main(){v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
            fragmentShader: `
        uniform float age, seed;
        varying vec2 v;
        void main(){
          vec2 q=v;
          float x=q.x;
          q.y+=.24;
          float roll=q.y*1.2+age;
          q.x+=sin(roll*3.+seed)*.054;
          float d=length(q*vec2(1.6,1.95))-.69;
          for(int i=0;i<8;i++){
            float n=float(i)+seed;
            vec2 ctr=vec2(.137*float(i)-.5,.13*sin(n*2.4+age*3.)+.08);
            ctr.x+=.18*age*cos(n);
            ctr.y+=age*.31*sin(n*3.);
            float z=length((q-ctr)*vec2(.85,1.))-.16-.07*sin(n*14.);
            d=min(z,d);
          }
          float a=(1.-smoothstep(-.052,.053,d))*smoothstep(-.92,-.42,v.y);
          float light=smoothstep(-.21,.34,q.y+.07*sin(x*9.+seed));
          vec3 col=mix(vec3(.34,.205,.117),vec3(.97,.86,.57),light);
          col+=vec3(.17)*smoothstep(-.11,-.03,d)*light;
          gl_FragColor=vec4(col,a*.64*pow(1.-age,1.64));
          #include <colorspace_fragment>
        }`,
            transparent: true,
            depthWrite: false,
            uniforms: { age: { value: 0 }, seed: { value: 0 } },
          }),
        ),
    );
    cloud.renderOrder = 3;
    cloud.position.copy(p);
    cloud.position.y += 0.064 + u * 0.29;
    cloud.quaternion.copy(camera.quaternion);
    cloud.scale.set(size * (0.37 + 0.93 * u), size * (0.22 + 0.44 * u), 1);
    cloud.material.uniforms.age.value = u;
    cloud.material.uniforms.seed.value = seed;
  }

  // View-dependent optical depth in the column keeps a bright centre
  // even on a near-axial shot. Two independent currents shear along it.
  const cylinder = new T.CylinderGeometry(1, 1, 1, 48, 1, true);
  function celestialBeam(p, e, u, time) {
    const core = take(
      'divineBeam',
      () =>
        new T.Mesh(
          cylinder,
          new T.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: T.DoubleSide,
            uniforms: { age: { value: 0 }, clock: { value: 0 } },
            vertexShader: `
        varying vec3 radial, ray, axis;
        varying vec2 coord;
        void main(){
          vec4 mv=modelViewMatrix*vec4(position,1.);
          radial=normalMatrix*normal;
          axis=normalize(modelViewMatrix[1].xyz);
          ray=-mv.xyz;
          coord=uv;
          gl_Position=projectionMatrix*mv;
        }`,
            fragmentShader: `
        uniform float age, clock;
        varying vec3 radial, ray, axis;
        varying vec2 coord;
        void main(){
          vec3 q=normalize(ray-axis*dot(axis,ray));
          float view=dot(normalize(radial),q);
          float x=sqrt(clamp(1.-view*view,0.,1.));
          float z=coord.y*32.-clock;
          float a=coord.x*6.2831853;
          float crest=sin(7.*a+1.6*z+sin(.57*z-2.*a));
          float flow=sin(a*13.+z*.52-5.*clock);
          float r=x+.028*crest+.014*flow;
          float white=1.-smoothstep(.24,.39,r);
          float bright=smoothstep(.76,.97,crest)*smoothstep(-.69,.52,flow);
          float aura=smoothstep(.15,.89,r);
          vec3 color=mix(vec3(.15,.9,1.),vec3(.23,.054,1.),aura);
          color=mix(color,vec3(1.),min(1.,white+bright));
          float alpha=1.-smoothstep(.32,1.,r);
          alpha=clamp(alpha+.57*bright,0.,1.)*(1.-smoothstep(.73,1.,age));
          gl_FragColor=vec4(color,alpha);
          #include <colorspace_fragment>
        }`,
          }),
        ),
    );
    core.material.forceSinglePass = true;
    core.material.uniforms.age.value = u;
    core.material.uniforms.clock.value = time * 0.27;
    core.renderOrder = 5;
    forward.set(e.axis.x * e.dir, 0, e.axis.z * e.dir).normalize();
    const radius = (0.286 + 0.032 * sin(time * 0.86)) * (1 - u * u);
    core.position.copy(p).addScaledVector(forward, 12.5);
    core.scale.set(radius, 25, radius);
    core.quaternion.setFromUnitVectors(up, forward);
    lateral.crossVectors(up, forward).normalize();
    for (let j = 0; j < 10; j++) {
      const t = time * 0.25 + j * 2.43;
      const dist = radius * (0.85 + noise(j + 277));
      const v0 = (time * 0.011 + noise(j * 5.7)) % 1;
      for (let i = 0; i <= 60; i++) {
        const v = i / 60;
        const z = v0 * 11 + v * 5;
        const a = t - 2.7 * z;
        tangent.copy(lateral).multiplyScalar(cos(a)).addScaledVector(up, sin(a));
        offset.copy(p).addScaledVector(forward, z).addScaledVector(tangent, dist);
        const w = 0.09 * radius * sin(v * pi);
        pair(!i, offset, tangent, -w, w, aqua, 0.4 * (1 - u), hot, 0.88 * (1 - u));
      }
    }
  }
  const strikes = new WeakMap();
  const iron = new T.Color(0xff6225);
  function strikeArt(e, move, cool) {
    // A multi-hit attack can be in its next pose before the first spark
    // fades. Preserve the original shape and palette through the tail.
    const cached = strikes.get(e);
    if (cached) return cached;
    const id = e.attackerId;
    const guard = e.size < 0.8,
      launch = e.size > 1.4;
    const foot = move === 'kick' || move === 'air' || move === 'wheel';
    const blade =
      !guard && !foot && (id === 2 || ['rise', 'cross', 'step', 'heavy'].includes(move));
    const style = guard ? 'guard' : blade ? 'cut' : foot ? 'kick' : launch ? 'burst' : 'punch';
    const spin = (noise(e.seed + 71) - 0.5) * 0.26;
    const angle =
      spin +
      (guard
        ? 0
        : move === 'rise'
          ? -1.21
          : move === 'dive'
            ? 0.92
            : blade
              ? e.slice % 2
                ? -0.53
                : 0.51
              : foot
                ? -0.26
                : launch
                  ? -0.17
                  : 0.013);
    const drop = e.staffRoute === 'down';
    const spike = e.attack === 'chain' && e.staffStage !== 1 && !e.slice;
    const palette =
      guard || (id === 1 && !drop) ? 1 : drop || id === 2 || id === 5 ? 2 : id === 3 || id === 4 ? 3 : cool ? 1 : 0;
    const art = {
      style,
      angle: e.staffRoute === 'up' ? spin - 1.23 : drop ? spin + (spike ? 1.18 : 0.04) : angle,
      launch,
      tint: ['#ffad15', '#52eaff', '#b28aff', '#ff5622'][palette],
      edge: ['#fff28b', '#d5ffff', '#f7e1ff', '#ffd45b'][palette],
      spark: [goldEdge, aqua, lilac, iron][palette],
    };
    strikes.set(e, art);
    return art;
  }
  // Thin fragments leave the impact plane and fall in world space. Half
  // of the spray curls behind the rival, even on a camera reversal.
  function strikeSpray(e, origin, art, age) {
    const life = art.launch ? 15 : 10;
    if (age < 0.3 || age >= life) return;
    const u = age / life,
      power = 1 - u * u;
    const guard = art.style === 'guard';
    forward.set(e.axis.x, 0, e.axis.z).multiplyScalar(e.dir * (guard ? -1 : 1));
    lateral.set(-forward.z, 0, forward.x);
    const count = guard ? 7 : art.launch ? 22 : 12;
    camera.getWorldDirection(aim);
    for (let i = 0; i < count; i++) {
      const seed = e.seed + i * 7;
      const roll = noise(seed) * tau;
      const speed = noise(seed + 1);
      const spread = 0.42 + noise(seed + 2) * 1.03;
      tangent
        .copy(forward)
        .multiplyScalar(0.49 + 0.58 * speed)
        .addScaledVector(lateral, sin(roll) * spread);
      tangent.y = cos(roll) * spread + 0.22 - 0.66 * art.angle;
      tangent.normalize();
      const distance = (0.27 + 0.93 * speed) * e.size * (1 - (1 - u) ** 2);
      start.copy(origin).addScaledVector(tangent, distance);
      start.y -= 0.32 * u * u;
      normal.crossVectors(tangent, aim).normalize();
      const size = (0.005 + 0.01 * noise(seed + 3)) * e.size * power;
      const length = (0.12 + 0.28 * speed) * e.size * power;
      pair(true, start, normal, 0, 0, art.spark, 0);
      start.addScaledVector(tangent, length * 0.71);
      pair(false, start, normal, -size, 0.8 * size, art.spark, power, hot, power);
      start.addScaledVector(tangent, length * 0.29);
      pair(false, start, normal, 0, 0, hot, power);
    }
  }
  function impact(e, time, b, hiddenCaster) {
    if (e.type === 'flashDash' || e.type === 'retreatWake') {
      // Cinematic pauses and hit-stop do not advance collision or the dash.
      const p = new V(e.x, e.y, e.z).divideScalar(meter);
      const age = e.t + (b.stop ? 0 : time - b.time);
      // Minato vanishes mid-flash. Keep the burst at his takeoff point.
      if (!e.actorId && e.chakraRush && age < 12) chargeRings(p, age, false, true);
      if (e.zigzag) stepWake(e, p, age);
      else dashWake(e, p, b, age);
      return;
    }
    if (
      b.spatialRecall &&
      e.targetId != null &&
      (e.type === 'whisPortal' || e.type === 'whisRecall')
    ) {
      // Sample active frames only. Generic hit-stop sparks deliberately
      // continue animating, but a gate must not precede its passenger.
      const age = e.t + (b.stop || b.rewind ? 0 : time - b.time);
      if (age >= e.life) return;
      const from = new V(e.x, e.y, e.z).divideScalar(meter);
      const to = new V(e.toX, e.toY, e.toZ).divideScalar(meter);
      if (e.type === 'whisPortal') return rivalGates(e, from, to, age, b.prismKit);
      return rivalRecall(e, from, to, age);
    }
    const elapsed = time - e.born;
    const rest = max(0, b.time - e.born - e.t);
    const total =
      e.t +
      13 * (1 - Math.exp(-rest / 18)) +
      (time - b.time) * (b.stop ? 0.72 * Math.exp(-rest / 18) : 1);
    const age = e.type === 'rewind' || e.type === 'unseal' ? e.t + time - b.time : total;
    const u = clamp(age / e.life, 0, 1);
    if (u >= 1) return;
    if (e.type === 'dragonWake') return dragonFlame(e, time, 0, u);
    if (e.type === 'majesticWake') return majestic(e, time, 9 * (1 - (1 - u) ** 3), u);
    const p = new V(e.fromX ?? e.x, e.fromY ?? e.y, e.fromZ ?? e.z).divideScalar(meter);

    if (b.timeKit) {
      if (e.type === 'prismPort') return; // Drawn by the prism material.
      if (e.type === 'whisPortal' || e.type === 'whisRecall') return staffTransit(e, p, u, age);
      if (e.type === 'prismHit') {
        if (b.prismKit && e.blocked) return prismDeflect(e, p, u);
        glint(p, 0.055, 0.74, hot, 1 - u);
        orbitMotes(p, 0.17 + 0.61 * rewindPhase(u), age, 13, 1 - u, aqua, false);
        return;
      }
    }
    if (e.type === 'whisSlam' && b.prismKit && b.spatialRecall)
      return staffWake(p, false, true, age);
    const cross = e.type === 'absorb' || e.type === 'unfold';
    if (cross || e.type === 'phase' || e.type === 'rift') {
      const pass = e.type === 'phase';
      const size = pass ? 0.43 : cross ? 2.04 : 1.15;
      const direction = e.type === 'unfold' ? -1 : 1;
      const fade = 1 - ease(0.18, 0.93, u);
      aperture(p, size * (0.64 + 0.44 * ease(0, 0.36, u)), -u * 6.4 * direction, fade, !pass);
      if (!pass) orbitMotes(p, size, time, cross ? 26 : 15, fade, brass, true);
      return;
    }
    if (e.type === 'reveal' || e.type === 'flock')
      return scatterCrows(p, u, time, e.type === 'reveal');
    if (e.type === 'firecast')
      return finishingCast(e, p, clamp((e.t + time - b.time) / e.life, 0, 1), time, b);
    if (e.type === 'echo' && e.id === 3) {
      const clone = rigs.extra;
      if (!clone) return;
      const host = clone.root;
      if (!host.visible || !b.p.some((f) => f.id === 3 && f.mode === 'chain')) return;
      const victim = rigs[b.p.find((f) => f.id !== 3).id].root;
      const origin = clone.bones.handR.getWorldPosition(new V());
      for (let i = 0; i < 3; i++) {
        const v = clamp(2.2 * u - 0.19 * i, 0, 1);
        if (v >= 1) continue;
        const dst = victim.position.clone().addScaledVector(up, 0.81 + i * 0.22);
        const dir = dst.clone().sub(origin).normalize();
        shuriken(origin.clone().lerp(dst, v), dir, time + i);
      }
      return;
    }
    if (e.type.endsWith('Burst')) return jutsuBurst(e, p, u, time);
    if (e.type === 'repulse') return almightyPush(p, u, e.seed);
    if (e.type === 'swap') return exchangeGate(p, e, u, time);
    if (e.type === 'suppression') {
      // Three planes contract around the actual opponent, regardless of seat.
      const root = rigs[e.targetId].root;
      const close = ease(0, 0.42, u);
      const fade = 1 - ease(0.49, 1, u);
      const flare = 1 - ease(0, 0.19, abs(u - 0.42));
      centre.copy(root.position).y += e.targetId === 1 ? 1.1 : 0.94;
      for (let j = -1; j <= 1; j++) {
        const radius = 1.56 - 1.03 * close + 0.16 * j * j * (1 - close);
        const band = simple(ring, 'binding', j === 0 ? 0xf1deff : 0xa467ff, fade);
        band.position.copy(centre).y += j * (0.66 - 0.38 * close);
        band.rotation.set(pi / 2 + 0.24 * j, 0.36 * j * (1 - close), 0);
        band.scale.setScalar(radius);
        for (let i = 0; i < 6; i++) {
          const a = (i * tau) / 6 + j + 1.8 * close + 0.31 * u;
          offset
            .set(radius * cos(a), radius * sin(a), 0)
            .applyQuaternion(band.quaternion)
            .add(band.position);
          glint(offset, 0.016 + 0.018 * flare, 0.085 + 0.085 * flare, lilac, fade);
        }
      }
      sprites.push({
        kind: 'light',
        p: centre.clone(),
        size: 0.94,
        color: '#c487ff',
        alpha: flare * 0.59,
      });
      return;
    }
    if (e.type === 'illusion') {
      const target = rigs[e.targetId].root;
      centre.copy(target.position).y += 1.21;
      const hue = b.genjutsuKit && e.attackerId === 2 ? 0xcc8aff : 0xe33983;
      const r = simple(ring, 'illusion', hue, 1 - u);
      r.position.copy(centre);
      r.scale.setScalar(0.13 + 1.38 * u);
      r.quaternion.copy(camera.quaternion);
      return;
    }
    if (e.type === 'lightning') {
      if (u < 0.46) lightning(p, 0.58, time, 1 - u / 0.46, 8);
      return;
    }
    if (e.type === 'seal') {
      if (u < 0.18 && rigs[0].root.visible) {
        contactPoint(rigs[0], 'tag', hand);
        p.lerp(hand, 1 - ease(0.04, 0.18, u));
      }
      const victim = opposingBody(b, 0);
      if (victim.visible) {
        centre.copy(victim.position).y += 195 / meter;
        if (p.distanceToSquared(centre) < 3.6) p.lerp(centre, ease(0.04, 0.17, u));
      }
      sprites.push({ kind: 'seal', p, u, seed: e.seed });
    } else if (e.type === 'shield' || e.type === 'dodge') {
      if (e.type === 'shield' && !e.barrierHit && elapsed < 6) {
        centre.copy(p).y -= 125 / meter;
        divineShell(centre, 11 * (1 - elapsed / 6), time, 1);
      }
      deflect(e, p, u);
    } else if (e.type === 'rewind') {
      timeReturn(p, u, time, b.timeKit && e.mini);
    } else if (e.type === 'unseal') {
      unseal(p, u, age, e.size);
    } else if (e.type === 'beam') {
      celestialBeam(p, e, u, time);
      launchOrb(p, 0.26 * (1 - u), time, false, 1 - u, false, true);
    } else if (e.type === 'blink' || e.type === 'warp') {
      const to =
        e.toX === undefined
          ? p.clone().addScaledVector(aim.set(e.axis.x, 0, e.axis.z), 3.1 * e.dir)
          : new V(e.toX, e.toY, e.toZ).divideScalar(meter);
      if (e.color === colors[0]) {
        flashPath(e, p, to, time);
        return;
      }
      const flicker = blue;
      const circle = simple(ring, 'flash ring', flicker, 1 - u);
      circle.position.copy(to);
      circle.quaternion.copy(camera.quaternion);
      circle.scale.setScalar(0.32 + 1.24 * sqrt(u));
      circle.rotateY(0.47);
      const focus = shield(to, 0.29 + 0.82 * sqrt(u), 1 - u, flicker);
      focus.scale.z *= 0.82;
      const path = p.clone().lerp(to, ease(0, 3, elapsed));
      beam(p, path, 0.063 * (1 - u), flicker, 0.9 * (1 - u));
      if (elapsed < 9) wind(p.clone().addScaledVector(up, -0.78), 0.3 + u * 2, flicker, 1 - u, 1);
      sprites.push({ kind: 'blink', p, path, to, elapsed, u, color: e.color, seed: e.seed });
    } else if (e.type === 'shockwave') {
      const blast = ease(0, 0.68, u);
      const size = e.size;
      groundBlast(p, u, size, e.seed);
      const red = b.p.some((f) => f.id >= 3 && f.mode === 'nova');
      shield(p, (0.21 + blast * 2.18) * size, 1 - u * u, red ? 0xff4a0d : 0x33dfff).scale.y *= 0.87;
      debris(p, u, size, b.impactSide ? 8 : 34, e.seed);
    } else if (e.type === 'hit') {
      if (e.attackerId === 4 && e.attack === 'super' && e.size >= 1)
        flameBurst(p, u, time, e.seed, false);
      if (elapsed > 16) return;
      if (e.attackerId === 1 && (e.attack === 'barrage' || e.attack === 'nova')) return;
      if (e.attackerId === 5 && e.attack === 'super' && e.size >= 1) {
        const life = ease(0, 16, elapsed);
        fireSphere(p, 0.67 + 0.47 * life, time, 1 - life);
        const base = p.clone().addScaledVector(up, -0.68);
        inferno(base, 0.96, 1.66 * (1 - life), 1 - life, time, 15);
      }
      const attacker = b.p.find((f) => f.id === e.attackerId);
      // A ground burst has no attached attacker or move.
      const branch = b.prismKit && b.spatialRecall && e.staffRoute;
      const move = branch
        ? staffEdge(e.attack, branch, e.staffStage, e.slice)
        : attacker && attacker.mode === e.attack ? bladeMode(attacker) : e.attack;
      if (branch && e.size >= 1 && !b.staffRecall && !b.rewind) {
        const high = branch === 'up';
        const finish = e.staffStage === 3;
        if (high ? finish || move === 'kick' : !finish && move === 'kick')
          staffWake(p, high, finish, e.t + (b.stop ? 0 : time - b.time));
      }
      const close =
        move &&
        !(e.attackerId === 2 && !['jab', 'kick', 'arc', 'wheel', 'air', 'brand'].includes(move)) &&
        !ranged.includes(move) &&
        move !== 'assist' &&
        move !== 'nova' &&
        !(attacker?.id && move === 'super');
      const cool =
        e.attackerId !== 3 &&
        (e.color !== '#ffb03e' || move === 'cross' || move === 'step' || move === 'rise');
      if (
        close &&
        attacker &&
        attacker !== hiddenCaster &&
        elapsed < 6 &&
        attacker.mode === e.attack &&
        (!['barrage', 'dance'].includes(e.attack) || e.slice === attacker.slice) &&
        (!branch || e.attack !== 'chain' ||
          (e.slice === attacker.slice && e.staffStage === attacker.stage))
      ) {
        contactPoint(rigs[attacker.id], move, tip);
        if (!attacker.id && (move === 'super' || (move === 'finish' && e.attack === 'barrage')))
          tip.add(point.set(0, 0.056, 0.107).applyQuaternion(rigs[attacker.id].root.quaternion));
        // The contact spark follows a cutting edge up to the near side
        // of the defender. A long blade may already extend past the body.
        const victim = opposingBody(b, attacker.id);
        const forward = aim.set(e.axis.x * e.dir, 0, e.axis.z * e.dir);
        const overreach = point.subVectors(tip, victim.position).dot(forward);
        const weight = 1 - ease(2, 6, elapsed);
        if (overreach > 0) tip.addScaledVector(forward, -overreach);
        if (e.attack === 'chain' && overreach < -0.28)
          tip.addScaledVector(forward, -0.28 - overreach);
        if (move === 'rise') tip.y = min(tip.y, victim.position.y + 1.59);
        const reach = tip.distanceTo(p);
        // A ranged palm sends a separate pressure wave. Keep its impact
        // on the victim once they are beyond Whis's hand.
        const follow =
          move === 'riposte'
            ? 0.94 * (1 - ease(0.4, 1.1, reach))
            : 0.94 * (1 - 0.58 * ease(0.52, 1.25, reach));
        p.lerp(tip, follow * weight);
      }
      const art = strikeArt(e, move, cool);
      if (!art.origin) art.origin = p.clone();
      if (close && !b.impactSide) strikeSpray(e, art.origin, art, elapsed);
      // One light at the point where the 2D spark meets the animated
      // weapon. A trade uses the brighter hit, with no extra draw pass.
      const strength = (1 - ease(0.35, 6, elapsed)) * e.size;
      if (strength > spark.intensity) {
        spark.intensity = strength;
        spark.position.copy(p);
        spark.color.copy(art.spark);
      }
      const direction =
        e.axis.x * camera.matrixWorld.elements[0] + e.axis.z * camera.matrixWorld.elements[2];
      sprites.push({
        kind: 'burst',
        p,
        art,
        move,
        dir: e.dir * (direction < 0 ? -1 : 1),
        size: b.impactSide ? e.size * 0.36 : e.size * 0.84,
        seed: e.seed,
        elapsed,
      });
    } else if (e.type === 'echo') {
      p.y += 0.88;
      for (let i = 0; i < 3; i++) {
        const echo = simple(ring, 'echo', i ? 0xffffff : e.id ? blue : yellow, 1 - u);
        echo.position.copy(p);
        echo.rotation.set(u + i * 1.1, e.seed + i, 0);
        echo.scale.setScalar(0.46 + 0.46 * u);
      }
      launchOrb(p, 0.12, time, !e.id, 1 - u);
    } else if (e.type === 'dust') {
      dust(p, u, e.size, e.seed);
      if (e.slam) {
        // Two low sliding dust plumes, with chips following ballistic arcs.
        debris(p, u, 0.42, 13, e.seed);
        for (const sign of [-1, 1]) {
          const drift = sign * (0.2 + 1.33 * Math.sqrt(u));
          offset.set(p.x + drift * e.axis.x, 0.01, p.z + drift * e.axis.z);
          dust(offset, u, 1.08, e.seed + sign);
        }
      }
    } else if (e.type === 'break') sprites.push({ kind: 'break', p, u });
  }
  // Sample the staged rigs, never the live hitbox or a previous render.
  // This lets the camera slow or skip frames without breaking weapon trails.
  const finishColors = [goldEdge, jade, lilac, garnet, brass, lilac];
  function finisherArt(shot) {
    const { attacker: id, target, age: t, x, z } = shot;
    const rig = rigs[id], victim = rigs[target];
    const axis = new V(x, 0, z), across = new V(z, 0, -x);
    const contact = new V(0, 0.12, 0).applyMatrix4(victim.bones.chest.matrixWorld)
      .addScaledVector(axis, -0.18);
    const tool = id === 1 || id === 5 ? rig.staff : id === 2 ? rig.sword : null;
    const origin = tool
      ? new V(0, id === 2 ? 0.7 : 0.98, 0).applyMatrix4(tool.matrixWorld)
      : new V(0, -0.074, 0.03).applyMatrix4(rig.bones.handR.matrixWorld);
    const blow = t - 22;
    const draw = ease(0, 10, t);
    const burst = ease(18, 22, t) * (1 - ease(22, 29, t));
    const release = ease(21, 36, t);
    const fade = draw * (1 - ease(30, shot.duration, t));
    const tint = finishColors[id];
    const p = new V(), v = new V();
    if (!id) origin.addScaledVector(axis, 0.09);
    origin.lerp(contact, ease(19, 22, t));
    if (id === 0) {
      // A tight blue core pulls gold ribbons in its wake. At impact the
      // spiral opens into an outward pressure wave through the opponent.
      const size = (0.056 + 0.095 * draw + 0.06 * burst) * (1 - ease(23, 32, t));
      launchOrb(origin, size, t * 1.6, false, fade, true, false, 0.65 * burst);
      const power = ease(8, 17, t) * (1 - ease(24, 34, t));
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i <= 40; i++) {
          const u = i / 40, a = j * tau / 3 + 0.23 * t - u * 4.9;
          v.copy(across).multiplyScalar(cos(a)).addScaledVector(up, sin(a));
          p.copy(origin).addScaledVector(v, 0.13 + 0.41 * u + release)
            .addScaledVector(axis, u * (-1.72 + 2.86 * release));
          const w = sin(pi * u) * power;
          pair(!i, p, v, -0.053 * w, 0.009 * w, goldEdge, 0.28 * w, hot, w);
        }
      }
      pulseRing(contact, axis, blow * 0.72, 1.4, 0.86);
      pulseRing(contact, axis, (blow - 3) * 0.65, 3.1, 0.61, brushBlue, aqua);
    } else if (id === 1) {
      // At the strike the second hand reverses. Twelve hour marks peel
      // off the clock in sequence and drift up through the recoil.
      const phase = 0.021 * t - 0.061 * max(0, blow);
      sigil(origin, 0.24 + 0.65 * ease(14, 23, t) + 0.28 * release, 2, phase, fade, burst, true);
      orbitMotes(origin, 0.29 + release, t, 12, fade, aqua, false);
      for (let j = 0; j < 12; j++) {
        const drift = ease(21 + j * 0.39, 41, t), a = j * tau / 12 - phase + drift;
        v.set(cos(a), sin(a), 0).applyQuaternion(camera.quaternion);
        p.copy(origin).addScaledVector(v, 0.8 + drift * 0.54).addScaledVector(up, drift * drift);
        glint(p, 0.018, j % 3 ? 0.082 : 0.15, j % 3 ? jade : lemon, fade * ease(17, 23, t));
      }
    } else if (id === 2) {
      // The black flame follows the curve of the lightning cut, then
      // breaks into individual tongues instead of tracking the sword back.
      lightning(origin, 0.28 + 1.05 * burst, t, fade, 7);
      const cut = ease(16, 24, t);
      if (cut > 0) {
        for (let i = 0; i <= 44; i++) {
          const u = i / 44, a = (u * cut - 0.5) * 2.7;
          v.copy(axis).multiplyScalar(cos(a)).addScaledVector(up, -sin(a));
          p.copy(contact).addScaledVector(axis, -1.18).addScaledVector(v, 1.18 + release * 0.42)
            .addScaledVector(across, a * 0.47);
          const w = sin(pi * u) * fade * cut;
          pair(!i, p, v, -0.13 * w, 0.024 * w, iris, 0.35 * w, hot, w);
          ink.edge(p, v, 0.052 * w, u, 0.46, fade);
        }
      }
      if (blow >= 0) blackFlameBurst(contact, 0.48, blow / 21, t);
    } else if (id === 3) {
      // Falling quills gather into a fist, then a flock tears free.
      for (let j = 0; j < 15; j++) {
        const a = j * 2.4 + t * 0.086, r = 0.11 + 0.46 * (1 - ease(7, 21, t)) + 1.3 * release;
        p.copy(origin).addScaledVector(axis, cos(a) * r).addScaledVector(across, sin(a) * r)
          .addScaledVector(up, r * (1 - j / 7) + release * 0.45);
        feather(p, a + t * 0.093, 0.08 + noise(j) * 0.09, fade);
      }
      for (let j = 0; j < 10; j++) {
        const flight = max(0, blow + 1 - j * 0.39);
        if (!flight) continue;
        const a = j * 2.4 + flight * 0.042;
        v.copy(axis).multiplyScalar(cos(a)).addScaledVector(across, sin(a))
          .addScaledVector(up, 0.7 - 0.13 * j).normalize();
        p.copy(contact).addScaledVector(axis, -release * 0.95)
          .addScaledVector(v, flight * (0.107 + 0.063 * noise(j + 36)))
          .addScaledVector(up, 0.002 * flight * flight);
        crow(p, v, 0.48 * ease(0, 4, flight), 0.43 * flight + j, fade);
      }
    } else if (id === 4) {
      // A helix of alternating metal links unspools from Kamui and is
      // drawn back through the shrinking aperture.
      aperture(origin, 0.24 + 0.71 * ease(12, 22, t) - 0.66 * release, t * 0.26, fade);
      const span = ease(9, 20, t) * (1 - ease(24, 38, t));
      if (span > 0) {
        const links = bindingLinks();
        links.count = Math.ceil(64 * span);
        for (let j = 0; j <= links.count; j++) {
          const u = j / 64, a = u * tau * 1.41 - t * 0.24;
          const r = 0.06 + 0.72 * u;
          tip.copy(origin).addScaledVector(across, r * cos(a)).addScaledVector(up, r * sin(a))
            .addScaledVector(axis, -u * 0.83);
          if (!j) point.copy(tip);
          else placeLink(links, j - 1);
          if (j % 9 === 5) glint(tip, 0.009, 0.078, silver, fade);
        }
        links.instanceMatrix.needsUpdate = true;
      }
    } else {
      // Truth-seeking orbs collapse along six curved paths just before
      // the staff lands. Dust and shards lift in the gravitational wake.
      const gather = ease(4, 22, t);
      const restore = ease(32, 43, t);
      for (const [j, source] of (rig.orbs?.children ?? []).entries()) {
        if (gather === 1 && !restore) break;
        const orb = take('staff orb', () => new T.Mesh(source.geometry, source.material));
        orb.position.setFromMatrixPosition(source.matrixWorld);
        orb.scale.setScalar(sqrt(1 - gather + restore));
        if (!restore) {
          const a = j * tau / 6 + 2.3 * gather;
          const r = 0.69 * sin(pi * gather);
          orb.position.lerp(origin, gather).addScaledVector(across, r * cos(a))
            .addScaledVector(up, r * sin(a));
          glint(orb.position, 0.013, 0.115, lilac, r);
        }
      }
      if (blow >= 0) {
        pulseRing(contact, axis, blow * 0.54, 3.2, 1.27, iris, lilac);
        pulseRing(contact, up, blow * 0.7, 1.6, 1.73, iris, lilac);
        for (let j = 0; j < 12; j++) {
          const a = j * 2.4, r = 0.38 + release * (0.53 + noise(j + 12));
          p.copy(contact).addScaledVector(axis, r * cos(a)).addScaledVector(across, r * sin(a));
          p.y = 0.025 + release * (0.22 + noise(j + 8));
          satellite(j, p, 0.083 * (0.3 + noise(j)) * release, t, fade);
        }
      }
    }
    glint(origin, 0.015 + burst * 0.051, 0.19 + burst * 0.77, tint, fade);
    spark.position.copy(origin);
    spark.color.copy(tint);
    spark.intensity = 0.47 * fade + 1.92 * burst;
    sprites.push({ kind: 'light', p: origin, color: '#' + tint.getHexString(),
      size: 0.42 + 0.66 * burst, alpha: 0.37 * fade + 0.47 * burst });
  }
  const showDragon = window.makeKirin?.(scene, rigs, camera);
  const showGuardian = window.makeSusanoo?.(scene, rigs, camera);
  function update(b, time, action = b) {
    const sceneView = b.finale ? { p: b.p, portrait: true } : b;
    showGuardian?.(sceneView, time);
    showDragon?.(sceneView, time);
    spark.intensity = light.intensity = 0;
    vertices = indices = 0;
    sprites.length = 0;
    for (const pool of pools.values()) pool.index = 0;
    if (b.finale) {
      for (const f of b.p) sweeps.delete(f);
      finisherArt(b.finale);
    } else combatArt(b, time, action);
    ink.finish(b.finale?.age ?? time);
    commitStrips();
    for (const { items, index } of pools.values())
      for (let i = index; i < items.length; i++) items[i].visible = false;
  }
  function combatArt(b, time, action) {
    // Darken the far scenery only. This plane always stays behind the
    // characters, even on a reverse angle, so no mask or cutout is needed.
    if (b.cut || b.impactSide) {
      const wash = take(
        'wash',
        () =>
          new T.Mesh(
            new T.PlaneGeometry(26, 18),
            new T.MeshBasicMaterial({ transparent: true, color: 0x0a1233, depthWrite: false }),
          ),
      );
      wash.position.copy(camera.position).addScaledVector(camera.getWorldDirection(aim), 3.68);
      wash.quaternion.copy(camera.quaternion);
      wash.material.opacity = b.cut ? 0.758 * sin((pi * b.cut) / 47) : 0.69;
      wash.renderOrder = 1;
    }
    const captive = captiveView(b);
    const privateScene = captive && b.kind !== 1 && !b.film;
    const hiddenCaster = b.mirror && mirrorVictimView(b) ? b.mirror.caster : null;
    if (privateScene) {
      for (const e of b.fx)
        if (
          e.type === 'hit' &&
          e.attackerId === 3 &&
          time - e.born < 10 &&
          e.born >= b.time - (EYE_DURATION - captive.tsuku)
        ) {
          const p = rigs[captive.id].root.position.clone().addScaledVector(up, 1.13);
          const u = (time - e.born) / 10;
          const a = (e.seed % pi) + 0.25;
          gust.set(cos(a), sin(a), 0).applyQuaternion(camera.quaternion);
          ember.set(-sin(a), cos(a), 0).applyQuaternion(camera.quaternion);
          p.addScaledVector(camera.getWorldDirection(aim), -0.34);
          for (let i = 0; i <= 16; i++) {
            const v = i / 16,
              w = sin(v * pi) * (1 - u);
            joint.copy(p).addScaledVector(gust, (v - 0.5) * (0.67 + 4.9 * sqrt(u)));
            pair(!i, joint, ember, -0.07 * w, 0.034 * w, garnet, 0.73 * w, hot, 0.98 * w);
          }
          glint(p, 0.038, 0.33, garnet, 1 - u);
          sprites.push({ kind: 'light', p, color: '#ff0808', alpha: 1 - u, size: 0.47 });
        }
    } else {
      for (const f of b.p) {
        // Crow flight renders even with a hidden rig. Drop its old trail
        // along with previous blade positions so neither can reveal a path.
        if (f === hiddenCaster) {
          sweeps.delete(f);
          flightPath.length = 0;
        } else fighter(f, action, time);
      }
    }
    if (!b.cut && !privateScene) {
      if (b.mirror && rigs.mirror?.root.visible) mirrorFeathers(b.mirror, time);
      if (b.rewind) rewindTrail(b.rewind, b.stop ? 0 : time - b.time);
      if (b.timeKit && b.prism && b.phantomAge == null && !(b.solo && b.realm))
        divinePrism(b, time);
      for (const zone of b.zones) flameField(zone, time);
      const fooled = b.p.find((f) => f.id === 0 && f.falseSecurity > 0 && b.seesDeception(f));
      let blades = b.anchors;
      if (fooled) {
        // Conceal the real fade-out until the illusion breaks. These copies
        // never enter warp targeting, swaps or the rollback snapshot.
        blades = blades.map((a) => (a.owner === fooled ? { ...a, life: 21 } : a));
        for (const a of fooled.falseBlades ?? []) blades.push({ ...a, owner: fooled, life: 21 });
      }
      plantedBlades(blades, time);
      const mark = b.p.find((f) => !f.id && f !== hiddenCaster)?.groundSeal;
      if (mark && !b.ending && b.phantomAge == null) groundSeal(mark, time);
      const sub = b.stop ? 0 : time - b.time;
      for (const s of b.shots) projectile(s, time, sub);
      const preview = b.gravityKit && typeof swapPreview === 'function' && swapPreview(b);
      if (preview) {
        swapRing(preview.self, false, sub, time);
        swapRing(preview.rival, true, sub, time);
      }
      for (const e of b.fx) {
        // Preserve hit sparks at contact and all live projectiles. Omit
        // footsteps, crow bursts and status rings that trace Itachi.
        if (hiddenCaster && (e.actorId === hiddenCaster.id || e.targetId === hiddenCaster.id))
          continue;
        impact(e, time, b, hiddenCaster);
      }
    }
  }
  function project(p) {
    point.copy(p).applyMatrix4(camera.matrixWorldInverse);
    if (point.z >= -0.06) return null;
    const k = min(1250, (-360 * camera.projectionMatrix.elements[5]) / point.z);
    point.applyMatrix4(camera.projectionMatrix);
    return { x: 640 + 360 * camera.aspect * point.x, y: 360 - 360 * point.y, k };
  }

  function celestialFlash(piece, pos, scale) {
    const path = project(piece.path);
    if (!path) return;
    const { seed, u, elapsed } = piece;
    c.save();
    c.translate(pos.x, pos.y);
    const d = Math.hypot(path.x - pos.x, path.y - pos.y);
    c.rotate(Math.atan2(path.y - pos.y, path.x - pos.x));
    const intensity = (1 - u) ** 1.64;
    c.globalAlpha = intensity;
    glow(d * 0.5, 0, d * 0.68 + 20, '#6bcfff', 0.86, 23 * scale);
    for (let i = 0; i < 5; i++) {
      const h = (i - 2) * 25 * scale;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(0.27 * d, h, 0.67 * d, -h, d, 0);
      c.bezierCurveTo(0.68 * d, -h + 1.8 * scale, 0.24 * d, h + 9 * scale, 0, 0);
      c.fillStyle = i % 2 ? '#c2b0ff' : '#aeffff';
      c.fill();
    }
    for (let j = 0; j < 23; j++) {
      const u = noise(seed + j * 481);
      const x = u * d;
      const y = sin(u * 10 + seed + j * 0.8) * (21 + elapsed * 6) * scale;
      ribbon(x, y, 0.04, 29 * scale, 1.4 * scale, j % 3 ? '#aafaff' : '#e5ceff');
      if (j % 3 === 0)
        ribbon(x + 9 * scale, y - 9 * scale, pi / 2, 24 * scale, 1.5 * scale, '#fffdfe');
    }
    c.translate(d, 0);
    const k = scale * (1 - ease(3, 9, elapsed));
    if (k > 0.001) {
      glow(0, 0, 140 * k, '#9150ff', 0.8);
      glow(0, 0, 207 * k, '#6df4ff', 0.92, 25 * k);
      glow(0, 0, 52 * k, '#ffffff', 1, 72 * k);
      c.rotate(-0.38);
      ribbon(-119 * k, 0, 0, 274 * k, 8 * k, '#f7ffff');
      ribbon(0, -136 * k, pi / 2, 311 * k, 5 * k, '#ffffff');
    }
    c.restore();
  }
  // A single ink stroke, with small interruptions in pressure along its
  // length. These are screen accents only. The sphere itself has depth.
  function crescent(r, a, sweep, width, color, skew = 1, rough = 0) {
    const count = 18;
    c.beginPath();
    for (let j = 0; j < 2; j++)
      for (let i = 0; i <= count; i++) {
        const u = j ? 1 - i / count : i / count;
        const v = a + u * sweep;
        const brush = sin(u * pi) * (0.45 + u) * (1 + 0.13 * cos(u * 19));
        const d = r + brush * (width * (j ? -1 : 1) + rough * (sin(u * 32) + 0.6 * cos(u * 17)));
        c.lineTo(d * cos(v), d * sin(v) * skew);
      }
    c.fillStyle = color;
    c.fill();
  }
  const glows = [
    ['#0084fd', '#00eaff', '#d1ffff'],
    ['#7122ff', '#88ceff', '#e9fcff'],
    ['#ff5705', '#ffdf0a', '#fffdda'],
  ];
  function orbLight(piece, pos, time, b) {
    const { palette, alpha, surge } = piece;
    const [deep, core, white] = glows[palette];
    const r = min(pos.k * piece.r, 224);
    if (r < 1) return;
    const t = time * 0.19;
    c.save();
    c.translate(pos.x, pos.y);
    c.globalAlpha = alpha;
    // A ring of scattered light sits just outside the silhouette, leaving
    // the denser blue currents visible right up to the blown-out core.
    const rad = r * (3.3 + surge * 0.8);
    const skysheen = c.createRadialGradient(0, 0, 0, 0, 0, rad);
    skysheen.addColorStop(0, '#fffffff6');
    skysheen.addColorStop(0.075, '#ffffffe8');
    skysheen.addColorStop(0.16, white + '44');
    skysheen.addColorStop(0.22, core + '00');
    skysheen.addColorStop(0.3, core + '44');
    skysheen.addColorStop(0.39, deep + '6b');
    skysheen.addColorStop(1, deep + '00');
    c.globalCompositeOperation = 'lighter';
    rect(-rad, -rad, rad * 2, rad * 2, skysheen);
    glow(0, 0, r * 0.74, '#ffffff', 0.72);
    c.globalCompositeOperation = 'source-over';
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4 + t * (j % 2 ? 0.69 : -0.97);
      const d = (j + t * 0.48 + noise(j + 2.1)) % 1;
      const width = r * (0.027 + 0.025 * noise(j * 5));
      const radius = r * (1 + d * d * (0.81 + surge * 0.77));
      c.globalAlpha = alpha * sin(pi * d);
      crescent(radius, a, 1.3 + noise(j) * 1.87, width, j % 2 ? white : core, 1, r * 0.029);
      crescent(radius + width * 1.8, a + 0.43, 1.28, width * 0.33, '#ffffff');
    }
    // Motions are deterministic under hit-stop and frame-by-frame replay.
    for (let i = 0; i < 31; i++) {
      const speed = noise(i + 274);
      const d = (noise(i + 72) + t * (0.16 + speed * 0.23)) % 1;
      const a = 2.4 * i + d * (2.1 - speed);
      const reach = r * (1.03 + (0.6 + 1.41 * speed + 2.8 * surge) * (b.cut ? 1 - d : d));
      const w = r * (0.009 + 0.017 * speed);
      const x = reach * cos(a),
        y = reach * sin(a);
      c.globalAlpha = alpha * sin(d * pi);
      if (i % 5) {
        ribbon(x, y, a + 1.25 - 0.67 * d, r * (0.12 + 0.35 * speed), w, i % 3 ? core : white);
      } else {
        glow(x, y, w * 11, core, 0.46);
        ribbon(x - w * 4, y, 0, w * 10, w * 0.82, white);
        ribbon(x, y - w * 5, pi / 2, w * 12, w, '#ffffff');
      }
    }
    c.globalAlpha = alpha;
    if (surge > 0.01) {
      glow(0, 0, r * (2.3 + 2 * surge), core, surge * 0.63, r * 0.43);
      glow(0, 0, r * (2 + surge), white, surge * 0.87, r * 0.048);
    }
    c.restore();
  }

  // Release a pressure front on the delayed blast cue in the close camera.
  // Each stroke breaks away tangentially as the core opens.
  function detonate(piece, pos) {
    const t = piece.elapsed;
    const u = clamp(t / (piece.close ? 9 : 7), 0, 1);
    const power = ease(0, 0.9, t) * (1 - ease(0.24, 1, u));
    if (power <= 0.001) return;
    const spread = 1 - (1 - u) ** 2;
    c.save();
    c.translate(pos.x, pos.y);
    const scale = clamp(pos.k * 0.0034, 0.59, 1.65) * (piece.close ? 1 : 0.82);
    c.scale(scale, scale);
    if (piece.close) rect(-2500, -1600, 5000, 3200, 'rgba(150,249,255,' + 0.14 * power + ')');
    const shock = 69 + spread * 247;
    for (let j = 0; j < 14; j++) {
      const a = 2.4 * j + u * 0.51;
      const d = noise(j + 29);
      const rad = shock * (0.59 + 0.64 * d);
      c.globalAlpha = power * (0.38 + 0.44 * d);
      crescent(
        rad,
        a,
        0.47 + noise(j) * 1.57,
        1.7 + 6.7 * d,
        j % 3 ? '#93ffff' : '#ffffff',
        0.95,
        rad * 0.009,
      );
      crescent(rad + 13, a + 0.063, 0.32 + 0.65 * d, 2.1, '#ffffff', 0.95, rad * 0.006);
    }
    for (let j = 0; j < 25; j++) {
      const a = j * 2.4 + 0.35 * noise(j);
      const d = noise(j + 31);
      const w = (1.46 + 21 * d * d) * power;
      const start = 37 + spread * (51 + 197 * noise(j));
      const len = 42 + 289 * noise(j + 41);
      c.save();
      c.rotate(a);
      c.translate(start, 0);
      c.globalAlpha = power * (0.46 + 0.48 * d);
      const tint = shade(0, 0, len, 0, ['#59ffff22', '#c2ffff', '#ffffff00']);
      const curl = (0.36 * d - 0.16) * len;
      c.beginPath();
      c.moveTo(0, -w);
      c.quadraticCurveTo(len * 0.42, curl - w, len, 1.72 * curl);
      c.lineTo(len * 0.44, curl * 0.85);
      c.lineTo(len * 0.68, curl + 0.35 * w);
      c.quadraticCurveTo(len * 0.18, 0.72 * curl + w, 0, 0);
      c.fillStyle = tint;
      c.fill();
      const separation = w * 1.48;
      ribbon(0, separation, curl / len, len * 0.84, 1.4, '#e5ffff');
      c.restore();
    }
    c.globalAlpha = power;
    glow(0, 0, 243, '#1ceaff', 0.88);
    glow(0, 0, 580, '#deffff', 0.9, 29);
    glow(0, 0, 176, '#ffffff', 1);
    c.restore();
  }

  // Streaks are grouped along the outer margin, converging on the active
  // fist or charge. Their narrow ends never cover the centre of the action.
  function rays(percent, time) {
    if (percent < 0.01) return;
    const anchor = sprites.find((s) => s.kind === 'vortex' || s.kind === 'burst');
    const at = anchor && project(anchor.p);
    const cx = at ? clamp(at.x, 400, 880) : 640;
    const cy = at ? clamp(at.y, 231, 483) : 360;
    c.save();
    for (let j = 0; j < 57; j++) {
      const a = j * 2.4 + noise(j + 5) * 0.086;
      const ca = cos(a),
        sa = sin(a),
        weight = noise(j + 57);
      const reach = min(
        (ca > 0 ? 1280 - cx : cx) / max(0.001, abs(ca)),
        (sa > 0 ? 720 - cy : cy) / max(0.001, abs(sa)),
      );
      const progress = (time * 0.045 + noise(j * 75)) % 1;
      const d = reach * (0.57 + 0.42 * progress + 0.23 * noise(j + 12));
      const w = 1 + 4.7 * weight * weight;
      const x = cx + ca * d,
        y = cy + sa * d;
      c.globalAlpha = percent * (0.12 + 0.26 * weight) * sin(progress * pi);
      ribbon(x, y, a, reach * 0.65, w, j % 3 ? '#fffdfa' : '#92eeff');
      if (j % 3)
        ribbon(
          x + ca * 32 - sa * w * 3,
          y + sa * 32 + ca * w * 3,
          a,
          reach * 0.71,
          w * 0.35,
          '#eefeff',
        );
      if (j % 5 === 0) ribbon(x - sa * 18, y + ca * 18, a, reach * 0.52, 1.3, '#152f6b');
    }
    c.restore();
  }
  // A two-frame white filament with a warm feathered skirt. The beam
  // spans the projected departure and arrival, even on an aerial cross-up.
  function goldFlash(piece, from) {
    const { age, flash, fade, seed } = piece;
    const to = project(piece.to);
    if (!to) return;
    const dx = to.x - from.x,
      dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const s = clamp((from.k + to.k) / 420, 0.5, 1.55);
    c.save();
    c.translate(from.x, from.y);
    c.rotate(angle);
    if (flash > 0.01) {
      c.save();
      c.globalAlpha = flash;
      const radius = length * 0.58 + 120 * s;
      glow(length * 0.5, 0, radius, '#ffb407', 0.92, 66 * s);
      glow(length * 0.5, 0, radius, '#ffee48', 1, 34 * s);
      const extent = 140 * s;
      const h = (1 + 4 * flash) * s;
      const grad = shade(-extent, 0, length + extent, 0, [
        '#ffce0a00',
        '#fff637',
        '#fffffc',
        '#fff69f',
        '#ffe73200',
      ]);
      poly(grad, -extent, 0, 0, -h, length, -0.68 * h, length + extent, 0, length, 0.73 * h, 0, h);
      poly(
        '#fffefa',
        -extent * 0.56,
        0,
        0,
        -0.5 * h,
        length,
        -0.4 * h,
        length + extent * 0.49,
        0,
        length,
        0.44 * h,
        0,
        0.38 * h,
      );
      const center = length * ease(0, 2.4, age);
      glow(center, 0, 160 * s, '#ffe217', 0.95, 90 * s);
      glow(center, 0, 112 * s, '#ffff98', 0.99, 31 * s);
      c.translate(center, 0);
      c.scale(s, s);
      flashBlade();
      c.restore();
    }
    c.globalAlpha = 0.91 * fade;
    for (let i = 0; i < 25; i++) {
      const a = noise(seed + i * 6.1),
        b = noise(seed + i * 4.3);
      const reach = s * (21 + age * 7.9) * (b - 0.5) * 2;
      const x = (a + 0.01 * age) * length;
      const drift = (b - 0.5) * 0.25;
      const d = (13 + 57 * noise(i + seed)) * s;
      if (i % 7 === 0) {
        c.save();
        c.translate(x, reach);
        c.rotate(drift + 0.18 * age);
        poly('#30212a', -11, -2, 6, -1, 9, 3, -5, 2, -3, 1);
        poly('#ffde21', -3, -2, 5, -1, 4, 1, -6, 1);
        c.restore();
      } else {
        ribbon(x, reach, drift, d, s * (1.6 + 2 * noise(i)), i % 2 ? '#fff042' : '#ffb007');
        ribbon(x, reach, drift, d * 0.81, s, '#fffde7');
      }
    }
    c.restore();
    const arrival = ease(0.9, 2.25, age) * (1 - ease(2.15, 5.5, age));
    if (arrival > 0.01) {
      const r = clamp(to.k / 194, 0.5, 1.8);
      glow(to.x, to.y, 134 * r, '#ffbb01', arrival * 0.62);
      glow(to.x, to.y, 174 * r, '#fff054', arrival, 16 * r);
      glow(to.x, to.y, 48 * r, '#fffde1', arrival * 0.85, 41 * r);
      c.save();
      c.translate(to.x, to.y);
      c.globalAlpha = arrival;
      const h = 56 + 73 * arrival;
      ribbon(0, -h * r, pi / 2, h * 2 * r, 3 * r, '#ffe600');
      ribbon(0, -h * r * 0.65, pi / 2, h * 1.45 * r, 1.4 * r, '#ffffff');
      c.restore();
    }
  }

  // Keep the sharp, double-layered silhouette consistent between the
  // instant teleport and the travelling flash. The caller scales the cut.
  function flashBlade() {
    c.save();
    // Cut a white-hot diamond directly through the path, with small
    // torn flecks releasing parallel to the line of motion.
    for (let i = 0; i < 2; i++) {
      c.scale(i ? 0.72 : 1, i ? 0.65 : 1);
      c.beginPath();
      c.moveTo(-148, 0);
      c.quadraticCurveTo(-18, -6, -10, -19);
      c.lineTo(-8, -14);
      c.lineTo(2, -42);
      c.quadraticCurveTo(7, -10, 30, -12);
      c.lineTo(22, -7);
      c.lineTo(121, -1);
      c.quadraticCurveTo(12, 4, 9, 19);
      c.lineTo(6, 13);
      c.lineTo(-1, 38);
      c.quadraticCurveTo(-8, 8, -37, 10);
      c.lineTo(-28, 6);
      c.closePath();
      c.fillStyle = i ? '#fffffc' : '#fff65c';
      c.fill();
    }

    c.restore();
  }
  function dashLight(piece, origin) {
    const dest = project(piece.to);
    if (!dest) return;
    const { age, lift, land, ending, drift, seed, run } = piece;
    const dx = dest.x - origin.x,
      dy = dest.y - origin.y;
    const full = Math.hypot(dx, dy);
    const d = full * (1 - drift);
    const r = clamp(dest.k / 180, 0.57, 1.49);
    const extent = ease(0, 81 * r, full);
    const angle = full > 1 ? Math.atan2(dy, dx) : 0;
    // The take-off stays fixed in the arena as the core races away.
    if (lift > 0.001) {
      const k = clamp(origin.k / 180, 0.56, 1.51);
      c.save();
      c.translate(origin.x, origin.y);
      c.scale(k, k);
      c.globalAlpha = lift;
      glow(0, 0, 164, '#ff9700', 0.88, 107);
      glow(0, 0, 45, '#ffe603', 0.91, 191);
      ribbon(0, -149, pi / 2, 290, 6.2, '#ffd000');
      ribbon(0, -120, pi / 2, 239, 3.3, '#fffffc');
      c.rotate(angle);
      c.scale(0.76 + 0.39 * lift, 1.05 + 0.73 * lift);
      flashBlade();
      c.restore();
    }
    c.save();
    c.translate(dest.x, dest.y);
    c.rotate(angle);
    // Short trails at arena walls. On unobstructed runs hold a single
    // bright thread between the moving glint and the fading launch.
    if (extent > 0.001) {
      c.globalAlpha = ending * extent;
      glow(-d * 0.53, 0, d * 0.64 + 88 * r, '#ff9600', 0.94, 57 * r);
      glow(-d * 0.5, 0, d * 0.59 + 52 * r, '#ffdf00', 1, 24 * r);
      const h = (3.9 + 1.35 * land) * r;
      const back = -d - 79 * r;
      const grad = shade(back, 0, 12 * r, 0, ['#ff970000', '#ffb302', '#fff13a', '#fffdf8']);
      poly(grad, back, 0, -d * 0.6, -h * 1.06, 0, -h * 0.55, 0, h * 0.79, -d * 0.64, h);
      poly(
        '#fffff6',
        -d - 15 * r,
        0,
        -d * 0.36,
        -h * 0.48,
        0,
        -h * 0.41,
        0,
        h * 0.33,
        -d * 0.47,
        h * 0.32,
      );
    }
    for (let j = 0; j < 20; j++) {
      const u = (age * 0.077 + noise(j + seed)) % 1;
      const x = -u * (d + 19 * r),
        y = (noise(seed + j * 7) - 0.5) * r * (73 + 88 * u);
      const len = (24 + 99 * noise(seed + j + 18)) * r * (0.28 + 0.72 * run);
      c.globalAlpha = ending * sin(pi * u);
      const skew = -y * 0.00107;
      if (j % 5 === 0) {
        c.save();
        c.translate(x, y);
        c.rotate(0.24 * age + seed + j);
        c.scale(r, r);
        poly('#502031', -9, -1.6, 5, -2.7, 9, 0, 3, 3, -1, 1);
        poly('#ffdd17', -7, 0, 4, -2, 7, -1, 3, 1);
        c.restore();
      } else {
        ribbon(x - len, y, skew, len, 2.84 * r, j % 3 ? '#ffe637' : '#ffa20e');
        ribbon(x - len * 0.94, y, skew, len * 0.83, 1.44 * r, '#ffffec');
      }
    }
    // Collapsing the flash on re-entry uncovers the new pose quickly.
    const burn = 1 - ease(8.18, 10.9, age);
    if (burn > 0.001) dashFlare(r, age, max(lift, land), burn, run);
    c.restore();
  }
  function dashFlare(r, age, beat, burn, run) {
    const breath = 0.96 + 0.04 * sin(age * 2.54);
    const half = 0.77 + 0.23 * run;
    c.globalAlpha = burn;
    c.scale(r * breath, r * breath);
    glow(0, 0, 221 * half, '#ff8500', 0.89, 135);
    glow(0, 0, 172 * half, '#ffda08', 0.97, 98);
    glow(0, 0, 125, '#fff026', 1, 46);
    glow(0, 0, 34, '#fff67c', 0.94, 131);
    const v = 119 + 48 * beat;
    ribbon(0, -v, pi / 2, 2 * v, 6.9, '#ffe124');
    ribbon(0, -v * 0.86, pi / 2, v * 1.72, 2.68, '#fffff6');
    c.save();
    c.rotate(0.59 + 0.07 * sin(age));
    ribbon(-71, 0, 0, 142, 3.7, '#ffe641');
    ribbon(-67, 0, 0, 128, 1.62, '#fffff1');
    c.restore();
    c.scale((1.15 + beat * 0.35) * half, 1.54 + 0.43 * beat);
    flashBlade();
    glow(0, 0, 46, '#fffffc', 0.98, 17);
  }
  function sealStamp(piece, pos) {
    const { u, seed } = piece;
    const hit = 1 - ease(0.046, 0.23, u);
    const open = ease(0.018, 0.13, u);
    const fade = 1 - ease(0.52, 0.96, u);
    if (fade < 0.01) return;
    const scale = clamp(pos.k / 192, 0.46, 1.45);
    c.save();
    c.translate(pos.x, pos.y);
    c.scale(scale, scale);
    glow(0, 0, 99, '#ff7507', (0.54 + 0.33 * hit) * fade);
    // Chips of vermilion lacquer and gold dust spring from the stamp.
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4 + seed;
      const t = noise(i + seed);
      const r = 32 + (34 + 91 * t) * (1 - (1 - u) ** 3);
      c.globalAlpha = fade * open * (0.52 + 0.48 * t);
      ribbon(
        r * cos(a),
        r * sin(a) + u * u * 27,
        a + 0.58 * t,
        7 + 16 * (1 - u),
        1.8 + 2 * t,
        i % 4 ? '#ffea42' : '#3d1622',
      );
    }
    c.globalAlpha = fade;
    const size = (0.79 + 0.47 * hit + 0.1 * sin(u * pi)) * (1 - 0.28 * ease(0.67, 0.96, u));
    c.rotate(0.17 * hit - 0.075);
    c.scale(size, size);
    for (let j = 0; j < 4; j++) {
      c.rotate(pi * 0.5);
      crescent(44, -0.13, 1.52, 5.4, '#491320', 1, 1.32);
      crescent(44, -0.08, 1.46, 3.6, '#ffac0a', 1, 0.85);
      crescent(50, 0.25, 1.17, 1.76, '#fff791', 1, 1.1);
      poly('#491320', 0, -39, 18, -14, 8, -16, 0, -25, -9, -14, -18, -15);
      poly('#ffde24', 0, -35, 13, -17, 0, -28, -11, -16);
      poly('#fffcca', 0, -50, 4, -43, 0, -38, -4, -43);
    }
    poly('#5b101b', 0, -21, 21, 0, 0, 21, -21, 0);
    poly('#ff9814', 0, -17, 17, 0, 0, 17, -17, 0);
    poly('#fff7a7', 0, -11, 11, 0, 0, 11, -11, 0);
    glow(0, 0, 103, '#fffc8a', hit, 18);
    c.restore();
  }

  // Draw the contact itself on top of the striking hand. Its long edge
  // follows the action. Keep the victim's reaction visible on the next beat.
  function contactBloom(piece, pos) {
    const { seed, elapsed, dir, size, art } = piece;
    const { style, angle, tint, edge, launch } = art;
    const slash = style === 'cut',
      foot = style === 'kick',
      guard = style === 'guard';
    const life = launch ? 15 : guard ? 9 : 10;
    const u = clamp(elapsed / life, 0, 1);
    if (u >= 1) return;
    const pulse = 1 - ease(0.39, guard ? 3.3 : launch ? 5.1 : 3.95, elapsed);
    const pressure = 1 - ease(1.6, guard ? 7.3 : 6.9, elapsed);
    const expand = 1 - (1 - u) ** 3;
    const scale =
      clamp(pos.k / 195, 0.42, 1.39) *
      size *
      (guard ? 1.03 : launch ? 0.9 : foot ? 0.96 : slash ? 1 : 0.84);
    c.save();
    c.translate(pos.x, pos.y);
    c.scale(scale * dir, scale);
    c.rotate(angle);
    if (pressure > 0.01) {
      c.save();
      c.globalAlpha = pressure;
      if (guard) {
        // A block folds the strike back towards its source. The bright
        // rim collapses, leaving two pieces of the shield to travel out.
        c.scale(0.44 + 0.18 * expand, 1);
        const r = 65 + 44 * expand;
        crescent(r, 1.72, 2.97, 13 * pressure, tint + 'aa', 1, 0.81);
        crescent(r + 2, 1.84, 2.57, 5 * pressure, edge, 1, 1.45);
        crescent(r + 14, 2.2, 1.33, 1.8, '#ffffff');
        crescent(r * 0.73, 2.85, 1.5, 2, tint);
      } else if (slash) {
        // A split sliver of light peels away from the blade.
        const travel = 51 * expand;
        c.translate(travel, -11 * expand);
        c.rotate(0.21 * expand);
        c.scale(1, 0.67);
        const span = 117 + 83 * expand;
        poly(tint + '84', -span * 0.75, 6, -7, -24 * pressure, span, 0, 13, 14 * pressure);
        poly(edge, -span, 13, 0, -8 * pressure, span, 0, 7, 4 * pressure);
        ribbon(-span * 0.68, 24, -0.17, span * 1.62, 3 * pressure, edge);
        ribbon(-span * 0.14, -28, 0.049, span * 0.77, 2.7, tint);
      } else {
        // A heel opens a long fan. A jab leaves a compact bent rim.
        const r = 32 + (foot ? 129 : 92) * expand;
        const start = foot ? -1.79 : -1.25 + sin(seed) * 0.31;
        const arc = foot ? 2.94 : 2.26;
        c.scale(foot ? 0.69 : 0.62, foot ? 1.04 : 0.92);
        crescent(r, start, arc, 11 * pressure, tint + 'ad', 1, 1.7);
        crescent(r - 1, start + 0.23, arc * 0.76, 5.4 * pressure, edge, 1, 1.45);
        crescent(r + 9, start - 0.18, arc * 0.57, 1.4, '#ffffff', 1, 0.75);
        if (foot || launch) {
          crescent(r + 23, start + 1.71, 1.17, 2.5 * pressure, edge);
          crescent(r - 12, start - 0.12, 1.97, 1.9 * pressure, paper);
        }
      }
      c.restore();
    }
    if (pulse > 0.008) {
      c.save();
      c.globalAlpha = pulse;
      const reach = 1 + expand * 0.57;
      glow(0, 0, 136, tint, 0.7, slash ? 46 : 84);
      glow(0, 0, slash ? 210 : 129, edge, 0.78, slash ? 10 : 21);
      glow(0, 0, 36, '#ffffff', 1);
      c.scale(reach, 1);
      if (slash) {
        poly('#ffffff', -134, 5, -12, -4, 5, -16, 4, -5, 149, 0, 8, 5, -3, 16, -2, 5);
        poly(edge, -35, 11, -11, 6, 18, 41, -16, 14, -66, 29);
      } else if (guard) {
        poly(
          '#f3ffff',
          -77,
          -4,
          -17,
          -8,
          -32,
          -37,
          8,
          -9,
          20,
          1,
          1,
          16,
          -17,
          51,
          -12,
          12,
          -72,
          29,
          -24,
          7,
        );
      } else if (foot) {
        poly(
          edge,
          -113,
          6,
          -22,
          -12,
          -51,
          -32,
          5,
          -17,
          48,
          -66,
          25,
          -17,
          141,
          -19,
          42,
          -1,
          75,
          8,
          25,
          12,
          49,
          41,
          -8,
          18,
          -74,
          37,
          -26,
          10,
        );
        poly(
          '#ffffff',
          -98,
          4,
          -14,
          -8,
          3,
          -28,
          8,
          -12,
          74,
          -35,
          24,
          -6,
          105,
          -2,
          8,
          11,
          -4,
          32,
          -9,
          13,
          -43,
          24,
          -22,
          8,
        );
      } else {
        poly(
          edge,
          -54,
          -7,
          -16,
          -12,
          -19,
          -38,
          6,
          -13,
          62,
          -36,
          32,
          -8,
          112,
          1,
          22,
          13,
          46,
          32,
          8,
          19,
          -4,
          48,
          -11,
          17,
          -35,
          25,
          -23,
          5,
          -62,
          1,
        );
        poly(
          '#fffef7',
          -51,
          0,
          -9,
          -6,
          -29,
          -23,
          6,
          -8,
          14,
          -25,
          13,
          -9,
          78,
          1,
          22,
          8,
          32,
          19,
          5,
          12,
          -2,
          34,
          -6,
          12,
          -32,
          15,
          -17,
          5,
        );
      }
      c.restore();
    }
    // Jagged split fragments on the foreground side of the impact.
    // The larger, slower trails live in the 3D strip batch.
    const fade = (1 - u) ** 1.13;
    c.globalAlpha = fade;
    for (let i = 0; i < (launch ? 14 : 9); i++) {
      const seedI = seed + i * 13;
      const v = noise(seedI);
      const a =
        (noise(seedI + 7) - 0.5) * (slash ? 1.64 : 2.77) + ((i % 4 === 0) !== guard ? pi : 0);
      const d = 12 + (42 + 109 * v) * expand;
      const x = cos(a) * d,
        y = sin(a) * d + 35 * u * u;
      const l = (24 + 82 * noise(seedI + 4)) * fade;
      if (i % 3) {
        ribbon(x, y, a + 0.23 * u, l, 2.3 + 1.81 * v, tint);
        ribbon(x, y, a + 0.23 * u, l * 0.8, 1.43, edge);
      } else {
        c.save();
        c.translate(x, y);
        c.rotate(a + u * 4);
        c.globalAlpha *= ease(0.01, 0.2, u);
        poly('#242034', -6, 0, -2, -2, 9 + 6 * v, -1, 3, 3, 1, 1);
        poly('#16192c', -7, 3, -4, 3, -3, 5, -7, 4);
        c.restore();
      }
    }
    c.restore();
  }
  // Ink the palest filaments over the bloom at the projected palm. Hold
  // each branching pattern for three frames so it reads through the dash.
  function paintChidori(x, y, scale, piece, time) {
    const { heat, contact } = piece;
    const frame = Math.floor(time / 3);
    const reach = (contact ? 210 : 86) * (0.55 + 0.45 * heat);
    const forkCount = contact ? 13 : 8;
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = heat;
    glow(0, 0, reach * 0.86, '#2973ff', 0.88);
    glow(0, 0, contact ? 61 : 38, '#b8fcff', 0.96);
    for (let j = 0; j < forkCount; j++) {
      const seed = frame * 71 + j * 143;
      const angle = ((j + noise(seed) * 0.77) * tau) / forkCount + time * 0.023;
      const length = reach * (0.54 + 0.68 * noise(seed + 3));
      const width = (contact ? 5.1 : 2.7) * (0.35 + noise(seed + 7));
      c.save();
      c.rotate(angle);
      let px = 0,
        py = 0;
      for (let i = 1; i <= 6; i++) {
        const nx = (length * (i + (i % 2 ? 0.38 : -0.38))) / 6;
        const ny = length * (noise(seed + 19 * i) - 0.5) * 0.26;
        const w = (width * (7 - i)) / 6;
        poly('#53aaff66', px, py - 2.1 * w, nx, ny - w, nx, ny + w, px, py + 2.1 * w);
        poly('#f1ffff', px, py - w, nx, ny - w * 0.5, nx, ny + w * 0.5, px, py + w);
        if (i === 3 || i === 5) {
          const side = ny > 0 ? 1 : -1;
          ribbon(nx, ny, side * 0.65, length * 0.33, w * 0.47, '#c6eaff');
        }
        px = nx;
        py = ny;
      }
      c.restore();
    }
    for (let j = 0; j < (contact ? 65 : 26); j++) {
      const angle = j * 2.4 + time * 0.009;
      const u = (noise(j * 31) + time * 0.036) % 1;
      const d = reach * (0.12 + u * (0.4 + noise(j + 11)));
      const w = (0.6 + noise(j * 17) * 2.7) * sin(pi * u);
      const dx = d * cos(angle),
        dy = d * sin(angle);
      ribbon(dx, dy, angle, w * (contact ? 9 : 3.8), w, '#ffffff');
      if (j % 5 === 1) glow(dx, dy, 5 * w, '#91b9ff', 0.68);
    }
    c.restore();
  }
  function paintEye(x, y, r, age, fade) {
    c.save();
    c.translate(x, y);
    c.globalAlpha = clamp(fade, 0, 1);
    c.rotate(-0.075);
    c.scale(r, r);
    c.beginPath();
    c.moveTo(-1.67, 0);
    c.quadraticCurveTo(-0.14, -1.43, 1.67, -0.05);
    c.quadraticCurveTo(0.23, 1.35, -1.67, 0);
    c.fillStyle = '#16051d';
    c.fill();
    c.lineWidth = 0.064;
    c.strokeStyle = '#f1bcff';
    c.stroke();
    c.clip();
    const disk = (radius, color) => {
      c.beginPath();
      c.arc(0, 0, radius, 0, tau);
      c.fillStyle = color;
      c.fill();
    };
    disk(0.82, '#cc1b44');
    c.rotate(age * 0.026);
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(0, -0.79);
      c.quadraticCurveTo(0.33, -0.39, 0.17, 0.03);
      c.lineTo(-0.17, 0.03);
      c.quadraticCurveTo(-0.33, -0.37, 0, -0.79);
      c.fillStyle = '#160719';
      c.fill();
      c.rotate(pi / 3);
    }
    disk(0.25, '#f6324b');
    disk(0.14, '#080411');
    c.restore();
  }
  // Three points frame a blade, four match the permanent seal. Keep the
  // offscreen arrow attached to the warp location even behind the camera.
  function warpMarker(blade, b, time) {
    const pos = bladeScreen(blade, b.stop ? 0 : time - b.time);
    const side = (b.split ? 320 : 640) - 36;
    c.save();
    if (!pos || abs(pos.x - 640) > side || pos.y < 150 || pos.y > 650) {
      if (!pos) centre.applyMatrix4(camera.matrixWorldInverse);
      const dx = pos ? pos.x - 640 : centre.x;
      const dy = pos ? pos.y - 360 : max(0.01, centre.z - centre.y);
      const reach = min(side / max(0.001, abs(dx)), (dy < 0 ? 210 : 290) / max(0.001, abs(dy)));
      c.translate(640 + dx * reach, 360 + dy * reach);
      c.rotate(Math.atan2(dy, dx));
      glow(0, 0, 24, '#ffb017', 0.44);
      poly('#391509', 17, 0, -11, 11, -6, 0, -11, -11);
      poly('#ffae10', 13, 0, -8, 8, -4, 0, -8, -8);
      poly('#fff8bb', 13, 0, -4, 0, -8, -8);
    } else {
      const scale = clamp(pos.k * 0.32, 20, 32) / 24;
      c.translate(pos.x, pos.y);
      c.scale(scale, scale);
      c.rotate(-pi / 2 + 0.11 * sin(time * 0.091));
      const points = blade.seal ? 4 : 3;
      for (let i = 0; i < points; i++) {
        crescent(21, 0.18, tau / points - 0.36, 2.8, '#391509');
        crescent(21, 0.23, tau / points - 0.47, 1.4, '#ffda47');
        poly('#391509', 12, 0, 26, -7, 23, 0, 26, 7);
        poly('#ffbb13', 15, 0, 23, -4, 21, 0, 23, 4);
        poly('#fff9c4', 15, 0, 23, -4, 21, 0);
        c.rotate(tau / points);
      }
    }
    c.restore();
  }

  function overlay(b, time) {
    const target = b.p[b.localSeat ?? 0];
    if (!b.finale && target.illusion && !b.cut && !b.ending && b.kind !== 1) {
      const age = ILLUSION_TICKS - target.illusion;
      const fade = ease(0, 11, age) * ease(0, 24, target.illusion);
      paintEye(640, 164 + 6 * sin(age * 0.06), 62 + 67 * (1 - ease(0, 27, age)), age, fade * 0.4);
      txt('Genjutsu', 640, 631, 32, '#ffcdee', 'center', brushTitle, 6, 0.03);
    }
    if (!b.finale && b.phantomAge != null) {
      const t = b.phantomAge;
      rays(0.68 * ease(1, 13, t) * (1 - ease(17, 25, t)), time);
      // A brief cool wash covers the cut back to the real fighter positions.
      const dissolve = ease(PHANTOM_TICKS - 7, PHANTOM_TICKS, t);
      if (dissolve > 0) {
        c.save();
        c.globalAlpha = dissolve;
        rect(0, 0, 1280, 720, '#e6f5ff');
        c.restore();
      }
    }
    if (!b.finale && !captiveView(b) && (b.cut || b.stop || b.p.some((f) => f.hidden))) {
      const force = b.cut ? 0.51 * sin((pi * b.cut) / 38) : b.stop ? min(1, b.stop * 0.16) : 0.67;
      rays(b.p.some((f) => f.mode === 'dance' && f.hidden) ? force * 0.54 : force, time);
    }
    for (const piece of sprites) {
      const pos = project(piece.p);
      if (!pos) continue;
      const { x, y, k } = pos,
        { kind, u, color, size, seed } = piece;
      const scale = clamp(k / 192, 0.48, 1.75);
      if (kind === 'rift') {
        c.save();
        c.translate(x, y);
        c.rotate(-0.71);
        c.scale(scale, scale);
        c.globalAlpha = piece.alpha;
        const w = 139 + 201 * piece.cut;
        glow(0, 0, w, '#b142ff', 0.91, 16 + piece.cut * 56);
        ribbon(-w, 0, 0, 2 * w, 2 + 7 * piece.cut, '#f3dcff');
        ribbon(0, -42, pi / 2, 84, 3, '#ffffff');
        c.restore();
      } else if (kind === 'chidori') paintChidori(x, y, scale, piece, time);
      else if (kind === 'eye') paintEye(x, y, 17 * scale, piece.age, piece.alpha);
      else if (kind === 'light') {
        glow(x, y, size * k, color, piece.alpha);
      } else if (kind === 'vortex') {
        orbLight(piece, pos, b.finale?.age ?? time, b);
      } else if (kind === 'detonate') {
        detonate(piece, pos);
      } else if (kind === 'charge') {
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 48; i++) {
          const a = 2.4 * i + time * 0.067;
          const d = (noise(i + 66) + u * 1.9) % 1;
          c.globalAlpha = d * ease(0, 0.17, u);
          const r = (1 - d) * 370 + 45;
          ribbon(
            x + r * cos(a),
            y + r * sin(a),
            a + 0.4,
            63 * d,
            1.3 + 1.5 * noise(i),
            i % 3 ? color : paper,
          );
        }
        c.restore();
        glow(x, y, 248, color, 0.25, 12);
      } else if (kind === 'blink') {
        celestialFlash(piece, pos, scale);
      } else if (kind === 'flashPath') {
        goldFlash(piece, pos);
      } else if (kind === 'burst') {
        contactBloom(piece, pos);
      } else if (kind === 'stepFlare') {
        c.save();
        c.translate(x, y);
        // A slender moving glint opens to the full cross flare at either end.
        c.scale(0.76 + 0.22 * piece.beat, 0.48 + 0.38 * piece.beat);
        dashFlare(scale, piece.age, piece.beat, piece.burn, piece.run);
        c.restore();
      } else if (kind === 'dashWake') {
        dashLight(piece, pos);
      } else if (kind === 'seal') {
        sealStamp(piece, pos);
      } else if (kind === 'mark') {
        c.save();
        c.translate(x, y);
        c.scale(scale, scale);
        glow(0, 0, 47, '#ffb002', 0.85);
        for (let i = 0; i < 4; i++) {
          poly('#aa3b08', 0, -17, 8, -6, 0, -11, -8, -6);
          poly('#ffed4d', 0, -14, 7, -6, 0, -9, -7, -6);
          c.rotate(pi / 2);
        }
        c.restore();
      } else if (kind === 'break') {
        txt('Guard Break!', x, y - 44 * u, 29, gold, 'center', display, 5, 0.13);
      }
    }
    if (b.finale) return;
    const blade = typeof kunaiPreview === 'function' && kunaiPreview(b);
    if (blade) warpMarker(blade, b, time);
    if (b.flash > 0.004 && !captiveView(b))
      rect(0, 0, 1280, 720, 'rgba(245,253,255,' + b.flash + ')');
  }
  return { update, overlay, spark };
};
