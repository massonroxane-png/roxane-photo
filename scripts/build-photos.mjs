// Scanne /photos/<série>/ et écrit data/photos.json
// Lancé automatiquement par Netlify à chaque déploiement (voir netlify.toml).
// En local : node scripts/build-photos.mjs
import { readFileSync, readdirSync, writeFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = "photos";
const EXT = /\.(jpe?g|png|webp|avif)$/i;
const manifest = {};

if (existsSync(ROOT)) {
  for (const dir of readdirSync(ROOT)) {
    const full = join(ROOT, dir);
    if (!statSync(full).isDirectory()) continue;
    const files = readdirSync(full)
      .filter((f) => EXT.test(f))
      // "cover" en premier (= image de la carte du carrousel), puis ordre naturel 01, 02, 10…
      .sort((a, b) => (/^cover/i.test(b) - /^cover/i.test(a)) || a.localeCompare(b, "fr", { numeric: true }));
    manifest[dir] = files.map((f) => `${ROOT}/${dir}/${f}`);
  }
}

const files = Object.values(manifest).flat();
// Ne présenter qu'une fois un même fichier à l'accueil, sans toucher aux séries.
// La comparaison du contenu ne concerne que les fichiers de même taille.
const sizes = new Map();
const duplicates = [];
for (const path of files) {
  const size = statSync(path).size;
  if (!sizes.has(size)) sizes.set(size, []);
  const candidates = sizes.get(size);
  if (candidates.some(other => readFileSync(other).equals(readFileSync(path)))) {
    duplicates.push(path);
  } else candidates.push(path);
}
manifest._home = { duplicates };
writeFileSync("data/photos.json", JSON.stringify(manifest, null, 2));
console.log(files.length + " photos, dont " + duplicates.length + " doublon(s) dans les séries.");
// Le navigateur interdit le fetch du JSON en file:// (ouverture par double-clic).
writeFileSync("data/photos-local.js", "window.PHOTOS_INLINE = " + JSON.stringify(manifest, null, 2) + ";\n");
