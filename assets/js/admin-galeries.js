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
      const g = await api("create", { title: $("#cTitle").value, code, expires: $("#cExp").value, allowAll: $("#cAll").checked });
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
    $("#eTitle").value = cur.title; $("#eExp").value = cur.expires || ""; $("#eAll").checked = cur.allowAll !== false; $("#eCode").value = ""; $("#eMsg").textContent = "";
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
    const data = { id: cur.id, title: $("#eTitle").value, expires: $("#eExp").value, allowAll: $("#eAll").checked };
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

  // aperçu léger (2000 px de côté max) fabriqué dans le navigateur
  async function makePreview(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("aperçu"))), "image/jpeg", 0.82));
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
            await put(l.full, f, f.type);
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

  if (pwd) enter();
})();
