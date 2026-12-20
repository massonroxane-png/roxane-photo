/* POST /api/review { id, code, name, text, photo, consent } — un client laisse un avis depuis sa galerie.
   Le code de la galerie est revérifié. L'avis arrive « en attente » : Roxane le publie (ou non)
   depuis l'onglet Avis de l'administration. La photo choisie est copiée pour survivre à la galerie. */
import { timingSafeEqual } from "node:crypto";
import {
  json, readIndex, isExpired, hashCode, r2Ready, readReviews, writeJSON, REVIEWS_KEY,
  copyObject, previewKey, safeName, randId,
} from "../lib/r2.mjs";

const tries = new Map();
const WINDOW = 15 * 60 * 1000, MAX = 8;
const clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanText = (v, max) => String(v ?? "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  if (!r2Ready()) return json({ error: "Stockage non configuré" }, 503);
  const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "?";
  const now = Date.now(), t = tries.get(ip);
  if (t && now - t.first < WINDOW && t.n >= MAX) return json({ error: "Trop d'envois, réessaie plus tard" }, 429);
  tries.set(ip, t && now - t.first < WINDOW ? { ...t, n: t.n + 1 } : { first: now, n: 1 });

  let b;
  try { b = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  const name = clean(b?.name, 60), text = cleanText(b?.text, 1500), code = String(b?.code || "");
  if (!b?.consent) return json({ error: "Coche la case pour accepter la publication" }, 400);
  if (!name || text.length < 3) return json({ error: "Écris ton prénom et ton avis" }, 400);
  if (!code || code.length > 80) return json({ error: "Requête invalide" }, 400);

  try {
    const { galleries } = await readIndex();
    const g = galleries.find((x) => x.id === b.id);
    if (!g || isExpired(g)) return json({ error: "Galerie introuvable" }, 404);
    const h1 = Buffer.from(hashCode(code, g.salt)), h2 = Buffer.from(g.codeHash || "");
    if (h1.length !== h2.length || !timingSafeEqual(h1, h2)) return json({ error: "Mauvais code" }, 401);

    const data = await readReviews();
    if (data.reviews.filter((r) => r.status === "pending").length >= 300) return json({ error: "Trop d'avis en attente" }, 429);
    const id = randId(10);
    let photo = null;
    const pick = b.photo ? safeName(b.photo) : null;
    if (pick && g.photos.some((p) => p.name === pick)) {
      try { await copyObject(previewKey(g.id, pick), `r/${id}.jpg`); photo = `r/${id}.jpg`; } catch (e) { console.error(e); }
    }
    data.reviews.unshift({
      id, name, session: clean(g.title, 80), text, tags: [], photo, status: "pending",
      source: "galerie", galleryTitle: g.title, created: new Date().toISOString(),
    });
    await writeJSON(REVIEWS_KEY, data);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: "Erreur du stockage" }, 502);
  }
};

export const config = { path: "/api/review" };
