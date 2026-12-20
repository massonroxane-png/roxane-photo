/* =========================================================================
   ESPACE CLIENT — liste des galeries, code d'accès, galerie et téléchargements
   -------------------------------------------------------------------------
   Le site parle à deux adresses (les fonctions Netlify, étape suivante) :
     GET  /api/galleries            → [{ id, title, cover, count, expires }]
     POST /api/unlock {id, code}    → { title, expires, photos: [{ name, preview, full }] }
                                      (401 = mauvais code, 429 = trop d'essais)
   Tant que SITE.clientSpace.demo vaut true (config.js), la page affiche des
   galeries d'exemple avec tes photos du portfolio, ouvrables avec le code « demo ».
   ========================================================================= */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const CFG = (window.SITE && SITE.clientSpace) || {};
  let DEMO = CFG.demo === true;

  /* ---------- Données d'exemple (mode démo) ---------- */
  const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const demoPhotos = (list) => list.map((p, i) => ({ name: `photo-${String(i + 1).padStart(3, "0")}.jpg`, preview: p, full: p }));
  const DEMO_GALLERIES = [
    { id: "diplomes-master", title: "Remise des diplômes Master cancer", cover: "photos/portrait/03.jpg", expires: inDays(58),
      photos: demoPhotos(["photos/portrait/03.jpg", "photos/portrait/04.jpg", "photos/portrait/05.jpg", "photos/portrait/01.jpg", "photos/portrait/06.jpg", "photos/portrait/cover.jpg"]) },
    { id: "portrait-camille", title: "Portrait Camille", cover: "photos/portrait/cover.jpg", expires: inDays(80),
      photos: demoPhotos(["photos/portrait/cover.jpg", "photos/portrait/02.jpg", "photos/portrait/05.jpg", "photos/argentique/cover.jpg"]) },
    { id: "seance-duo", title: "Séance duo", cover: "photos/duo/cover.jpg", expires: inDays(12),
      photos: demoPhotos(["photos/duo/cover.jpg", "photos/paysage/cover.jpg", "photos/paysage/01.jpg"]) },
  ];

  const api = {
    async list() {
      if (!DEMO) {
        let r = null;
        try { r = await fetch("/api/galleries", { headers: { accept: "application/json" } }); } catch (_) {}
        const isJson = r && (r.headers.get("content-type") || "").includes("application/json");
        if (r && r.ok && isJson) return r.json();
        // pas de serveur ici (aperçu ou fichier local) : galeries d'exemple, si le réglage le permet
        if (CFG.demo === "auto" && (!r || !isJson)) DEMO = true;
        else throw new Error("list");
      }
      return DEMO_GALLERIES.map(({ photos, ...g }) => ({ ...g, count: photos.length }));
    },
    async unlock(id, code) {
      if (DEMO) {
        await new Promise((res) => setTimeout(res, 350));
        const g = DEMO_GALLERIES.find((x) => x.id === id);
        if (!g || code.trim().toLowerCase() !== "demo") return { error: 401 };
        return { title: g.title, expires: g.expires, allowAll: g.allowAll !== false, photos: g.photos };
      }
      const r = await fetch("/api/unlock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, code }) });
      if (!r.ok) return { error: r.status };
      return r.json();
    },
  };

  /* ---------- Éléments ---------- */
  const list = $("#ecList"), grid = $("#ecGrid"), empty = $("#ecEmpty");
  const view = $("#ecGallery"), photosEl = $("#ecPhotos");
  const modal = $("#ecModal"), form = $("#ecForm"), codeIn = $("#ecCode"), msg = $("#ecMsg");
  const viewer = $("#ecViewer"), vImg = $("#ecVImg");
  if (!grid) return;

  const fmtDate = (iso) => { try { return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); } catch (_) { return iso; } };
  const daysLeft = (iso) => Math.ceil((new Date(iso + "T23:59:59") - new Date()) / 864e5);

  /* ---------- 1. Liste des galeries ---------- */
  let galleries = [];
  async function loadList() {
    try { galleries = await api.list(); } catch (_) { galleries = []; }
    $("#ecDemo").hidden = !DEMO;
    galleries = galleries.filter((g) => !g.expires || daysLeft(g.expires) >= 0);
    empty.hidden = galleries.length > 0;
    grid.innerHTML = galleries.map((g, i) => {
      const left = g.expires ? daysLeft(g.expires) : null;
      const until = g.expires ? (left <= 14 ? `Expire dans ${left} jour${left > 1 ? "s" : ""}` : `Jusqu'au ${fmtDate(g.expires)}`) : "";
      return `<button type="button" class="pf-card ec-card" data-id="${esc(g.id)}" style="--d:${(i % 3) * 110}ms" data-cursor="Ouvrir">
        <span class="pf-card__img"><img src="${esc(g.cover)}" alt="" loading="lazy" /><span class="ec-lock" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span></span>
        <span class="pf-card__meta"><span class="pf-card__name">${esc(g.title)}</span><span class="pf-card__count">${g.count ? `${g.count} photos` : ""}</span></span>
        <span class="ec-card__until${left !== null && left <= 14 ? " is-soon" : ""}">${esc(until)}</span>
      </button>`;
    }).join("");
    const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -5% 0px" });
    grid.querySelectorAll(".ec-card").forEach((c) => io.observe(c));
  }
  grid.addEventListener("click", (e) => { const c = e.target.closest(".ec-card"); if (c) openModal(c.dataset.id); });

  /* ---------- 2. Fenêtre du code ---------- */
  let pendingId = null, lastFocus = null;
  function openModal(id) {
    const g = galleries.find((x) => x.id === id); if (!g) return;
    pendingId = id; lastFocus = document.activeElement;
    $("#ecModalTitle").textContent = g.title;
    msg.textContent = ""; codeIn.value = "";
    modal.hidden = false; requestAnimationFrame(() => modal.classList.add("is-open"));
    setTimeout(() => codeIn.focus(), 60);
  }
  function closeModal() {
    modal.classList.remove("is-open"); setTimeout(() => { modal.hidden = true; }, 300);
    if (lastFocus) lastFocus.focus();
  }
  $("#ecClose").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector("[type=submit]"); btn.disabled = true; msg.textContent = "Vérification…";
    const res = await api.unlock(pendingId, codeIn.value).catch(() => ({ error: 0 }));
    btn.disabled = false;
    if (res.error) {
      msg.textContent = res.error === 401 ? "Ce code ne correspond pas à cette galerie."
        : res.error === 429 ? "Trop d'essais. Réessaie dans quelques minutes."
        : res.error === 410 ? "Cette galerie a expiré. Écris-moi si tu as besoin des photos."
        : "Impossible d'ouvrir la galerie pour le moment. Réessaie plus tard.";
      codeIn.select(); return;
    }
    closeModal(); showGallery(pendingId, { ...res, code: codeIn.value });
  });

  /* ---------- 3. Galerie ouverte ---------- */
  let current = null;
  function showGallery(id, data) {
    current = { id, ...data };
    $("#ecTitle").textContent = data.title;
    const n = data.photos.length;
    $("#ecInfo").textContent = `${n} photo${n > 1 ? "s" : ""} en pleine qualité` + (data.expires ? ` · disponible jusqu'au ${fmtDate(data.expires)}` : "");
    $("#ecProgress").textContent = "";
    setupReview(data);
    // Lien HD (Drive, SwissTransfer…) : les originaux se téléchargent là-bas ; sur le site, la version web
    const hd = data.hdLink || null;
    $("#ecHd").hidden = !hd; if (hd) $("#ecHd").href = hd;
    $("#ecAll").hidden = data.allowAll === false;
    data.photos.forEach((p) => { if (hd) p.full = p.preview; });
    photosEl.innerHTML = data.photos.map((p, i) => `
      <figure class="ec-photo">
        <button type="button" class="ec-photo__open" data-i="${i}" data-cursor="Voir"><img src="${esc(p.preview)}" alt="Photo ${i + 1}" loading="lazy" /></button>
        <figcaption><span>${String(i + 1).padStart(2, "0")}</span><a class="ec-dl" href="${esc(p.full)}" download="${esc(p.name)}">Télécharger</a></figcaption>
      </figure>`).join("");
    list.hidden = true; view.hidden = false;
    document.title = `${data.title} — Espace client`;
    scrollTo({ top: 0 });
  }
  $("#ecBack").addEventListener("click", () => {
    view.hidden = true; list.hidden = false; current = null; photosEl.innerHTML = "";
    document.title = "Espace client — Roxane Masson, photographe à Lyon"; scrollTo({ top: 0 });
  });

  // « Tout télécharger » : les fichiers partent un par un (le navigateur peut demander d'autoriser plusieurs téléchargements)
  $("#ecAll").addEventListener("click", async () => {
    if (!current) return;
    const prog = $("#ecProgress"), all = current.photos;
    for (let i = 0; i < all.length; i++) {
      prog.textContent = `Téléchargement ${i + 1} / ${all.length}…`;
      const a = document.createElement("a"); a.href = all[i].full; a.download = all[i].name; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
      await new Promise((r) => setTimeout(r, 700));
    }
    prog.textContent = `${all.length} photos envoyées vers ton dossier Téléchargements.`;
  });

  /* ---------- 4. Visionneuse ---------- */
  let vi = 0;
  const showV = (i) => {
    const ps = current.photos; vi = (i + ps.length) % ps.length;
    vImg.src = ps[vi].preview; vImg.alt = `Photo ${vi + 1}`;
    $("#ecVCount").textContent = `${vi + 1} / ${ps.length}`;
    const dl = $("#ecVDl"); dl.href = ps[vi].full; dl.download = ps[vi].name;
  };
  photosEl.addEventListener("click", (e) => {
    const b = e.target.closest(".ec-photo__open"); if (!b) return;
    showV(+b.dataset.i); viewer.hidden = false; requestAnimationFrame(() => viewer.classList.add("is-open"));
  });
  const closeV = () => { viewer.classList.remove("is-open"); setTimeout(() => { viewer.hidden = true; }, 300); };
  $("#ecVClose").addEventListener("click", closeV);
  $("#ecVPrev").addEventListener("click", () => showV(vi - 1));
  $("#ecVNext").addEventListener("click", () => showV(vi + 1));
  viewer.addEventListener("click", (e) => { if (e.target === viewer) closeV(); });
  addEventListener("keydown", (e) => {
    if (!viewer.hidden) {
      if (e.key === "Escape") closeV();
      if (e.key === "ArrowLeft") showV(vi - 1);
      if (e.key === "ArrowRight") showV(vi + 1);
    } else if (!modal.hidden && e.key === "Escape") closeModal();
  });

  loadList();
  /* ---------- 4. Avis ---------- */
  const rvForm = $("#ecRvForm"), rvMsg = $("#ecRvMsg"), rvPick = $("#ecRvPick");
  let rvPhoto = null;
  function setupReview(data) {
    if (!rvForm) return;
    rvForm.hidden = false; rvForm.reset(); rvMsg.textContent = ""; rvPhoto = data.photos[0]?.name || null;
    rvPick.innerHTML = data.photos.map((p, i) => `
      <button type="button" role="radio" class="ec-review__opt${i === 0 ? " is-on" : ""}" aria-checked="${i === 0}" data-name="${esc(p.name)}" aria-label="Photo ${i + 1}">
        <img src="${esc(p.preview)}" alt="" loading="lazy" />
      </button>`).join("");
  }
  rvPick?.addEventListener("click", (e) => {
    const b = e.target.closest(".ec-review__opt"); if (!b) return;
    rvPick.querySelectorAll(".ec-review__opt").forEach((o) => { o.classList.toggle("is-on", o === b); o.setAttribute("aria-checked", o === b); });
    rvPhoto = b.dataset.name;
  });
  rvForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!current) return;
    const btn = rvForm.querySelector("[type=submit]"); btn.disabled = true; rvMsg.textContent = "Envoi…";
    const body = { id: current.id, code: current.code, name: $("#ecRvName").value, text: $("#ecRvText").value, photo: rvPhoto, consent: $("#ecRvOk").checked };
    try {
      if (DEMO) await new Promise((r) => setTimeout(r, 400));
      else {
        const r = await fetch("/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        const out = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(out.error || "envoi impossible");
        // copie par e-mail à Roxane (Netlify Forms), sans bloquer si ça échoue
        fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ "form-name": "avis", prenom: body.name, galerie: current.title, avis: body.text }).toString() }).catch(() => {});
      }
      rvForm.hidden = true;
      rvMsg.textContent = "";
      $("#ecReview").insertAdjacentHTML("beforeend", `<p class="ec-review__thanks">Merci ${esc(body.name.trim())}&nbsp;! Ton avis est bien arrivé.</p>`);
    } catch (err) {
      rvMsg.textContent = `Oups, ton avis n'est pas parti (${err.message}). Réessaie dans un instant.`;
    } finally { btn.disabled = false; }
  });
  $("#ecBack")?.addEventListener("click", () => { $$(".ec-review__thanks").forEach((n) => n.remove()); });
})();
