/* =========================================================================
   ROXANE MASSON — main.js (accueil + galerie)
   Vanilla JS. Lenis (smooth scroll) est un bonus : le site marche sans.
   Sommaire :
     1. Utilitaires · 2. Photos · 3. Transitions entre pages (rideau)
     4. Curseur, boutons magnétiques · 5. Header fixe, ancres, scroll fluide
     6. Titres animés + apparitions · 7. Accueil (carrousel, cartes empilées,
     matériel, avis, contact) · 8. Galerie (filtres, mosaïque, lightbox)
   ========================================================================= */
(() => {
  "use strict";

  /* ---------- 1. Utilitaires ---------- */
  const SITE = window.SITE;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouch = matchMedia("(hover: none), (pointer: coarse)").matches;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PAGE = document.body.dataset.page; // "home" | "galerie"
  const EMPTY = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><rect width="3" height="4" fill="#161616"/></svg>');

  /* ---------- 2. Photos ----------
     data/photos.json est généré au déploiement (scripts/build-photos.mjs). */
  const PHOTOS = {}, RAW = {}; // RAW = vrai nombre de photos par série (sans les photos de démo)
  const homeDuplicates = new Set();
  let REVIEWS = [], HOME = {}, SERVER = false;
  async function loadLive() {
    if (location.protocol === "file:") return null;
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch("/api/site", { signal: ctrl.signal }); clearTimeout(t);
      if (!res.ok || !(res.headers.get("content-type") || "").includes("json")) return null;
      const data = await res.json();
      SERVER = true; // le vrai site (pas l'aperçu) : jamais d'avis d'exemple
      if (!data || data.error) return null;
      // une ancienne réponse en cache peut encore pointer vers Backblaze : on passe par /img
      const fix = (u) => (typeof u === "string" ? u.replace(/^https:\/\/s3\.[^/]+\.backblazeb2\.com\/[^/]+\/((?:p|h|r)\/[^?]+)\?.*$/, "/img/$1") : u);
      if (data.portfolio) for (const k in data.portfolio) data.portfolio[k] = (data.portfolio[k] || []).map(fix);
      if (data.home) for (const k in data.home) data.home[k] = fix(data.home[k]);
      (data.reviews || []).forEach((r) => { r.photo = fix(r.photo); });
      return data;
    } catch (_) { return null; }
  }
  async function loadPhotos() {
    let manifest = {};
    if (location.protocol === "file:" && !window.PHOTOS_INLINE) {
      await new Promise(resolve => {
        const script = document.createElement("script");
        script.src = "data/photos-local.js";
        script.onload = script.onerror = resolve;
        document.head.appendChild(script);
      });
    }
    // Contenu géré depuis l'admin (portfolio + avis), quand le serveur répond
    const live = await loadLive();
    // catégories gérées dans l'admin (sinon celles de config.js)
    if (live && Array.isArray(live.categories) && live.categories.length) SITE.series = live.categories.map((c) => ({ ...c }));
    if (live && live.portfolio) manifest = live.portfolio;
    else if (window.PHOTOS_INLINE) manifest = window.PHOTOS_INLINE;
    else try {
      const res = await fetch("data/photos.json", { cache: "no-cache" });
      if (res.ok) manifest = await res.json();
    } catch (_) { /* ouvert sans serveur */ }
    // Avis : ceux publiés depuis l'admin ; sans serveur (aperçu), les exemples de config.js
    REVIEWS = live ? live.reviews || [] : SERVER ? [] : (SITE.reviewsPreview || []);
    HOME = (live && live.home) || {}; // photos de l'accueil choisies dans l'admin

    (manifest._home?.duplicates || []).forEach(path => homeDuplicates.add(path));
    const pool = Object.values(manifest).filter(Array.isArray).flat();
    SITE.series.forEach((s, si) => {
      let list = Array.isArray(manifest[s.id]) ? manifest[s.id] : [];
      RAW[s.id] = list.length;
      // DÉMO : série vide ou maigre → complétée avec le reste du portfolio.
      // S'arrête tout seul quand chaque dossier a au moins 6 photos.
      const fill = !(live && live.portfolio); // en ligne : pas de photos de démo dans une catégorie vide
      if (fill && !list.length && pool.length) list = Array.from({ length: Math.min(6, pool.length) }, (_, i) => pool[(i + si * 3) % pool.length]);
      if (fill && list.length && list.length < 6 && pool.length) {
        const extra = pool.filter((p) => !list.includes(p));
        list = [...list, ...Array.from({ length: 6 - list.length }, (_, i) => extra[(i + si * 2) % extra.length] || list[i % list.length])];
      }
      PHOTOS[s.id] = list.map((src, i) => ({ src, cat: s.id, alt: `${s.label} — photo ${i + 1}` }));
      s.cover = s.cover || (PHOTOS[s.id][0] && PHOTOS[s.id][0].src) || EMPTY;
    });
  }

  /* ---------- 3. Transitions entre pages ----------
     Arrivée : le rideau noir remonte. Départ : il redescend, puis on change de page. */
  const curtain = $("#curtain");
  function curtainOut() {
    curtain.classList.add("is-out");
    document.body.classList.remove("is-locked");
  }
  function goTo(url) {
    if (reduceMotion) { location.href = url; return; }
    curtain.classList.remove("is-out", "is-play");
    curtain.classList.add("is-below");
    void curtain.offsetHeight; // force le recalcul pour relancer la transition
    curtain.classList.remove("is-below");
    setTimeout(() => { location.href = url; }, 820);
  }
  // Retour arrière du navigateur (page restaurée depuis le cache)
  addEventListener("pageshow", (e) => { if (e.persisted) curtainOut(); });

  /* ---------- 4. Curseur + boutons magnétiques ---------- */
  const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });

  function initCursor() {
    if (isTouch) return;
    const c = $("#cursor"), label = $("#cursorLabel");
    let x = mouse.x, y = mouse.y;
    (function loop() {
      x = lerp(x, mouse.x, 0.22); y = lerp(y, mouse.y, 0.22);
      c.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      requestAnimationFrame(loop);
    })();
    document.addEventListener("mouseover", (e) => {
      const el = e.target.closest("[data-cursor], .shot, .stage__cam");
      if (el) { label.textContent = el.dataset.cursor || (el.classList.contains("stage__cam") ? "X-M5" : "Voir"); c.classList.add("is-big"); }
      else c.classList.remove("is-big");
    });
  }

  function initMagnetic() {
    if (isTouch || reduceMotion) return;
    $$(".magnetic").forEach((el) => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.25}px, ${(e.clientY - r.top - r.height / 2) * 0.35}px)`;
      });
      el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    });
  }

  /* ---------- 5. Header fixe, ancres, scroll fluide ---------- */
  let lenis = null;
  function initSmoothScroll() {
    if (reduceMotion || typeof window.Lenis !== "function") return;
    lenis = new window.Lenis({ lerp: 0.09, smoothWheel: true });
    (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(performance.now());
  }
  function scrollToEl(el, instant) {
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: el.id === "seances" ? -$("#nav").offsetHeight : -90, duration: instant ? 0 : 1.4, immediate: !!instant });
    else el.scrollIntoView({ behavior: instant || reduceMotion ? "auto" : "smooth" });
  }

  function initNav() {
    const nav = $("#nav"), burger = $("#burger");
    const onScroll = () => nav.classList.toggle("is-scrolled", scrollY > 40);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
    burger.addEventListener("click", () => burger.setAttribute("aria-expanded", nav.classList.toggle("is-open")));

    // Liens internes : même page → défilement fluide ; autre page → rideau
    document.addEventListener("click", (e) => {
      const a = e.target.closest("a[href]");
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const url = new URL(a.getAttribute("href"), location.href);
      if (url.origin !== location.origin || a.hasAttribute("download")) return;
      e.preventDefault();
      nav.classList.remove("is-open"); burger.setAttribute("aria-expanded", false);
      const samePage = url.pathname.replace(/index\.html$/, "") === location.pathname.replace(/index\.html$/, "");
      if (samePage && url.hash) scrollToEl($(url.hash));
      else if (samePage && !url.hash) scrollToEl(document.body);
      else goTo(url.href);
    });

    const client = $("[data-client]");
    if (client) client.href = "espace-client.html";
    $$("[data-ig]").forEach((a) => { a.href = `https://www.instagram.com/${SITE.instagram}/`; });
    $$("[data-ig-handle]").forEach((s) => { s.textContent = `@${SITE.instagram}`; });
    $$("[data-year]").forEach((s) => { s.textContent = new Date().getFullYear(); });
  }

  /* ---------- 6. Titres animés + apparitions ---------- */
  function splitWords(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/([ \t\n\r]+)/).forEach((part) => { // espace insécable = même mot (ex. « séance ? »)
            if (!part) return;
            if (/^[ \t\n\r]+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
            const w = document.createElement("span"); w.className = "w";
            const inner = document.createElement("span"); inner.textContent = part; inner.style.setProperty("--i", i++);
            w.appendChild(inner); frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    };
    walk(el);
  }

  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
  }, { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
  const observeAll = () => $$(".reveal, [data-split], [data-chars], .stage, .opening").forEach((el) => io.observe(el));

  // Lettres une par une (nom en rouge de l'ouverture)
  function splitChars(el) {
    const txt = el.textContent; el.textContent = "";
    let word = null; // chaque mot reste d'un bloc : le titre ne se coupe jamais au milieu d'un mot
    [...txt].forEach((ch, i) => {
      if (ch === " ") { word = null; el.appendChild(document.createTextNode(" ")); return; }
      if (!word) { word = document.createElement("span"); word.className = "w-nb"; el.appendChild(word); }
      const w = document.createElement("span"); w.className = "c";
      const inner = document.createElement("span"); inner.textContent = ch; inner.style.setProperty("--i", i);
      w.appendChild(inner); word.appendChild(w);
    });
  }

  // Ouverture : photo plein écran qui dézoome, nom qui monte, parallaxe au scroll
  function initOpening() {
    const sec = $(".opening"); if (!sec || !SITE.hero) return;
    const img = $("#heroImg"), title = $(".opening__title");
    img.src = HOME.hero || SITE.hero.image; img.alt = SITE.hero.alt || ""; img.style.objectPosition = HOME.hero ? "50% 50%" : (SITE.hero.focus || "50% 50%");
    const update = () => {
      const y = Math.min(scrollY, innerHeight);
      $(".opening__media").style.transform = `translateY(${y * 0.35}px)`;
      title.style.transform = `translate(-50%, calc(-50% + ${y * 0.18}px))`;
      title.style.opacity = 1 - y / (innerHeight * 0.9);
    };
    addEventListener("scroll", update, { passive: true }); update();
  }

  /* ---------- 7. ACCUEIL ---------- */

  // 7a. Séances : les tirages défilent sur un arc qui s'éloigne vers la droite.
  function initRing() {
    const section = $("#seances"), root = $("#ring"), track = $("#ringTrack");
    const stage = $(".ring-stage"), prev = $("#ringPrev"), next = $("#ringNext");
    const lists = SITE.series.map(s => PHOTOS[s.id].slice(0, RAW[s.id]));
    // Alterner les portraits et les autres séries, sans les images de démonstration.
    const solo = lists.find(list => list[0]?.cat === "portrait") || [];
    const others = interleave(lists.filter(list => list !== solo));
    const photos = interleave([solo, others]).filter(p => !homeDuplicates.has(p.src));
    if (!photos.length) { section.hidden = true; return; }
    const count = photos.length;
    const steps = reduceMotion ? 0 : Math.min(count - 1, 10);
    // Assez de tirages pour que le raccord de la boucle reste hors champ.
    const total = Math.ceil(16 / count) * count;
    const cards = Array.from({length: total}, (_, i) => {
      const photo = photos[i % count];
      const label = SITE.series.find(s => s.id === photo.cat).label;
      const link = document.createElement("a");
      link.className = "rcard"; // plus de bords blancs : chaque photo remplit son cadre (zoom si besoin)
      link.href = "galerie.html#" + photo.cat;
      link.draggable = false;
      link.setAttribute("aria-label", "Ouvrir la série " + label);
      link.innerHTML = `<span class="rcard__paper"><img alt="" draggable="false" decoding="async">
        <span class="rcard__lab" aria-hidden="true">${esc(label)}</span></span>`;
      const img = $("img", link);
      track.appendChild(link);
      return {link, img, src: photo.src};
    });
    if (count === 1) prev.hidden = next.hidden = true;

    // Le canal rouge décale uniquement le milieu du papier horizontalement.
    // Les deux extrémités gardent leur place, même lors d'un geste rapide.
    const map = document.createElement("canvas");
    map.width = 2; map.height = 128;
    const ctx = map.getContext("2d");
    for (let y = 0; y < map.height; y++) {
      const r = 128 + Math.round(127 * Math.sin(Math.PI * y / (map.height - 1)));
      ctx.fillStyle = `rgb(${r},128,0)`;
      ctx.fillRect(0, y, 2, 1);
    }
    $("#bendMap").setAttribute("href", map.toDataURL());
    const amount = $("#bendAmount");
    let rootWidth, width, height, pitch, origin, top, perspective, travel, navHeight;
    let pos = 0, target = 0, offset = 0, scrollPos = 0, bend = 0;
    let raf = 0, last = 0, drag = null, suppressClick = false;
    const wrap = v => ((v % total) + total) % total;

    // Les deux bords d'un tirage sont projetés indépendamment. La matrice
    // applique la même perspective à la photo, à son titre et au lien.
    function edge(t) {
      const scale = 1 / Math.sqrt(1 + .11 * (t + .26) ** 2);
      const x = origin + pitch * Math.asinh(t * perspective) / perspective;
      const y = top + height * (.76 * (1 - scale) + .014 * t);
      return {x: x + height * .018 * scale, y, scale};
    }
    function draw() {
      const curved = !isTouch && Math.abs(bend) > .003; // effet papier : trop lourd pour un téléphone
      root.classList.toggle("is-bending", curved);
      if (curved) amount.setAttribute("scale", (bend * width * .19).toFixed(2));
      const half = width / (2 * pitch);
      const current = wrap(Math.round(pos));
      cards.forEach(({link, img, src}, i) => {
        const d = wrap(i - pos + total / 2) - total / 2;
        // Hors de l'écran, masquer avant le retour de l'autre côté.
        const l = edge(d - half), r = edge(d + half);
        link.hidden = r.x < -width * .3 || l.x > rootWidth + width * .3;
        link.tabIndex = i === current ? 0 : -1;
        link.classList.toggle("is-current", i === current);
        if (link.hidden) return;
        if (!img.hasAttribute("src")) img.src = src;
        const ratio = l.scale / r.scale;
        const xx = (r.x * ratio - l.x) / width;
        const xy = (r.y * ratio - l.y) / width;
        const p = (ratio - 1) / width;
        link.style.transform = `matrix3d(${xx},${xy},0,${p},${-.036*l.scale},${l.scale},0,0,0,0,1,0,${l.x},${l.y},0,1)`;
      });
    }
    function animate(now) {
      raf = 0;
      const dt = clamp(now - last, 8, 40);
      last = now;
      const delta = target - pos;
      const move = reduceMotion || Math.abs(delta) < .0005 ? delta :
        delta * (1 - Math.exp(-dt / (drag ? 34 : 115)));
      pos = move === delta ? target : pos + move;
      const speed = reduceMotion ? 0 : clamp(move * 115 / dt, -1, 1);
      bend = lerp(bend, speed, 1 - Math.exp(-dt / 72));
      if (Math.abs(bend) < .003 && pos === target) bend = 0;
      draw();
      if (Math.abs(pos - target) > .00001 || bend) requestDraw();
      else if (track.contains(document.activeElement) && document.activeElement.tabIndex < 0)
        cards[wrap(Math.round(pos))].link.focus({preventScroll:true});
    }
    function requestDraw() {
      if (!raf) raf = requestAnimationFrame(animate);
    }
    function syncScroll() {
      if (isTouch) return; // téléphone : le défilement de la page ne fait plus glisser les photos
      // Défilement normal de la page, sans bloquer la molette ni le tactile.
      // La section n'est plus « épinglée » : on descend tout de suite. Pendant qu'elle
      // traverse l'écran, le défilement fait juste avancer les photos de quelques crans.
      const r = section.getBoundingClientRect();
      const progress = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
      const value = progress * Math.min(steps, 3);
      if (value === scrollPos) return;
      scrollPos = value;
      target = scrollPos + offset;
      requestDraw();
    }
    function measure() {
      rootWidth = root.clientWidth;
      navHeight = $("#nav").offsetHeight;
      const h = stage.clientHeight;
      const narrow = rootWidth / h < 1;
      const phone = rootWidth <= 600;
      height = Math.round(Math.min(h * .83, rootWidth * 1.36));
      width = Math.round(Math.min(height * 2 / 3, rootWidth * .75)); // photos au format 2:3
      if (phone) { width = Math.round(Math.min(rootWidth * .64, h * .8 * 2 / 3)); height = Math.round(width * 1.5); }
      pitch = width * (phone ? 1.1 : narrow ? 1.14 : 1.21);
      perspective = Math.min(.68, pitch / rootWidth * 1.95);
      origin = phone ? rootWidth / 2 : rootWidth * (narrow ? .465 : .282); // téléphone : photo courante au centre
      top = (h * .89 - height) / 2;
      travel = Math.round(steps * h * (narrow ? .18 : .235));
      section.style.setProperty("--travel", "0px"); // pas de hauteur ajoutée : pas de blocage au scroll
      track.style.setProperty("--print-w", width + "px");
      track.style.setProperty("--print-h", height + "px");
      track.style.setProperty("--label-size", width * .078 + "px");
      track.style.setProperty("--border-top", height * .041 + "px");
      track.style.setProperty("--border-bottom", height * .066 + "px");
      track.style.setProperty("--border-side", (width - (height * (1 - .041 - .066)) * 2 / 3) / 2 + "px"); // tirage : photo intérieure toujours en 2:3
      syncScroll();
      draw();
    }
    measure();
    new ResizeObserver(measure).observe(stage);
    addEventListener("scroll", syncScroll, {passive:true});

    function seek(value) {
      target = value;
      offset = target - scrollPos;
      requestDraw();
    }
    function step(dir) { seek(Math.round(target) + dir); }
    prev.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    addEventListener("keydown", e => {
      if (e.altKey || e.ctrlKey || e.metaKey || !["ArrowLeft","ArrowRight"].includes(e.key)) return;
      if (e.target !== document.body && !section.contains(e.target)) return;
      const rect = stage.getBoundingClientRect();
      if (rect.top > innerHeight / 2 || rect.bottom < innerHeight / 2) return;
      e.preventDefault();
      step(e.key === "ArrowRight" ? 1 : -1);
    });
    root.addEventListener("pointerdown", e => {
      if (!e.isPrimary || e.button !== 0) return;
      suppressClick = false;
      drag = {id:e.pointerId, start:e.clientX, x:e.clientX, time:e.timeStamp, pos, v:0};
    });
    root.addEventListener("pointermove", e => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = drag.start - e.clientX;
      if (!suppressClick && Math.abs(dx) < 7) return;
      if (!suppressClick) {
        suppressClick = true;
        root.setPointerCapture(e.pointerId);
        root.classList.add("is-dragging");
      }
      const dt = Math.max(5, e.timeStamp - drag.time);
      drag.v = lerp(drag.v, (drag.x - e.clientX) / (pitch * dt), .5);
      drag.time = e.timeStamp; drag.x = e.clientX;
      seek(drag.pos + dx / pitch);
    });
    function release(e) {
      if (!drag || e.pointerId !== drag.id) return;
      // Sur écran tactile, la photo touchée perd sa « capture » quand le carrousel la reprend :
      // cet événement remonte jusqu'ici mais ne signifie pas la fin du geste.
      if (e.type === "lostpointercapture" && e.target !== root) return;
      if (suppressClick) {
        const coast = reduceMotion || e.type !== "pointerup" || e.timeStamp - drag.time > 120 ? 0 : clamp(drag.v * (isTouch ? 240 : 180), -3, 3);
        seek(Math.round(target + coast));
      }
      root.classList.remove("is-dragging");
      drag = null;
    }
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => root.addEventListener(type, release));
    root.addEventListener("click", e => {
      if (suppressClick && e.detail) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    let snapTimer;
    root.addEventListener("wheel", e => {
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (!dx || e.ctrlKey || (!e.shiftKey && Math.abs(dx) <= Math.abs(e.deltaY))) return;
      e.preventDefault();
      e.stopPropagation();
      seek(target + dx * (e.deltaMode === 1 ? 16 : 1) / pitch);
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => { if (!drag) seek(Math.round(target)); }, 140);
    }, {passive:false});
  }

  // 7b. Expérience : les étapes défilent à gauche, les photos s'empilent à droite
  //     (chaque nouvelle photo monte et recouvre la précédente)
  function initStack() {
    $$("[data-photo]").forEach((img) => {
      const [cat, idx] = img.dataset.photo.split(":");
      const list = PHOTOS[cat] || [];
      const p = list[+idx % (list.length || 1)];
      img.src = HOME[img.dataset.home] || (p ? p.src : EMPTY);
    });
    const steps = $$(".proc__step"), imgs = $$(".proc__img");
    if (!steps.length) return;
    const update = () => {
      steps.forEach((st, i) => {
        const top = st.getBoundingClientRect().top;
        const p = i === 0 ? 1 : clamp((innerHeight * 0.85 - top) / (innerHeight * 0.45), 0, 1);
        if (imgs[i]) {
          imgs[i].style.transform = `translateY(${(1 - p) * 100}%)`;
          imgs[i].firstElementChild.style.transform = `scale(${1.15 - p * 0.15})`;
        }
        st.classList.toggle("is-active", top < innerHeight * 0.6 && st.getBoundingClientRect().bottom > innerHeight * 0.3);
      });
    };
    addEventListener("scroll", update, { passive: true }); addEventListener("resize", update); update();
  }

  // 7c. Matériel : appareil mis en scène (hotspots, tilt, reflet, mot géant)
  function initGear() {
    const cam = SITE.camera, stage = $("#stage");
    if (!cam || !stage) return;
    const camEl = $("#stageCam");
    $("#camImg").src = cam.image; $("#camImg").alt = cam.alt;
    camEl.style.setProperty("--cam-mask", `url("${cam.image}")`);
    $("#stageWord").textContent = cam.model;
    $("#camName").innerHTML = `<span>${esc(cam.brand)}</span> ${esc(cam.model)}`;
    $("#camSpecs").innerHTML = cam.specs.map((s) => `<li>${esc(s)}</li>`).join("");
    $("#hotspots").innerHTML = cam.hotspots.map((h, i) => `
      <div class="hotspot hotspot--${h.side}" style="left:${h.x}%;top:${h.y}%;--d:${0.9 + i * 0.25}s">
        <span class="hotspot__dot"></span><span class="hotspot__line"></span>
        <span class="hotspot__label glass"><strong>${esc(h.title)}</strong><span>${esc(h.text)}</span></span>
      </div>`).join("");

    // Les libellés sortent de l'appareil : longueur du trait calculée selon la position du point
    const placeLabels = () => {
      const w = camEl.offsetWidth;
      $$(".hotspot", camEl).forEach((el, i) => {
        const h = cam.hotspots[i];
        const out = (h.side === "right" ? (100 - h.x) : h.x) / 100 * w + 28;
        el.style.setProperty("--out", `${out}px`);
      });
    };
    placeLabels(); addEventListener("resize", placeLabels);
    $("#camImg").addEventListener("load", placeLabels);

    // Inclinaison 3D qui suit la souris
    if (!isTouch && !reduceMotion) {
      stage.addEventListener("pointermove", (e) => {
        const r = stage.getBoundingClientRect();
        camEl.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 14}deg`);
        camEl.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 10}deg`);
      });
      stage.addEventListener("pointerleave", () => { camEl.style.setProperty("--ry", "0deg"); camEl.style.setProperty("--rx", "0deg"); });
    }
    // Le mot géant glisse à l'horizontale pendant le scroll
    const word = $("#stageWord");
    const update = () => {
      const r = stage.getBoundingClientRect();
      const p = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
      word.style.transform = `translate(calc(-50% + ${(0.5 - p) * 30}vw), -50%)`;
    };
    addEventListener("scroll", update, { passive: true }); update();

    $("#bagList").innerHTML = (SITE.gear || []).map((g) => `
      <div class="bag__item reveal"><span class="bag__type">${esc(g.type)}</span><span class="bag__name">${esc(g.name)}</span><span class="bag__note">${esc(g.note)}</span></div>`).join("");
  }

  // 7d. Avis : pile de cartes, la carte du dessus part vers le haut, la suivante remonte
  function initReviews() {
    const deck = $("#tmDeck"), list = REVIEWS;
    if (!deck) return;
    if (!list.length) { // aucun avis publié : la section et son lien disparaissent
      $("#avis")?.setAttribute("hidden", "");
      $$('a[href$="#avis"]').forEach((a) => a.setAttribute("hidden", ""));
      return;
    }
    const photoOf = (r) => (PHOTOS_INLINE_SRC(r.photo)) || (SITE.series[0] && SITE.series[0].cover) || EMPTY;
    deck.innerHTML = list.map((r) => `
      <article class="tm-card">
        <div class="tm-card__who">
          <figure class="tm-card__img"><img src="${esc(photoOf(r))}" alt="" loading="lazy" /></figure>
          <p class="tm-card__name">${esc(r.name)}</p>
          ${r.session ? `<p class="tm-card__role">${esc(r.session)}</p>` : ""}
          <ul class="tm-card__tags">${(r.tags || []).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        </div>
        <blockquote class="tm-card__quote">« ${esc(r.text)} »</blockquote>
      </article>`).join("");
    const cards = $$(".tm-card", deck);
    let cur = 0, timer;
    const layout = (dir) => {
      cards.forEach((c, i) => {
        const d = (i - cur + cards.length) % cards.length; // 0 = dessus, 1-2 = dessous visibles
        c.className = "tm-card";
        if (d === 0) c.classList.add("is-top");
        else if (d === 1) c.classList.add("is-2");
        else if (d === 2) c.classList.add("is-3");
        else if (d === cards.length - 1 && dir > 0) c.classList.add("is-gone"); // celle qui vient de partir
        else c.classList.add("is-hidden");
        c.setAttribute("aria-hidden", d !== 0);
      });
    };
    const go = (dir) => { cur = (cur + dir + cards.length) % cards.length; layout(dir); };
    const auto = () => { clearInterval(timer); if (!reduceMotion) timer = setInterval(() => go(1), 7000); };
    $("#tmNext").addEventListener("click", () => { go(1); auto(); });
    $("#tmPrev").addEventListener("click", () => { go(-1); auto(); });
    deck.addEventListener("mouseenter", () => clearInterval(timer));
    deck.addEventListener("mouseleave", auto);
    let sx = null;
    deck.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
    deck.addEventListener("touchend", (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 40) { go(dx < 0 ? 1 : -1); auto(); } });
    layout(1); auto();
  }
  // Dans l'aperçu monofichier les photos sont intégrées ; sinon on garde le chemin tel quel
  function PHOTOS_INLINE_SRC(path) {
    if (!path) return "";
    if (/^(https?:|\/img\/)/.test(path)) return path;
    if (!window.PHOTOS_INLINE) return path;
    for (const l of Object.values(PHOTOS)) for (const p of l) if (p.src.endsWith(path)) return p.src;
    return "";
  }

  // 7e. Contact (Netlify Forms en AJAX)
  function initContact() {
    $("#seanceSelect").innerHTML = `<option value="" disabled selected>Choisir…</option>` + SITE.series.map((s) => `<option>${esc(s.label)}</option>`).join("") + `<option>Autre</option>`;
    const form = $("#contactForm"), status = $("#formStatus");
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); status.textContent = "Envoi…";
      try {
        const res = await fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(new FormData(form)).toString() });
        if (!res.ok) throw new Error(res.status);
        form.reset(); status.textContent = "Merci ! Ta demande est bien partie, je te réponds très vite.";
      } catch (_) { status.textContent = "Oups, l'envoi n'a pas marché. Écris-moi directement sur Instagram."; }
    });
  }

  /* ---------- 8a. PORTFOLIO : une carte par série (comme son Playbook) ---------- */
  function initPortfolio() {
    const grid = $("#pfGrid");
    grid.innerHTML = SITE.series.map((s, i) => {
      const n = RAW[s.id];
      return `<a class="pf-card" href="galerie.html#${s.id}" style="--d:${(i % 3) * 110}ms" data-cursor="Ouvrir">
        <span class="pf-card__img"><img src="${esc(s.cover)}" alt="${esc(s.label)}" loading="lazy" /></span>
        <span class="pf-card__meta"><span class="pf-card__name">${esc(s.label)}</span><span class="pf-card__count">${n ? `${n} photo${n > 1 ? "s" : ""}` : "Bientôt"}</span></span>
      </a>`;
    }).join("");
    const pio = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); pio.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -5% 0px" });
    $$(".pf-card", grid).forEach((c) => pio.observe(c));
  }

  /* ---------- 8. GALERIE ---------- */
  let currentList = [], lbIndex = 0;
  function initGallery() {
    const wrap = $("#filters");
    // Série demandée : galerie.html#portrait (ou l'ancien format ?serie=portrait)
    const wanted = location.hash.slice(1) || new URLSearchParams(location.search).get("serie");
    let current = SITE.series.some((s) => s.id === wanted) ? wanted : "all";
    const items = [{ id: "all", label: "Tout" }, ...SITE.series];
    wrap.innerHTML = `<span class="filters__pill" aria-hidden="true"></span>` + items.map((s) => `<button role="tab" data-filter="${s.id}">${esc(s.label)}</button>`).join("");
    const pill = $(".filters__pill", wrap);
    const movePill = () => { const b = $(`[data-filter="${current}"]`, wrap); if (b) { pill.style.left = b.offsetLeft + "px"; pill.style.width = b.offsetWidth + "px"; } };
    addEventListener("resize", movePill);

    const shotIO = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); shotIO.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -5% 0px" });

    function render(first) {
      $$("button", wrap).forEach((b) => b.setAttribute("aria-selected", b.dataset.filter === current));
      movePill();
      const s = SITE.series.find((x) => x.id === current);
      const title = $("#gTitle"), desc = $("#gDesc");
      title.classList.remove("is-in"); title.textContent = s ? s.label : "Toutes les séries"; splitWords(title);
      requestAnimationFrame(() => requestAnimationFrame(() => title.classList.add("is-in")));
      desc.textContent = s ? s.desc : "Portrait, duo, famille, paysage et argentique.";
      document.title = `${s ? s.label : "Galerie"} — Roxane Masson`;

      currentList = current === "all" ? interleave(SITE.series.map((x) => PHOTOS[x.id])) : PHOTOS[current];
      const m = $("#masonry");
      const build = () => {
        m.classList.remove("is-leaving"); m.innerHTML = "";
        currentList.forEach((p, i) => {
          const fig = document.createElement("figure");
          fig.className = "shot"; fig.style.setProperty("--d", `${(i % 3) * 110}ms`);
          const img = new Image(); img.loading = "lazy"; img.decoding = "async"; img.alt = p.alt; img.src = p.src;
          fig.appendChild(img); fig.addEventListener("click", () => openLightbox(i));
          m.appendChild(fig); shotIO.observe(fig);
        });
      };
      if (first) build(); else { m.classList.add("is-leaving"); setTimeout(build, 380); }
    }
    wrap.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || b.dataset.filter === current) return;
      current = b.dataset.filter;
      history.replaceState(null, "", current === "all" ? location.pathname : `#${current}`);
      render(false);
    });
    render(true);
    setTimeout(movePill, 300); // après chargement des polices
    initLightbox();
  }
  function interleave(lists) {
    const out = [], max = Math.max(...lists.map((l) => l.length));
    for (let i = 0; i < max; i++) lists.forEach((l) => l[i] && !out.includes(l[i]) && out.push(l[i]));
    return out;
  }
  function openLightbox(i) {
    lbIndex = i; showLb();
    const lb = $("#lightbox"); lb.hidden = false;
    requestAnimationFrame(() => lb.classList.add("is-open"));
    lenis && lenis.stop(); $("#lbClose").focus();
  }
  function showLb() {
    const p = currentList[lbIndex];
    $("#lbImg").src = p.src; $("#lbImg").alt = p.alt;
    $("#lbCaption").textContent = `${p.alt.split(" — ")[0]} · ${lbIndex + 1} / ${currentList.length}`;
  }
  function closeLightbox() {
    const lb = $("#lightbox"); lb.classList.remove("is-open");
    setTimeout(() => { lb.hidden = true; }, 400); lenis && lenis.start();
  }
  const lbStep = (d) => { lbIndex = (lbIndex + d + currentList.length) % currentList.length; showLb(); };
  function initLightbox() {
    $("#lbClose").addEventListener("click", closeLightbox);
    $("#lbPrev").addEventListener("click", () => lbStep(-1));
    $("#lbNext").addEventListener("click", () => lbStep(1));
    $("#lightbox").addEventListener("click", (e) => { if (e.target.id === "lightbox") closeLightbox(); });
    addEventListener("keydown", (e) => {
      if ($("#lightbox").hidden) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowRight") lbStep(1);
      if (e.key === "ArrowLeft") lbStep(-1);
    });
    let sx = 0;
    $("#lightbox").addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
    $("#lightbox").addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) lbStep(dx < 0 ? 1 : -1); });
  }

  /* ---------- Démarrage ---------- */
  document.body.classList.add("is-locked");
  $$("[data-split]").forEach(splitWords);
  $$("[data-chars]").forEach(splitChars);
  initNav(); initSmoothScroll();

  const ready = loadPhotos().then(() => {
    if (PAGE === "home") { initOpening(); initRing(); initStack(); initGear(); initReviews(); initContact(); }
    if (PAGE === "galerie") initGallery();
    if (PAGE === "portfolio") initPortfolio();
    initMagnetic();
  });

  // Intro complète (logo dessiné) à la 1re visite de l'accueil ; ensuite, simple rideau.
  const loader = $("#loader");
  let firstVisit = false;
  try { firstVisit = PAGE === "home" && !sessionStorage.getItem("rx-intro"); sessionStorage.setItem("rx-intro", "1"); } catch (_) {}
  const start = performance.now();

  if (loader && firstVisit && !reduceMotion) {
    curtain.classList.add("is-out");              // le loader prend le relais
    loader.classList.add("is-play");
    setTimeout(() => loader.classList.add("is-drawn"), 950);
    ready.then(() => setTimeout(() => {
      loader.classList.add("is-done"); document.body.classList.remove("is-locked");
      setTimeout(() => { observeAll(); if (location.hash) scrollToEl($(location.hash), true); }, 300);
      setTimeout(() => { loader.hidden = true; }, 1200);
    }, Math.max(0, 2100 - (performance.now() - start))));
  } else {
    if (loader) loader.hidden = true;
    curtain.classList.add("is-play");
    ready.then(() => setTimeout(() => {
      if (PAGE === "home" && location.hash) scrollToEl($(location.hash), true);
      curtainOut();
      setTimeout(observeAll, 250);
    }, reduceMotion ? 0 : 450));
  }
})();
