/* Tâche planifiée (une fois par jour) : supprime les galeries expirées depuis plus de 2 jours,
   photos comprises, pour libérer la place dans le stockage. */
import { readIndex, writeIndex, deletePrefix, r2Ready } from "../lib/r2.mjs";

export default async () => {
  if (!r2Ready()) return new Response("Stockage non configuré", { status: 503 });
  const limit = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const index = await readIndex();
  const old = index.galleries.filter((g) => g.expires && g.expires < limit);
  for (const g of old) {
    if (/^[a-z0-9-]{3,80}$/.test(g.id)) await deletePrefix(`g/${g.id}/`);
  }
  if (old.length) {
    index.galleries = index.galleries.filter((g) => !old.includes(g));
    await writeIndex(index);
  }
  console.log(`Nettoyage : ${old.length} galerie(s) expirée(s) supprimée(s)`);
  return new Response("ok");
};

export const config = { schedule: "@daily" };
