/* GET /api/site — contenu public géré depuis l'admin :
   - portfolio : photos de chaque série (null tant que le portfolio n'a pas été importé dans l'admin,
     le site garde alors les photos du dossier /photos)
   - reviews : avis publiés, avec leur photo
   Les liens d'images restent les mêmes toute la journée, et la réponse est gardée 5 min par le CDN (moins de lectures chez Backblaze). */
import { readPortfolio, readReviews, imgUrl, r2Ready } from "../lib/r2.mjs";
import { reviewView } from "../lib/site-admin.mjs";

const send = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=0, must-revalidate",
    "netlify-cdn-cache-control": status === 200 ? "public, durable, max-age=300, stale-while-revalidate=600" : "no-store",
  },
});

export default async (req) => {
  if (req.method !== "GET") return send({ error: "Méthode non autorisée" }, 405);
  if (!r2Ready()) return send({ error: "Stockage non configuré" }, 503);
  try {
    const [pf, rv] = await Promise.all([readPortfolio(), readReviews()]);
    return send({
      portfolio: pf.initialized
        ? Object.fromEntries(Object.entries(pf.series).map(([s, list]) => [s, list.map((p) => imgUrl(p.key))]))
        : null,
      categories: pf.initialized && Array.isArray(pf.categories) ? pf.categories : null,
      home: Object.fromEntries(Object.entries(pf.home || {}).filter(([, k]) => k).map(([slot, k]) => [slot, imgUrl(k)])),
      reviews: rv.reviews.filter((r) => r.status === "published").map((r) => reviewView(r)),
    });
  } catch (e) {
    console.error(e);
    // 200 « vide » et jamais mis en cache : le site se rabat sur ses photos d'origine,
    // et Netlify ne ressert pas une ancienne réponse (il le fait sur une erreur 5xx).
    return new Response(JSON.stringify({ portfolio: null, reviews: [], error: "storage" }), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "netlify-cdn-cache-control": "no-store" },
    });
  }
};

export const config = { path: "/api/site" };
