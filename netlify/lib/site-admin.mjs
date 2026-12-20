/* =========================================================================
   Administration du PORTFOLIO et des AVIS (appelé par /api/admin, actions pf-* et rv-*).
   Portfolio : portfolio.json + photos web dans p/<série>/…
   Avis      : reviews.json + une photo par avis dans r/<id>.jpg
   ========================================================================= */
import {
  deletePrefix, json, presign, r2Request, readPortfolio, readReviews, writeJSON, PORTFOLIO_KEY, REVIEWS_KEY,
  imgUrl, safeName, SERIE_RE, randId,
} from "./r2.mjs";

const clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanText = (v, max) => String(v ?? "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
const cleanTags = (v) => (Array.isArray(v) ? v : String(v ?? "").split(","))
  .map((t) => clean(t, 24)).filter(Boolean).slice(0, 3);
const err = (msg, status = 400) => Object.assign(new Error(msg), { status });

const HOME_SLOTS = ["hero", "exp1", "exp2", "exp3"];
const pfView = (pf) => ({
  initialized: !!pf.initialized,
  categories: Array.isArray(pf.categories) ? pf.categories : null,
  home: Object.fromEntries(HOME_SLOTS.map((s) => [s, pf.home?.[s] ? { key: pf.home[s], url: imgUrl(pf.home[s]) } : null])),
  series: Object.fromEntries(Object.entries(pf.series).map(([s, list]) => [s, list.map((p) => ({ key: p.key, url: imgUrl(p.key) }))])),
});
export const reviewView = (r, admin = false) => ({
  id: r.id, name: r.name, session: r.session, text: r.text, tags: r.tags || [],
  photo: r.photo ? imgUrl(r.photo) : null,
  ...(admin ? { status: r.status, created: r.created, source: r.source, gallery: r.galleryTitle || null } : {}),
});

export async function handleSite(b) {
  switch (b.action) {
    /* ---------- PORTFOLIO ---------- */
    case "pf-list":
      return json(pfView(await readPortfolio()));

    case "pf-sign": { // liens de dépôt pour de nouvelles photos d'une série
      if (!SERIE_RE.test(b.serie || "")) throw err("Série invalide");
      const files = Array.isArray(b.files) ? b.files.slice(0, 20) : [];
      return json(files.map((f) => {
        const key = `p/${b.serie}/${randId(6)}-${safeName(f.name).replace(/\.[^.]+$/, "")}.jpg`;
        return { key, put: presign({ method: "PUT", key, expires: 3600 }) };
      }));
    }

    case "pf-add": {
      if (!SERIE_RE.test(b.serie || "")) throw err("Série invalide");
      const pf = await readPortfolio();
      const list = pf.series[b.serie] || (pf.series[b.serie] = []);
      for (const it of Array.isArray(b.items) ? b.items : []) {
        const key = String(it.key || "");
        if (key.startsWith(`p/${b.serie}/`) && !list.some((p) => p.key === key)) list.push({ key });
      }
      if (b.init) pf.initialized = true;
      await writeJSON(PORTFOLIO_KEY, pf);
      return json(pfView(pf));
    }

    case "pf-order": { // nouvel ordre d'une série (la 1re photo = couverture)
      if (!SERIE_RE.test(b.serie || "")) throw err("Série invalide");
      const pf = await readPortfolio();
      const list = pf.series[b.serie] || [];
      const keys = Array.isArray(b.keys) ? b.keys.map(String) : [];
      if (keys.length !== list.length || !keys.every((k) => list.some((p) => p.key === k))) throw err("Ordre invalide, recharge la page");
      pf.series[b.serie] = keys.map((k) => list.find((p) => p.key === k));
      await writeJSON(PORTFOLIO_KEY, pf);
      return json(pfView(pf));
    }

    case "pf-remove": {
      if (!SERIE_RE.test(b.serie || "")) throw err("Série invalide");
      const pf = await readPortfolio();
      const key = String(b.key || "");
      if (!key.startsWith(`p/${b.serie}/`)) throw err("Photo invalide");
      await r2Request("DELETE", key);
      pf.series[b.serie] = (pf.series[b.serie] || []).filter((p) => p.key !== key);
      for (const s of Object.keys(pf.home || {})) if (pf.home[s] === key) pf.home[s] = null;
      await writeJSON(PORTFOLIO_KEY, pf);
      return json(pfView(pf));
    }

    case "pf-home-sign": { // dépôt d'une photo envoyée exprès pour l'accueil (hors portfolio)
      const key = `h/${randId(10)}.jpg`;
      return json({ key, put: presign({ method: "PUT", key, expires: 3600 }) });
    }

    case "pf-home": { // photo d'une étape de « L'expérience » sur l'accueil (null = automatique)
      if (!HOME_SLOTS.includes(b.slot)) throw err("Emplacement invalide");
      const pf = await readPortfolio();
      const key = b.key ? String(b.key) : null;
      const inPortfolio = (k) => Object.values(pf.series).some((l) => l.some((p) => p.key === k));
      if (key && !(key.startsWith("h/") || inPortfolio(key))) throw err("Photo introuvable dans le portfolio");
      const prev = pf.home?.[b.slot];
      pf.home = { ...(pf.home || {}), [b.slot]: key };
      // photo envoyée exprès pour l'accueil et plus utilisée nulle part : on la supprime
      if (prev && prev !== key && prev.startsWith("h/") && !Object.values(pf.home).includes(prev)) await r2Request("DELETE", prev);
      await writeJSON(PORTFOLIO_KEY, pf);
      return json(pfView(pf));
    }

    case "pf-cats": { // liste complète des catégories (nom, sous-titre, description), dans l'ordre
      const list = Array.isArray(b.categories) ? b.categories.slice(0, 20) : [];
      const cats = [], seen = new Set();
      for (const c of list) {
        const id = String(c.id || "");
        const label = clean(c.label, 40);
        if (!SERIE_RE.test(id) || !label || seen.has(id)) throw err("Catégorie invalide");
        seen.add(id);
        cats.push({ id, label, kicker: clean(c.kicker, 50), desc: clean(c.desc, 160) });
      }
      if (!cats.length) throw err("Garde au moins une catégorie");
      const pf = await readPortfolio();
      pf.categories = cats;
      await writeJSON(PORTFOLIO_KEY, pf);
      return json(pfView(pf));
    }

    case "pf-cat-delete": { // supprime une catégorie ET ses photos
      if (!SERIE_RE.test(b.serie || "")) throw err("Série invalide");
      const pf = await readPortfolio();
      if (!Array.isArray(pf.categories) || pf.categories.length < 2) throw err("Garde au moins une catégorie");
      const keys = new Set((pf.series[b.serie] || []).map((p) => p.key));
      await deletePrefix(`p/${b.serie}/`);
      delete pf.series[b.serie];
      pf.categories = pf.categories.filter((c) => c.id !== b.serie);
      for (const k of Object.keys(pf.home || {})) if (keys.has(pf.home[k])) pf.home[k] = null;
      await writeJSON(PORTFOLIO_KEY, pf);
      return json(pfView(pf));
    }

    case "pf-reset": { // efface le portfolio de l'admin (photos p/ comprises) pour le réimporter depuis le site
      const pf = await readPortfolio();
      await deletePrefix("p/");
      pf.series = {}; pf.initialized = false;
      for (const k of Object.keys(pf.home || {})) if (pf.home[k] && pf.home[k].startsWith("p/")) pf.home[k] = null;
      await writeJSON(PORTFOLIO_KEY, pf);
      return json(pfView(pf));
    }

    case "pf-init": { // passe le site sur le portfolio géré depuis l'admin
      const pf = await readPortfolio();
      pf.initialized = true;
      await writeJSON(PORTFOLIO_KEY, pf);
      return json(pfView(pf));
    }

    /* ---------- AVIS ---------- */
    case "rv-list": {
      const { reviews } = await readReviews();
      return json(reviews.map((r) => reviewView(r, true)));
    }

    case "rv-create": { // avis ajouté à la main (ex. reçu par message)
      const name = clean(b.name, 60), text = cleanText(b.text, 1500);
      if (!name || !text) throw err("Il faut au moins un prénom et un avis");
      const data = await readReviews();
      const id = randId(10);
      const r = { id, name, session: clean(b.session, 80), text, tags: cleanTags(b.tags), photo: b.withPhoto ? `r/${id}.jpg` : null,
        status: "published", source: "admin", created: new Date().toISOString() };
      data.reviews.unshift(r);
      await writeJSON(REVIEWS_KEY, data);
      return json({ review: reviewView(r, true), put: b.withPhoto ? presign({ method: "PUT", key: r.photo, expires: 3600 }) : null });
    }

    case "rv-photo": { // remplace la photo d'un avis
      const data = await readReviews();
      const r = data.reviews.find((x) => x.id === b.id);
      if (!r) throw err("Avis introuvable", 404);
      const old = r.photo;
      r.photo = `r/${r.id}-${randId(6)}.jpg`; // nouvelle clé : l'ancienne copie en cache n'est plus utilisée
      await writeJSON(REVIEWS_KEY, data);
      if (old) await r2Request("DELETE", old).then((x) => x.arrayBuffer()).catch(() => {});
      return json({ put: presign({ method: "PUT", key: r.photo, expires: 3600 }) });
    }

    case "rv-update": {
      const data = await readReviews();
      const r = data.reviews.find((x) => x.id === b.id);
      if (!r) throw err("Avis introuvable", 404);
      if (b.name != null) { const v = clean(b.name, 60); if (v) r.name = v; }
      if (b.session != null) r.session = clean(b.session, 80);
      if (b.text != null) { const v = cleanText(b.text, 1500); if (v) r.text = v; }
      if (b.tags != null) r.tags = cleanTags(b.tags);
      if (b.status === "published" || b.status === "pending") r.status = b.status;
      await writeJSON(REVIEWS_KEY, data);
      return json(reviewView(r, true));
    }

    case "rv-delete": {
      const data = await readReviews();
      const r = data.reviews.find((x) => x.id === b.id);
      if (!r) throw err("Avis introuvable", 404);
      if (r.photo) await r2Request("DELETE", r.photo);
      data.reviews = data.reviews.filter((x) => x.id !== b.id);
      await writeJSON(REVIEWS_KEY, data);
      return json({ ok: true });
    }

    default:
      throw err("Action inconnue");
  }
}
