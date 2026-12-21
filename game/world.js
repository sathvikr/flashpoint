'use strict';

// World units are metres. Every mesh here is static except for the flags,
// clouds and billowing leaves. Geometry with the same paint is batched once.
window.makeWorld3D = function makeWorld3D(scene) {
  const firstDaylightMesh = scene.children.length;
  const T = THREE;
  const { sin, cos, PI, sqrt, max, min } = Math,
    TAU = PI * 2;
  const clock = { value: 0 };
  let seed = 219851;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const range = (a, b) => a + (b - a) * rand();
  const tint = (rgb, s) => rgb.map((x) => min(1, x * s));
  const white = [1, 1, 1];
  const mix = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);
  const at = (p, a, r, h) => [p[0] + r * cos(a), p[1] + h, p[2] + r * sin(a)];
  const paint = (width, height, draw) => {
    const tile = document.createElement('canvas');
    tile.width = width;
    tile.height = height;
    draw(tile.getContext('2d'));
    return new T.CanvasTexture(tile);
  };
  function repeat(tex) {
    tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }
  // Textures and brush colors are in display space. The stage uses its own
  // cel lighting so it is independent of the fighters' per-pixel lighting.
  // Screen-space derivatives jump at the panorama's periodic UV seam.
  // Use the original painting directly there to avoid a one-pixel mip line.
  const valleyTexture = new T.Texture(image.valley);
  valleyTexture.minFilter = T.LinearFilter;
  valleyTexture.generateMipmaps = false;
  valleyTexture.needsUpdate = true;
  // The artwork is painted in sRGB. Return linear light to the stage so
  // rendering into a texture and drawing to the screen have identical color.
  const outputPaint = `
    gl_FragColor.rgb = max(vec3(0.),gl_FragColor.rgb);
    gl_FragColor.rgb = mix(gl_FragColor.rgb/12.92,
      pow((gl_FragColor.rgb+.055)/1.055,vec3(2.4)),
      step(vec3(.04045),gl_FragColor.rgb));
    #include <colorspace_fragment>
  `;
  // Two independent, band-limited washes, coarse light patches and fine
  // pigment. Bake once so the pixel shaders don't evaluate fractal noise.
  function watercolor() {
    const width = 256;
    const data = new Uint8Array(width * width * 4);
    const smooth = (x) => x * x * (3 - 2 * x);
    for (const n of [4, 9, 19, 38, 76, 152]) {
      const cells = Float32Array.from({ length: n * n * 2 }, rand);
      const layer = n < 10 ? 0 : n < 30 ? 1 : 2;
      const gain = [105, 68, 27][layer] * (n === 4 || n === 19 || n === 76 ? 0.62 : 0.38);
      for (let y = 0; y < width; y++) {
        const v = (y * n) / width,
          j = Math.floor(v),
          f = smooth(v - j);
        const top = j * n,
          bottom = ((j + 1) % n) * n;
        for (let x = 0; x < width; x++) {
          const u = (x * n) / width,
            k = Math.floor(u),
            b = (k + 1) % n,
            t = smooth(u - k);
          const idx = (y * width + x) * 4;
          for (let c = 0; c < 2; c++) {
            const a = top + c * n * n,
              d = bottom + c * n * n;
            const value =
              ((1 - t) * cells[a + k] + t * cells[a + b]) * (1 - f) +
              ((1 - t) * cells[d + k] + t * cells[d + b]) * f;
            data[idx + c] += gain * value;
            if (c === 0 && layer === 0) data[idx + 2] += gain * value * 2.4;
          }
          data[idx + 3] = rand() * 255;
        }
      }
    }
    const tex = new T.DataTexture(data, width, width);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
    return tex;
  }
  const wash = watercolor();
  const sky = new T.Mesh(
    new T.SphereGeometry(173, 48, 20),
    new T.ShaderMaterial({
      uniforms: {
        pano: { value: valleyTexture },
        time: clock,
        stormClouds: { value: wash },
        storm: { value: 0 },
      },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
      fragmentShader: `uniform sampler2D pano,stormClouds;uniform float time,storm;varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float az=atan(d.x,-d.z)*.63661977;
        float el=asin(clamp(d.y,-1.,1.));
        float v=.305+max(0.,el)*1.48;
        // The lower sample isolates the blue mountain range. Sampling
        // the clouds separately leaves clear sight lines through the valley.
        float horizon=.407+.124*asin(sin(az*3.14159265+.55))*.63662;
        vec3 col=texture2D(pano,vec2(horizon,clamp(v,.304,.997))).rgb;
        // Crossfade neighboring banks through their shared sunlit edge.
        // The azimuth completes three turns around the stage.
        float air=.125+.632*fract(az*.75+.746+.022*sin(time*.029));
        float layer=clamp(.441+el*1.26,.43,.996);
        vec3 clouds=texture2D(pano,vec2(air,layer)).rgb;
        vec3 tail=texture2D(pano,vec2(air+.632,layer)).rgb;
        float start=.128+.087*(1.-smoothstep(.139,.207,air));
        float bank=smoothstep(.131,.22,air);
        vec3 high=mix(col,clouds,smoothstep(start,start+.074,el));
        vec3 low=mix(col,tail,smoothstep(.132,.205,el));
        col=mix(low,high,bank);
        col=mix(col,vec3(.026,.42,.922),smoothstep(.83,1.06,v));
        col+=vec3(.021,.105,.046)*smoothstep(.5,1.35,el);
        col=mix(col,vec3(.66,.92,1.),.28*(1.-smoothstep(.02,.23,el)));
        vec3 sun=normalize(vec3(-4.,8.,5.));
        float light=max(0.,dot(d,sun));
        col+=vec3(1.,.91,.58)*(.13*pow(light,11.)+.8*pow(light,160.)+2.*pow(light,1400.));
        if(storm>.001) {
          vec2 uv=d.xz/(.33+max(0.,d.y))*.33;
          float turn=.48*length(uv)-time*.09;
          uv=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*uv;
          vec2 cloud=texture2D(stormClouds,uv).rg;
          float layer2=texture2D(stormClouds,uv*1.93+.26*cloud+time*.035).r;
          float grain=texture2D(stormClouds,uv*5.4+cloud*.45).g;
          float billow=cloud.r*.51+layer2*.32+grain*.17;
          vec3 dark=mix(vec3(.067,.071,.15),vec3(.29,.39,.58),smoothstep(.24,.53,billow));
          dark+=vec3(.12,.31,.49)*smoothstep(.415,.536,billow);
          dark+=vec3(.13,.16,.21)*pow(.5+.5*cos(8.1*time),7.)*smoothstep(.22,.49,billow);
          col=mix(col,dark,storm);
        }
        gl_FragColor=vec4(col,1.);
        ${outputPaint}
      }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.name = 'Summer sky';
  scene.add(sky);
  scene.fog = new T.Fog(0x9ae9ff, 29, 136);

  // Each terrain layer shares one pair of typed arrays per attribute.
  function layer(name) {
    const points = [],
      colors = [],
      uv = [],
      indices = [];
    function vertex(p, col = white, u = 0, v = 0) {
      points.push(...p);
      colors.push(...col);
      uv.push(u, v);
      return points.length / 3 - 1;
    }
    function triangle(a, b, d) {
      indices.push(a, b, d);
    }
    function quad(a, b, d, e) {
      indices.push(a, b, d, a, d, e);
    }
    function add(map = null, style = '') {
      if (!indices.length) return;
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
      geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geometry.setIndex(indices);
      const leaf = style === 'leaf';
      const mat = new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: {
          time: clock,
          tex: { value: map },
          wash: { value: wash },
        },
        vertexShader: `attribute vec3 color; uniform float time;
            varying vec2 st; varying vec3 ink; varying float haze; varying vec3 world;
            void main() {
              vec3 p=position;
              st=uv; ink=color;
              ${
                leaf
                  ? `
              vec3 forward=normalize(cameraPosition-p);
              vec3 right=normalize(vec3(forward.z,0.,-forward.x)+vec3(.00001,0.,0.));
              vec3 up=cross(forward,right);
              vec2 delta=vec2(abs(uv.x),abs(uv.y));
              st=step(vec2(0.),uv);
              vec2 offset=uv;
              offset.x+=.025*delta.x*st.y*sin(p.z*2.5+p.x*1.5-time*2.);
              p+=right*offset.x+up*offset.y;`
                  : ''
              }
              world=p; haze=smoothstep(9.,90.,distance(p,cameraPosition));
              gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
            }`,
        fragmentShader: `varying vec2 st; varying vec3 ink;varying float haze;varying vec3 world;
            uniform sampler2D tex,wash;
            uniform float time;
            void main(){
              if(world.y < -.57 || dot(world.xz, cameraPosition.xz-world.xz)>0.) discard; vec3 color=ink;
              ${
                style === 'bark'
                  ? 'color*=texture2D(tex,vec2(world.x*.58+world.z*.41,world.y*.14)).rgb;'
                  : style === 'crag'
                    ? cliffShader
                    : map
                      ? 'vec4 art=texture2D(tex,st); if(art.a<.42)discard; color*=art.rgb;'
                      : ''
              }
              ${
                leaf
                  ? `
                color*=mix(vec3(.68,.81,.95),vec3(1.02,1.,.89),smoothstep(-.46,3.,world.y));
                color=mix(color,vec3(.25,.45,.45),.142+.23*haze);
              `
                  : ''
              }
              float moisture=(1.-smoothstep(-.6,4.5,world.y))*haze;
              color=mix(color,vec3(.46,.79,.87),haze*.66+moisture*.17);
              gl_FragColor=vec4(color,1.);
              ${outputPaint}
            }`,
      });
      const mesh = new T.Mesh(geometry, mat);
      mesh.name = name;
      if (leaf) mesh.frustumCulled = false;
      scene.add(mesh);
    }
    return { vertex, triangle, quad, add };
  }
  const turf = layer('Hilltops');
  const leaves = layer('Leaf clusters');
  const solid = layer('Oak wood');
  const rockBatch = layer('Scree, boulders and headlands');
  const cliffs = layer('Weathered sandstone');
  const cliffShader = `
    vec2 face=vec2(world.x*.68+world.z,world.y);
    vec3 shade=texture2D(wash,face*vec2(.094,.049)).rgb;
    vec3 chips=texture2D(wash,face*.41).rgb;
    vec2 uv=st+(chips.rg-.38)*.035+(shade.rg-.38)*.14;
    vec3 grain=texture2D(tex,uv).rgb;
    color*=mix(vec3(.84,.89,.984),vec3(1.11,1.07,1.03),smoothstep(.21,.49,shade.g));
    color*=grain;
    color*=.953+.082*smoothstep(.27,.33,shade.r+.21*(chips.r-.38));
    color+=vec3(.071,.073,.091)*(chips.g-.375);
    color=mix(color,vec3(.18,.28,.32),.43*(1.-smoothstep(-.58,1.3,world.y)));
  `;

  // Hand-cut planes of layered stone with occlusion in the deepest joints.
  const stone = repeat(
    paint(512, 512, (ctx) => {
      ctx.fillStyle = '#ebddc6';
      ctx.fillRect(0, 0, 512, 512);
      function shape(c, ...p) {
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        for (let j = 2; j < p.length; j += 2) ctx.lineTo(p[j], p[j + 1]);
        ctx.fillStyle = c;
        ctx.fill();
      }
      for (let i = 0; i < 86; i++) {
        const x = range(-16, 510),
          y = range(-70, 520),
          h = range(40, 330),
          w = range(6, 64);
        shape(
          i % 2 ? '#ffffff36' : '#75503429',
          x,
          y,
          x + w,
          y - 14,
          x + w * 0.72,
          y + h * 0.57,
          x - 7,
          y + h,
        );
      }
      for (let i = 0; i < 240; i++) {
        const x = rand() * 512,
          y = rand() * 512,
          w = range(5, 102),
          h = range(2, 23);
        shape('#61443744', x, y, x + w, y - h * 0.6, x + w * 0.83, y, x + 3, y + h * 0.14);
        shape('#ffffefa0', x, y + 1, x + w * 0.53, y + 2, x + 2, y + 5);
      }
      for (let i = 0; i < 29; i++) {
        const x = rand() * 512,
          y = rand() * 512,
          h = range(35, 225),
          w = range(3, 15);
        shape(
          '#51363677',
          x,
          y,
          x + 2,
          y + h * 0.37,
          x - w,
          y + 0.49 * h,
          x - 6,
          y + h,
          x - w - 6,
          y + h * 0.5,
          x - 2,
          y + h * 0.39,
        );
      }
      for (let i = 0; i < 3000; i++) {
        ctx.fillStyle = i % 2 ? '#ffeccc55' : '#66493826';
        ctx.fillRect(512 * rand(), 512 * rand(), range(1, 7), range(1, 5));
      }
    }),
  );

  // A painted lobe per branch. Overlapping lobes have real 3D centers,
  // preserving the crown volume on an orbit and when looking down on it.
  const foliage = paint(384, 384, (ctx) => {
    const dot = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, range(-0.72, 0.72), 0, TAU);
      ctx.fill();
    };
    dot(193, 210, 117, 123, '#164334');
    const palette = [
      '#133e39',
      '#175439',
      '#28723a',
      '#329340',
      '#69b63d',
      '#91cf47',
      '#bef16a',
      '#e8fc87',
    ];
    for (let j = 0; j < 105; j++) {
      const a = TAU * rand(),
        r = 119 * sqrt(rand());
      const x = 192 + r * cos(a),
        y = 192 + r * sin(a),
        sz = range(19, 41);
      const base = min(4, max(0, Math.floor((382 - y - x * 0.28) / 74 + range(-0.7, 0.7))));
      dot(x, y, sz * 1.22, sz, palette[base]);
      for (let i = 0; i < 82; i++) {
        const phi = rand() * TAU,
          dist = sqrt(rand()) * sz * 1.48;
        const dx = dist * cos(phi),
          dy = dist * sin(phi);
        const lum =
          base + max(0, Math.floor(1 - ((dy + dx * 0.33) / sz) * 1.4 + range(-0.43, 0.85)));
        const l = range(1.6, 9.1);
        dot(x + dx, y + dy, l, l * range(0.36, 0.76), palette[min(7, lum)]);
      }
    }
  });
  function lobe([x, y, z], w, h, col) {
    const p = [x, y, z];
    leaves.quad(
      leaves.vertex(p, col, -w, -h),
      leaves.vertex(p, col, w, -h),
      leaves.vertex(p, col, w, h),
      leaves.vertex(p, col, -w, h),
    );
  }

  function boulder(x, y, z, s) {
    const phase = range(0, TAU),
      height = s * range(0.51, 1.13);
    const cap = [x + 0.12 * s, y + height, z - 0.18 * s];
    const moss = sin(x * 2 + z * 1.5) > 0.07;
    const foot = [0.19, 0.24, 0.3];
    const v = (p, col) => rockBatch.vertex(p, col, (p[0] + p[2]) * 0.34, p[1] * 0.58);
    let a, b;
    for (let j = 0; j <= 7; j++) {
      const angle = (j * TAU) / 7 + phase;
      const d = s * (1 + 0.18 * cos(angle * 4 + z));
      const end = [x + cos(angle) * d, y - 0.13 * s, z + sin(angle) * d];
      const upper = [
        x + cos(angle) * d * 0.76,
        y + height * (0.67 + 0.21 * sin(angle * 3)),
        z + sin(angle) * d * 0.76,
      ];
      if (j) {
        const sun = max(0, cos(angle - 2.74));
        const side = mix([0.33, 0.38, 0.43], [0.78, 0.79, 0.71], sun);
        const top = mix(
          moss ? [0.35, 0.53, 0.24] : [0.57, 0.63, 0.67],
          moss ? [0.75, 0.92, 0.29] : [0.97, 0.95, 0.89],
          sun,
        );
        rockBatch.quad(v(a, foot), v(end, foot), v(upper, side), v(b, side));
        const c = mix(upper, cap, 0.21),
          e = mix(b, cap, 0.21);
        rockBatch.quad(v(upper, side), v(b, side), v(e, top), v(c, top));
        rockBatch.triangle(v(c, top), v(e, top), v(cap, tint(top, 1.11)));
      }
      a = end;
      b = upper;
    }
  }
  function branch(p, q, r, s) {
    let a, b;
    const tangent = new T.Vector3(...q).sub(new T.Vector3(...p)).normalize();
    const side = new T.Vector3(1, 0, 0.2).cross(tangent).normalize();
    const up = side.clone().cross(tangent);
    for (let j = 0; j <= 6; j++) {
      const v = side
        .clone()
        .multiplyScalar(cos((j * TAU) / 6))
        .addScaledVector(up, sin((j * TAU) / 6));
      const n = v.toArray(),
        col = mix(
          [0.23, 0.15, 0.14],
          [0.62, 0.44, 0.24],
          max(0, v.y * 0.66 - v.x * 0.41 + v.z * 0.5),
        );
      const l = solid.vertex(
        p.map((k, i) => k + n[i] * r),
        col,
      );
      const h = solid.vertex(
        q.map((k, i) => k + n[i] * s),
        col,
      );
      if (j) solid.quad(a, b, h, l);
      a = l;
      b = h;
    }
  }
  function oak(x, y, z, s) {
    const root = [x, y - 0.24, z];
    const trunk = at(root, 0.4, 0.34 * s, 1.89 * s);
    const crown = at(trunk, 3.9, 0.97 * s, 1.42 * s);
    branch(root, trunk, 0.53 * s, 0.35 * s);
    branch(trunk, crown, 0.35 * s, 0.22 * s);
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8;
      branch(at(root, a, 0.79 * s, 0.17), at(root, 0.4, 0.21 * s, 1.01 * s), 0.116 * s, 0.231 * s);
      const elbow = at(k % 2 ? trunk : crown, a, range(0.7, 1.6) * s, range(0.46, 1.21) * s);
      const end = at(elbow, a + 0.29, s * range(1.45, 2.81), s * range(0.39, 1.29));
      branch(k % 2 ? trunk : crown, elbow, 0.25 * s, 0.16 * s);
      branch(elbow, end, 0.18 * s, 0.055 * s);
      for (let j = 0; j < 7; j++) {
        const p = at(end, j * 1.37, range(0.28, 1.85) * s, range(-0.23, 1.03) * s);
        lobe(p, s * range(1.49, 2.34), s * range(0.74, 1.23), [
          0.89 + (p[1] - y) * 0.042,
          1.04,
          0.93,
        ]);
      }
    }
    for (let j = 0; j < 15; j++)
      lobe(
        at(crown, j * 2.34, range(0, 2.52) * s, s * range(1.32, 2.51)),
        2.1 * s,
        1.52 * s,
        [1.23, 1.12, 0.95],
      );
  }

  // recessed seams carve a shadow line into the stone rather than merely
  // changing the tint at an otherwise vertical edge.
  function bluff(x, z, r, y) {
    const n = r > 6 ? 13 : 8,
      joints = [],
      angle = rand() * TAU;
    const lean = range(0.12, 0.38);
    for (let j = 0; j < n; j++) {
      const a = angle + ((j + range(-0.22, 0.22)) * TAU) / n;
      const d = range(0.81, 1.13),
        h = range(-0.47, 0.44) + 0.73 * sin(a * 2.0 + angle);
      const phase = range(0, TAU),
        width = range(0.018, 0.051);
      for (const side of [-1, 0, 1]) {
        const scale = d * (side ? 1 : range(0.85, 0.96));
        joints.push({
          a: a + side * width,
          d: scale,
          h,
          phase,
          cavity: side ? 1 : range(0.47, 0.72),
          lip: range(0.94, 1.02),
        });
      }
    }
    const s = range(0.28, 0.54);
    const cleft = range(0, PI);
    const levels = [
      [1.29, -1.9, 0.54],
      [1.18, 0.12, 0.68],
      [1.08, s * y - 0.34, 0.97],
      [1.02, s * y - 0.12, 0.77],
      [1.035, s * y, 0.84],
      [1.05, y * 0.77, 0.95],
      [0.95, y - 0.61, 1.05],
      [0.943, y - 0.52, 0.7],
      [0.927, y, 1],
    ];
    function cross(j, i) {
      const { a, d, h, phase, lip } = joints[j],
        [size, alt] = levels[i];
      const turn = a + 0.068 * sin(phase + i * 0.53) + 0.013 * cos(phase - i);
      const v = alt / y;
      const rad = d * r * (size + (1 - v) * lean + 0.055 * sin(i * 1.8 + phase));
      const rise = h + 0.135 * sin(cleft + a * 4 + v * 5) + (i > 5 ? 0.32 * (lip - 1) : 0);
      return [x + cos(turn) * rad, alt + rise, z + sin(turn) * rad];
    }
    const top = (v) => turf.vertex(v, white, v[0] * 0.083, v[2] * 0.166);
    for (let k = 0; k < joints.length; k++) {
      const m = (k + 1) % joints.length;
      const joint = joints[k],
        next = joints[m];
      const p = cross(k, 5),
        q = cross(m, 5);
      const normal = Math.atan2(p[0] - q[0], q[2] - p[2]);
      const sun = cos(normal - 2.27);
      const base = mix(
        [0.49, 0.447, 0.407],
        [1.075, 0.854, 0.57],
        T.MathUtils.smoothstep(sun, -0.57, 0.64),
      );
      const offset = range(0, 1);
      const width = Math.hypot(p[0] - q[0], p[2] - q[2]) * 0.197;
      let last;
      for (let i = 0; i < levels.length; i++) {
        const a = cross(k, i),
          b = cross(m, i);
        const side = i === 8 ? [0.457, 0.703, 0.232] : base;
        const f = levels[i][2] * (i === 8 ? 1 : range(0.93, 1.07));
        const v0 = cliffs.vertex(a, tint(side, joint.cavity * f), offset, a[1] / 6);
        const v1 = cliffs.vertex(b, tint(side, next.cavity * f), offset + width, b[1] / 6);
        if (last) cliffs.quad(last[0], last[1], v1, v0);
        last = [v0, v1];
      }
      turf.triangle(top(cross(k, 8)), top(cross(m, 8)), top([x, y + 0.38, z]));
      // Tuck foliage into selected cracks, leaving open expanses of rock.
      if (k % 3 !== 1 || cos(joint.a) * x + sin(joint.a) * z > 0) continue;
      if (rand() < 0.77) {
        const atRim = rand() < 0.8;
        const root = cross((k + 1) % joints.length, atRim ? 8 : 4);
        for (let j = 0; j < 5; j++) {
          const pos = at(root, j * 1.4, range(0.26, 1.14), range(-0.18, 0.51));
          lobe(pos, range(0.89, 2.23), range(0.72, 1.36), [1.09, 1.14, 0.82]);
        }
      }
      if (rand() < 0.58) boulder(...cross(k, 1), range(0.87, 2.41));
    }
  }
  // The same brush-painted flame crest is stamped into the limestone and
  // embroidered onto the judging stand. Everything is painted at startup.
  function crest(g, x, y, r, ink) {
    g.save();
    g.translate(x, y);
    g.scale(r, r);
    g.fillStyle = g.strokeStyle = ink;
    for (const [radius, w] of [
      [0.955, 0.042],
      [0.884, 0.012],
    ]) {
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, radius, 0, TAU);
      g.stroke();
    }
    // Two wind-cut tongues of fire, sharing one tapering brush stroke.
    for (let i = 0; i < 2; i++) {
      g.beginPath();
      g.moveTo(-0.71, 0.05);
      g.bezierCurveTo(-0.68, -0.39, -0.36, -0.4, -0.21, -0.76);
      g.bezierCurveTo(-0.14, -0.51, -0.29, -0.4, -0.38, -0.3);
      g.bezierCurveTo(-0.1, -0.5, 0.33, -0.32, 0.48, -0.65);
      g.bezierCurveTo(0.41, -0.22, 0.19, -0.21, -0.03, -0.17);
      g.bezierCurveTo(-0.27, -0.13, -0.23, 0.08, -0.09, 0.12);
      g.bezierCurveTo(-0.29, 0.19, -0.42, 0.08, -0.39, -0.1);
      g.bezierCurveTo(-0.46, -0.04, -0.51, 0.08, -0.47, 0.19);
      g.bezierCurveTo(-0.57, 0.15, -0.55, 0.04, -0.54, -0.04);
      g.bezierCurveTo(-0.66, 0.04, -0.66, 0.18, -0.64, 0.33);
      g.quadraticCurveTo(-0.73, 0.18, -0.71, 0.05);
      g.fill();
      g.rotate(PI);
    }
    g.restore();
  }
  const emblem = paint(1024, 1024, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 1024);
    crest(g, 512, 512, 512, '#fff');
    g.fillStyle = '#000';
    for (let i = 0; i < 5800; i++) {
      const x = rand() * 1024,
        y = rand() * 1024;
      g.fillRect(x, y, range(0.3, i % 9 === 1 ? 12 : 4), range(0.4, 2.6));
    }
  });
  emblem.anisotropy = 8;
  const courtGeometry = new T.PlaneGeometry(64, 64);
  courtGeometry.rotateX(-PI / 2);
  const court = new T.Mesh(
    courtGeometry,
    new T.ShaderMaterial({
      uniforms: {
        tex: { value: emblem },
        wash: { value: wash },
        stone: { value: stone },
        time: clock,
      },
      vertexShader: `varying vec2 point;
      void main(){point=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec2 point;uniform sampler2D tex,wash,stone; uniform float time;
      void main(){
        vec2 p=point;
        vec3 broad=texture2D(wash,p*.043).rgb;
        vec3 brush=texture2D(wash,p*.28).rgb;
        vec4 dust=texture2D(wash,p*vec2(.95,1.4)).rgba;
        vec2 grit=dust.rg-.38;
        vec2 tile=(p+.015*grit+.021*(brush.rg-.38))/1.67+.5;
        vec2 footprint=min(fwidth(tile),vec2(.09));
        vec2 id=floor(tile);
        vec2 unit=fract(tile);
        vec2 skew=unit*(.8+.14*cos(id.x+id.y*3.4))+id*.135;
        vec3 scuffs=texture2D(stone,skew*vec2(.47,.62)+.052*grit).rgb;
        float variation=dot(sin(id*vec2(12.6,3.73)+id.yx*vec2(.774,1.87)),vec2(.017,.011));
        float grain=.7*(scuffs.r-.887)+.23*(dust.g-.4)+.036*(dust.a-.5)+.18*(brush.g-.36);
        // Thin dry joints with a pale chipped lip on the sunward edge.
        vec2 delta=min(unit,1.-unit);
        vec2 joint=smoothstep(-.6*footprint,footprint*.78+vec2(.003),delta-.0028);
        float crack=1.-joint.x*joint.y;
        float lip=(1.-smoothstep(.004,.016,min(1.-unit.x,unit.y)))*(1.-crack);
        float edge=(1.-smoothstep(.002,.06,min(delta.x,delta.y)));
        vec3 sand=mix(vec3(.768,.674,.565),vec3(.944,.878,.744),smoothstep(.19,.59,broad.r+grain*.23));
        sand+=variation+.069*(brush.r-.38)+.22*grain;
        // The seal is rubbed away along the paving joints and scuff tracks.
        float mark=texture2D(tex,p*vec2(1.,-1.)/5.55+.5+grit*.005).r;
        vec2 border=abs(abs(p)-vec2(10.35,6.71));
        float rim=min(border.x,border.y);
        float stripe=(1.-smoothstep(.023,.04,rim))*(1.-smoothstep(.01,.026,max(abs(p.x)-10.35,abs(p.y)-6.71)));
        vec3 red=mix(vec3(.322,.126,.154),vec3(.553,.211,.172),brush.g+.16);
        red+=.54*grain;
        float worn=smoothstep(-.16,.04,grain+grit.x*.33);
        vec3 stonework=mix(sand,red,(mark*.91+stripe*.39)*(.56+.44*worn));
        stonework+=.105*lip-.046*edge-.267*crack;
        // High roof shadows project onto the far side of the court. Broken
        // edges and passing cloud shade keep the centre readable at distance.
        vec2 sunward=p+vec2(-2.37,2.63);
        float r=length(p);
        float penumbra=length(sunward)+.41*sin(atan(sunward.y,sunward.x)*16.)+grit.x*.12;
        float shade=smoothstep(15.47,15.65,penumbra);
        float ao=smoothstep(13.7,17.,r);
        vec3 tone=mix(vec3(1.),vec3(.58,.68,.81),max(shade,ao));
        vec3 clouds=texture2D(wash,p*.024+time*vec2(-.006,-.003)).rgb;
        float cover=smoothstep(.52,.77,clouds.b);
        tone*=vec3(1.)-cover*vec3(.097,.063,.026);
        gl_FragColor=vec4(max(vec3(.02),stonework*tone*(1.-.27*ao)),1.);
        ${outputPaint}
      }`,
    }),
  );
  court.name = 'Twin flame limestone court';
  scene.add(court);
  // Beyond the spectator galleries the mountain spurs rise in groups,
  // leaving wide gaps for the cloud banks to show through.
  for (const [bearing, dist, height, scale] of [
    [0.2, 49, 16, 8],
    [0.35, 56, 23, 7],
    [0.62, 53, 13, 6],
    [1.74, 53, 19, 8],
    [1.92, 54, 15, 6],
    [2.05, 52, 9, 7],
    [2.73, 48, 23, 7],
    [2.87, 44, 15, 6],
    [3.41, 64, 14, 11],
    [4.62, 49, 12, 6],
    [4.83, 48, 18, 6],
    [4.95, 53, 15, 6],
    [5.66, 52, 14, 9],
    [5.95, 46, 11, 6],
  ]) {
    const x = sin(bearing) * dist,
      z = -cos(bearing) * dist;
    bluff(x, z, scale, height);
    for (let n = 0; n < 12; n++) {
      const p = at([x, height + 0.38, z], n * 2.4, range(0.3, 0.82) * scale, range(-0.2, 0.51));
      lobe(p, range(1.31, 2.6), range(0.52, 1.31), [1.03, 1, 0.88]);
    }
  }
  for (let i = 0; i < 44; i++) {
    const a = ((i + rand()) * TAU) / 44,
      d = range(24.2, 35);
    oak(d * sin(a), 0, -d * cos(a), range(1.12, 1.79));
  }
  // Lace screens, spectators, roof ridges and cloth share one atlas. The
  // backs and sides of the galleries stay solid through the camera orbit.
  const art = paint(2048, 2048, (g) => {
    function patch(x, y, w, h, fn) {
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      fn(w, h);
      g.restore();
    }
    function disk(x, y, w, h, col) {
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y, w, h, 0, 0, TAU);
      g.fill();
    }
    function lettering(txt, x, y, size, ink) {
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '900 ' + size + 'px "Hiragino Mincho ProN","YuMincho","Songti SC",serif';
      g.fillStyle = ink;
      g.fillText(txt, x, y);
    }
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    // Individual spectators in the shadow of the roof, with occasional
    // headbands and raised hands. The tiers are separate 3D strips.
    for (let i = 0; i < 3; i++)
      patch(0, i * 256, 2048, 256, () => {
        const skins = ['#cd9775', '#f2cfa3', '#b78c70', '#e3b29a', '#d9ad91'];
        const clothes = [
          '#7192af',
          '#8a6a65',
          '#8a3847',
          '#35334c',
          '#a67938',
          '#81987e',
          '#667957',
          '#364c5d',
          '#733930',
          '#e7d6ad',
        ];
        const hair = [
          '#372129',
          '#121822',
          '#231d1e',
          '#656260',
          '#ab875c',
          '#47332c',
          '#281e30',
          '#202631',
        ];
        for (let x = -10; x < 2090; x += range(112, 142)) {
          const y = range(44, 128),
            top = pick(hair),
            face = pick(skins),
            robe = pick(clothes);
          const hue = rand(),
            s = range(0.8, 1.23);
          g.save();
          g.translate(x, y);
          g.scale(s, s);
          g.rotate(0.184 * cos(0.037 * x + y));
          g.fillStyle = '#171727';
          disk(0, 131, 74, 84, '#141a24');
          disk(0, 128, 68, 79, robe);
          g.fillRect(-63, 119, 128, 102);
          if (hue < 0.27) {
            g.save();
            g.rotate(-0.44);
            g.fillRect(-82, -28, 32, 153);
            disk(-66, -30, 15, 18, face);
            g.restore();
          }
          g.fillStyle = '#18192688';
          g.beginPath();
          g.moveTo(-39, 55);
          g.lineTo(17, 111);
          g.lineTo(44, 56);
          g.fill();
          disk(0, 32, 22, 42, face);
          if (hue > 0.76) disk(14, -42, 24, 18, top);
          disk(0, 0, 46, 50, '#1b151a');
          disk(0, -3, 42, 44, top);
          disk(0, 14, 33, 36, face);
          disk(-2, -18, 39, 24, top);
          g.fillStyle = top;
          g.fillRect(24, -8, 9, 28);
          g.fillStyle = '#40252c';
          g.fillRect(6, 15, 13, 4);
          g.fillRect(-23, 14, 11, 5);
          g.fillRect(-5, 34, 11, 4);
          if (hue > 0.27 && hue < 0.56) {
            g.fillStyle = '#283249';
            g.fillRect(-44, -15, 87, 18);
            g.fillStyle = '#b2aba3';
            g.fillRect(-24, -13, 48, 14);
            disk(0, -6, 6, 5, '#494d58');
          }
          g.restore();
        }
      });
    // Decorative vertical streamers with woven gold selvedges.
    const cloth = [
      ['#872427', '#bf4332'],
      ['#283354', '#525e80'],
      ['#914626', '#d9872c'],
      ['#235953', '#448d80'],
    ];
    for (let i = 0; i < 4; i++)
      patch(i * 256, 768, 256, 1024, () => {
        const grad = g.createLinearGradient(0, 0, 256, 4);
        for (let n = 0; n <= 6; n++) grad.addColorStop(n / 6, cloth[i][n % 2]);
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 1024);
        g.fillStyle = '#ffdfa7';
        for (const x of [9, 19, 234, 244]) g.fillRect(x, 0, 3, 1024);
        for (const y of [35, 44, 861, 888]) g.fillRect(0, y, 256, y === 861 ? 19 : 4);
        crest(g, 128, 182, 84, '#ffecbf');
        const name = ['火', '風', '雷', '水'][i];
        lettering(name, 128, 475, 190, '#4d2929');
        lettering(name, 123, 467, 190, '#fff1ce');
        g.fillStyle = '#ffe3ac';
        for (let j = 0; j < 9; j++)
          g.fillRect(78 + j * 12, 650 - 8 * Math.min(j, 8 - j), 4, 132 + 16 * Math.min(j, 8 - j));
      });
    patch(1024, 768, 1024, 384, () => {
      g.fillStyle = '#271c22';
      g.fillRect(0, 0, 1024, 384);
      g.strokeStyle = '#c39458';
      g.lineWidth = 9;
      g.strokeRect(16, 16, 992, 352);
      g.lineWidth = 2;
      g.strokeRect(31, 31, 962, 322);
      lettering('武 闘 場', 512, 192, 244, '#f7d895');
      g.fillStyle = '#8e3028';
      g.fillRect(889, 249, 43, 44);
    });
    patch(1024, 1152, 1024, 640, () => {
      g.fillStyle = '#782323';
      g.fillRect(0, 0, 1024, 640);
      crest(g, 512, 318, 273, '#f5d89f');
      g.fillStyle = '#edcc95';
      g.fillRect(19, 22, 986, 9);
      g.fillRect(19, 610, 986, 9);
    });
    patch(0, 1792, 2048, 256, () => {
      g.fillStyle = '#c5cbc4';
      g.fillRect(0, 0, 2048, 256);
      for (let x = 0; x < 2048; x += 64) {
        const grad = g.createLinearGradient(x, 0, x + 64, 0);
        for (const [f, c] of [
          [0, '#858e98'],
          [0.16, '#d0d8d9'],
          [0.37, '#e7efe5'],
          [0.44, '#fcfcf2'],
          [0.52, '#526276'],
          [0.62, '#a3b3bc'],
          [0.98, '#919fa7'],
        ])
          grad.addColorStop(f, c);
        g.fillStyle = grad;
        g.fillRect(x, 0, 64, 256);
      }
      for (let y = 0; y < 256; y += 48) {
        g.fillStyle = '#25364d65';
        g.fillRect(0, y, 2048, 6);
        g.fillStyle = '#ffffff70';
        g.fillRect(0, y + 6, 2048, 3);
      }
    });
  });
  art.anisotropy = 4;
  const masonry = [];
  const mark = [];
  const coordinates = [];
  const index = [];
  const colorMap = new Map();
  function rgb(hex) {
    if (!colorMap.has(hex)) {
      const n = parseInt(hex, 16);
      colorMap.set(hex, [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
    }
    return colorMap.get(hex);
  }
  const radius = 17.5;
  let ca, sa;
  function local(x, y, z) {
    return [sa * (radius - z) + ca * x, y, -ca * (radius - z) + sa * x];
  }
  function panel(a, b, c, d, col, brightness = 1, image = null, motion = 0, gradient = 1) {
    const ink = typeof col === 'string' ? rgb(col) : col;
    const [x = 0, y = 0, w = 0, h = 0] = image || [];
    const base = masonry.length / 3;
    // A unit across the width is one painted panel. Store wave strength
    // separately, so the top edge of a hanging banner remains fastened.
    const vertex = (p, u, v) => {
      masonry.push(...local(...p));
      const shade = brightness * (gradient + (1 - gradient) * v);
      mark.push(...tint(ink, shade));
      coordinates.push(
        image ? (x + (w - 4) * u + 2) / 2048 : -1,
        1 - (y + (h - 4) * (1 - v) + 2) / 2048,
        motion * (1 - v),
      );
    };
    vertex(a, 0, 0);
    vertex(b, 1, 0);
    vertex(c, 1, 1);
    vertex(d, 0, 1);
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function front(x, y, z, w, h, col, value = 1, image = null, motion = 0, gradient = 1) {
    panel(
      [x - w / 2, y, z],
      [x + w / 2, y, z],
      [x + w / 2, y + h, z],
      [x - w / 2, y + h, z],
      col,
      value,
      image,
      motion,
      gradient,
    );
  }
  const lit = () => max(0, -sa * 0.59 - ca * 0.68);
  function box(x, y, z, w, h, d, col, brightness = 1) {
    const l = x - w / 2,
      r = x + w / 2,
      b = z - d / 2,
      f = z + d / 2,
      t = y + h;
    const left = [l, y, f],
      right = [r, y, f],
      high = [r, t, f],
      top = [l, t, f];
    const lb = [l, y, b],
      rb = [r, y, b],
      lt = [l, t, b],
      rt = [r, t, b];
    const side = -0.59 * ca + 0.68 * sa;
    panel(left, right, high, top, col, brightness * (0.78 + 0.27 * lit()), null, 0, 0.87);
    panel(rb, lb, lt, rt, col, 0.65 * brightness);
    panel(lb, left, top, lt, col, (0.66 - 0.25 * side) * brightness);
    panel(right, rb, rt, high, col, (0.66 + 0.27 * side) * brightness);
    panel(top, high, rt, lt, col, 1.17 * brightness);
    panel(lb, rb, right, left, col, 0.47 * brightness);
  }
  function drum(x, y, z, r, h, c, top = r, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n,
        b = ((i + 1) * TAU) / n;
      const pt = (angle, rise, d) => [x + d * cos(angle), y + rise, z + d * sin(angle)];
      const glare = cos(a) * (-ca * 0.54 + sa * 0.61) + sin(a) * (-sa * 0.54 - ca * 0.61);
      const f = glare < -0.27 ? 0.56 : glare < 0.22 ? 0.76 : 0.98;
      panel(pt(a, 0, r), pt(b, 0, r), pt(b, h, top), pt(a, h, top), c, f, null, 0, 0.88);
    }
  }
  const gold = 'd79647',
    char = '282331',
    red = 'ac3927',
    cedar = '743427',
    straw = 'd59843',
    slate = '49687b',
    plaster = 'e3d5ba';
  // Curved hipped roof, tiled slopes, raised corner beams and ridge finials.
  function roof(y, z, w, d, h, col, tiers = 12) {
    const eave = (u, v, side) => {
      const flare = Math.abs(u) ** 4;
      return [
        u * (w - v * d * 0.78),
        y + 0.23 * flare * (1 - v) + h * (0.48 * v + 0.52 * v * v),
        z + side * d * (1 - v),
      ];
    };
    for (const dir of [-1, 1]) {
      for (let i = 0; i < tiers; i++) {
        const u = (2 * i) / tiers - 1,
          t = (2 * (i + 1)) / tiers - 1;
        const a = eave(u, 0, dir),
          b = eave(t, 0, dir);
        const lo = (p, amt) => [p[0], p[1] - amt, p[2]];
        panel(lo(a, 0.24), lo(b, 0.24), b, a, char, 0.83);
        panel(lo(a, 0.113), lo(b, 0.113), lo(b, 0.051), lo(a, 0.051), gold);
        panel(
          lo(a, 0.24),
          lo(b, 0.24),
          [b[0] * 0.83, y - 0.37, z],
          [a[0] * 0.83, y - 0.37, z],
          '321e24',
        );
        for (let j = 0; j < 4; j++) {
          const v = j / 4,
            k = v + 0.25;
          const p = eave(u, v, dir),
            q = eave(t, v, dir),
            s = eave(t, k, dir),
            r = eave(u, k, dir);
          const val = 0.98 + (0.18 * j) / 4 + dir * 0.16 * (-ca * 0.68 - sa * 0.59);
          panel(p, q, s, r, col, val, [(i % 6) * 320, 1792 + 48 * (3 - j), 320, 48]);
          if (i === 0 || i === tiers - 1) {
            const sign = i === 0 ? -1 : 1;
            const e = (f) => [sign * (w - 0.78 * d), y + h * (0.48 * f + 0.52 * f * f), z];
            panel(eave(sign, v, dir), e(v), e(k), eave(sign, k, dir), col, val * 0.84, [
              0,
              1792 + 48 * (3 - j),
              900,
              48,
            ]);
          }
        }
      }
    }
    const span = w - 0.78 * d;
    box(0, y + h - 0.09, z, 2 * span + 0.39, 0.2, 0.25, char);
    box(0, y + h + 0.1, z, 2 * span + 0.34, 0.066, 0.27, gold);
    for (const side of [-1, 1]) {
      box(side * (span + 0.11), y + h + 0.05, z, 0.24, 0.32, 0.26, char);
      box(side * (span + 0.11), y + h + 0.34, z, 0.21, 0.08, 0.23, straw);
    }
  }
  function streamer(x, y, z, w, h, type) {
    box(x, y, z, w + 0.33, 0.062, 0.088, char);
    for (let i = 0; i < 8; i++) {
      const u = i / 8,
        v = u + 0.125;
      const depth = (t) => z + 0.096 + 0.052 * cos(t * PI * 6);
      const p = (t, down) => [
        x + w * (t - 0.5),
        y - h * down,
        depth(t) - down * 0.042 * sin(8 * t),
      ];
      const strip = [type * 256 + 32 * i - 2, 768, 36, 1024];
      panel(p(u, 1), p(v, 1), p(v, 0), p(u, 0), 'fff8eb', 0.94, strip, 0.167, 0.83);
    }
  }
  function lantern(x, y, z, scale) {
    let t = y;
    for (const [r, top, h, ink] of [
      [0.09, 0.11, 0.08, char],
      [0.125, 0.241, 0.12, red],
      [0.241, 0.264, 0.19, 'ee6536'],
      [0.264, 0.248, 0.18, 'ff9652'],
      [0.248, 0.13, 0.13, red],
      [0.13, 0.11, 0.077, char],
    ]) {
      drum(x, t, z, r * scale, h * scale, ink, top * scale, 12);
      t += h * scale;
    }
    for (let i = 0; i < 6; i++)
      drum(
        x,
        y + (0.206 + i * 0.064) * scale,
        z,
        0.267 * scale,
        0.012 * scale,
        cedar,
        0.267 * scale,
        12,
      );
    box(x, t, z, 0.035, 0.47 * scale, 0.035, char);
  }
  function guardRail(y, z, w) {
    box(0, y, z, w, 0.14, 0.23, char);
    box(0, y + 0.41, z, w, 0.096, 0.082, cedar);
    box(0, y + 0.78, z, w, 0.087, 0.123, red);
    box(0, y + 0.856, z, w, 0.035, 0.13, gold);
    for (let i = -4; i <= 4; i++) {
      const x = (i * w) / 8.23;
      box(x, y, z, 0.087, 0.89, 0.074, cedar);
      box(x, y + 0.89, z, 0.096, 0.05, 0.104, char);
    }
  }
  function gate(j) {
    const col = j === 2 ? slate : j === 6 ? straw : j === 10 ? '386765' : '903d2b';
    box(0, -0.05, -1.6, 7.2, 4.51, 0.6, '30222a');
    // Deep recessed door and lintel. The lower section is in the shade of
    // the top storey; only the polished front edges catch the light.
    box(0, 0.51, -0.33, 4.1, 3.91, 0.28, '562a29');
    for (let i = -8; i <= 8; i++) box(i * 0.229, 0.51, -0.094, 0.024, 3.39, 0.031, '2b1921');
    for (const side of [-1, 1]) {
      box(side * 1.19, 0.61, -0.13, 2.27, 3.59, 0.05, '7e4136', 0.69);
      for (const k of [0, 1, 2, 3, 4]) {
        const x = side * (0.31 + k * 0.35);
        for (const r of [0, 1, 2]) {
          box(x, 0.775 + r * 1.54, 0.016, 0.067, 0.059, 0.068, 'b28b63', 0.79);
        }
      }
      box(side * 0.282, 1.54, 0.072, 0.248, 0.44, 0.065, '211c26');
      // Brass stud and hanging wedge latch.
      box(side * 0.282, 1.846, 0.113, 0.125, 0.096, 0.094, 'ecc58a');
      box(side * 0.282, 1.47, 0.166, 0.077, 0.406, 0.068, 'bc7e3d');
      box(side * 0.282, 1.43, 0.154, 0.114, 0.091, 0.102, '614132');
      for (let i = 0; i < 3; i++)
        box(side * 1.05, 0.72 + i * 1.54, -0.06, 1.98, 0.16, 0.088, '2b1f2a');
      box(side * 0.115, 0.62, 0.02, 0.145, 3.53, 0.074, '281d25');
      drum(side * 2.17, 0.4, 0.64, 0.263, 3.62, red, 0.217);
      for (const [y, r, h, t] of [
        [0.52, 0.35, 0.29, char],
        [0.81, 0.31, 0.075, gold],
        [3.43, 0.268, 0.16, gold],
        [3.59, 0.32, 0.36, cedar],
      ])
        drum(side * 2.17, y, 0.64, r, h, t);
      box(side * 2.89, 0.41, -0.3, 1.44, 4.16, 0.66, plaster, 0.68);
      streamer(side * 2.94, 3.66, 0.49, 0.983, 3.06, (j - 2) / 4);
      lantern(side * 1.79, 2.63, 0.88, 0.92);
      for (let k = 0; k < 3; k++)
        box(side * 2.17, 3.56 + k * 0.15, 0.67, 0.62 + k * 0.19, 0.155, 0.54 + k * 0.22, red);
    }
    // Straw cord and folded paper streamers across the entrance.
    for (let i = 0; i < 34; i++) {
      const knot = (n, r) => [(n - 17) * 0.123, 2.96 + 0.447 * ((n - 17) / 17) ** 2 + r, 0.622];
      panel(
        knot(i, 0),
        knot(i + 1, 0),
        knot(i + 1, 0.043),
        knot(i, 0.043),
        i % 2 ? 'deb36f' : 'a97042',
      );
      if (i % 5 !== 2) continue;
      const [x, y, z] = knot(i, 0);
      const edge = (n, w) => [x + w + (n % 2 ? 0.036 : -0.036), y - n * 0.088, z];
      for (let k = 0; k < 4; k++) {
        panel(
          edge(k + 1, -0.043),
          edge(k + 1, 0.043),
          edge(k, 0.043),
          edge(k, -0.043),
          k % 2 ? 'c2bbaa' : 'fff3cd',
        );
      }
    }
    for (let k = 0; k < 4; k++) {
      box(0, -0.025 + 0.146 * k, 1.37 - 0.38 * k, 5.03, 0.176, 0.68, '8e7e70');
      box(0, 0.116 + 0.146 * k, 1.57 - 0.38 * k, 5.07, 0.048, 0.352, 'cfbda2');
    }
    box(0, 3.92, 0, 7.4, 0.38, 2.46, cedar);
    box(0, 4.13, 1.2, 7.4, 0.073, 0.22, gold);
    box(0, 3.42, 1.24, 2.71, 1.042, 0.17, '452822');
    front(0, 3.47, 1.335, 2.63, 0.96, 'ffffff', 1, [1024, 768, 1024, 384]);
    roof(4.52, 0, 4.29, 2.05, 1.06, col);
    box(0, 5.24, -0.41, 4.87, 2.39, 2.48, plaster);
    for (const side of [-1, 1]) {
      box(side * 2.36, 5.37, 0.91, 0.26, 2.21, 0.32, red);
      box(side * 1.55, 5.53, 0.88, 1.16, 1.59, 0.21, '3d2931');
      for (let k = 0; k < 5; k++)
        box(side * (1.11 + k * 0.211), 5.67, 1, 0.06, 1.36, 0.032, gold, 0.88);
      box(side * 1.55, 6.43, 1.043, 1.16, 0.069, 0.05, '5b3027');
      box(side * 0.87, 5.38, 1, 0.18, 2.12, 0.161, red);
    }
    box(0, 5.32, 0.87, 5.38, 0.304, 0.57, cedar);
    box(0, 7.18, 0.94, 5.68, 0.27, 0.58, cedar);
    front(0, 5.57, 1.03, 1.68, 1.67, 'ffffff', 0.96, [1212, 1152, 648, 640]);
    roof(7.59, -0.31, 3.56, 2.31, 1.43, col);
    if (j === 2 || j === 10) {
      box(0, 8.72, -0.39, 2.57, 1.51, 1.89, 'dfc9a1');
      for (let p = -3; p <= 3; p++) box(0.375 * p, 8.88, 0.62, 0.17, 1.2, 0.14, red);
      roof(10.22, -0.31, 2.04, 1.86, 1.171, col);
      drum(0, 11.34, -0.31, 0.141, 0.95, '744933', 0.023);
      drum(0, 11.83, -0.31, 0.226, 0.091, gold, 0.119);
    }
  }
  function guardDrape(x, y, z, w) {
    const edge = (t, lower) => [
      x + t * w,
      y - lower * (0.26 + 0.45 * (1 - t * t * 3.75)),
      z + 0.138 * (1 - t * t * 3.7),
    ];
    for (let i = 0; i < 16; i++) {
      const u = i / 16 - 0.5,
        v = u + 0.0625;
      const strip = (a, b, c, br) => panel(edge(u, b), edge(v, b), edge(v, a), edge(u, a), c, br);
      strip(0, 0.76, '772a2c', 0.89 + 0.17 * cos(i * 2.33));
      strip(0.76, 0.881, 'd2a058', 0.846);
      strip(0.881, 1, '44212a', 0.91);
    }
  }
  function stands(j) {
    const w = 7.46;
    // Deep tiering and dark soffits separate the spectators from the rail.
    box(0, 0, -1.74, w, 4.21, 0.33, '242430');
    box(0, 0, -0.53, w, 0.86, 1.32, '605858');
    box(0, 0.77, -0.37, w, 0.165, 1.34, 'ae9576');
    for (let i = 0; i < 3; i++) {
      box(0, 0.86 + i * 0.48, -0.28 - i * 0.545, w, 0.44, 0.52, '423239');
      // Reverse and stagger alternate tiers, and rock groups of spectators
      // independently in the vertex shader.
      const row = (i + j) % 3;
      const side = (j + i * 3) % 5 < 2 ? -1 : 1;
      const group = (k, level) => [
        side * w * (k / 8 - 0.5),
        1.062 + i * 0.48 + level * 1.084,
        -0.116 - i * 0.54,
      ];
      for (let k = 0; k < 8; k++) {
        panel(
          group(k, 0),
          group(k + 1, 0),
          group(k + 1, 1),
          group(k, 1),
          'e5e9e6',
          0.757 - 0.079 * i,
          [k * 256 - 2, row * 256, 260, 256],
          -0.031,
        );
      }
    }
    guardRail(1.13, 0.29, 6.8);
    for (const side of [-1, 1]) {
      box(side * 3.38, 0.18, -0.15, 0.43, 3.59, 1.24, plaster, 0.89);
      box(side * 3.38, 3.08, 0.01, 0.61, 0.56, 1.42, cedar);
      box(side * 3.38, 0.23, 0.31, 0.59, 1.03, 0.97, '85807a');
    }
    for (let k = -3; k <= 3; k++) box(k * 0.89, 3.43, -0.1, 0.12, 0.23, 2.21, '67332a');
    box(0, 3.21, 0.33, w, 0.21, 0.31, cedar);
    box(0, 3.36, 0.42, w, 0.064, 0.21, gold);
    box(0, 3.56, 0.01, w, 0.13, 2.22, '36272a');
    const cap = j % 4 === 0 ? slate : j % 3 === 0 ? 'b47738' : straw;
    roof(3.94, -0.71, 3.76, 2.04, 0.89, cap);
    if (j % 4 === 0) {
      streamer(2.76, 3.39, 0.97, 0.826, 2.72, (j / 4 + 2) % 4);
    }
    if (j % 4 === 1) {
      guardDrape(-1.67, 1.89, 0.485, 2.12);
      guardDrape(1.67, 1.89, 0.485, 2.12);
    }
    for (let i = 0; i < 10; i++) {
      const p = local(range(-3.7, 3.7), -0.058, range(0.22, 0.45));
      boulder(...p, range(0.33, 0.89));
    }
  }
  function garden(j) {
    box(0, -0.12, -1.02, 7.94, 2.51, 0.78, plaster, 0.8);
    box(0, 2.21, -0.95, 7.84, 0.22, 0.97, '363746');
    box(0, 2.43, -0.97, 7.94, 0.087, 1.12, slate);
    for (let i = -2; i <= 2; i++) box(i * 1.8, -0.1, -0.58, 0.117, 2.42, 0.21, '55454a');
    const spot = local((j % 3) - 1, 0.23, 0.033);
    oak(...spot, 0.95);
    box(0, 0.014, 0.53, 6.96, 0.241, 1.64, '797880');
    box(0, 0.22, 1.19, 6.99, 0.13, 0.39, 'b7ab96');
    for (let i = 0; i < 40; i++) {
      const p = local(range(-3.6, 3.6), 0.31, range(0.2, 0.85));
      lobe(p, range(0.31, 0.87), range(0.35, 0.74), [1.04, 1, 0.77]);
    }
    for (let i = -1; i <= 1; i += 2) {
      const x = i * 2.58;
      box(x, 0.3, 1.05, 0.32, 1.05, 0.32, '636062');
      box(x, 1.2, 1.05, 0.52, 0.09, 0.53, '302c33');
      box(x, 1.29, 1.05, 0.32, 0.411, 0.32, 'efd9a4');
      box(x, 1.67, 1.05, 0.63, 0.135, 0.62, '41383a');
      drum(x, 1.8, 1.05, 0.4, 0.22, '57525a', 0.03, 6);
      for (let k = -1; k <= 1; k += 2) box(x + 0.16 * k, 1.29, 1.21, 0.041, 0.41, 0.06, '453634');
    }
  }
  for (let j = 0; j < 16; j++) {
    const angle = (j * TAU) / 16 - 0.104;
    ca = cos(angle);
    sa = sin(angle);
    if (j % 4 === 2) gate(j);
    else if (j === 0 || j === 8 || j === 12) garden(j);
    else stands(j);
  }
  const structure = new T.BufferGeometry();
  structure.setAttribute('position', new T.Float32BufferAttribute(masonry, 3));
  structure.setAttribute('pigment', new T.Float32BufferAttribute(mark, 3));
  structure.setAttribute('coord', new T.Float32BufferAttribute(coordinates, 3));
  structure.setIndex(index);
  const stadium = new T.Mesh(
    structure,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { wash: { value: wash }, art: { value: art }, time: clock, cheer: { value: 0 } },
      vertexShader: `
      attribute vec3 pigment,coord;
      varying vec3 ink,world;
      varying vec2 st;
      uniform float time, cheer;
      void main(){
        world=position;ink=pigment;st=coord.xy;
        float phase=time*2.6+world.z*1.5+world.x*.67;
        if(coord.z>=0.)world.xz+=coord.z*vec2(.32+.59*sin(phase),.28*cos(phase));
        if(st.x>=0.&&st.y>.627) {
          float row=world.x*1.81+world.z*3.5;
          world.y+=.035*sin(row+time*3.1)*cos(phase+time);
          world.y+=cheer*(.137+.086*sin(time*9.+row)*cos(phase));
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
      fragmentShader: `uniform sampler2D art,wash;
      varying vec3 ink,world;
      varying vec2 st;
      void main(){
        // At extreme ranges the camera can pass through the outside of
        // the ring. Keep only the half between the fighters and the sky.
        if(dot(world.xz,cameraPosition.xz-world.xz)>0.)discard;
        vec3 col=ink;
        if(st.x>0.){
          vec4 albedo=texture2D(art,st);
          if(albedo.a<.51)discard;
          col*=albedo.rgb;
        }
        vec2 planar=vec2(world.x+.73*world.z,world.y+.26*world.z);
        vec4 brush=texture2D(wash,planar*vec2(.48,.21));
        vec3 weather=texture2D(wash,planar*vec2(.086,.047)).rgb;
        col*=.994+.33*(brush.g-.38)+.23*(weather.b-.48);
        col+=.026*(brush.a-.5);
        col*=mix(vec3(.53,.64,.83),vec3(1.),smoothstep(-.04,.99,world.y+.25*(brush.r-.4)));
        float depth=distance(cameraPosition,world);
        float mist=.278*smoothstep(8.,43.,depth);
        col=mix(col,vec3(.61,.73,.78),mist);
        gl_FragColor=vec4(col,1.);
        ${outputPaint}
      }`,
    }),
  );
  stadium.name = 'Four gates and viewing pavilions';
  scene.add(stadium);
  turf.add();
  solid.add(stone, 'bark');
  rockBatch.add(stone);
  cliffs.add(stone, 'crag');
  leaves.add(foliage, 'leaf');
  const daylight = scene.children.slice(firstDaylightMesh);
  const portraitWorld = new T.Group();
  portraitWorld.name = 'High pass before the storm';
  portraitWorld.visible = false;
  scene.add(portraitWorld);

  // Reuse the painted cloud masks from the valley panorama. A slower
  // stratum behind them catches the last warm light below the storm shelf.
  const dusk = new T.Mesh(
    sky.geometry,
    new T.ShaderMaterial({
      uniforms: { pano: { value: valleyTexture }, wash: { value: wash }, time: clock },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: sky.material.vertexShader,
      fragmentShader: `
      uniform sampler2D pano,wash;
      uniform float time;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float angle=atan(d.z,-d.x);
        if(angle<-.88)angle+=2.32;
        float h=asin(d.y)+.146;
        vec2 coord=vec2(angle*.37-.0017*time,h*.93);
        vec3 grains=texture2D(wash,coord*4.).rgb;
        vec3 wisps=texture2D(wash,coord*vec2(.86,1.42)).rgb;
        vec2 uv=vec2(.38+angle*.29-.0016*time,.505+1.25*h)+.036*(grains.rg-.38);
        float cloud=texture2D(pano,uv).r;
        float back=texture2D(pano,vec2(.66-angle*.23+.0007*time,.48+h*.85)).r;
        float relief=clamp(.84*cloud+.23*back+.43*(wisps.g-.39),0.,1.);
        float high=smoothstep(.025,.49,h);
        vec3 shade=mix(vec3(.429,.399,.413),vec3(.218,.245,.393),high);
        vec3 silver=mix(vec3(.634,.58,.551),vec3(.398,.428,.542),high);
        vec3 col=mix(shade,silver,relief);
        col+=.16*(grains.g-.38)+.094*(wisps.b-.44);
        // Banks of lit, scalloped tops under a darker upper deck. Paint
        // the recesses and sunward edges with different noise scales.
        vec2 uvCloud=coord*vec2(1.71,1.45)+vec2(.28,.12);
        vec3 banks=texture2D(wash,uvCloud).rgb;
        vec3 rimBrush=texture2D(wash,uvCloud*2.84-.0024*time).rgb;
        float billow=banks.b*.67+.21*rimBrush.r+.19*grains.g+.09*wisps.g;
        float body=smoothstep(.454,.548,billow);
        float fringe=smoothstep(.41,.503,billow)*(1.-smoothstep(.5,.586,billow));
        float shelf=smoothstep(.112,.23,h);
        col=mix(col,vec3(.244,.256,.377)+.22*(banks.g-.31),.71*body*shelf);
        col+=vec3(.158,.143,.156)*fringe*shelf;
        float rim=exp(-25.*abs(h-.06));
        col+=vec3(.043,.023,.01)*rim;
        col+=vec3(.054,.037,.014)*exp(-5.*abs(angle-.29)-8.*abs(h-.11));
        col=mix(vec3(.493,.432,.423),col,smoothstep(.01,.187,h));
        gl_FragColor=vec4(col,1.);
        ${outputPaint}
      }`,
    }),
  );
  dusk.frustumCulled = false;
  dusk.renderOrder = -10;
  portraitWorld.add(dusk);

  // Build the shoulder of the plateau, talus, scree and more distant
  // escarpments into a single depth-tested landscape. Each buttress has
  // its own tilted strata, broken summit and cooler shaded face.
  const strata = [],
    tones = [];
  function face(a, b, c, tone) {
    strata.push(...a, ...b, ...c);
    tones.push(...tone, ...tone, ...tone);
  }
  const slope = (r) => -0.162 * max(0, r - 4);
  function crag(cx, cz, r, height, slant, shade) {
    const sides = 7;
    const base = slope(Math.hypot(cx, cz)) - 0.07;
    const spin = rand() * TAU;
    const tinting = range(0.87, 1.12) * shade;
    const top = [cx + slant, base + height, cz + slant * 0.41];
    const radius = Array.from({ length: sides }, () => range(0.66, 1.19));
    let last;
    for (const [y, w] of [
      [-0.17, 1.28],
      [0.17, 1],
      [0.33, 0.73],
      [0.65, 0.57],
      [0.71, 0.61],
      [0.93, 0.29],
    ]) {
      const row = [];
      for (let i = 0; i < sides; i++) {
        const a = spin + (i * TAU) / sides;
        const d = r * w * radius[i] * range(0.84, 1.14);
        row.push([
          cx + d * cos(a) + y * slant,
          base + height * (y + range(-0.087, 0.065)),
          cz + d * sin(a) + slant * y * 0.41,
        ]);
      }
      if (last)
        for (let i = 0; i < sides; i++) {
          const k = (i + 1) % sides;
          const bright = 0.5 + 0.5 * cos(spin + ((i + 0.5) * TAU) / sides + 0.93);
          const rock = mix([0.229, 0.202, 0.251], [0.63, 0.507, 0.422], bright * bright);
          const color = tint(rock, tinting * (0.71 + 0.43 * y));
          face(last[i], last[k], row[i], color);
          face(last[k], row[k], row[i], tint(color, range(0.77, 1.23)));
        }
      last = row;
    }
    for (let i = 0; i < sides; i++)
      face(
        last[i],
        last[(i + 1) % sides],
        top,
        tint([0.697, 0.567, 0.498], tinting * range(0.9, 1.19)),
      );
  }
  for (const [dist, count, tall] of [
    [63, 129, 10],
    [34, 117, 3.9],
    [18, 94, 1.51],
    [10.2, 51, 0.56],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = -3.02 + (4.56 * i) / count;
      const d = dist * range(0.85, 1.12);
      const mass = 0.36 + 0.32 * cos(13 * a + dist) + 0.22 * cos(a * 21 - dist) + rand() * 0.39;
      const h = tall * max(0.33, mass) * (a > -1.2 ? 0.71 : 1);
      const radius = dist * range(0.033, 0.094);
      crag(-cos(a) * d, sin(a) * d, radius, h, range(-0.32, 0.34) * h, 1);
    }
  }
  for (let i = 0; i < 290; i++) {
    const d = range(4.37, 12);
    const a = range(-3, 1.64);
    const r = range(0.009, 0.028) * d;
    crag(-cos(a) * d, sin(a) * d, r, r * range(0.32, 0.93), r * 0.18, 0.81);
  }
  const ridge = new T.BufferGeometry();
  ridge.setAttribute('position', new T.Float32BufferAttribute(strata, 3));
  ridge.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
  function addStone(geo, isFloor) {
    const mat = new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { wash: { value: wash }, stone: { value: stone } },
      vertexShader: `
        attribute vec3 color;
        varying vec3 ink,p;
        void main(){p=position;ink=color;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `
        uniform sampler2D wash,stone;
        varying vec3 ink,p;
        void main(){
          float dist=distance(cameraPosition,p);
          vec2 st=${isFloor ? 'p.xz*vec2(.31,.21)' : 'vec2(.44*p.x+.78*p.z,p.y-.071*p.z)*.31'};
          vec3 broad=texture2D(wash,st*.33).rgb;
          vec3 dry=texture2D(wash,st*1.4).rgb;
          vec3 art=texture2D(stone,st+.18*(dry.rg-.38)).rgb;
          float grain=art.g-.77+.73*(dry.g-.38)+.41*(broad.g-.38);
          vec3 col=${isFloor ? 'mix(vec3(.344,.278,.286),vec3(.509,.397,.355),smoothstep(.22,.58,broad.r+.47*grain))' : 'ink'};
          col+=grain*.16+.032*smoothstep(.56,.62,dry.r);
          col*=mix(vec3(.81,.83,.96),vec3(1.08,1.03,.986),smoothstep(.12,.53,broad.g));
          float mist=smoothstep(6.,64.,dist);
          col=mix(col,vec3(.446,.405,.441),mist*.94);
          col+=vec3(.037,.029,.016)*smoothstep(21.,52.,dist);
          gl_FragColor=vec4(col,1.);
          ${outputPaint}
        }`,
    });
    portraitWorld.add(new T.Mesh(geo, mat));
  }
  addStone(ridge, false);
  const floor = new T.PlaneGeometry(170, 170, 92, 92);
  floor.rotateX(-PI / 2);
  const pts = floor.attributes.position;
  for (let i = 0; i < pts.count; i++) {
    const d = Math.hypot(pts.getX(i), pts.getZ(i));
    pts.setY(i, slope(d) - 0.015 + (d > 4.5 ? range(-0.13, 0.12) : 0));
  }
  addStone(floor, true);
  const courtDetails = makeCourtDetails(scene);
  const falls = makeCypressFalls(
    scene,
    clock,
    wash,
    sky.material.uniforms.storm,
    outputPaint,
    stone,
    foliage,
  );
  // Tsukuyomi replaces the scenery only on the captured player's screen.
  // The lower hemisphere is a rippled reflection. The skinned silhouette
  // and every sword have independent reflections in the same plane.
  const eclipse = new T.Mesh(
    sky.geometry,
    new T.ShaderMaterial({
      uniforms: { time: clock, paint: { value: wash } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: sky.material.vertexShader,
      fragmentShader: `
      varying vec3 ray;
      uniform sampler2D paint;
      uniform float time;
      void main(){
        vec3 d=normalize(ray);
        float h=abs(d.y);
        vec2 bank=d.xz/(.32+h);
        vec2 uv=bank*.32+.022*time;
        vec3 cloud=texture2D(paint,uv).rgb;
        float grain=texture2D(paint,uv*5.+cloud.rg*.4).g;
        float w=cloud.r+.46*cloud.g+.16*grain;
        vec3 crimson=mix(vec3(.096,.004,.051),vec3(.89,.045,.103),smoothstep(.32,.78,w));
        vec3 sky=mix(vec3(1.,.29,.17),crimson,smoothstep(.0,.21,h));
        float x=dot(vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x),d);
        vec2 moon=vec2(1.07*x-.39,h-.136);
        if(d.y<0.) {
          float ripple=texture2D(paint,bank*vec2(5.,17.)+time*.068).r;
          moon.x+=h*(ripple-.38)*.44;
          moon.y+=h*(grain-.39)*.29;
        }
        float r=length(moon)/.136;
        float a=atan(moon.y,moon.x)-.34*time-.96*r;
        float blade=cos(a*3.)+.49*sin(a*6.+.7);
        vec3 iris=mix(vec3(.94,.087,.067),vec3(1.,.54,.21),.39+w*.42);
        iris*=.83+.16*grain+.12*cos(a*122.+7.*cloud.g);
        float ink=1.-smoothstep(.22,.235,r);
        ink=max(ink,smoothstep(.34,.38,blade+(.49-r)*1.3)*(1.-smoothstep(.66,.71,r)));
        ink=max(ink,1.-smoothstep(.012,.024,abs(r-.738)));
        ink=max(ink,smoothstep(.91,.95,r));
        iris=mix(iris,vec3(.065,.002,.029),ink);
        iris+=vec3(.99,.32,.12)*(1.-smoothstep(.02,.051,abs(r-.96)));
        sky=mix(iris,sky,smoothstep(.976,1.01,r+.044*(grain-.38)));
        sky+=vec3(.44,.023,.006)*exp(-4.*abs(r-1.));
        if(d.y<0.) {
          sky*=vec3(.46,.27,.29)*(.7+grain*.54)*(1.-.71*smoothstep(.12,.53,h));
          sky+=vec3(.105,.019,.04)*smoothstep(.46,.61,cloud.g);
        }
        gl_FragColor=vec4(sky,1.);
        ${outputPaint}
      }`,
    }),
  );
  eclipse.frustumCulled = false;
  eclipse.renderOrder = -10;
  eclipse.name = 'Tsukuyomi • eclipse';
  scene.add(eclipse);

  // One instanced mesh for the entire field. Section the blades across
  // the grain so the pieces peel apart in the last moments of the bind.
  const steel = [],
    facets = [];
  function facet(y0, y1, x0, x1, w0, w1, kind, shard) {
    const a = [x0 - w0, y0, 0],
      b = [x0 + w0, y0, 0],
      d = [x1 - w1, y1, 0],
      e = [x1 + w1, y1, 0];
    const vertex = (p, k) => {
      steel.push(...p);
      facets.push(k, shard);
    };
    const lo = [x0, y0, w0 * 0.33],
      hi = [x1, y1, w1 * 0.33];
    for (const p of [a, lo, d, lo, hi, d]) vertex(p, kind);
    for (const p of [lo, b, hi, hi, b, e]) vertex(p, kind + 0.34);
    const edge = [x1 + w1 * 0.92, y1, 0.001],
      edge0 = [x0 + w0 * 0.92, y0, 0.001];
    for (const p of [edge0, b, e, edge0, e, edge]) vertex(p, 1);
  }
  for (let j = 0; j < 8; j++) {
    const v = j / 8,
      u = (j + 1) / 8;
    facet(v * 1.4, u * 1.4, 0.09 * v * v, 0.09 * u * u, 0.047, 0.047, 0, j);
  }
  facet(1.39, 1.46, 0.09, 0.09, 0.075, 0.07, 0.7, 8);
  facet(1.46, 1.518, 0.09, 0.09, 0.19, 0.165, 0.02, 8);
  facet(1.518, 1.56, 0.09, 0.09, 0.087, 0.063, 0.56, 8);
  for (let j = 0; j < 12; j++)
    facet(1.56 + 0.036 * j, 1.596 + 0.036 * j, 0.09, 0.09, 0.054, 0.051, j % 2 ? 0.02 : 0.25, 9);
  facet(1.992, 2.062, 0.09, 0.09, 0.075, 0.054, 0.73, 9);
  const blades = new T.BufferGeometry();
  blades.setAttribute('position', new T.Float32BufferAttribute(steel, 3));
  blades.setAttribute('facet', new T.Float32BufferAttribute(facets, 2));
  const swords = new T.InstancedMesh(
    blades,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { remaining: { value: 0 }, shared: { value: 0 } },
      vertexShader: `
      attribute vec2 facet;
      uniform float remaining,shared;
      varying vec3 tone;
      void main(){
        vec4 anchor=instanceMatrix[3];
        float distance=length(anchor.xz);
        float seed=anchor.x*37.+anchor.z*51.;
        float lag=5.*sin(seed*14.)+6.;
        float rise=smoothstep(lag,lag+16.,180.-remaining);
        vec3 p=position;
        float slice=seed+21.*facet.y;
        float shatter=1.-smoothstep(.0,9.+6.*abs(sin(slice)),remaining);
        p.x+=sin(slice)*shatter*.86;
        p.y+=shatter*(.3+.98*cos(slice))+shatter*position.x*sin(slice)*2.;
        p.z+=shatter*cos(slice)*.76;
        vec3 v=(instanceMatrix*vec4(p,1.)).xyz;
        float mirror=sign(instanceMatrix[1].y);
        vec2 cam=cameraPosition.xz-modelMatrix[3].xz;
        float nearSide=dot(normalize(cam),normalize(anchor.xz));
        float height=1.-smoothstep(.21,.86,nearSide);
        if(distance<2.)rise*=.38+.62*height;
        if(distance<2. && shared>.5)rise*=.76;
        if(distance>2. && (nearSide>.38||shared>.5))rise=0.;
        if(shared>.5 && mirror<.0)rise=0.;
        v.y*=rise;
        v.xz=mix(anchor.xz,v.xz,rise);
        if(mirror<0.)v.x+=.023*sin(v.y*26.+remaining*.12);
        tone=vec3(facet.x,mirror,(1.-shatter)*rise);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
      }`,
      fragmentShader: `
      varying vec3 tone;
      void main(){
        if(tone.z<.05)discard;
        vec3 color=mix(vec3(.004,.001,.009),vec3(.118,.007,.016),tone.x*tone.x);
        if(tone.x>.96)color=vec3(1.,.173,.084);
        if(tone.y<0.) color*=.28;
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
    }),
    512,
  );
  const bladePose = new T.Object3D();
  let instances = 0;
  for (const [radius, num] of [
    [1.42, 13],
    [5.8, 42],
    [8.8, 81],
    [12.3, 120],
  ]) {
    for (let j = 0; j < num; j++) {
      const a = (j * TAU) / num + range(-0.018, 0.018);
      const d = radius * range(0.94, 1.06);
      bladePose.position.set(d * cos(a), 0, d * sin(a));
      bladePose.rotation.set(
        range(-0.15, 0.15),
        -a + PI * 0.5 + range(-0.54, 0.54),
        range(-0.18, 0.18),
      );
      const scale = radius < 2 ? range(0.64, 0.87) : range(0.51, 1.57);
      bladePose.scale.set(scale, scale, scale);
      for (const mirror of [1, -1]) {
        bladePose.scale.y = scale * mirror;
        bladePose.updateMatrix();
        swords.setMatrixAt(instances++, bladePose.matrix);
      }
    }
  }
  swords.name = 'Tsukuyomi • sword ranks';
  swords.frustumCulled = false;
  scene.add(swords);

  // The duel still uses the ordinary arena coordinates. The broken colonnade
  // floats beyond all four limits so it never occludes a fighter in a corner.
  const dimension = new T.Group();
  dimension.name = 'The hollow between worlds';
  dimension.visible = false;
  scene.add(dimension);
  const realmUniforms = { time: clock, paint: { value: wash } };
  const abyss = new T.Mesh(
    sky.geometry,
    new T.ShaderMaterial({
      uniforms: realmUniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: sky.material.vertexShader,
      fragmentShader: `
        uniform sampler2D paint;
        uniform float time;
        varying vec3 ray;
        void main() {
          vec3 d=normalize(ray);
          vec2 orbit=d.xz/(.56+abs(d.y));
          float a=.64*length(orbit)+.026*time;
          vec2 p=mat2(cos(a),sin(a),-sin(a),cos(a))*orbit;
          vec3 cloud=texture2D(paint,p*.58+time*.007).rgb;
          vec3 billow=texture2D(paint,p*1.72+cloud.rg*.2-time*.009).rgb;
          float mist=cloud.r+.41*cloud.g+.47*billow.r+.15*billow.g-.74;
          float height=d.y+.086*mist;
          vec3 col=mix(vec3(.018,.016,.085),vec3(.183,.125,.379),1.-smoothstep(.0,.46,abs(height)));
          col+=vec3(.352,.26,.61)*smoothstep(-.12,.27,mist)*exp(-3.4*abs(height));
          // The far pool of light passes below the broken islands.
          col+=vec3(.18,.55,.63)*exp(-14.*abs(height+.108));
          col+=vec3(.09,.065,.218)*exp(-25.*abs(height-.054));
          float stars=texture2D(paint,p*2.31).a;
          col+=vec3(.52,.73,1.)*smoothstep(.861,1.,stars)*smoothstep(.06,.24,abs(d.y));
          // A fixed star and vapor trail allow the player to read camera turns.
          float r=length(d-normalize(vec3(-.44,.165,-1.)));
          col+=vec3(.21,.29,.41)*exp(-5.3*r);
          col=mix(vec3(.075,.059,.186),col,smoothstep(.08,.085,r));
          col+=vec3(.68,.81,.99)*exp(-167.*abs(r-.083))*(.79+.46*billow.r);
          gl_FragColor=vec4(col,1.);
          ${outputPaint}
        }`,
    }),
  );
  abyss.frustumCulled = false;
  abyss.renderOrder = -10;
  dimension.add(abyss);

  // Large interlocking slabs, worn seams and a recessed seal. All line widths
  // adapt to the camera so the platform reads from close-ups to wide shots.
  const platform = new T.Mesh(
    new T.BoxGeometry(22.8, 2.6, 15.6),
    new T.ShaderMaterial({
      uniforms: realmUniforms,
      vertexShader: `
        varying vec3 p,n;
        void main(){
          p=(modelMatrix*vec4(position,1.)).xyz;
          n=normal;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        uniform sampler2D paint;
        uniform float time;
        varying vec3 p,n;
        void main(){
          vec2 uv=n.y>.5 ? p.xz : vec2(p.x+p.z,p.y);
          vec3 stain=texture2D(paint,uv*.109).rgb;
          vec3 grain=texture2D(paint,uv*.58+.061*stain.rg).rgb;
          float rock=stain.r+.35*grain.r+.53*stain.g+.38*grain.g-.86;
          vec2 q=uv/2.6;
          q.x+=.5*mod(floor(q.y),2.);
          vec2 tile=abs(fract(q)-.5);
          float seam=(.5-max(tile.x,tile.y))*2.6+.016*(grain.g-.41);
          float aa=min(.042,max(.002,length(fwidth(uv))*.46));
          float shade=fract(dot(floor(q),vec2(.354,.742)));
          vec3 col=mix(vec3(.25,.26,.4),vec3(.428,.477,.635),shade*.31+.32);
          col+=.102*rock+.019*smoothstep(.47,.52,grain.r)+.035*smoothstep(.41,.46,stain.r);
          col+=vec3(.06,.09,.12)*(1.-smoothstep(.024,.038+aa,seam));
          col*=.43+.57*smoothstep(.009-aa,.016+aa,seam);
          float rim=min(11.4-abs(p.x),7.8-abs(p.z));
          float edge=n.y>.5?rim:-p.y;
          float radial=length(uv);
          float angle=atan(uv.y,uv.x);
          float spiral=abs(fract(3.*angle/6.2831853-.27*radial)-.5)*radial;
          float line=min(abs(radial-3.48),abs(radial-3.23));
          line=min(line,max(abs(radial-3.354),.048-.055*cos(angle*48.)));
          line=min(line,max(spiral,radial-2.96));
          line=min(line,abs(edge-.33));
          line=min(line,abs(edge-.42));
          line+=.022*(grain.r-.4);
          col=mix(col,vec3(.13,.126,.242),.71*(1.-smoothstep(.036-aa,.042+aa,line)));
          col+=vec3(.22,.26,.42)*(1.-smoothstep(.009-aa,.014+aa,line))*smoothstep(.29,.42,stain.g);
          col+=vec3(.06,.076,.18)*(1.-smoothstep(.0,.35,abs(edge-.37)));
          if(n.y<.5)col*=vec3(.31,.42,.56);
          col+=vec3(.41,.69,.92)*exp(-47.*abs(edge-.08))*(.82+.18*sin(uv.x*2.-time*2.));
          col+=vec3(.06,.097,.14)*smoothstep(3.,16.,distance(cameraPosition,p));
          gl_FragColor=vec4(col,1.);
          ${outputPaint}
        }`,
    }),
  );
  platform.position.y = -1.3;
  platform.name = 'Sunken seal';
  dimension.add(platform);

  // One instanced batch for the suspended stone ranks and all the detached
  // fragments. Their drift is a function of fight time, including rollback.
  const islands = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.ShaderMaterial({
      uniforms: realmUniforms,
      vertexShader: `
        uniform float time;
        varying vec3 n,p;
        varying vec4 slab;
        void main() {
          vec3 anchor=instanceMatrix[3].xyz;
          float seed=anchor.x+anchor.z*1.23;
          vec3 dim=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          p=(instanceMatrix*vec4(position,1.)).xyz;
          p.y+=sin(time*(.39+.12*cos(seed))+seed)*(.39+.15*sin(seed));
          // Sink only the near side of the ring during long camera retreats.
          p.y-=max(0.,dot(cameraPosition.xz,normalize(anchor.xz))-length(anchor.xz)+4.)*6.;
          n=mat3(instanceMatrix)*normal/dot(dim,abs(normal));
          vec3 d=position*dim;
          vec3 plane=vec3(1.)-abs(normal);
          slab=abs(normal.y)>.5 ? vec4(d.xz,.5*dim.xz)
              : vec4(dot(d.xz,plane.xz),d.y,.5*dot(dim.xz,plane.xz),.5*dim.y);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        uniform sampler2D paint;
        varying vec3 n,p;
        varying vec4 slab;
        void main() {
          vec2 edge=slab.zw-abs(slab.xy);
          float top=step(.5,n.y);
          vec2 st=abs(n.y)>.5 ? p.xz : vec2(n.z*p.x-n.x*p.z,p.y*.44);
          vec3 broad=texture2D(paint,st*.127).rgb;
          vec3 dry=texture2D(paint,st*.56+broad.rg*.12).rgb;
          float grain=dot(broad.rg+dry.rg,vec2(.64,.26))-.716;
          float key=dot(n,normalize(vec3(-.57,1.,.31)));
          vec3 col=mix(vec3(.067,.054,.148),vec3(.197,.211,.367),smoothstep(.0,.26,key));
          col+=vec3(.24,.317,.354)*top+grain*.14;
          col+=.05*step(.475,dry.g+.092*broad.r);
          float aa=min(.14,length(fwidth(st))*.58);
          col+=vec3(.14,.198,.275)*(1.-smoothstep(.019,.062+aa,min(edge.x,edge.y)));
          float h=slab.w-slab.y;
          float band=min(abs(h-.37),abs(h-.53));
          band=min(band,max(abs(edge.x-.135),.38-h));
          band=max(band,.102-edge.x);
          float line=abs(fract(h*.177+.39)-.5)*5.65;
          col*=.56+.44*smoothstep(.012,.06+aa,line+.082*grain);
          col+=vec3(.26,.42,.68)*(1.-smoothstep(.012,.041+aa,band))*(.35+.65*smoothstep(.29,.48,broad.r));
          float haze=smoothstep(12.,72.,distance(cameraPosition,p));
          col=mix(col,vec3(.401,.441,.661),haze*.95);
          col+=vec3(.095,.20,.285)*(1.-smoothstep(-10.,.6,p.y+.99*grain));
          gl_FragColor=vec4(col,1.);
          ${outputPaint}
        }`,
    }),
    240,
  );
  islands.frustumCulled = false;
  islands.name = 'Drifting monoliths';
  const pose = new T.Object3D();
  let blocks = 0;
  for (let i = 0; i < 80; i++) {
    const a = i * 2.4;
    const r = range(18, 22) + 16 * (i % 4);
    const x = cos(a) * r,
      z = sin(a) * r;
    const w = range(1.9, 5.2);
    const h = range(6, 19);
    const y = range(-5.8, 5.8) + (i % 4) * range(0, 3.7);
    for (let j = 0; j < 3; j++) {
      const d = range(0.11, 0.59);
      if (!j) {
        pose.position.set(x, y - h * 0.5, z);
        pose.rotation.set(0, range(-0.19, 0.19), 0);
        pose.scale.set(w, h, w * range(0.62, 1.13));
      } else {
        pose.position.set(x + range(-3.2, 3.2), y + range(1, 4.2), z + range(-3.2, 3.2));
        pose.rotation.set(range(-0.38, 0.38), a, range(-0.51, 0.51));
        pose.scale.set(d, d * range(0.56, 1.6), d);
      }
      pose.updateMatrix();
      islands.setMatrixAt(blocks++, pose.matrix);
    }
  }
  dimension.add(islands);

  return function updateWorld(seconds, portrait = false, b, target, privateView) {
    swords.visible = !!target;
    eclipse.visible = !!privateView;
    if (target) {
      swords.position.set(target.x / 143, 0, target.z / 143);
      swords.material.uniforms.remaining.value = target.tsuku;
      swords.material.uniforms.shared.value = privateView ? 0 : 1;
    }
    clock.value = seconds;
    dimension.visible = !portrait && !privateView && b.realm > 0;
    courtDetails(b, seconds * 60, privateView || dimension.visible);
    const age = b.beat ? seconds * 60 - b.beat.at : 0;
    const cheer = b.ending ? 1.12 : b.beat?.launch ? 1 : b.beat?.guard ? 0 : 0.31;
    stadium.material.uniforms.cheer.value =
      cheer * T.MathUtils.smoothstep(age, 5, 18) * (1 - T.MathUtils.smoothstep(age, 28, 74));
    const storm = b?.p.find((f) => f.mode === 'kirin');
    sky.material.uniforms.storm.value =
      storm && !portrait
        ? b.cut
          ? T.MathUtils.smoothstep(38 - b.cut, 0, 24)
          : 1 - T.MathUtils.smoothstep(storm.t, 38, 65)
        : 0;
    portraitWorld.visible = portrait;
    // The location is purely visual and never enters a rollback snapshot.
    const field = !portrait && !privateView && !dimension.visible;
    const court = field && arenaIndex === 1;
    if (daylight[0].visible !== court) daylight.forEach((mesh) => (mesh.visible = court));
    falls(field && !court, b);
  };
};
