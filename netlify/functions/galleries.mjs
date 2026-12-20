/* GET /api/galleries — liste publique : titres, images de garde, nombre de photos, date de fin.
   Ne renvoie jamais les codes ni les photos elles-mêmes. */
import { json, readIndex, isExpired, presign, previewKey, r2Ready } from "../lib/r2.mjs";

export default async (req) => {
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
  if (!r2Ready()) return json({ error: "Stockage non configuré" }, 503);
  try {
    const { galleries } = await readIndex();
    const list = galleries
      .filter((g) => !isExpired(g) && g.photos?.length)
      .map((g) => {
        const cover = g.photos.find((p) => p.name === g.cover) || g.photos[0];
        return {
          id: g.id, title: g.title, count: g.photos.length, expires: g.expires || null,
          cover: presign({ key: previewKey(g.id, cover.name), expires: 6 * 3600 }),
        };
      });
    return json(list);
  } catch (e) {
    console.error(e);
    return json({ error: "Erreur du stockage" }, 502);
  }
};

export const config = { path: "/api/galleries" };
