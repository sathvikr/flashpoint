'use strict';
// Heavenly body, black flames and the last stroke. All animation, including
// the debris, is a function of the confirmed hit age. Seeking or rollback
// never depends on which particles a client happened to draw last frame.
window.makePlanetFilm = function (arena, rigs) {
  const T = THREE,
    V = T.Vector3,
    { sin, cos, PI } = Math;
  const tau = 2 * PI,
    s = (a, b, t) => T.MathUtils.smoothstep(t, a, b);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(43, 16 / 9, 0.035, 180);
  const group = new T.Group();
  scene.add(group);
  const key = new T.DirectionalLight(0xffdcff, 2.4);
  key.position.set(-0.47, 0.68, 0.69);
  scene.add(key, new T.HemisphereLight(0xfff0ff, 0x9564e1, 1.8));
  const uniforms = {
    age: { value: 0 },
    hot: { value: 0 },
    burst: { value: 0 },
    fire: { value: 0 },
  };
  const time = 'uniform float age,hot,burst,fire;\n';
  const field = `
    float hash(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float noise2(vec2 p){
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    float turbulence(vec2 p) {
      mat2 m=mat2(1.68,1.37,-1.37,1.68);
      float a=.52*noise2(p);
      p=m*p; a+=.26*noise2(p);
      p=m*p; a+=.14*noise2(p);
      p=m*p; return a+.08*noise2(p);
    }
  `;
  function mesh(parent, geo, vertex, fragment, opts = {}) {
    const mat = new T.ShaderMaterial({
      uniforms,
      vertexShader: time + vertex,
      fragmentShader: time + fragment,
      ...opts,
    });
    mat.forceSinglePass = true;
    const object = new T.Mesh(geo, mat);
    object.frustumCulled = false;
    parent.add(object);
    return object;
  }
  // A storm front whirls around the vanishing point. The same noise field,
  // projected on a curved horizon, becomes the cloud deck of the final shot.
  const quad = `
    varying vec2 v;
    void main(){
      v=(uv-.5)*vec2(1.777778,1.);
      gl_Position=vec4(v*vec2(1.125,2.),.999,1.);
    }`;
  const sky = mesh(
    scene,
    new T.PlaneGeometry(2, 2),
    quad,
    field +
      `
    varying vec2 v;
    void main(){
      vec2 p=v;
      float r=length(p);
      vec3 col;
      if(age<194.){
        float spin=age*.011+.50*hot+r*.96;
        vec2 q=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*p;
        float w=turbulence(q*vec2(4.,6.)+vec2(0.,.016*age));

        float mist=turbulence(11.*q+3.2*w+.018*age);
        float mist2=smoothstep(.4,.52,w+.22*mist-.09);
        float glow=clamp(1.14-r*1.37,0.,1.);
        vec3 zenith=mix(vec3(.004,.014,.047),vec3(.063,.006,.063),hot);
        vec3 haze=mix(vec3(.46,.4,.57),vec3(.52,.193,.409),hot);
        col=mix(zenith,haze,glow*glow);
        col+=glow*mix(vec3(.14,.086,.245),vec3(.003,.001,.045),mist2);
        col*=.4+.61*mist;
        vec2 dir=p/max(.001,r);
        float streak=turbulence(dir*81.+r*.45-.004*age);
        float flash=(1.-smoothstep(0.,9.,abs(age-34.)))+(1.-smoothstep(0.,6.,abs(age-131.)));
        col+=(.39+flash)*vec3(.73,.31,1.)*pow(glow,4.)*(.36+1.9*streak);
        col+=smoothstep(.66,.82,streak)*vec3(.18,.057,.29)*r;
      }else{
        float t=(age-194.)/28.;
        p+=vec2(-.08,.048)*t;
        float radius=1.62+.28*t;
        vec2 q=p+vec2(.06,radius-.188);
        float d=radius-length(q);
        float z=sqrt(max(.0001,radius*radius-dot(q,q)));
        float star=hash(floor(v*550.));
        col=vec3(.004,.003,.018)+vec3(.036,.021,.041)*turbulence(v*6.);
        col+=smoothstep(.997,1.,star)*vec3(1.5,1.27,1.73)*hash(floor(v*550.)*.07);
        if(d>0.){
          vec2 uv=vec2(q.x,z);
          float soil=turbulence(uv*6.+turbulence(uv*4.)*2.9);
          float clouds=turbulence(uv*12.+turbulence(uv*5.)*3.8);
          col=mix(vec3(.012,.075,.174),vec3(.30,.22,.143),smoothstep(.51,.52,soil));
          col=mix(col,vec3(.76,.79,.87),smoothstep(.48,.635,clouds)*.9);
          col*=.41+.44*noise2(uv*19.);
        }
        col+=vec3(.016,.48,1.65)*(exp(-abs(d)*118.)+.32*exp(-abs(d)*22.));
        vec2 delta=(p-vec2(-.04,.006))*vec2(1.,1.68);
        float rad=length(delta);
        float flame=turbulence(normalize(delta)*6.+rad*18.-t*6.);
        float shock=.068+.47*sqrt(t+.001);
        float rim=abs(rad-shock-.037*flame);
        col*=1.-.62*exp(-rim*16.);
        col+=vec3(1.,.63,.235)*(.62*exp(-rim*132.)+2.*exp(-abs(rad-shock*.86)*270.));
        float heat=rad+.16*flame-.08-.164*sqrt(t+.01);
        col=mix(col,vec3(.42,.036,.006),.94*(1.-smoothstep(.053,.12,heat)));
        col+=vec3(2.58,.76,.04)*(1.-smoothstep(-.01,.065,heat));
        col+=vec3(1.5,1.66,1.07)*(1.-smoothstep(-.09,.012,heat));
        float beam=abs(delta.x+.18*delta.y);
        col+=smoothstep(-.08,0.,delta.y)*vec3(1.,.74,.24)*(2.4*exp(-470.*beam)+.73*exp(-26.*beam));
        col+=vec3(1.,.53,.08)*exp(-5.2*rad)*.85;
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    { depthTest: false, depthWrite: false },
  );
  sky.renderOrder = -100;
  let state = 11235813;
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;

  // Build the dual of an icosphere. Every pentagon/hexagon becomes its own
  // irregular, bevelled stone with a glowing crevice and a separate flight.
  function crust() {
    const g = new T.IcosahedronGeometry(1, 6),
      src = g.attributes.position;
    const cells = new Map();
    const get = (i) => new V().fromBufferAttribute(src, i);
    for (let i = 0; i < src.count; i += 3) {
      const point = get(i)
        .add(get(i + 1))
        .add(get(i + 2))
        .normalize();
      point
        .addScaledVector(new V(rand() - 0.5, rand() - 0.5, rand() - 0.5), 0.079)
        .normalize()
        .multiplyScalar(0.956 + 0.064 * rand());
      for (let k = i; k < i + 3; k++) {
        const n = get(k);
        const id = n
          .toArray()
          .map((x) => Math.round(500 * x))
          .join(',');
        if (!cells.has(id)) cells.set(id, { n, edges: [] });
        cells.get(id).edges.push(point);
      }
    }
    g.dispose();
    const verts = [],
      params = [],
      details = [],
      index = [];
    for (const { n, edges } of cells.values()) {
      const x = new V().crossVectors(n, new V(0, 1, 0.182)).normalize();
      const y = new V().crossVectors(n, x),
        theta = (p) => Math.atan2(p.dot(y), p.dot(x));
      edges.sort((a, b) => theta(a) - theta(b));
      const f = rand(),
        base = verts.length / 3;
      function point(p, w) {
        verts.push(p.x, p.y, p.z);
        params.push(n.x, n.y, n.z, f);
        details.push(w);
      }
      point(n.clone().multiplyScalar(0.994 + 0.061 * f), 1);
      for (const [r, a, w] of [
        [0.78 + 0.14 * f, 0.988 + 0.052 * f, 0.97],
        [0.989, 0.984 + 0.017 * f, 0.44],
        [0.989, 0.78, 0.0],
      ]) {
        const offset = verts.length / 3;
        for (const [j, edge] of edges.entries()) {
          point(
            edge
              .clone()
              .lerp(n, 1 - r)
              .multiplyScalar(a),
            w,
          );
          const u = offset + j,
            v = offset + ((j + 1) % edges.length);
          if (offset === base + 1) index.push(base, u, v);
          else index.push(u - edges.length, u, v, v, v - edges.length, u - edges.length);
        }
      }
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    out.setAttribute('plate', new T.Float32BufferAttribute(params, 4));
    out.setAttribute('ridge', new T.Float32BufferAttribute(details, 1));
    out.setIndex(index);
    return out;
  }
  const rock = mesh(
    group,
    crust(),
    `
    attribute vec4 plate;
    attribute float ridge;
    varying vec3 pos, local, normalPlate;
    varying float edge, seed;
    varying vec2 facet;
    void main(){
      float f=plate.w;
      vec3 n=plate.xyz;
      float k=smoothstep(32.+f*28.,58.+17.*f+7.*n.z,age);
      float rise=(1.-k)*(1.-k);
      vec3 a=position-n;
      vec3 tangent=normalize(cross(n,vec3(.49,.24,.86)));
      facet=vec2(dot(a,tangent),dot(a,cross(n,tangent)))+5.*f;
      float phase=rise*2.2;
      mat2 R=mat2(cos(phase),sin(phase),-sin(phase),cos(phase));
      a.xz=R*a.xz;
      float split=sign(n.y+.78*n.x+.0001);
      vec3 p=n+a*(.12+.88*smoothstep(.28,.96,k));
      p+=vec3(2.4*n.x,-4.8+.7*n.y,n.z*2.)*rise;
      p.xz=R*p.xz;
      p+=split*vec3(.24,.36,.10)*smoothstep(175.,191.,age);
      p+=burst*n*(.3+1.12*f);
      p+=.006*n*sin(2.5*f+age*.28)*hot;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      local=position;
      pos=mv.xyz;
      normalPlate=normalMatrix*n;
      edge=ridge;
      seed=f;
      gl_Position=projectionMatrix*mv;
    }`,
    field +
      `
    varying vec3 pos, local, normalPlate;
    varying float edge, seed;
    varying vec2 facet;
    void main(){
      vec3 norm=normalize(cross(dFdx(pos),dFdy(pos)));
      vec3 key=normalize(vec3(-.65,.71,.38));
      float l=.72*dot(key,norm)+.28*dot(key,normalize(normalPlate));

      float grit=turbulence(facet*40.);
      float scar=turbulence(facet*vec2(97.,62.)+grit*.64);
      float crack=abs(grit-.512);
      float seam=1.-smoothstep(.002,.013,crack);
      float lines=seam*step(.4,scar);
      float light=.13+.25*smoothstep(-.16,-.11,l)+.35*smoothstep(.18,.24,l)+.3*smoothstep(.56,.60,l);
      light*=.29+seed*.32+.32*grit+.24*scar;
      light*=.65+.35*smoothstep(.32,.69,grit);
      light*=1.-.37*lines;
      vec3 base=mix(vec3(.40,.33,.26),vec3(.73,.147,.012),hot);
      vec3 color=base*light*smoothstep(.52,.65,edge)+vec3(.016,.012,.023);
      float rim=1.-smoothstep(.065,.225,abs(dot(norm,normalize(pos))));
      color*=1.-.91*rim;
      color+=hot*(1.-smoothstep(.33,.68,edge+grit*.08))*vec3(2.,.103,.01);
      color+=hot*.14*lines*vec3(1.27,.05,.01);
      color+=smoothstep(175.,181.,age)*exp(-abs(local.x*.78+local.y)*9.)*vec3(2.,1.56,2.);
      color*=1.-.44*step(.63,scar);
      color+=vec3(.67,.114,1.)*pow(1.-abs(dot(normalize(normalPlate),normalize(pos))),3.)*(.17+fire*.22);
      color+=burst*vec3(.8,.13,.016);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
    { side: T.DoubleSide },
  );

  // The gravity core glows between the plates. When the sword falls, the
  // interior of the moon becomes a white-hot seam between the two halves.
  const heart = mesh(
    group,
    new T.SphereGeometry(1, 48, 30),
    `
    varying vec3 eye,normalV;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      eye=-p.xyz;
      normalV=normalMatrix*normal;
      gl_Position=projectionMatrix*p;
    }`,
    `
    varying vec3 eye,normalV;
    void main(){
      float r=1.-abs(dot(normalize(normalV),normalize(eye)));
      vec3 c=mix(vec3(.013,.001,.027)+vec3(.42,.04,.95)*pow(r,2.), vec3(2.,.11,.014),hot);
      c+=smoothstep(176.,182.,age)*vec3(1.,.85,.66);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  );
  // Each tuft is a strip, bent from its anchor in the surface normal's
  // direction and swept upward by wind. Black tongues leave violet rims.
  function tongues() {
    const geom = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1, 1, 14));
    const seed = [];
    for (let i = 0; i < 172; i++) {
      const y = rand() * 2 - 1,
        r = Math.sqrt(1 - y * y),
        a = tau * rand();
      seed.push(r * cos(a), y, r * sin(a), rand());
    }
    geom.setAttribute('anchor', new T.InstancedBufferAttribute(new Float32Array(seed), 4));
    geom.instanceCount = seed.length / 4;
    return geom;
  }
  const inferno = mesh(
    group,
    tongues(),
    `
    attribute vec4 anchor;
    varying vec2 coord;
    varying float f;
    void main(){
      vec3 n=anchor.xyz;
      f=anchor.w;
      float k=uv.y;
      float wind=sin(k*7.-age*.186+18.*f)+.58*sin(k*12.-.27*age+43.*f);
      float spread=smoothstep(.0,.19,fire-.72*f);
      float flutter=1.+.21*sin(.29*age+32.*f);
      vec3 base=n*.955+sign(n.y+.78*n.x)*vec3(.24,.36,.10)*smoothstep(175.,191.,age);
      vec3 p=base+spread*k*(n*(.19+.22*f)+vec3(-.084,.39,.05))*flutter;
      p.x+=spread*wind*k*.069;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      mv.x+=spread*(uv.x-.5)*(.19+.22*f)*(1.-k*k)*length(modelMatrix[0].xyz);
      coord=uv;
      gl_Position=projectionMatrix*mv;
    }`,
    field +
      `
    varying vec2 coord;
    varying float f;
    void main(){
      float u=coord.x*2.-1., v=coord.y;
      vec2 p=vec2(2.*u+f*67.,v*9.-age*.27);
      float body=.86-v*.65+.41*(noise2(p)-.5)-abs(u);
      if(body<.0) discard;
      float corona=1.-smoothstep(.012,.11,body);
      float ripples=noise2(p*vec2(4.,1.4));
      vec3 violet=vec3(.49,.023,.89);
      vec3 col=vec3(.003,.0003,.006)+violet*(.13*step(.86,ripples)+.66*corona*corona);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    { side: T.DoubleSide },
  );

  // Rubble arcs into orbit on independent paths. Small flecks continue past
  // the moon's limb so the apparent diameter reads against moving parallax.
  const debris = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshLambertMaterial({ flatShading: true }),
    410,
  );
  debris.frustumCulled = false;
  scene.add(debris);
  const chunks = Array.from({ length: debris.count }, (_, i) => {
    const k = rand();
    debris.setColorAt(i, new T.Color().setHSL(0.064 + 0.035 * rand(), 0.18, 0.022 + 0.124 * k));
    return {
      a: tau * rand(),
      h: 2 * rand() - 1,
      r: 5 + 9 * rand(),
      size: 0.019 + 0.42 * Math.pow(rand(), 6),
      k,
    };
  });
  const temp = new T.Object3D();
  function rubble(t) {
    const scatter = s(177, 195, t);
    for (const [i, stone] of chunks.entries()) {
      const { a, h, r, size, k } = stone;
      const pull = s(26, 75 + 10 * k, t);
      const ang = a + 0.008 * t * (k + 0.4) + 2.3 * pull;
      const dist = r + (1 - pull) * 3 + scatter * (5 + 6 * k);
      const grow = s(26, 45, t) * (1 - 0.62 * s(75, 96, t)) + 0.39 * scatter;
      temp.position.set(cos(ang) * dist, h * (dist + 0.1) - 12 + 12 * pull, sin(ang) * dist);
      const scale = size * grow;
      temp.scale.set(0.69 * scale, (0.76 + 0.49 * k) * scale, scale);
      temp.rotation.set(h + t * 0.023, a + k * t * 0.027, 0.31 * t * k);
      temp.updateMatrix();
      debris.setMatrixAt(i, temp.matrix);
    }
    debris.instanceMatrix.needsUpdate = true;
  }

  // Pose the existing articulated sword rig with the violet spirit palette.
  // A private pose palette and camera keep the in-arena Susanoo untouched.
  const giant = new T.Group();
  scene.add(giant);
  rock.name = 'Chibaku Tensei crust';
  inferno.name = 'Amaterasu crown';
  giant.name = 'Winged Susanoo';
  const stand = { root: new T.Object3D() };
  const pose = window.makeSusanoo(giant, { 5: stand }, camera, 5);
  // The arena's ground pose ends at the paving. In the aerial wide shot,
  // extend the armour past the short greaves into two flexed, swept legs.
  // Append only to the cinematic copy. Its shared depth, glass and outline
  // passes keep their original joint palette and still cost one draw each.
  function aerialArmour(body) {
    const { basis, plate, tube, positions, indices, tones } = window.makeSpiritSculptor();
    for (const sign of [-1, 1]) {
      const x = sign * 0.81,
        z = sign * 0.18;
      const panel = (tone, points, thickness = 0.09) =>
        plate(
          basis,
          tone,
          points.map(([u, v, w]) => [x + sign * u, v, w + z]),
          thickness,
        );
      tube(
        basis,
        2,
        [
          [x, -0.46, 0, 0.36, 0.43],
          [x, -0.85, 0.16, 0.35, 0.47],
          [x, -1.1, 0.25, 0.35, 0.54],
          [x, -1.52, -0.15 + z, 0.32, 0.36],
          [x, -2.08, -0.43 + z, 0.2, 0.24],
        ],
        10,
      );
      panel(
        1,
        [
          [-0.36, -0.47, 0.42],
          [0, -0.32, 0.74],
          [0.38, -0.45, 0.41],
          [0.28, -1.04, 0.59],
          [0, -1.19, 0.74],
          [-0.31, -1.08, 0.62],
        ],
        0.75,
      );
      panel(
        0,
        [
          [-0.25, -1.09, 0.67],
          [0.08, -0.89, 0.87],
          [0.28, -1.12, 0.61],
          [0.17, -1.94, -0.14],
          [0, -2.14, -0.16],
          [-0.2, -1.88, -0.11],
        ],
        0.36,
      );
      panel(
        0,
        [
          [0.15, -1.06, 0.53],
          [0.56, -0.75, -0.04],
          [0.29, -1.43, -0.21],
          [0.02, -1.92, -0.23],
        ],
        0.21,
      );

      tube(
        basis,
        1,
        [
          [x, -1.88, -0.38 + z, 0.2, 0.22],
          [x, -2.2, -0.44 + z, 0.25, 0.29],
          [x, -2.35, -0.3 + z, 0.22, 0.39],
          [x, -2.44, -0.22 + z, 0.15, 0.41],
        ],
        10,
      );
      tube(
        basis,
        3,
        [
          [x, -2.43, -0.22 + z, 0.16, 0.41],
          [x, -2.51, -0.25 + z, 0.14, 0.38],
        ],
        10,
      );
    }
    const shift = body.attributes.position.count;
    const original = body.attributes.jointTone.array;
    // The torso is the first child in the spirit's root matrix palette.
    for (let i = 0; i < tones.length; i += 2) tones[i] = 1;
    body.setAttribute(
      'position',
      new T.Float32BufferAttribute([...body.attributes.position.array, ...positions], 3),
    );
    body.setAttribute('jointTone', new T.Float32BufferAttribute([...original, ...tones], 2));
    body.setIndex([...body.index.array, ...indices.map((i) => i + shift)]);
    body.deleteAttribute('normal');
    body.computeVertexNormals();
  }
  const shape = giant.children[0].children.find((n) => n.geometry.attributes.jointTone);
  aerialArmour(shape.geometry);
  giant.traverse((n) => {
    if (n.material?.defines) delete n.material.defines.COBALT;
  });
  const arm = { id: 5, mode: 'barrage', t: 0, face: 1 };
  const stroke = { time: 0, p: [arm, { id: 0 }], axis: { x: 1, z: 0 }, sixPaths: true };
  // Two rows of overlapping faceted flight feathers, viewed from below.
  const fan = window.makeSpiritSculptor();
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 15; i++) {
      const k = i / 14,
        a = -0.49 + k * 1.04;
      const L = (1 - 0.42 * j) * (7.1 + 1.08 * sin(PI * k) + 1.33 * k);
      const x = 0.22 + 0.73 * k;
      const shape = [
        [x, 0.12],
        [L * 0.49, 0.55],
        [L * 0.82, 0.41],
        [L, 0.14 + 0.97 * k],
        [L * 0.73, -0.28],
        [L * 0.47, -0.51],
        [x, -0.18],
      ];
      fan.plate(
        fan.basis,
        0,
        shape.map(([u, v]) => [
          u * cos(a) - v * sin(a),
          u * sin(a) + v * cos(a) + k,
          -0.033 * u * u + i * 0.014 + j * 0.38,
        ]),
        0.12,
        0.07,
      );
    }
  const plumage = new T.BufferGeometry();
  plumage.setIndex(fan.indices);
  plumage.setAttribute('position', new T.Float32BufferAttribute(fan.positions, 3));
  plumage.computeVertexNormals();
  const wings = [-1, 1].map((side) => {
    const wing = mesh(
      giant,
      plumage,
      `
      varying vec3 local;
      varying vec3 eye;
      void main(){
        vec3 p=position;
        local=p;
        p.y+=sin(p.x*.56-age*.17)*.029*p.x;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        eye=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
      `
      varying vec3 local;
      varying vec3 eye;
      void main(){
        vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
        float edge=1.-abs(dot(n,normalize(eye)));
        float vein=sin(6.*local.x-3.*local.y-.28*age);
        vec3 deep=vec3(.126,.022,.35);
        vec3 violet=vec3(.55,.102,1.21);
        vec3 light=mix(deep,violet,.2+.1*vein+.48*step(.5,edge)+.07*n.y);
        light+=vec3(1.2,.52,1.56)*smoothstep(.52,.88,edge);
        float a=smoothstep(1.,7.,local.x);
        gl_FragColor=vec4(light,.88-.28*a);
        #include <colorspace_fragment>
      }`,
      { side: T.DoubleSide, transparent: true, depthWrite: true },
    );
    wing.renderOrder = 3.075;
    wing.position.set(-2.8, 4.65, side * 0.43);
    return wing;
  });
  function susanoo(t) {
    const rise = s(129, 159, t),
      strike = s(165, 180, t);
    arm.t = 1 + 15 * rise + 9 * s(165, 181, t) + 6 * s(181, 194, t);
    stroke.time = t;
    pose(stroke, t);
    giant.position.set(-5.85 + 0.77 * strike, -4, -0.52);
    giant.scale.setScalar(1.08 + 0.052 * rise);
    for (const [i, wing] of wings.entries()) {
      const side = 2 * i - 1;
      wing.scale.set(side * (0.21 + 0.79 * rise), 0.47 + 0.53 * rise, 1);
      wing.rotation.set(0, PI / 2, side * (0.22 + 0.21 * rise - 0.55 * strike), 'YXZ');
    }
  }

  // The dust and the sparks orbit opposite ways until the explosion.
  const specks = new T.BufferGeometry(),
    seeds = [];
  for (let i = 0; i < 1550; i++) seeds.push(rand(), rand(), rand());
  specks.setAttribute('position', new T.Float32BufferAttribute(seeds, 3));
  const motes = new T.Points(
    specks,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader:
        time +
        `
      varying vec3 colour;
      void main(){
        float k=position.z;
        float r=2.+9.*position.x;
        float phase=position.y*6.283+age*.013*(2.*step(.5,k)-1.);
        float y=mod(15.*k+age*.08,15.)-7.5;
        vec3 p=vec3(r*cos(phase),y,r*sin(phase));
        p*=.55+.38*smoothstep(34.,76.,age)+burst*1.98;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        colour=mix(vec3(1.,.26,1.87),vec3(2.1,1.2,.37),hot+burst);
        colour*=.38+.62*abs(sin(k*26.+age*.07));
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((13.+16.*k)/-mv.z,1.,5.);
      }`,
      fragmentShader: `
      varying vec3 colour;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(colour,1.-smoothstep(.04,.49,r));
        #include <colorspace_fragment>
      }`,
    }),
  );
  motes.frustumCulled = false;
  motes.renderOrder = 8;
  scene.add(motes);

  const focus = new V(),
    flare = new V(),
    point = new V();
  function frame(t, rig) {
    let roll = 0;
    camera.fov = 43;
    if (t < 34) {
      const k = s(0, 41, t),
        snap = s(24, 35, t);
      rig.head.updateWorldMatrix(true, false);
      const skull = rig.head.matrixWorld;
      focus.set(0.034 * k, -0.091 + 0.098 * k, 0.08).applyMatrix4(skull);
      camera.position
        .set(0.68 * (1 - k), 0.078 - 0.054 * k, 1.19 - 0.8 * k - 0.177 * snap)
        .applyMatrix4(skull);
      flare.set(0.035, 0.01, 0.11).applyMatrix4(skull);
      roll = 0.107 - 0.195 * k;
    } else if (t < 131) {
      const gather = s(46, 89, t),
        sweep = s(76, 131, t);
      const angle = -0.19 + 0.39 * gather + 0.81 * sweep;
      const distance = 2.96 + 12.5 * gather - 4.44 * sweep;
      const shake = 0.07 * (1 - s(75, 87, t)) * gather;
      camera.position.set(
        sin(angle) * distance,
        -0.24 - 2.2 * gather - 3.04 * sweep,
        cos(angle) * distance,
      );
      focus.set(shake * sin(8 * t), -0.06 + shake * cos(7 * t), 0);
      roll = 0.06 - 0.16 * gather + 0.22 * sweep;
    } else if (t < 160) {
      const k = s(129, 164, t);
      // Reveal the full wingspan as the drawing arm clears the crown.
      camera.position.set(-1.62 + 6.13 * k, 0.56 - 1.5 * k, -2.31 + 3.02 * k);
      focus.set(-8.07, 2.27 - 0.28 * k, -0.62);
      roll = -0.11 + 0.18 * k;
    } else {
      const k = s(160, 183, t),
        release = s(178, 194, t);
      camera.position.set(
        3.23 - 7.4 * k + 3 * release,
        -2.12 + 2.1 * k,
        17.4 - 1.95 * k + 2 * release,
      );
      const tremor = 0.15 * (1 - s(177, 194, t)) * s(171, 180, t);
      focus.set(
        -2.89 + 2.82 * release + sin(t * 4.21) * tremor,
        1.16 - 1.04 * k + tremor * cos(t * 4),
        0,
      );
      roll = 0.15 - 0.31 * k;
    }
    camera.lookAt(focus);
    camera.rotateZ(roll);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function streaks(t) {
    const eyelight = s(7, 25, t) * (1 - s(27, 36, t));
    const slice = s(172, 177, t) * (1 - s(178, 188, t));
    c.save();
    if (t < 34) {
      point.copy(flare).project(camera);
      const x = 640 * (1 + point.x),
        y = 360 * (1 - point.y);
      glow(x, y, 96, '#ac1bff', 0.5 * eyelight);
      glow(x, y, 201, '#fa91ff', 0.93 * eyelight, 12);
      glow(x, y, 15, '#ffeaff', 0.96 * eyelight, 12);
    }
    if (t >= 86 && t < 109) {
      const pulse = s(86, 97, t) * (1 - s(97, 109, t));
      glow(640, 340, 532, '#d319ff', 0.46 * pulse);
      glow(640, 340, 606, '#ffa2ff', 0.74 * pulse, 14);
      glow(640, 340, 164, '#ffffff', 0.84 * pulse, 62);
    }
    if (slice > 0) {
      c.save();
      const split = point.set(0, 0, 0).project(camera);
      const cx = 640 * (1 + split.x),
        cy = 360 * (1 - split.y);
      point.set(4, -3.12, 0).project(camera);
      c.translate(cx, cy);
      c.rotate(Math.atan2(360 * (1 - point.y) - cy, 640 * (1 + point.x) - cx));
      const lead = -864 + 1728 * s(171, 179, t);
      c.beginPath();
      c.rect(-1024, -380, lead + 1024, 760);
      c.clip();
      glow(0, 0, 830, '#8926ff', slice, 177);
      glow(lead, 0, 270, '#ffe3ff', slice, 228);
      for (let i = 0; i < 26; i++) {
        const x = lead - 1000 * noise(61 + i),
          y = (noise(i + 84) - 0.5) * (42 + 44 * slice);
        c.globalAlpha = slice * (0.32 + 0.68 * noise(92 + i));
        poly(
          i % 2 ? '#ffcaff' : '#ffa5ff',
          x - 304,
          y,
          x + 26,
          y - 2.4,
          x + 57,
          y + 1,
          x - 35,
          y + 1,
        );
      }
      c.globalAlpha = 1;
      glow(0, 0, 1020, '#ffd4ff', slice, 53);
      c.globalAlpha = slice;
      poly('#fff', -1003, 3, 192, -11 * slice, 997, -7, 99, 13 * slice);
      c.restore();
    }
    if (t >= 194) {
      glow(618, 353, 395, '#ff711f', 0.51, 90);
      glow(618, 353, 220, '#ffffa4', 0.65, 16);
    }
    const flash = (dt) => 1 - s(0, 1, Math.abs(dt));
    c.globalAlpha =
      0.52 * flash((t - 34) / 4) +
      0.2 * flash((t - 76) / 6) +
      0.32 * flash((t - 131) / 5) +
      0.4 * flash((t - 177) / 4);
    rect(0, 0, 1280, 720, '#ffdfff');
    c.globalAlpha = s(188, 194, t) * (1 - s(194, 201, t));
    rect(0, 0, 1280, 720, '#fff9c8');
    const bars = 32 * s(0, 9, t) * (1 - s(213, 222, t));
    c.globalAlpha = 1;
    rect(0, 0, 1280, bars, '#030111');
    rect(0, 720 - bars, 1280, bars, '#030111');
    c.restore();
  }
  // Borrow just the posed actor, rather than cloned skeletons with their own
  // animation history. Restore every transform even if a graphics pass fails.
  const from = new V(),
    size = new V(),
    turn = new T.Quaternion(),
    shadows = [];
  return function film(compose, b, time, t) {
    uniforms.age.value = t;
    uniforms.hot.value = s(82, 116, t);
    uniforms.fire.value = s(90, 119, t);
    uniforms.burst.value = s(185, 195, t);
    const orbit = t >= 194;
    const foreground = t >= 74 && t < 131;
    const player = t < 34 || foreground,
      victim = t >= 34 && t < 74;
    const rig = player ? rigs[2] : victim ? rigs[b.p.find((f) => f.id !== 2).id] : null;
    const actor = rig?.root;
    const visible = actor?.visible;
    const slot = actor ? arena.children.indexOf(actor) : -1;
    const view = Object.assign(Object.create(b), { cut: 0, beat: null, impactSide: 0 });
    try {
      if (actor) {
        from.copy(actor.position);
        size.copy(actor.scale);
        turn.copy(actor.quaternion);
        scene.add(actor);
        actor.traverse((mesh) => {
          if (mesh.name === 'Cast shadow' && mesh.visible) {
            shadows.push(mesh);
            mesh.visible = false;
          }
        });
        actor.visible = true;
        if (victim) {
          const pull = s(34, 75, t),
            scale = 1 - 0.58 * pull;
          actor.position.set(0, -0.9 * scale + 0.18 * pull, 0.41 * scale);
          actor.scale.multiplyScalar(scale);
          actor.rotation.set(-0.21 + 0.8 * pull, -0.44 + 1.9 * pull, 0.07 + 0.9 * pull);
        } else {
          actor.position.set(0, -1.5, 0);
          actor.rotation.set(0, 0, 0);
        }
        actor.updateMatrixWorld(true);
      }
      group.visible = t >= 34 && t < 194 && (t < 131 || t >= 160);
      if (group.visible) {
        const pull = s(33, 80, t);
        group.rotation.y = 0.73 * (1 - s(54, 174, t));
        group.scale.setScalar(3.6 + 0.24 * pull);
        rock.visible = t >= 36;
        heart.scale.setScalar(0.04 + 0.88 * s(53, 79, t) + 0.24 * uniforms.burst.value);
        inferno.visible = t >= 90;
      }
      giant.visible = t >= 131 && !orbit;
      if (giant.visible) susanoo(t);
      motes.visible = !orbit;
      debris.visible = group.visible;
      if (debris.visible) rubble(t);
      frame(t, rig);
      // Place the caster at the lip of the crater for scale. This shot uses
      // the real posed mesh with a slow orbit independent of combat spacing.
      if (foreground) {
        const sweep = s(74, 100, t);
        actor.scale.setScalar(0.411);
        actor.position
          .set(-1.41 + 0.693 * sweep, -0.89 + 0.1 * sweep, -1.51)
          .applyQuaternion(camera.quaternion)
          .add(camera.position);
        actor.rotation.set(
          -0.53,
          Math.atan2(-actor.position.x, -actor.position.z) - 0.37,
          0,
          'YXZ',
        );
        actor.updateMatrixWorld(true);
      }
      compose(scene, camera, view, rigs, time, false);
      streaks(t);
    } finally {
      if (actor) {
        for (const mesh of shadows) mesh.visible = true;
        shadows.length = 0;
        actor.visible = visible;
        actor.position.copy(from);
        actor.quaternion.copy(turn);
        actor.scale.copy(size);
        arena.add(actor);
        if (slot !== -1) arena.children.splice(slot, 0, arena.children.pop());
        actor.updateMatrixWorld(true);
      }
    }
  };
};
