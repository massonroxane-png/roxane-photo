/* GET /gimg/<galerie>/<signature>/<fichier>.jpg — aperçu d'une photo de galerie client.
   La signature (propre à chaque photo) est donnée seulement après le bon code (/api/unlock),
   puis la copie est gardée en cache chez Netlify : 40 personnes qui regardent la même
   galerie ne lisent la photo chez Backblaze qu'UNE fois. */
import { timingSafeEqual } from "node:crypto";
import { r2Request, r2Ready, galleryFileToken } from "../lib/r2.mjs";

export default async (req) => {
  const [gid, token, rawFile] = new URL(req.url).pathname.replace(/^\/gimg\//, "").split("/");
  const file = decodeURIComponent(rawFile || "");
  const nf = () => new Response("Introuvable", { status: 404, headers: { "cache-control": "no-store" } });
  if (!/^[a-z0-9-]{3,80}$/.test(gid || "") || !/^[A-Za-z0-9._-]{1,160}\.jpg$/.test(file) || file.includes("..")) return nf();
  if (!r2Ready()) return new Response("Stockage non configuré", { status: 503 });
  const want = Buffer.from(galleryFileToken(gid, file)), got = Buffer.from(String(token || ""));
  if (want.length !== got.length || !timingSafeEqual(want, got)) return nf();
  const r = await r2Request("GET", `g/${gid}/preview/${file}`);
  if (!r.ok) {
    await r.arrayBuffer().catch(() => {});
    return new Response("Photo indisponible", { status: r.status === 404 ? 404 : 502, headers: { "cache-control": "no-store" } });
  }
  return new Response(r.body, {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, max-age=86400",
      "netlify-cdn-cache-control": "public, durable, max-age=2592000",
      "x-robots-tag": "noindex",
    },
  });
};

export const config = { path: "/gimg/*" };
