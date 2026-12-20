/* =========================================================================
   ADMINISTRATION DES GALERIES (admin-galeries.html)
   Parle à /api/admin (fonction Netlify). Les photos partent directement vers le
   stockage avec des liens de dépôt signés : la taille des fichiers n'est pas limitée.
   ========================================================================= */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const KEY = "rx-admin-pwd";
  let pwd = "";
  try { pwd = sessionStorage.getItem(KEY) || ""; } catch (_) {}

  async function api(action, data = {}) {
    const r = await fetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json", "x-admin-password": pwd },
      body: JSON.stringify({ action, ...data }),
    });
    let out = null; try { out = await r.json(); } catch (_) {}
    if (!r.ok) throw Object.assign(new Error(out?.error || `Erreur ${r.status}`), { status: r.status });
    return out;
  }

  /* ---------- utilitaires ---------- */
  const localISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return localISO(d); };
  const fmtDate = (iso) => iso ? new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "sans date";
  const fmtSize = (b) => b >= 1e9 ? (b / 1e9).toFixed(2) + " Go" : b >= 1e6 ? (b / 1e6).toFixed(0) + " Mo" : Math.max(1, Math.round(b / 1e3)) + " Ko";
  const genCode = (title = "") => {
    const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; const r = crypto.getRandomValues(new Uint8Array(5));
    const w = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim().split(" ").pop() || "galerie";
    return `${w.slice(0, 10)}-${[...r].map((x) => a[x % a.length]).join("")}`;
  };
  function confirmBox(text) {
    return new Promise((res) => {
      const box = $("#confirm"); $("#confirmText").textContent = text; box.hidden = false;
      const done = (v) => { box.hidden = true; $("#confirmYes").onclick = $("#confirmNo").onclick = null; res(v); };
      $("#confirmYes").onclick = () => done(true); $("#confirmNo").onclick = () => done(false);
    });
  }

  /* ---------- connexion ---------- */
  async function enter() {
    try {
      await refresh();
      // une fois par session : autorise ce site à déposer les photos dans le stockage
      try {
        if (!sessionStorage.getItem("rx-cors")) {
          const c = await api("setup");
          if (c.ok) sessionStorage.setItem("rx-cors", "1");
          else $("#listMsg").textContent = `Attention : le stockage n'a pas accepté l'autorisation de dépôt (${c.status}). Les photos risquent de ne pas partir. Envoie ce message à Claude : ${c.detail}`;
        }
      } catch (e) { $("#listMsg").textContent = "Attention : réglage du stockage impossible (" + e.message + ")."; }
      $("#login").hidden = true; $("#app").hidden = false; $("#logout").hidden = false;
      let tab = "galeries"; try { tab = sessionStorage.getItem("rx-admin-tab") || tab; } catch (_) {}
      showTab(tab); if (tab !== "avis") loadReviews();
      try { sessionStorage.setItem(KEY, pwd); } catch (_) {}
    } catch (e) {
      $("#loginMsg").textContent = e.status === 401 ? "Mot de passe incorrect." : e.message;
      pwd = ""; try { sessionStorage.removeItem(KEY); } catch (_) {}
    }
  }
  $("#loginForm").addEventListener("submit", (e) => { e.preventDefault(); pwd = $("#pwd").value; $("#loginMsg").textContent = "Connexion…"; enter(); });
  $("#logout").addEventListener("click", () => { try { sessionStorage.removeItem(KEY); } catch (_) {} location.reload(); });

  /* ---------- liste ---------- */
  let galleries = [];
  async function refresh() {
    galleries = await api("list");
    const list = $("#list");
    $("#listMsg").textContent = galleries.length ? "" : "Aucune galerie pour l'instant. Crée la première avec « + Nouvelle galerie ».";
    list.innerHTML = galleries.map((g) => `
      <article class="adm-item${g.expired ? " is-expired" : ""}">
        <div class="adm-item__img">${g.coverUrl ? `<img src="${esc(g.coverUrl)}" alt="" loading="lazy" />` : "<span>Pas encore de photo</span>"}</div>
        <div class="adm-item__body">
          <h3>${esc(g.title)}</h3>
          <p>${g.count} photo${g.count > 1 ? "s" : ""} · ${fmtSize(g.size)}</p>
          <p class="${g.expired ? "adm-red" : ""}">${g.expired ? "Expirée le " : "Jusqu'au "}${fmtDate(g.expires)}</p>
          <button type="button" class="btn btn--accent btn--sm" data-open="${esc(g.id)}">Gérer / ajouter des photos</button>
        </div>
      </article>`).join("");
  }
  $("#list").addEventListener("click", (e) => { const b = e.target.closest("[data-open]"); if (b) openPanel(b.dataset.open); });

  /* ---------- création ---------- */
  const cForm = $("#createForm");
  $("#newBtn").addEventListener("click", () => {
    cForm.hidden = false; cForm.reset(); $("#cExp").value = plusDays(60); $("#cCode").value = genCode(); $("#cMsg").textContent = ""; $("#cTitle").focus();
  });
  $("#cTitle").addEventListener("change", () => { if (/^galerie-/.test($("#cCode").value)) $("#cCode").value = genCode($("#cTitle").value); });
  $("#cGen").addEventListener("click", () => { $("#cCode").value = genCode($("#cTitle").value); });
  $("#cCancel").addEventListener("click", () => { cForm.hidden = true; });
  cForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = $("#cCode").value.trim();
    $("#cMsg").textContent = "Création…";
    try {
      const g = await api("create", { title: $("#cTitle").value, code, expires: $("#cExp").value, allowAll: $("#cAll").checked, hdLink: $("#cHd").value.trim() });
      cForm.hidden = true; await refresh(); openPanel(g.id, code);
    } catch (err) { $("#cMsg").textContent = err.message; }
  });

  /* ---------- panneau d'une galerie ---------- */
  let cur = null;
  async function openPanel(id, newCode) {
    cur = galleries.find((g) => g.id === id); if (!cur) return;
    $("#pTitle").textContent = cur.title;
    const pc = $("#pCode");
    if (newCode) {
      pc.hidden = false;
      pc.innerHTML = `Code à envoyer à ton client : <strong>${esc(newCode)}</strong> <button type="button" class="adm-mini" id="copyCode">Copier</button>`;
      $("#copyCode").onclick = async () => { try { await navigator.clipboard.writeText(newCode); $("#copyCode").textContent = "Copié"; } catch (_) { $("#copyCode").textContent = "Sélectionne le code"; } };
    } else pc.hidden = true;
    $("#eTitle").value = cur.title; $("#eExp").value = cur.expires || ""; $("#eAll").checked = cur.allowAll !== false; $("#eHd").value = cur.hdLink || ""; $("#eCode").value = ""; $("#eMsg").textContent = "";
    $("#upMsg").textContent = ""; $("#prog").hidden = true;
    $("#panel").hidden = false;
    loadThumbs();
  }
  async function loadThumbs() {
    const t = $("#thumbs"); t.innerHTML = "<p class='adm-note'>Chargement…</p>";
    try {
      const ps = await api("photos", { id: cur.id });
      $("#pCount").textContent = `(${ps.length})`;
      t.innerHTML = ps.length ? ps.map((p) => `
        <figure class="adm-thumb${p.name === cur.cover ? " is-cover" : ""}">
          <img src="${esc(p.preview)}" alt="" loading="lazy" />
          <figcaption><button type="button" title="Image de garde" data-cover="${esc(p.name)}">★</button><span>${esc(p.name)}</span><button type="button" title="Retirer" data-rm="${esc(p.name)}">×</button></figcaption>
        </figure>`).join("") : "<p class='adm-note'>Aucune photo pour l'instant.</p>";
    } catch (e) { t.innerHTML = `<p class="adm-msg">${esc(e.message)}</p>`; }
  }
  const closePanel = () => { if (busy) return; $("#panel").hidden = true; refresh().catch(() => {}); };
  $("#pClose").addEventListener("click", closePanel);

  $("#thumbs").addEventListener("click", async (e) => {
    const c = e.target.closest("[data-cover]"), r = e.target.closest("[data-rm]");
    try {
      if (c) { cur = { ...cur, ...(await api("update", { id: cur.id, cover: c.dataset.cover })) }; loadThumbs(); }
      if (r && await confirmBox(`Retirer la photo « ${r.dataset.rm} » de la galerie ?`)) { await api("remove-photo", { id: cur.id, name: r.dataset.rm }); loadThumbs(); }
    } catch (err) { $("#upMsg").textContent = err.message; }
  });

  $("#editForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = { id: cur.id, title: $("#eTitle").value, expires: $("#eExp").value, allowAll: $("#eAll").checked, hdLink: $("#eHd").value.trim() };
    const code = $("#eCode").value.trim(); if (code) data.code = code;
    try {
      cur = { ...cur, ...(await api("update", data)) };
      $("#pTitle").textContent = cur.title;
      $("#eMsg").textContent = code ? `Enregistré. Nouveau code : ${code}` : "Enregistré.";
      $("#eCode").value = "";
    } catch (err) { $("#eMsg").textContent = err.message; }
  });

  $("#pDelete").addEventListener("click", async () => {
    if (!await confirmBox(`Supprimer définitivement « ${cur.title} » et toutes ses photos ? Cette action est irréversible.`)) return;
    try { await api("delete", { id: cur.id }); $("#panel").hidden = true; await refresh(); }
    catch (err) { $("#upMsg").textContent = err.message; }
  });

  /* ---------- dépôt des photos ---------- */
  let busy = false;
  const drop = $("#drop");
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("is-over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("is-over"); }));
  drop.addEventListener("drop", (e) => upload([...e.dataTransfer.files]));
  $("#files").addEventListener("change", (e) => { upload([...e.target.files]); e.target.value = ""; });
  addEventListener("beforeunload", (e) => { if (busy) { e.preventDefault(); e.returnValue = ""; } });

  // aperçu léger (1400 px de côté max) fabriqué dans le navigateur
  async function makePreview(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("aperçu"))), "image/jpeg", 0.8));
  }
  async function put(url, blob, type) {
    const r = await fetch(url, { method: "PUT", body: blob, headers: { "content-type": type } });
    if (!r.ok) throw new Error(`dépôt refusé (${r.status})`);
  }

  async function upload(files) {
    files = files.filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
    if (!files.length || busy || !cur) { if (!files.length) $("#upMsg").textContent = "Formats acceptés : JPEG, PNG ou WebP."; return; }
    busy = true; $("#prog").hidden = false;
    const total = files.length, bytes = files.reduce((s, f) => s + f.size, 0);
    let done = 0, sent = 0, failed = [];
    const bar = $("#progBar"), msg = $("#upMsg");
    const show = () => { bar.style.width = `${Math.round((sent / bytes) * 100)}%`; msg.textContent = `Envoi : ${done} / ${total} photos (${fmtSize(sent)} sur ${fmtSize(bytes)})… Garde cette page ouverte.`; };
    show();
    for (let i = 0; i < files.length; i += 10) {
      const batch = files.slice(i, i + 10);
      let links;
      try { links = await api("sign", { id: cur.id, files: batch.map((f) => ({ name: f.name })) }); }
      catch (e) { failed.push(...batch.map((f) => f.name)); continue; }
      const ok = [];
      let next = 0;
      const worker = async () => {
        while (next < batch.length) {
          const j = next++, f = batch[j], l = links[j];
          try {
            const prev = await makePreview(f);
            // avec un lien HD, les originaux sont sur Drive/SwissTransfer : on n'envoie que la version web (bien plus rapide)
            if (!cur.hdLink) await put(l.full, f, f.type);
            await put(l.preview, prev, "image/jpeg");
            ok.push({ name: l.name, size: f.size });
          } catch (e) { failed.push(f.name); }
          done++; sent += f.size; show();
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (ok.length) { try { cur = { ...cur, ...(await api("add", { id: cur.id, photos: ok })) }; } catch (e) { failed.push(...ok.map((p) => p.name)); } }
    }
    busy = false;
    bar.style.width = "100%";
    msg.textContent = failed.length
      ? `Terminé, mais ${failed.length} photo(s) n'ont pas pu partir : ${failed.slice(0, 5).join(", ")}${failed.length > 5 ? "…" : ""}. Redépose-les.`
      : `Terminé : ${total} photo${total > 1 ? "s" : ""} en ligne.`;
    loadThumbs();
  }


  /* =====================================================================
     ONGLETS
     ===================================================================== */
  const loaded = {};
  document.querySelectorAll(".adm-tabs [data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  function showTab(tab) {
    document.querySelectorAll(".adm-tabs [data-tab]").forEach((b) => { b.classList.toggle("is-on", b.dataset.tab === tab); b.setAttribute("aria-selected", b.dataset.tab === tab); });
    document.querySelectorAll("[data-pane]").forEach((p) => { p.hidden = p.dataset.pane !== tab; });
    if (tab === "portfolio" && !loaded.pf) { loaded.pf = true; loadPortfolio(); }
    if (tab === "avis") loadReviews();
    try { sessionStorage.setItem("rx-admin-tab", tab); } catch (_) {}
  }

  // image redimensionnée dans le navigateur (photos du site : pas besoin de la pleine résolution)
  async function resized(fileOrBlob, max, q = 0.88) {
    const bmp = await createImageBitmap(fileOrBlob, { imageOrientation: "from-image" });
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("image illisible"))), "image/jpeg", q));
  }

  /* =====================================================================
     PORTFOLIO
     ===================================================================== */
  const DEFAULT_CATS = ((window.SITE && SITE.series) || []).map(({ id, label, kicker, desc }) => ({ id, label, kicker: kicker || "", desc: desc || "" }));
  const cats = () => pf.categories || DEFAULT_CATS;
  const catIds = () => [...new Set([...cats().map((c) => c.id), ...Object.keys(pf.series).filter((k) => (pf.series[k] || []).length)])];
  const catLabel = (id) => cats().find((c) => c.id === id)?.label || id;
  let pf = { initialized: false, series: {} };
  let pfBusy = false;
  async function loadPortfolio() {
    $("#pfMsg").textContent = "Chargement…";
    try { pf = await api("pf-list"); $("#pfMsg").textContent = ""; renderPortfolio(); }
    catch (e) { $("#pfMsg").textContent = e.message; }
  }
  const HOME_LABELS = { hero: "Photo d'ouverture", exp1: "Le shooting", exp2: "Tu choisis tes préférées", exp3: "Je retouche, tu reçois" };
  const HOME_SUB = { hero: "Grande photo avec « ROXANE », en haut de l'accueil", exp1: "L'expérience · étape 1", exp2: "L'expérience · étape 2", exp3: "L'expérience · étape 3" };
  function renderHome() {
    $("#pfHome").hidden = !pf.initialized;
    $("#pfHomeSlots").innerHTML = Object.keys(HOME_LABELS).map((slot) => {
      const h = pf.home?.[slot];
      const autoList = pf.series.portrait || [], i = { exp1: 1, exp2: 4, exp3: 0 }[slot];
      const auto = slot === "hero" ? { url: (window.SITE && SITE.hero && SITE.hero.image) || "" } : autoList.length ? autoList[i % autoList.length] : null;
      const url = h ? h.url : auto?.url;
      return `<button type="button" class="adm-home__slot${slot === "hero" ? " adm-home__slot--hero" : ""}" data-slot="${slot}">
        <span class="adm-home__img">${url ? `<img src="${esc(url)}" alt="" />` : ""}${h ? "" : "<em>D'origine</em>"}</span>
        <span class="adm-home__lbl"><small>${esc(HOME_SUB[slot])}</small>${esc(HOME_LABELS[slot])}</span>
        <span class="adm-home__chg">Changer</span>
      </button>`;
    }).join("");
  }
  let pickSlot = null;
  $("#pfHomeSlots").addEventListener("click", (e) => {
    const b = e.target.closest("[data-slot]"); if (!b) return;
    pickSlot = b.dataset.slot;
    $("#pickTitle").textContent = HOME_LABELS[pickSlot];
    $("#pickMsg").textContent = "";
    $("#pickHint").textContent = pickSlot === "hero" ? "Choisis de préférence une photo horizontale, en bonne qualité : elle remplit tout l'écran." : "";
    const ids = catIds().filter((id) => (pf.series[id] || []).length);
    $("#pickList").innerHTML = ids.map((id) => `
      <h3 class="adm-h3">${esc(catLabel(id))}</h3>
      <div class="adm-thumbs">${pf.series[id].map((p) => `
        <button type="button" class="adm-pick${pf.home?.[pickSlot]?.key === p.key ? " is-on" : ""}" data-key="${esc(p.key)}"><img src="${esc(p.url)}" alt="" loading="lazy" /></button>`).join("")}</div>`).join("")
      || "<p class='adm-note'>Ajoute d'abord des photos dans ton portfolio.</p>";
    $("#picker").hidden = false;
  });
  async function setHome(key) {
    try { pf = await api("pf-home", { slot: pickSlot, key }); $("#picker").hidden = true; renderPortfolio(); $("#pfMsg").textContent = "Photo de l'accueil changée. Visible sur le site d'ici 5 minutes."; }
    catch (err) { $("#pfMsg").textContent = err.message; $("#picker").hidden = true; }
  }
  $("#pickList").addEventListener("click", (e) => { const b = e.target.closest("[data-key]"); if (b) setHome(b.dataset.key); });
  $("#pickAuto").addEventListener("click", () => setHome(null));
  $("#pickFile").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    $("#pickMsg").textContent = "Envoi de la photo…";
    try {
      const { key, put: url } = await api("pf-home-sign");
      await put(url, await resized(f, pickSlot === "hero" ? 2400 : 1800, 0.85), "image/jpeg");
      await setHome(key);
    } catch (err) { $("#pickMsg").textContent = err.message; }
  });
  $("#pickClose").addEventListener("click", () => { $("#picker").hidden = true; });

  function renderPortfolio() {
    renderHome();
    $("#pfInit").hidden = pf.initialized; $("#pfHelp").hidden = !pf.initialized; $("#pfReplaceRow").hidden = !pf.initialized;
    $("#pfCatsHead").hidden = $("#pfCatsNote").hidden = !pf.initialized;
    const ids = catIds(), n = cats().length;
    $("#pfSeries").innerHTML = !pf.initialized ? "" : ids.map((id) => {
      const label = catLabel(id), ci = cats().findIndex((c) => c.id === id);
      const list = pf.series[id] || [];
      return `<section class="adm-serie" data-serie="${esc(id)}">
        <div class="adm-serie__head">
          <h2 class="adm-h2">${esc(label)} <small>${list.length} photo${list.length > 1 ? "s" : ""}</small></h2>
          ${ci < 0 ? "" : `<div class="adm-row">
            <button type="button" class="adm-mini" data-cat="up" ${ci === 0 ? "disabled" : ""} title="Monter">↑</button>
            <button type="button" class="adm-mini" data-cat="down" ${ci === n - 1 ? "disabled" : ""} title="Descendre">↓</button>
            <button type="button" class="adm-mini" data-cat="edit">Modifier</button>
            <button type="button" class="adm-mini adm-mini--danger" data-cat="delete">Supprimer</button>
          </div>`}
        </div>
        <div class="adm-thumbs">${list.map((p, i) => `
          <figure class="adm-thumb${i === 0 ? " is-cover" : ""}">
            <img src="${esc(p.url)}" alt="" loading="lazy" />
            <figcaption>
              <button type="button" title="Photo de couverture" data-pf="cover" data-i="${i}">★</button>
              <button type="button" title="Plus tôt" data-pf="left" data-i="${i}" ${i === 0 ? "disabled" : ""}>‹</button>
              <button type="button" title="Plus tard" data-pf="right" data-i="${i}" ${i === list.length - 1 ? "disabled" : ""}>›</button>
              <button type="button" title="Retirer" data-pf="rm" data-i="${i}">×</button>
            </figcaption>
          </figure>`).join("")}
          <label class="adm-drop adm-drop--mini"><input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden data-pf-files /><strong>+ Ajouter</strong><span>glisse ou clique</span></label>
        </div>
      </section>`;
    }).join("");
  }
  const pfSeriesEl = $("#pfSeries");

  /* ----- catégories ----- */
  let catEdit = null; // id en cours de modification (null = nouvelle)
  const slug = (t) => t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "categorie";
  async function saveCats(list, okMsg) {
    pf = await api("pf-cats", { categories: list }); renderPortfolio(); $("#pfMsg").textContent = okMsg;
  }
  function openCatForm(id) {
    catEdit = id; const c = id ? cats().find((x) => x.id === id) : null;
    $("#pfCatFormTitle").textContent = c ? `Modifier « ${c.label} »` : "Nouvelle catégorie";
    $("#pfCatLabel").value = c?.label || ""; $("#pfCatKicker").value = c?.kicker || ""; $("#pfCatDesc").value = c?.desc || ""; $("#pfCatMsg").textContent = "";
    const f = $("#pfCatForm"); f.hidden = false; f.scrollIntoView({ block: "center" }); $("#pfCatLabel").focus();
  }
  $("#pfCatNew").addEventListener("click", () => openCatForm(null));
  $("#pfCatCancel").addEventListener("click", () => { $("#pfCatForm").hidden = true; });
  $("#pfCatForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = { label: $("#pfCatLabel").value.trim(), kicker: $("#pfCatKicker").value.trim(), desc: $("#pfCatDesc").value.trim() };
    const list = cats().map((c) => ({ ...c }));
    if (catEdit) Object.assign(list.find((c) => c.id === catEdit), data);
    else {
      let id = slug(data.label), k = 2; while (list.some((c) => c.id === id) || (pf.series[id] || []).length) id = `${slug(data.label)}-${k++}`;
      list.push({ id, ...data });
    }
    try { await saveCats(list, catEdit ? "Catégorie modifiée." : `Catégorie « ${data.label} » créée : ajoute-lui des photos.`); $("#pfCatForm").hidden = true; }
    catch (err) { $("#pfCatMsg").textContent = err.message; }
  });
  pfSeriesEl.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cat]"); if (!b) return;
    const id = b.closest("[data-serie]").dataset.serie, list = cats().map((c) => ({ ...c })), i = list.findIndex((c) => c.id === id);
    try {
      if (b.dataset.cat === "edit") return openCatForm(id);
      if (b.dataset.cat === "delete") {
        const nb = (pf.series[id] || []).length;
        if (!await confirmBox(`Supprimer la catégorie « ${list[i].label} »${nb ? ` et ses ${nb} photo${nb > 1 ? "s" : ""}` : ""} ? Cette action est irréversible.`)) return;
        if (!pf.categories) await api("pf-cats", { categories: list }); // enregistre d'abord la liste actuelle
        pf = await api("pf-cat-delete", { serie: id }); renderPortfolio(); $("#pfMsg").textContent = "Catégorie supprimée.";
        return;
      }
      const j = b.dataset.cat === "up" ? i - 1 : i + 1;
      [list[i], list[j]] = [list[j], list[i]];
      await saveCats(list, "Ordre des catégories enregistré.");
    } catch (err) { $("#pfMsg").textContent = err.message; }
  });
  pfSeriesEl.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-pf]"); if (!b || pfBusy) return;
    const serie = b.closest("[data-serie]").dataset.serie, i = +b.dataset.i;
    const keys = (pf.series[serie] || []).map((p) => p.key);
    try {
      if (b.dataset.pf === "rm") {
        if (!await confirmBox("Retirer cette photo du portfolio ?")) return;
        pf = await api("pf-remove", { serie, key: keys[i] });
      } else {
        const k = keys.splice(i, 1)[0];
        keys.splice(b.dataset.pf === "cover" ? 0 : b.dataset.pf === "left" ? i - 1 : i + 1, 0, k);
        pf = await api("pf-order", { serie, keys });
      }
      renderPortfolio(); $("#pfMsg").textContent = "Enregistré. Visible sur le site d'ici 5 minutes.";
    } catch (err) { $("#pfMsg").textContent = err.message; }
  });
  pfSeriesEl.addEventListener("change", (e) => {
    if (!e.target.matches("[data-pf-files]")) return;
    pfUpload(e.target.closest("[data-serie]").dataset.serie, [...e.target.files]); e.target.value = "";
  });
  ["dragenter", "dragover"].forEach((t) => pfSeriesEl.addEventListener(t, (e) => { const d = e.target.closest(".adm-drop"); if (d) { e.preventDefault(); d.classList.add("is-over"); } }));
  ["dragleave", "drop"].forEach((t) => pfSeriesEl.addEventListener(t, (e) => { const d = e.target.closest(".adm-drop"); if (d) { e.preventDefault(); d.classList.remove("is-over"); } }));
  pfSeriesEl.addEventListener("drop", (e) => { const d = e.target.closest(".adm-drop"); if (d) pfUpload(d.closest("[data-serie]").dataset.serie, [...e.dataTransfer.files]); });

  // dépose des images (fichiers ou blobs nommés) dans une série
  async function pfUpload(serie, files, { init = false, quiet = false } = {}) {
    files = files.filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
    if (!files.length) { if (!quiet) $("#pfMsg").textContent = "Formats acceptés : JPEG, PNG ou WebP."; return 0; }
    pfBusy = true; let ok = 0;
    try {
      for (let i = 0; i < files.length; i += 10) {
        const batch = files.slice(i, i + 10);
        const links = await api("pf-sign", { serie, files: batch.map((f) => ({ name: f.name })) });
        const items = [];
        for (let j = 0; j < batch.length; j++) {
          if (!quiet) $("#pfMsg").textContent = `Envoi : ${i + j + 1} / ${files.length}… Garde cette page ouverte.`;
          try { await put(links[j].put, await resized(batch[j], 2000, 0.85), "image/jpeg"); items.push({ key: links[j].key }); ok++; } catch (_) {}
        }
        if (items.length) pf = await api("pf-add", { serie, items, init });
      }
      if (!quiet) $("#pfMsg").textContent = ok === files.length ? `Terminé : ${ok} photo${ok > 1 ? "s" : ""} ajoutée${ok > 1 ? "s" : ""}.` : `${ok} sur ${files.length} photos envoyées, redépose les autres.`;
    } catch (err) { $("#pfMsg").textContent = err.message; }
    pfBusy = false; renderPortfolio(); return ok;
  }

  $("#pfImport").addEventListener("click", () => importFromSite($("#pfInitMsg")));
  $("#pfReplace").addEventListener("click", async () => {
    if (pfBusy) return;
    if (!await confirmBox("Remplacer le portfolio de l'admin par les photos rangées dans les fichiers du site ? Les photos actuelles de l'admin seront effacées.")) return;
    const m = $("#pfMsg");
    try { m.textContent = "Effacement de l'ancienne version…"; pf = await api("pf-reset"); renderPortfolio(); await importFromSite(m); }
    catch (err) { m.textContent = err.message; }
  });
  async function importFromSite(m) {
    m.textContent = "Lecture des photos du site…";
    try {
      const manifest = await (await fetch("data/photos.json", { cache: "no-cache" })).json();
      const ids = Object.keys(manifest).filter((k) => Array.isArray(manifest[k]));
      const total = ids.reduce((n, k) => n + manifest[k].length, 0); let done = 0;
      for (const id of ids) {
        const blobs = [];
        for (const path of manifest[id]) {
          m.textContent = `Import : ${++done} / ${total} photos… Garde cette page ouverte.`;
          const r = await fetch(path); if (!r.ok) continue;
          const blob = await r.blob();
          blobs.push(new File([blob], path.split("/").pop(), { type: blob.type || "image/jpeg" }));
        }
        if (blobs.length) await pfUpload(id, blobs, { quiet: true });
      }
      pf = await api("pf-init"); m.textContent = ""; renderPortfolio();
      if (m.id === "pfMsg") m.textContent = "";
      $("#pfMsg").textContent = `Import terminé (${total} photos). Ton portfolio se gère maintenant ici.`;
    } catch (err) { m.textContent = "Import impossible : " + err.message; }
  }
  $("#pfEmpty").addEventListener("click", async () => {
    if (!await confirmBox("Commencer avec un portfolio vide ? Le site n'affichera plus que les photos que tu ajouteras ici.")) return;
    try { pf = await api("pf-init"); renderPortfolio(); } catch (err) { $("#pfInitMsg").textContent = err.message; }
  });

  /* =====================================================================
     AVIS
     ===================================================================== */
  let reviews = [];
  const fmtDay = (iso) => { try { return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }); } catch (_) { return ""; } };
  async function loadReviews() {
    try { reviews = await api("rv-list"); renderReviews(); } catch (e) { $("#rvMsg").textContent = e.message; }
  }
  function badge() {
    const n = reviews.filter((r) => r.status === "pending").length;
    $("#rvBadge").hidden = !n; $("#rvBadge").textContent = n;
  }
  function renderReviews() {
    badge();
    $("#rvMsg").textContent = reviews.length ? "" : "Aucun avis pour l'instant.";
    const sorted = [...reviews].sort((a, b) => (b.status === "pending") - (a.status === "pending"));
    $("#rvList").innerHTML = sorted.map((r) => `
      <article class="adm-review${r.status === "pending" ? " is-pending" : ""}" data-rv="${esc(r.id)}">
        <div class="adm-review__img">${r.photo ? `<img src="${esc(r.photo)}" alt="" loading="lazy" />` : "<span>Sans photo</span>"}
          <label class="adm-review__chg">Changer<input type="file" accept="image/jpeg,image/png,image/webp" hidden data-rv-file /></label></div>
        <div class="adm-review__body">
          <p class="adm-review__status">${r.status === "pending" ? "En attente" : "Publié"} · ${r.source === "galerie" ? `depuis la galerie « ${esc(r.gallery || "")} »` : "ajouté par toi"} · ${fmtDay(r.created)}</p>
          <div class="adm-grid">
            <label class="field"><span>Prénom</span><input data-f="name" value="${esc(r.name)}" maxlength="60" /></label>
            <label class="field"><span>Séance</span><input data-f="session" value="${esc(r.session || "")}" maxlength="80" /></label>
            <label class="field"><span>Mots-clés</span><input data-f="tags" value="${esc((r.tags || []).join(", "))}" maxlength="80" placeholder="Portrait, Studio" /></label>
          </div>
          <label class="field"><span>Avis</span><textarea data-f="text" rows="3" maxlength="1500">${esc(r.text)}</textarea></label>
          <div class="adm-row">
            ${r.status === "pending" ? `<button type="button" class="btn btn--accent btn--sm" data-act="publish">Publier</button>` : `<button type="button" class="adm-mini" data-act="unpublish">Retirer du site</button>`}
            <button type="button" class="adm-mini" data-act="save">Enregistrer les modifications</button>
            <button type="button" class="adm-mini adm-mini--danger" data-act="delete">Supprimer</button>
          </div>
        </div>
      </article>`).join("");
  }
  const fieldsOf = (card) => Object.fromEntries([...card.querySelectorAll("[data-f]")].map((i) => [i.dataset.f, i.value]));
  $("#rvList").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const card = b.closest("[data-rv]"), id = card.dataset.rv;
    try {
      if (b.dataset.act === "delete") {
        if (!await confirmBox("Supprimer définitivement cet avis ?")) return;
        await api("rv-delete", { id }); reviews = reviews.filter((r) => r.id !== id);
      } else {
        const data = { id, ...fieldsOf(card) };
        if (b.dataset.act === "publish") data.status = "published";
        if (b.dataset.act === "unpublish") data.status = "pending";
        const r = await api("rv-update", data); reviews = reviews.map((x) => (x.id === id ? r : x));
      }
      renderReviews();
      $("#rvMsg").textContent = b.dataset.act === "publish" ? "Publié : visible sur le site d'ici 5 minutes." : "Enregistré.";
    } catch (err) { $("#rvMsg").textContent = err.message; }
  });
  $("#rvList").addEventListener("change", async (e) => {
    if (!e.target.matches("[data-rv-file]")) return;
    const f = e.target.files[0], id = e.target.closest("[data-rv]").dataset.rv; if (!f) return;
    try { $("#rvMsg").textContent = "Envoi de la photo…"; const { put: url } = await api("rv-photo", { id }); await put(url, await resized(f, 1400), "image/jpeg"); await loadReviews(); $("#rvMsg").textContent = "Photo changée."; }
    catch (err) { $("#rvMsg").textContent = err.message; }
  });
  const rvForm = $("#rvForm");
  $("#rvNew").addEventListener("click", () => { rvForm.hidden = false; rvForm.reset(); $("#rvFormMsg").textContent = ""; $("#rvName").focus(); });
  $("#rvCancel").addEventListener("click", () => { rvForm.hidden = true; });
  rvForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = $("#rvFile").files[0];
    $("#rvFormMsg").textContent = "Enregistrement…";
    try {
      const out = await api("rv-create", { name: $("#rvName").value, session: $("#rvSession").value, tags: $("#rvTags").value, text: $("#rvText").value, withPhoto: !!f });
      if (f && out.put) await put(out.put, await resized(f, 1400), "image/jpeg");
      rvForm.hidden = true; await loadReviews(); $("#rvMsg").textContent = "Avis publié : visible sur le site d'ici 5 minutes.";
    } catch (err) { $("#rvFormMsg").textContent = err.message; }
  });

  if (pwd) enter();
})();
