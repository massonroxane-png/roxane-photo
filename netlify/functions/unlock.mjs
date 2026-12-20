/* POST /api/unlock { id, code } — vérifie le code d'une galerie côté serveur.
   Bon code  → liens temporaires (2 h) vers les aperçus et les fichiers en pleine qualité.
   401 = mauvais code · 404 = galerie inconnue · 410 = expirée · 429 = trop d'essais */
import { gimgUrl } from "../lib/r2.mjs";
import { timingSafeEqual } from "node:crypto";
import { json, readIndex, isExpired, presign, previewKey, fullKey, hashCode, r2Ready } from "../lib/r2.mjs";

// Frein contre les essais en série (par adresse IP, le temps que la fonction reste chaude)
const tries = new Map();
const WINDOW = 15 * 60 * 1000, MAX_FAILS = 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  if (!r2Ready()) return json({ error: "Stockage non configuré" }, 503);
  const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "?";
  const now = Date.now();
  const t = tries.get(ip);
  if (t && now - t.first < WINDOW && t.fails >= MAX_FAILS) return json({ error: "Trop d'essais" }, 429);

  let body;
  try { body = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  const id = String(body?.id || ""), code = String(body?.code || "");
  if (!id || !code || code.length > 80) return json({ error: "Requête invalide" }, 400);

  try {
    const { galleries } = await readIndex();
    const g = galleries.find((x) => x.id === id);
    if (!g) return json({ error: "Galerie introuvable" }, 404);
    if (isExpired(g)) return json({ error: "Galerie expirée" }, 410);

    const a = Buffer.from(hashCode(code, g.salt)), b = Buffer.from(g.codeHash || "");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      const cur = t && now - t.first < WINDOW ? t : { first: now, fails: 0 };
      cur.fails++; tries.set(ip, cur);
      await sleep(900);
      return json({ error: "Mauvais code" }, 401);
    }
    tries.delete(ip);
    const TTL = 2 * 3600;
    return json({
      title: g.title, expires: g.expires || null, allowAll: g.allowAll !== false, hdLink: g.hdLink || null,
      photos: g.photos.map((p) => ({
        name: p.name,
        preview: gimgUrl(g.id, p.name), // via le cache Netlify (voir gimg.mjs)
        full: presign({ key: fullKey(g.id, p.name), expires: TTL,
          query: { "response-content-disposition": `attachment; filename="${p.name}"` } }),
      })),
    });
  } catch (e) {
    console.error(e);
    return json({ error: "Erreur du stockage" }, 502);
  }
};

export const config = { path: "/api/unlock" };
