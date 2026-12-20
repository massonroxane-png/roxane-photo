/* POST /api/admin — tout ce que fait la page d'administration (admin-galeries.html).
   Protégé par le mot de passe ADMIN_PASSWORD (variable d'environnement Netlify),
   envoyé dans l'en-tête « x-admin-password ».
   Actions galeries : setup · list · create · sign · add · update · photos · remove-photo · delete
   Actions portfolio (pf-*) et avis (rv-*) : voir netlify/lib/site-admin.mjs */
import { handleSite } from "../lib/site-admin.mjs";
import { HD_LINK_RE } from "../lib/r2.mjs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  json, readIndex, writeIndex, presign, r2Request, deletePrefix, r2Ready, setupCors,
  hashCode, safeName, fullKey, previewKey, isExpired,
} from "../lib/r2.mjs";

const env = (k) => (globalThis.Netlify?.env?.get?.(k) ?? process.env[k] ?? "").trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ID_RE = /^[a-z0-9-]{3,80}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function slug(s) {
  return String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "galerie";
}
const rand = (n) => { const a = "abcdefghjkmnpqrstuvwxyz23456789"; return [...randomBytes(n)].map((b) => a[b % a.length]).join(""); };

function checkPassword(req) {
  const expected = env("ADMIN_PASSWORD");
  const given = req.headers.get("x-admin-password") || "";
  if (expected.length < 8) return false;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const publicView = (g) => ({
  id: g.id, title: g.title, expires: g.expires || null, created: g.created, cover: g.cover || null,
  allowAll: g.allowAll !== false, hdLink: g.hdLink || null, expired: isExpired(g), count: g.photos.length,
  size: g.photos.reduce((s, p) => s + (p.size || 0), 0),
  coverUrl: g.photos.length ? presign({ key: previewKey(g.id, (g.photos.find((p) => p.name === g.cover) || g.photos[0]).name), expires: 3600 }) : null,
});

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  if (!checkPassword(req)) { await sleep(900); return json({ error: "Mot de passe incorrect" }, 401); }
  if (!r2Ready()) return json({ error: "Stockage non configuré : vérifie les variables STORAGE_… dans Netlify" }, 503);

  let b;
  try { b = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  try {
    if (/^(pf|rv)-/.test(String(b.action))) return await handleSite(b);
    const index = await readIndex();
    const find = () => {
      const g = index.galleries.find((x) => x.id === b.id);
      if (!g) throw Object.assign(new Error("Galerie introuvable"), { status: 404 });
      return g;
    };

    switch (b.action) {
      case "setup": { // autorise l'adresse du site à déposer les photos (fait automatiquement à la connexion)
        const origin = new URL(req.headers.get("origin") || req.url).origin;
        const origins = [...new Set([origin, env("URL"), env("DEPLOY_PRIME_URL")].filter((o) => /^https?:\/\//.test(o)).map((o) => new URL(o).origin))];
        return json({ ...(await setupCors(origins)), origins });
      }

      case "list":
        return json(index.galleries.map(publicView));

      case "create": {
        const title = String(b.title || "").trim().slice(0, 120);
        const code = String(b.code || "").trim();
        if (!title) return json({ error: "Donne un titre à la galerie" }, 400);
        if (code.length < 6) return json({ error: "Le code doit faire au moins 6 caractères" }, 400);
        if (b.expires && !DATE_RE.test(b.expires)) return json({ error: "Date d'expiration invalide" }, 400);
        let id; do { id = `${slug(title)}-${rand(4)}`; } while (index.galleries.some((x) => x.id === id));
        const salt = randomBytes(16).toString("hex");
        const g = { id, title, salt, codeHash: hashCode(code, salt), expires: b.expires || null, allowAll: b.allowAll !== false, hdLink: HD_LINK_RE.test(String(b.hdLink || "").trim()) ? String(b.hdLink).trim() : null, created: new Date().toISOString(), cover: null, photos: [] };
        index.galleries.unshift(g);
        await writeIndex(index);
        return json(publicView(g));
      }

      case "sign": { // liens de dépôt directs vers le stockage (1 h), un pour l'original et un pour l'aperçu
        const g = find();
        const files = Array.isArray(b.files) ? b.files.slice(0, 50) : [];
        return json(files.map((f) => {
          const name = safeName(f.name);
          return {
            name,
            full: presign({ method: "PUT", key: fullKey(g.id, name), expires: 3600 }),
            preview: presign({ method: "PUT", key: previewKey(g.id, name), expires: 3600 }),
          };
        }));
      }

      case "add": { // enregistre les photos déposées avec succès
        const g = find();
        const add = (Array.isArray(b.photos) ? b.photos : []).map((p) => ({ name: safeName(p.name), size: Math.max(0, +p.size || 0) }));
        for (const p of add) {
          const i = g.photos.findIndex((x) => x.name === p.name);
          if (i >= 0) g.photos[i] = p; else g.photos.push(p);
        }
        g.photos.sort((x, y) => x.name.localeCompare(y.name, "fr", { numeric: true }));
        if (!g.cover && g.photos.length) g.cover = g.photos[0].name;
        await writeIndex(index);
        return json(publicView(g));
      }

      case "update": {
        const g = find();
        if (b.title != null) { const t = String(b.title).trim().slice(0, 120); if (t) g.title = t; }
        if (b.expires !== undefined) {
          if (b.expires && !DATE_RE.test(b.expires)) return json({ error: "Date d'expiration invalide" }, 400);
          g.expires = b.expires || null;
        }
        if (typeof b.allowAll === "boolean") g.allowAll = b.allowAll;
        if (b.hdLink !== undefined) {
          const l = String(b.hdLink || "").trim();
          if (l && !HD_LINK_RE.test(l)) return json({ error: "Le lien HD doit commencer par https://" }, 400);
          g.hdLink = l || null;
        }
        if (b.code) {
          const code = String(b.code).trim();
          if (code.length < 6) return json({ error: "Le code doit faire au moins 6 caractères" }, 400);
          g.salt = randomBytes(16).toString("hex"); g.codeHash = hashCode(code, g.salt);
        }
        if (b.cover && g.photos.some((p) => p.name === b.cover)) g.cover = b.cover;
        await writeIndex(index);
        return json(publicView(g));
      }

      case "photos": { // aperçus d'une galerie pour l'administration (choix de l'image de garde, suppression)
        const g = find();
        return json(g.photos.map((p) => ({ name: p.name, size: p.size, preview: presign({ key: previewKey(g.id, p.name), expires: 3600 }) })));
      }

      case "remove-photo": {
        const g = find();
        const name = safeName(b.name);
        await r2Request("DELETE", fullKey(g.id, name));
        await r2Request("DELETE", previewKey(g.id, name));
        g.photos = g.photos.filter((p) => p.name !== name);
        if (g.cover === name) g.cover = g.photos[0]?.name || null;
        await writeIndex(index);
        return json(publicView(g));
      }

      case "delete": {
        const g = find();
        if (!ID_RE.test(g.id)) return json({ error: "Identifiant invalide" }, 400);
        const removed = await deletePrefix(`g/${g.id}/`);
        index.galleries = index.galleries.filter((x) => x.id !== g.id);
        await writeIndex(index);
        return json({ ok: true, removed });
      }

      default:
        return json({ error: "Action inconnue" }, 400);
    }
  } catch (e) {
    console.error(e);
    return json({ error: e.status ? e.message : "Erreur du stockage" }, e.status || 502);
  }
};

export const config = { path: "/api/admin" };
