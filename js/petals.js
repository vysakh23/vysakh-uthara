/* Flower petals falling on the countdown page.
   One petal shape is sent to the graphics chip once, then drawn many times in a single call (instancing).
   Each petal has PBR textures (veins, bumps, roughness), made here in the browser, so nothing extra is downloaded.
   To remove the petals, delete this file's <script> line at the bottom of index.html. */
(() => {
  const LAPTOP = 110, PHONE = 55;            // how many petals
  const section = document.getElementById('countdown');
  if (!section || !window.IntersectionObserver || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'petals'; canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return;                           // older phones simply show the page without petals

  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 p;              // place on the petal: x -1..1, y 0..1
  layout(location=1) in vec4 a;              // per petal: x, start, speed, size
  layout(location=2) in vec4 b;              // per petal: turn speeds, sway, colour
  uniform vec2 view; uniform float time, scale, wide;
  out vec3 base, tip; out vec2 uv; out vec3 N, T, B; out float alpha;
  vec3 shape(vec2 q){
    float w = .46 * pow(sin(3.14159 * pow(q.y, .72) * .97 + .04), .8);
    float x = q.x * w;
    return vec3(x, q.y - .5, x * x * 1.5 + (q.y - .5) * (q.y - .5) * .75);
  }
  mat3 turn(vec3 r){
    vec3 s = sin(r), c = cos(r);
    return mat3(c.z,s.z,0., -s.z,c.z,0., 0.,0.,1.) * mat3(c.y,0.,-s.y, 0.,1.,0., s.y,0.,c.y) * mat3(1.,0.,0., 0.,c.x,s.x, 0.,-s.x,c.x);
  }
  void main(){
    float size = a.w * scale, span = view.y + 120., t = time;
    mat3 m = turn(vec3(t * b.x + a.y * 40., t * b.y + a.x * 30., t * b.x * .4 + a.y * 17.));
    vec3 v = shape(p);
    N = m * normalize(vec3(-3. * v.x, -1.5 * v.y, 1.)); T = m * vec3(1., 0., 0.); B = m * vec3(0., 1., 0.);
    uv = vec2(p.x * .5 + .5, p.y);
    float y = mod(a.y * span + t * a.z * scale, span) - 60.;
    float x = a.x * (view.x + 80.) - 40. + sin(t * b.z + a.y * 20.) * 34. + sin(t * b.z * .43 + a.x * 9.) * 22.;
    vec3 q = m * v * size;
    vec2 at = vec2(x, y) + q.xy * (1. + q.z / 500.);
    gl_Position = vec4(at.x / view.x * 2. - 1., 1. - at.y / view.y * 2., 0., 1.);

    if (b.w < .42)      { base = vec3(1., .86, .88);  tip = vec3(.90, .36, .58); }   // lotus
    else if (b.w < .64) { base = vec3(.80, .10, .22); tip = vec3(.72, .04, .16); }   // rose
    else if (b.w < .86) { base = vec3(1., .74, .16);  tip = vec3(.97, .52, .05); }   // marigold
    else                { base = vec3(1., .97, .88);  tip = vec3(1., .99, .95); }    // jasmine
    // fainter behind the words so the date stays easy to read
    float words = wide > .5 ? 1. - smoothstep(.30, .40, x / view.x) : 1. - smoothstep(.46, .56, y / view.y);
    alpha = mix(.95, .28, words) * smoothstep(-50., 30., y);
  }`;
  // Physically based light: rough satin shine (GGX), light glowing through the petal, then colour grading
  const FS = `#version 300 es
  precision highp float;
  in vec3 base, tip, N, T, B; in vec2 uv; in float alpha; out vec4 o;
  uniform sampler2D map;                     // r,g = bumps   b = roughness   a = veins
  void main(){
    vec4 k = texture(map, uv);
    vec3 albedo = mix(base, tip, smoothstep(.1, 1., uv.y));
    albedo = pow(albedo, vec3(2.2)) * mix(.55, 1.12, k.a);
    vec3 n = normalize(N); if (n.z < 0.) n = -n;
    vec2 d = (k.rg * 2. - 1.) * .9;
    n = normalize(n + normalize(T) * d.x + normalize(B) * d.y);
    const vec3 V = vec3(0., 0., 1.);
    vec3 L = normalize(vec3(.45, -.60, .66)), Hv = normalize(L + V);
    float nl = max(dot(n, L), 0.), nv = max(dot(n, V), .05), nh = max(dot(n, Hv), 0.), vh = max(dot(V, Hv), 0.);
    float r = mix(.32, .75, k.b), a2 = r * r * r * r;
    float dd = nh * nh * (a2 - 1.) + 1., D = a2 / (3.14159 * dd * dd);
    float g = (r + 1.) * (r + 1.) / 8., G = (nl / (nl * (1. - g) + g)) * (nv / (nv * (1. - g) + g));
    float F = .04 + .96 * pow(1. - vh, 5.);
    float spec = D * G * F / (4. * nl * nv + .001);
    vec3 sun = vec3(1., .93, .80) * 2.7;
    float through = pow(max(dot(-n, L), 0.) * .6 + (1. - nv) * .45, 1.3);
    vec3 c = albedo * nl * sun * .32 + spec * nl * sun                        // sunlight and shine
           + albedo * mix(vec3(1., .88, .74), vec3(.86, .93, 1.), n.y * -.5 + .5) * .52   // sky above, warm ground below
           + albedo * vec3(1., .82, .62) * through * .7;                      // light through the petal
    c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
    float y = dot(c, vec3(.299, .587, .114));                                 // grading, matches .grade in style.css
    c = mix(vec3(y), c, 1.06) + mix(vec3(-.004, 0., .012), vec3(.022, .008, -.022), y);
    o = vec4(clamp(c, 0., 1.) * alpha, alpha);
  }`;

  // PBR textures: a height map of fanning veins and fine ripples gives the bumps, roughness and vein colour
  function textures() {
    const n = 128, h = new Float32Array(n * n), px = new Uint8Array(n * n * 4);
    const noise = (x, y) => Math.sin(x * 12.9 + y * 4.1) * Math.sin(y * 17.3 - x * 7.7) * .5 + Math.sin(x * 31 + y * 23) * Math.sin(y * 37 - x * 19) * .25;
    const vein = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i / (n - 1) * 2 - 1, y = j / (n - 1);
      const fan = Math.pow(Math.abs(Math.cos((x * 7 + noise(x * .3, y * .5) * .5) * Math.PI)), 14) * (1 - y * .45);
      const mid = Math.exp(-x * x * 260) * (1 - y * .7);
      vein[j * n + i] = Math.min(1, fan * .7 + mid);
      h[j * n + i] = -vein[j * n + i] * .9 + noise(x * 1.4, y * 1.6) * .55;
    }
    const at = (i, j) => h[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = j * n + i, e = q * 4, y = j / (n - 1), byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
      px[e] = byte(.5 - (at(i + 1, j) - at(i - 1, j)) * .55);
      px[e + 1] = byte(.5 - (at(i, j + 1) - at(i, j - 1)) * .55);
      px[e + 2] = byte(.35 + vein[q] * .4 + noise(i / 20, j / 20) * .2);
      px[e + 3] = byte(.86 - vein[q] * .5 + noise(i / 40, j / 40) * .10 + y * .06);
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
  }

  let U, corners, total, frame = 0, last = 0, time = 20, W = 0, H = 0, visible = false;

  function setup() {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('petals:', gl.getProgramInfoLog(prog)); return false; }
    gl.useProgram(prog);
    U = Object.fromEntries(['view', 'time', 'scale', 'wide'].map(n => [n, gl.getUniformLocation(prog, n)]));

    textures();

    // the one petal shape
    const mesh = [], NX = 6, NY = 10;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const x0 = i / NX * 2 - 1, x1 = (i + 1) / NX * 2 - 1, y0 = j / NY, y1 = (j + 1) / NY;
      mesh.push(x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1);
    }
    corners = mesh.length / 2;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // what makes each copy different; small (far) petals first so near ones sit on top
    const R = Math.random, list = [];
    for (let i = 0; i < LAPTOP; i++) {
      const near = R();
      list.push([R(), R(), 34 + near * 46, 13 + near * 17 + (near > .88 ? 9 : 0), .5 + R() * 1.1, .4 + R() * 1.2, .35 + R() * .5, R()]);
    }
    total = list.length;
    const pick = innerWidth < 860 ? list.slice(0, PHONE) : list;
    total = pick.length; pick.sort((p, q) => p[3] - q[3]);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pick.flat()), gl.STATIC_DRAW);
    for (const k of [1, 2]) {
      gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, (k - 1) * 16);
      gl.vertexAttribDivisor(k, 1);          // move on once per petal, not once per corner
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }

  function size() {
    W = section.clientWidth; H = section.clientHeight;
    const d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    time += Math.min((now - last) / 1000, .05); last = now;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.view, W, H); gl.uniform1f(U.time, time);
    gl.uniform1f(U.scale, W < 860 ? .8 : 1); gl.uniform1f(U.wide, W < 860 ? 0 : 1);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, corners, total);
  }
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  const start = () => { if (!frame && visible && !gl.isContextLost()) { last = performance.now(); frame = requestAnimationFrame(draw); } };

  if (!setup()) return;
  section.append(canvas); size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(section); else addEventListener('resize', size);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); });
  canvas.addEventListener('webglcontextrestored', () => { if (setup()) { size(); start(); } });
  // runs only while this page is on screen
  new IntersectionObserver(([x]) => { visible = x.isIntersecting; visible ? start() : stop(); }).observe(section);
})();
