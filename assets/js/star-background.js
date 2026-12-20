/* =========================================================================
   FOND ÉTOILE — Avis + Contact (WebGL natif, sans librairie)
   Étoile rouge floue calquée sur l'image de référence (assets/img/etoile-reference.jpg).
   La lueur rouge suit doucement la souris, la matière se déforme à peine.
   Le canvas #starBg couvre tout le bloc .star-zone (les 2 dernières sections).
   ========================================================================= */
(() => {
  "use strict";

  /* ---------------- RÉGLAGES (à modifier librement) ---------------- */
  const SETTINGS = {
    // Couleurs (hex)
    red:      "#c9161f",  // rouge vif des bords
    deep:     "#4a080c",  // bordeaux au cœur des parties épaisses
    bg:       "#0b0b0b",  // même noir que le reste du site

    // Cadrage : le cadre 9:16 de la photo est collé en bas à droite de la zone
    frameHeight: 1.0, // hauteur du cadre / hauteur de la zone (bureau)
    shiftX:   0,      // décalage horizontal de l'étoile (en % de la largeur du cadre, + = droite)
    shiftY:   0,      // décalage vertical (en % de la hauteur du cadre, + = bas)
    scale:    1.0,    // taille de l'étoile autour du trou central

    // Matière
    blur:     0.026,  // flou des bords (plus grand = plus diffus)
    wobble:   0.018,  // ondulation « liquide » des bords
    glow:     0.4,    // lueur autour de la forme
    bottomGlow: 0.55, // lumière rouge étalée le long du bas (plus forte à droite)
    bottomGlowHeight: 0.08, // hauteur de cette lumière (en hauteur de cadre)

    // Interaction
    deform:   0.012,  // déformation sous la souris (très légère)
    deformRadius: 0.09,
    lightBoost: 0.45, // le rouge devient plus vif près du curseur
    smoothing: 0.06,  // inertie (plus petit = plus lent)
    breathe:  8,      // durée d'une « respiration » en secondes

    // Performance
    maxDpr:   1.5,
    renderScale: 0.6, // résolution interne (l'image est floue : 0.6 suffit)
  };

  /* Contours en % du cadre (x = largeur, y = hauteur), réglés à la souris avec l'éditeur
     (#modifier-etoile). Les points hors de 0–100 prolongent les branches hors de l'image. */
  const OUTLINE = [
    [-6.7, 27.7],
    [6.1, 29.9],
    [30.8, 34.2],
    [52.2, 36.7],
    [62.1, 37.6],
    [66.6, 36],
    [70.3, 34.1],
    [73.4, 31.9],
    [76.5, 28.7],
    [79.6, 25.4],
    [83.5, 19.1],
    [87.3, 13.5],
    [93.5, 4.5],
    [98.6, 9.8],
    [126.8, 10.5],
    [131.4, 64.1],
    [117.5, 106.6],
    [93.4, 106.6],
    [92.3, 106.5],
    [91.4, 105.4],
    [91.7, 104.7],
    [91.7, 105.5],
    [90.8, 106.8],
    [90.7, 105.2],
    [70.9, 105],
    [67.6, 97.5],
    [59.9, 89.1],
    [54.6, 84.4],
    [51.9, 82.1],
    [48.2, 80.2],
    [44.1, 79.1],
    [38.9, 80.2],
    [29.8, 82.1],
    [22.2, 83.9],
    [14.9, 85.2],
    [7.6, 86.2],
    [1.8, 87.4],
    [-2.4, 88.1],
    [-12.6, 89.8],
    [-25.8, 92.2],
    [-15.2, 86.5],
    [-3.8, 80.9],
    [3, 77.7],
    [7.6, 75.2],
    [13.5, 71.4],
    [17.7, 68.7],
    [21.6, 66.6],
    [25.1, 64.1],
    [28.3, 61.1],
    [29.4, 59.7],
    [30.6, 56.2],
    [31.2, 53.1],
    [30, 50.1],
    [26.7, 46.9],
    [7.9, 35.9],
    [-0.7, 31.1],
  ];
  const HOLE = [
    [80.5, 36.7],
    [85.1, 38.2],
    [83, 41.6],
    [86.4, 45.1],
    [91.8, 45.9],
    [98.1, 46.4],
    [112.8, 47.3],
    [112.8, 54.9],
    [97.6, 53.7],
    [87.7, 53.6],
    [86.6, 58],
    [83.7, 60.4],
    [81.5, 62.9],
    [79.1, 66.8],
    [76, 69.1],
    [72.3, 68],
    [69.5, 65.4],
    [64, 63.8],
    [56.5, 63.8],
    [50.4, 64.3],
    [46.3, 65.2],
    [43.5, 64.1],
    [43.1, 61.7],
    [45.4, 59.3],
    [47.7, 58],
    [49.6, 55.7],
    [57.9, 52.2],
    [54.9, 50.8],
    [50, 48.5],
    [46.2, 45.8],
    [51.4, 45],
    [58.7, 44.6],
    [65.4, 44.8],
    [67.7, 41.7],
    [64, 41.8],
    [67.6, 41.1],
    [71.3, 39.8],
    [74.6, 38.5],
    [77.8, 37],
  ];
  /* Forme propre à certaines pages (clé = data-page du <body>). Les pages absentes d'ici
     utilisent OUTLINE et HOLE ci-dessus. Modifiable à la souris sur la page elle-même
     avec #modifier-etoile à la fin de l'adresse. */
  const PAGE_SHAPES = {
    apropos: {
      outline: [
        [-10.2, 26], [7.6, 29.9], [32.3, 34.2], [53.7, 36.7], [63.6, 37.6], [68.1, 36], [71.8, 34.1],
        [74.9, 31.9], [78, 28.7], [81.1, 25.4], [85, 19.1], [88.8, 13.5], [95, 4.5], [100.1, 9.8],
        [128.3, 10.5], [132.9, 64.1], [119, 106.6], [94.9, 106.6], [93.8, 106.5], [92.9, 105.4],
        [93.2, 104.7], [93.2, 105.5], [92.3, 106.8], [92.2, 105.2], [72.4, 105], [69.1, 97.5],
        [61.4, 89.1], [56.1, 84.4], [53.4, 82.1], [49.7, 80.2], [45.6, 79.1], [40.4, 80.2],
        [30.7, 82], [23.5, 83.3], [16.4, 85.2], [9.4, 86.3], [3.3, 87.4], [-0.9, 88.1],
        [-11.1, 89.8], [-24.3, 92.2], [-13.7, 86.5], [-2.3, 80.9], [4.5, 77.7], [9.1, 75.2],
        [15, 71.4], [19.2, 68.7], [23.1, 66.6], [26.6, 64.1], [29.8, 61.1], [30.9, 59.7],
        [32.1, 56.2], [32.7, 53.1], [31.5, 50.1], [28.2, 46.9], [9.4, 35.9], [0.8, 31.1],
      ],
      hole: [
        [87.3, 33.2], [87.9, 38.2], [87.4, 41.8], [87.9, 45.1], [93.3, 45.9], [99.6, 46.4],
        [114.3, 47.3], [114.3, 54.9], [99.1, 53.7], [89.2, 53.6], [87.3, 57.7], [85.2, 60.4],
        [83, 62.9], [80.6, 66.8], [78.1, 72.4], [73.8, 68], [71, 65.4], [68.5, 60], [63.4, 61],
        [51.9, 64.3], [47.8, 65.2], [40.6, 66.4], [44.6, 61.7], [48, 59.3], [51.2, 57.3],
        [54.4, 55.1], [59.4, 52.2], [56.4, 50.8], [51.5, 48.5], [43.7, 43.7], [53.3, 44.2],
        [60.2, 44.6], [66.9, 44.8], [69.3, 43.7], [71.5, 42.3], [73.6, 40.3], [74.7, 39.5],
        [77.8, 38], [80.8, 36.1],
      ],
    },
  };
  const PAGE = document.body.dataset.page || "home";
  if (PAGE_SHAPES[PAGE]) {
    OUTLINE.splice(0, OUTLINE.length, ...PAGE_SHAPES[PAGE].outline);
    HOLE.splice(0, HOLE.length, ...PAGE_SHAPES[PAGE].hole);
  }
  const FRAME_RATIO = 9 / 16;      // largeur / hauteur de l'image de référence
  const HOLE_CENTER = [75, 47];    // centre du trou (repère de la souris au repos, de scale)
  /* ----------------------------------------------------------------- */

  const zone = document.getElementById("starZone");
  const canvas = document.getElementById("starBg");
  if (!zone || !canvas) return;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fallback = () => zone.classList.add("is-fallback");

  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "low-power" });
  if (!gl) { fallback(); return; }

  const S = SETTINGS;
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  // % du cadre → unités du cadre (hauteur = 1), avec décalage et échelle
  const toUnits = ([x, y]) => {
    const cx = HOLE_CENTER[0], cy = HOLE_CENTER[1];
    const X = (cx + (x - cx) * S.scale + S.shiftX) / 100 * FRAME_RATIO;
    const Y = (cy + (y - cy) * S.scale + S.shiftY) / 100;
    return [X, Y];
  };
  const NO = OUTLINE.length, NH = HOLE.length;

  const VERT = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;
  const FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  #define NO ${NO}
  #define NH ${NH}
  uniform vec2 uRes;      // taille du canvas (px)
  uniform float uScale;   // px canvas par px CSS
  uniform vec3 uFrame;    // décalage x, y (px CSS) et hauteur du cadre (px CSS)
  uniform vec2 uO[NO];    // contour de l'étoile
  uniform vec2 uH[NH];    // contour du trou central
  uniform vec2 uMouse;    // souris (unités cadre)
  uniform float uPres;    // présence de la souris 0..1
  uniform float uTime;
  uniform float uBlur, uWobble, uGlow, uDeform, uDeformR, uBoost, uBreathe, uBottom, uBottomH;
  uniform vec3 uRed, uDeep, uBg;

  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
  }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

  // Distance signée à un polygone (négative à l'intérieur) — Inigo Quilez
  void edge(vec2 p, vec2 vi, vec2 vj, inout float d, inout float s){
    vec2 e = vj - vi, w = p - vi;
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= vi.y, p.y < vj.y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s *= -1.0;
  }
  float sdOutline(vec2 p){
    float d = dot(p - uO[0], p - uO[0]), s = 1.0;
    edge(p, uO[0], uO[NO - 1], d, s);
    for (int i = 1; i < NO; i++) edge(p, uO[i], uO[i - 1], d, s);
    return s * sqrt(d);
  }
  float sdHole(vec2 p){
    float d = dot(p - uH[0], p - uH[0]), s = 1.0;
    edge(p, uH[0], uH[NH - 1], d, s);
    for (int i = 1; i < NH; i++) edge(p, uH[i], uH[i - 1], d, s);
    return s * sqrt(d);
  }

  void main(){
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale; // px CSS, y vers le bas
    vec2 zoneSize = uRes / uScale;
    vec2 q = (px - uFrame.xy) / uFrame.z;                              // unités du cadre
    float t = uTime;

    // bords ondulés (le bruit déforme la forme, il n'est jamais visible)
    vec2 p = q;
    vec2 wv = vec2(fbm(q * 3.2 + vec2(t * 0.035, 1.7)), fbm(q * 3.2 + vec2(5.2, -t * 0.03))) - 0.5;
    p += wv * uWobble * 2.0;

    // la souris pousse très doucement la matière
    vec2 dm = q - uMouse;
    float fm = exp(-dot(dm, dm) / (uDeformR * uDeformR));
    p -= normalize(dm + 1e-5) * fm * uDeform * uPres;

    // matière rouge = intérieur du contour MOINS le trou central
    float rd = max(sdOutline(p), -sdHole(p));
    float breathe = 1.0 + 0.06 * sin(t * 6.2831853 / uBreathe);
    // la masse bas-droite est plus diffuse et plus sombre, comme sur la photo
    float diff = smoothstep(0.62, 0.95, q.y) * smoothstep(0.5 * ${FRAME_RATIO}, 0.8 * ${FRAME_RATIO}, q.x);
    float bl = uBlur * (1.0 + 1.6 * diff);
    float core = smoothstep(bl, -bl, rd);

    // rouge vif près des bords, bordeaux au cœur des parties épaisses (effet satiné)
    float depth = max(-rd, 0.0);
    float satin = 1.0 - 0.7 * smoothstep(0.022, 0.085, depth);
    satin *= mix(0.8, 1.1, fbm(q * 2.4 + vec2(-t * 0.02, t * 0.015)));
    vec3 col = mix(uDeep, uRed, clamp(satin, 0.0, 1.0));
    col = mix(col, uDeep, 0.45 * diff);

    // la lueur suit le curseur : rouge plus vif tout autour
    float boost = exp(-dot(dm, dm) / 0.03) * uPres;
    col *= 1.0 + uBoost * boost;

    vec3 c = uBg + (col - uBg) * core * breathe;
    float glow = exp(-max(rd, 0.0) / 0.03) * uGlow * breathe * (1.0 + 0.9 * boost);
    c += uRed * glow * (1.0 - core) * 0.45;

    // lumière rouge étalée horizontalement le long du bas, plus forte à droite
    float fromBottom = (zoneSize.y - px.y) / uFrame.z;
    float xr = px.x / zoneSize.x;
    float bottom = exp(-fromBottom / uBottomH) * (0.12 + 0.88 * smoothstep(0.05, 0.85, xr)) * uBottom * breathe;
    c += uRed * bottom * (1.0 - 0.6 * core);

    gl_FragColor = vec4(c, 1.0);
  }`;

  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) { fallback(); return; }
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { fallback(); return; }
  gl.useProgram(prog);

  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  ["uRes","uScale","uFrame","uO","uH","uMouse","uPres","uTime","uBlur","uWobble","uGlow","uDeform","uDeformR","uBoost","uBreathe","uBottom","uBottomH","uRed","uDeep","uBg"]
    .forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

  const ORIGINAL_FILE = JSON.stringify({ o: OUTLINE, h: HOLE });
  const uploadShape = () => {
    gl.uniform2fv(U.uO, new Float32Array(OUTLINE.flatMap(toUnits)));
    gl.uniform2fv(U.uH, new Float32Array(HOLE.flatMap(toUnits)));
  };
  // Mode édition : reprendre la forme enregistrée dans ce navigateur (voir plus bas)
  const EDIT = location.hash === "#modifier-etoile";
  if (EDIT) {
    try {
      const saved = JSON.parse(localStorage.getItem("rx-star-shape-" + PAGE) || "null");
      if (saved && saved.o && saved.h && saved.o.length === OUTLINE.length && saved.h.length === HOLE.length) {
        OUTLINE.splice(0, OUTLINE.length, ...saved.o); HOLE.splice(0, HOLE.length, ...saved.h);
      }
    } catch (_) {}
  }
  uploadShape();
  gl.uniform1f(U.uBlur, S.blur); gl.uniform1f(U.uWobble, S.wobble); gl.uniform1f(U.uGlow, S.glow);
  gl.uniform1f(U.uDeform, reduceMotion ? 0 : S.deform); gl.uniform1f(U.uDeformR, S.deformRadius);
  gl.uniform1f(U.uBoost, S.lightBoost); gl.uniform1f(U.uBreathe, S.breathe);
  gl.uniform1f(U.uBottom, S.bottomGlow); gl.uniform1f(U.uBottomH, S.bottomGlowHeight);
  gl.uniform3fv(U.uRed, hex(S.red)); gl.uniform3fv(U.uDeep, hex(S.deep)); gl.uniform3fv(U.uBg, hex(S.bg));

  // Cadrage : cadre 9:16 collé en bas à droite. Sur bureau il prend toute la hauteur de
  // la zone ; sur mobile (zone très haute et étroite) il est limité par la largeur.
  let W = 0, H = 0, frame = [0, 0, 1];
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, p: 0, tp: 0, init: false, last: 0 };
  const rest = toUnits(HOLE_CENTER);
  function resize() {
    const r = zone.getBoundingClientRect();
    W = r.width; H = r.height; if (!W || !H) return;
    const scale = Math.min(devicePixelRatio || 1, S.maxDpr) * S.renderScale;
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const fh = Math.min(H * S.frameHeight, W / FRAME_RATIO * 1.15);
    const fw = fh * FRAME_RATIO;
    frame = [W - fw, H - fh, fh];
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uScale, scale);
    gl.uniform3f(U.uFrame, frame[0], frame[1], frame[2]);
    if (!mouse.init) { mouse.x = mouse.tx = rest[0]; mouse.y = mouse.ty = rest[1]; mouse.init = true; }
    render(performance.now());
  }

  // Souris / toucher, avec inertie
  const toFrame = (cx, cy) => { const r = zone.getBoundingClientRect(); return [(cx - r.left - frame[0]) / frame[2], (cy - r.top - frame[1]) / frame[2]]; };
  function point(cx, cy) { [mouse.tx, mouse.ty] = toFrame(cx, cy); mouse.tp = 1; mouse.last = performance.now(); start(); }
  if (!reduceMotion) {
    zone.addEventListener("pointermove", (e) => point(e.clientX, e.clientY), { passive: true });
    zone.addEventListener("pointerleave", () => { mouse.tp = 0; });
    zone.addEventListener("touchmove", (e) => { const t = e.touches[0]; if (t) point(t.clientX, t.clientY); }, { passive: true });
    zone.addEventListener("touchend", () => { mouse.tp = 0; }, { passive: true });
  }
  const isTouch = matchMedia("(hover: none), (pointer: coarse)").matches;

  function render(now) {
    const t = reduceMotion ? 0 : now / 1000;
    // Sans souris (mobile, ou souris immobile) : une « lumière » fantôme se promène lentement
    if (!reduceMotion && (isTouch || mouse.tp === 0) && now - mouse.last > 1500) {
      mouse.tx = rest[0] + Math.sin(t * 0.21) * 0.16;
      mouse.ty = rest[1] + Math.sin(t * 0.13 + 1.3) * 0.14;
      mouse.tp = isTouch ? 0.55 : 0;
    }
    const k = S.smoothing;
    mouse.x += (mouse.tx - mouse.x) * k; mouse.y += (mouse.ty - mouse.y) * k; mouse.p += (mouse.tp - mouse.p) * k * 0.8;
    gl.uniform2f(U.uMouse, mouse.x, mouse.y);
    gl.uniform1f(U.uPres, reduceMotion ? 0 : mouse.p);
    gl.uniform1f(U.uTime, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Boucle, en pause quand la zone n'est pas visible
  let raf = 0, visible = false;
  function loop(now) { raf = 0; render(now); if (visible && !reduceMotion) raf = requestAnimationFrame(loop); }
  function start() { if (!raf && visible && !reduceMotion) raf = requestAnimationFrame(loop); }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }).observe(zone);
  new ResizeObserver(resize).observe(zone);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fallback(); });
  resize();
  // ajouter #modifier-etoile à l'adresse d'une page déjà ouverte relance la page en mode édition
  addEventListener("hashchange", () => { if ((location.hash === "#modifier-etoile") !== EDIT) location.reload(); });
  // raccourci : Maj + E ouvre / ferme l'éditeur sur la page en cours (pratique dans l'aperçu)
  addEventListener("keydown", (e) => {
    if (!e.shiftKey || e.key.toLowerCase() !== "e" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable) return;
    if (EDIT) { history.replaceState(null, "", location.pathname + location.search); location.reload(); }
    else location.hash = "modifier-etoile";
  });

  /* =======================================================================
     ÉDITEUR À LA SOURIS — ouvrir la page avec #modifier-etoile à la fin de l'adresse
     (ex. index.html#modifier-etoile). Tire les poignées pour déformer l'étoile,
     puis « Copier le code » et colle-le à la place de OUTLINE et HOLE en haut de ce fichier.
     ======================================================================= */
  if (EDIT) {
    const NS = "http://www.w3.org/2000/svg";
    const css = document.createElement("style");
    css.textContent = `
      .se-svg{position:absolute;inset:0;width:100%;height:100%;z-index:50;pointer-events:none;overflow:visible}
      .se-svg .bg{pointer-events:none;fill:transparent}.se-svg.move .bg{pointer-events:all;cursor:move}
      .se-svg circle{pointer-events:all;cursor:grab;stroke:#fff;stroke-width:1.5}
      .se-svg circle.o{fill:#d8171f}.se-svg circle.h{fill:#3aa0ff}
      .se-svg circle:hover{r:10}.se-svg polyline{fill:none;stroke-width:1;stroke-dasharray:4 4;pointer-events:none}
      .se-svg .lo{stroke:rgba(255,255,255,.55)}.se-svg .lh{stroke:rgba(90,170,255,.7)}
      .se-ref{position:absolute;z-index:40;pointer-events:none;opacity:.55;mix-blend-mode:screen;display:none}
      .se-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:300;display:flex;flex-wrap:wrap;gap:8px;
        align-items:center;justify-content:center;max-width:calc(100vw - 24px);padding:10px 12px;background:#141414;
        border:1px solid rgba(255,255,255,.18);font:600 13px/1.2 Arial,sans-serif;color:#f4f1ec}
      .se-bar button{min-height:40px;padding:0 14px;border:1px solid rgba(255,255,255,.25);background:#1d1d1d;color:inherit;cursor:pointer;font:inherit}
      .se-bar button.on{background:#d8171f;border-color:#d8171f}
      .se-bar label{display:flex;align-items:center;gap:6px}
      .se-bar input[type=range]{width:110px}
      .se-msg{position:fixed;left:50%;bottom:86px;transform:translateX(-50%);z-index:300;background:#d8171f;color:#fff;
        padding:8px 14px;font:600 13px Arial,sans-serif;display:none}
      .se-code{position:fixed;inset:10% 10% auto;z-index:310;height:60vh;background:#111;color:#eee;font:12px monospace;padding:12px;display:none}
      .star-zone.editing section{pointer-events:none}.star-zone.se-hide section{visibility:hidden}`;
    document.head.appendChild(css);
    zone.classList.add("editing", "se-hide");

    // photo de référence, calée sur le même cadre que l'étoile
    const ref = document.createElement("img");
    ref.className = "se-ref"; ref.src = "assets/img/etoile-reference.jpg"; ref.alt = "";
    zone.appendChild(ref);

    const svg = document.createElementNS(NS, "svg"); svg.setAttribute("class", "se-svg");
    const bgRect = document.createElementNS(NS, "rect"); bgRect.setAttribute("class", "bg");
    bgRect.setAttribute("width", "100%"); bgRect.setAttribute("height", "100%"); svg.appendChild(bgRect);
    const lineO = document.createElementNS(NS, "polyline"); lineO.setAttribute("class", "lo");
    const lineH = document.createElementNS(NS, "polyline"); lineH.setAttribute("class", "lh");
    svg.append(lineO, lineH);
    zone.appendChild(svg);

    const FR = FRAME_RATIO;
    const toScreen = (pt) => { const u = toUnits(pt); return [frame[0] + u[0] * frame[2], frame[1] + u[1] * frame[2]]; };
    const fromScreen = (sx, sy) => {
      const X = (sx - frame[0]) / frame[2], Y = (sy - frame[1]) / frame[2];
      const cx = HOLE_CENTER[0], cy = HOLE_CENTER[1];
      return [ +(((X / FR * 100 - S.shiftX - cx) / S.scale) + cx).toFixed(1), +(((Y * 100 - S.shiftY - cy) / S.scale) + cy).toFixed(1) ];
    };
    const handles = [];
    const addHandles = (list, cls) => list.forEach((pt, i) => {
      const c = document.createElementNS(NS, "circle"); c.setAttribute("r", 7); c.setAttribute("class", cls);
      svg.appendChild(c); handles.push({ c, list, i });
    });
    addHandles(OUTLINE, "o"); addHandles(HOLE, "h");

    let history = [];
    const snapshot = () => JSON.stringify({ o: OUTLINE, h: HOLE });
    const save = () => { try { localStorage.setItem("rx-star-shape-" + PAGE, snapshot()); } catch (_) {} };
    function redraw() {
      handles.forEach(({ c, list, i }) => { const [x, y] = toScreen(list[i]); c.setAttribute("cx", x); c.setAttribute("cy", y); });
      lineO.setAttribute("points", OUTLINE.concat([OUTLINE[0]]).map((p) => toScreen(p).join(",")).join(" "));
      lineH.setAttribute("points", HOLE.concat([HOLE[0]]).map((p) => toScreen(p).join(",")).join(" "));
      const [fx, fy, fh] = frame;
      Object.assign(ref.style, { left: fx + "px", top: fy + "px", height: fh + "px", width: fh * FR + "px" });
      uploadShape(); render(performance.now());
    }
    new ResizeObserver(() => requestAnimationFrame(redraw)).observe(zone);

    // glisser une poignée, ou toute l'étoile en mode « Déplacer tout »
    let drag = null;
    const local = (e) => { const r = zone.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    svg.addEventListener("pointerdown", (e) => {
      const h = handles.find((h) => h.c === e.target);
      if (!h && !svg.classList.contains("move")) return;
      e.preventDefault(); svg.setPointerCapture(e.pointerId);
      history.push(snapshot()); if (history.length > 50) history.shift();
      drag = { h, start: local(e), orig: JSON.parse(snapshot()) };
    });
    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const [x, y] = local(e);
      if (drag.h) { drag.h.list[drag.h.i] = fromScreen(x, y); }
      else {
        const a = fromScreen(...drag.start), b = fromScreen(x, y), dx = b[0] - a[0], dy = b[1] - a[1];
        drag.orig.o.forEach((p, i) => { OUTLINE[i] = [+(p[0] + dx).toFixed(1), +(p[1] + dy).toFixed(1)]; });
        drag.orig.h.forEach((p, i) => { HOLE[i] = [+(p[0] + dx).toFixed(1), +(p[1] + dy).toFixed(1)]; });
      }
      redraw();
    });
    const end = () => { if (drag) { drag = null; save(); } };
    svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);

    // barre d'outils
    const bar = document.createElement("div"); bar.className = "se-bar";
    bar.innerHTML = `<span>Éditeur d'étoile</span>
      <button type="button" data-a="move">Déplacer tout</button>
      <label>Taille <input type="range" min="60" max="160" value="100" data-a="size"></label>
      <button type="button" data-a="ref">Photo de référence</button>
      <button type="button" data-a="pts" class="on">Poignées</button>
      <button type="button" data-a="txt">Afficher le texte</button>
      <button type="button" data-a="undo">Annuler</button>
      <button type="button" data-a="reset">Revenir à l'original</button>
      <button type="button" data-a="copy">Copier le code</button>
      <button type="button" data-a="quit">Quitter</button>`;
    const msg = document.createElement("div"); msg.className = "se-msg";
    const code = document.createElement("textarea"); code.className = "se-code"; code.readOnly = true;
    document.body.append(bar, msg, code);
    const flash = (t) => { msg.textContent = t; msg.style.display = "block"; clearTimeout(flash.t); flash.t = setTimeout(() => { msg.style.display = "none"; }, 2600); };
    let sizeBase = null;
    const fmt = (list) => "[\n" + list.map((p) => `    [${p[0]}, ${p[1]}],`).join("\n") + "\n  ]";
    bar.addEventListener("input", (e) => {
      if (e.target.dataset.a !== "size") return;
      if (!sizeBase) { history.push(snapshot()); sizeBase = JSON.parse(snapshot()); }
      const k = e.target.value / 100, [cx, cy] = HOLE_CENTER;
      const sc = (p) => [+(cx + (p[0] - cx) * k).toFixed(1), +(cy + (p[1] - cy) * k).toFixed(1)];
      sizeBase.o.forEach((p, i) => { OUTLINE[i] = sc(p); }); sizeBase.h.forEach((p, i) => { HOLE[i] = sc(p); });
      redraw();
    });
    bar.addEventListener("change", (e) => { if (e.target.dataset.a === "size") { sizeBase = null; e.target.value = 100; save(); } });
    bar.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const a = b.dataset.a;
      if (a === "move") { b.classList.toggle("on"); svg.classList.toggle("move", b.classList.contains("on")); }
      if (a === "ref") { b.classList.toggle("on"); ref.style.display = b.classList.contains("on") ? "block" : "none"; }
      if (a === "pts") { b.classList.toggle("on"); handles.forEach(({ c }) => { c.style.display = b.classList.contains("on") ? "" : "none"; }); lineO.style.display = lineH.style.display = b.classList.contains("on") ? "" : "none"; }
      if (a === "txt") { b.classList.toggle("on"); zone.classList.toggle("se-hide", !b.classList.contains("on")); }
      if (a === "undo" && history.length) { const st = JSON.parse(history.pop()); st.o.forEach((p, i) => { OUTLINE[i] = p; }); st.h.forEach((p, i) => { HOLE[i] = p; }); redraw(); save(); }
      if (a === "reset") { history.push(snapshot()); const st = JSON.parse(ORIGINAL_FILE); st.o.forEach((p, i) => { OUTLINE[i] = p; }); st.h.forEach((p, i) => { HOLE[i] = p; }); redraw(); save(); flash("Forme d'origine du fichier remise"); }
      if (a === "copy") {
        const txt = PAGE_SHAPES[PAGE]
          ? `Étoile de la page « ${PAGE} » :\n  outline: ${fmt(OUTLINE)},\n  hole: ${fmt(HOLE)},`
          : `  const OUTLINE = ${fmt(OUTLINE)};\n  const HOLE = ${fmt(HOLE)};`;
        try { await navigator.clipboard.writeText(txt); flash("Code copié : colle-le à la place de OUTLINE et HOLE dans star-background.js"); }
        catch (_) { code.value = txt; code.style.display = "block"; code.focus(); code.select(); flash("Copie bloquée : sélectionne le texte affiché et copie-le (Cmd/Ctrl + C)"); }
      }
      if (a === "quit") { history = []; window.history.replaceState(null, "", location.pathname + location.search); location.reload(); }
    });
    code.addEventListener("blur", () => { code.style.display = "none"; });
    flash("Tire les poignées rouges (contour) et bleues (trou noir)");
    setTimeout(() => zone.scrollIntoView({ block: "start" }), 900);
    requestAnimationFrame(redraw);
  }
})();
