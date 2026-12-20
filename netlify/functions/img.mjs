/* GET /img/<clé> — sert une photo PUBLIQUE du site (portfolio p/, accueil h/, avis r/)
   en la gardant en cache chez Netlify : Backblaze n'est lu qu'une fois par photo,
   et pas à chaque visiteur (ses limites gratuites par jour sont vite atteintes).
   Les photos des galeries clients (g/) ne passent JAMAIS par ici. */
import { r2Request, r2Ready } from "../lib/r2.mjs";

const PUBLIC_KEY = /^(p\/[a-z0-9-]{1,40}|h|r)\/[A-Za-z0-9._-]{1,140}\.jpg$/;

export default async (req) => {
  const key = decodeURIComponent(new URL(req.url).pathname.replace(/^\/img\//, ""));
  if (!PUBLIC_KEY.test(key) || key.includes("..")) return new Response("Introuvable", { status: 404 });
  if (!r2Ready()) return new Response("Stockage non configuré", { status: 503 });
  const r = await r2Request("GET", key);
  if (!r.ok) {
    await r.arrayBuffer().catch(() => {});
    return new Response("Photo indisponible", { status: r.status === 404 ? 404 : 502, headers: { "cache-control": "no-store" } });
  }
  return new Response(r.body, {
    headers: {
      "content-type": r.headers.get("content-type") || "image/jpeg",
      // chaque clé est unique (une photo remplacée change de clé) : on peut garder la copie un an
      "cache-control": "public, max-age=31536000, immutable",
      "netlify-cdn-cache-control": "public, durable, max-age=31536000, immutable",
    },
  });
};

export const config = { path: "/img/*" };
