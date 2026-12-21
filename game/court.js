'use strict';

// Damage on the paving is drawn in world space, beneath the cast shadows.
// Both motifs are painted once. Reuse the same six quads across all rounds.
window.makeCourtDetails = function (scene) {
  const T = THREE;
  const { sin, cos, PI } = Math;
  function stamp(burn) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const pen = canvas.getContext('2d');
    pen.translate(256, 256);
    const stain = pen.createRadialGradient(0, 0, 0, 0, 0, 222);
    stain.addColorStop(0, burn ? '#1b102aff' : '#413135c9');
    stain.addColorStop(0.49, burn ? '#311a31ca' : '#5c393427');
    stain.addColorStop(1, '#31243100');
    pen.fillStyle = stain;
    pen.fillRect(-256, -256, 512, 512);

    // A broken circular footprint with rough edges and brush drag.
    for (let i = 0; i < (burn ? 192 : 92); i++) {
      const a = i * 2.4;
      const r = 18 + noise(i + 147) * (burn ? 124 : 51);
      const w = 0.75 + noise(i) * (burn ? 11 : 4);
      pen.save();
      pen.rotate(a);
      pen.translate(r, 0);
      pen.fillStyle = burn ? (i % 7 ? '#180e24a4' : '#8935216c') : '#463134a3';
      pen.beginPath();
      pen.moveTo(-r * 0.49, 0);
      pen.lineTo(5, -w);
      pen.lineTo(13 + noise(i * 13) * 85, 0.6 * w);
      pen.lineTo(4, w);
      pen.fill();
      pen.restore();
    }
    if (!burn) {
      // Draw each seam as a taper with a chipped, light-catching lip.
      // Short secondary fissures branch off the main load lines.
      function split(x, y, a, length, w, seed, branch) {
        const steps = branch ? 5 : 9;
        for (let i = 0; i < steps; i++) {
          const v = 1 - i / steps;
          const turn = a + (noise(seed + i * 5) - 0.5) * 1.27;
          const d = (length * (0.68 + 0.53 * noise(seed + i))) / steps;
          const dx = cos(turn) * d,
            dy = sin(turn) * d;
          const ex = x + dx,
            ey = y + dy;
          const margin = w * v * (0.54 + 0.78 * noise(seed + 67 + i));
          const nx = (-dy * margin) / d,
            ny = (dx * margin) / d;
          for (let side = 1; side >= 0; side--) {
            const inset = side * v * (branch ? 1.8 : 3.7);
            pen.fillStyle = side ? '#ffe7b8e7' : '#32232bed';
            pen.beginPath();
            pen.moveTo(x - nx - dx * 0.06, y - ny - dy * 0.06 + inset);
            pen.lineTo(ex - 0.33 * nx, ey - 0.33 * ny + inset);
            pen.lineTo(ex + 0.66 * nx, ey + 0.66 * ny + inset);
            pen.lineTo(x + nx, y + ny + inset);
            pen.fill();
          }
          x = ex;
          y = ey;
          if (!branch && (i === 2 || i === 5))
            split(
              x,
              y,
              a + (i === 2 ? 0.94 : -0.79),
              length * v * 0.54,
              w * 0.47,
              seed + i * 29,
              true,
            );
        }
      }
      const seams = [
        [-0.31, 252, 5.2],
        [0.42, 179, 3.4],
        [0.91, 129, 3.8],
        [1.46, 241, 6.4],
        [2.13, 98, 2.7],
        [2.58, 175, 3.7],
        [3.19, 234, 5.7],
        [3.88, 175, 4.3],
        [4.43, 117, 2.5],
        [4.97, 235, 4.3],
        [5.37, 148, 3.9],
      ];
      seams.forEach(([a, r, w], i) => split(0, 0, a, r, w, i * 97, false));
      for (let i = 0; i < 95; i++) {
        const r = 8 + 181 * noise(i + 54) ** 2;
        const x = cos(i * 2.4) * r,
          y = sin(i * 2.4) * r;
        const w = 0.85 + 10 * noise(17 * i) * (1 - r / 202);
        pen.fillStyle = '#513c3be2';
        pen.beginPath();
        pen.moveTo(x - w, y);
        pen.lineTo(x + w * 0.3, y - 0.9 * w);
        pen.lineTo(x + w, y + w);
        pen.lineTo(x, y + 0.65 * w);
        pen.fill();
        pen.fillStyle = i % 2 ? '#b49375c7' : '#e6cbaaec';
        pen.beginPath();
        pen.moveTo(x - w, y);
        pen.lineTo(x + 0.39 * w, y - w);
        pen.lineTo(x + 0.79 * w, y + 0.22 * w);
        pen.fill();
      }
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  const crack = stamp(false),
    soot = stamp(true);
  const quad = new T.PlaneGeometry(2, 2);
  const marks = [];
  // Bent leaf blades turn through the sun. All motion is evaluated from
  // the fight clock, so the same frame can be revisited or held on pause.
  const blades = new T.InstancedBufferGeometry();
  blades.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        -0.72, 0.03, 0, -0.34, 0.1, -0.21, -0.28, -0.03, 0, -0.34, 0.17, 0.2, 0.11, 0.04, -0.24,
        0.24, 0, 0, 0.14, 0.14, 0.19, 0.74, 0.18, 0,
      ],
      3,
    ),
  );
  blades.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 5, 2, 5, 3, 3, 5, 6, 4, 7, 5, 5, 7, 6]);
  blades.instanceCount = 72;
  const seeds = new Float32Array(4 * blades.instanceCount);
  for (let i = 0; i < seeds.length; i++) seeds[i] = noise(840 + i);
  blades.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4));
  const wind = { value: 0 },
    shock = { value: new T.Vector4() };
  const air = new T.Mesh(
    blades,
    new T.ShaderMaterial({
      uniforms: { wind, shock },
      side: T.DoubleSide,
      vertexShader: `
      attribute vec4 seed;
      varying vec3 pigment;
      uniform float wind;
      uniform vec4 shock;
      mat2 turn(float a) { float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
      void main() {
        float phase = fract(wind * (.053 + .041*seed.y) + seed.x);
        float arc = phase*24.+seed.z*19.;
        vec3 p = vec3((seed.w-.5)*26.+phase*6.-3., 4.3*(1.-phase), (seed.z-.5)*21.);
        p += vec3(.69*cos(arc*.63),.14*sin(arc),.81*cos(arc*.42));
        // Lift the nearest leaves ahead of the dust ring, then let go.
        vec2 d = p.xz - shock.xy;
        float dist = length(d);
        float blast = shock.w*(1.-smoothstep(1.,4.,dist))*(1.-smoothstep(0.,2.,p.y));
        blast *= smoothstep(dist*.12, .19 + dist*.12, shock.z)*(1.-smoothstep(.44,1.,shock.z));
        p += vec3(d.x, 1.4, d.y)*blast;
        vec3 q = position;
        q.yz = turn(arc+.24*sin(arc)) * q.yz;
        q.xz = turn(arc*.84+seed.w*6.28) * q.xz;
        q.xy = turn(.51*cos(arc)+blast*5.)*q.xy;
        vec4 eye = viewMatrix*vec4(p,1.);
        float size = (.05+.062*seed.y)*smoothstep(1.8,3.5,-eye.z);
        size *= smoothstep(-.02,.28,p.y)*smoothstep(0.,.12,phase);
        pigment = mix(vec3(.18,.41,.101),vec3(.595,.61,.099),seed.z);
        if (seed.y>.66) pigment=mix(vec3(.895,.366,.051),vec3(1.,.72,.216),seed.w);
        pigment *= .77+position.z+.21*cos(arc);
        gl_Position=projectionMatrix*viewMatrix*vec4(p+q*size,1.);
      }`,
      fragmentShader: `
      varying vec3 pigment;
      void main(){
        gl_FragColor=vec4(pigment*(gl_FrontFacing ? 1. : .56),1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  air.frustumCulled = false;
  air.name = 'Drifting leaves';
  scene.add(air);
  return (b, frame, privateView) => {
    air.visible = !b.portrait && !privateView;
    wind.value = frame / 60;
    const latest = b.scars.at(-1);
    if (latest && !latest.scorch)
      shock.value.set(
        latest.x / 143,
        latest.z / 143,
        (frame - latest.born) / 58,
        latest.radius * 0.61,
      );
    else shock.value.w = 0;
    let n = 0;
    if (!b.portrait && !privateView)
      for (const mark of b.scars) {
        const age = frame - mark.born;
        if (age < 0 || age >= 600) continue;
        if (n === marks.length) {
          const m = new T.Mesh(
            quad,
            new T.MeshBasicMaterial({
              map: crack,
              transparent: true,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -1,
            }),
          );
          m.name = 'Weathered paving';
          m.renderOrder = 1;
          scene.add(m);
          marks.push(m);
        }
        const mesh = marks[n++];
        const spread = T.MathUtils.smoothstep(age, -2, 5);
        const fade = 1 - T.MathUtils.smoothstep(age, 365, 600);
        mesh.visible = true;
        mesh.position.set(mark.x / 143, 0.003, mark.z / 143);
        mesh.rotation.set(-PI / 2, 0, mark.born * 2.4);
        mesh.scale.setScalar(mark.radius * (0.79 + 0.21 * spread));
        mesh.material.map = mark.scorch ? soot : crack;
        mesh.material.opacity = (mark.scorch ? 0.66 : 0.88) * fade * spread;
      }
    for (; n < marks.length; n++) marks[n].visible = false;
  };
};
