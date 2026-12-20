/* =========================================================================
   Accès au stockage des photos (Backblaze B2 ou Cloudflare R2, compatibles S3),
   sans dépendance : signature AWS « SigV4 » faite à la main avec node:crypto.
   Variables d'environnement Netlify (au choix) :
     Backblaze B2 : STORAGE_ENDPOINT (ex. s3.eu-central-003.backblazeb2.com),
                    STORAGE_BUCKET, STORAGE_KEY_ID, STORAGE_SECRET
     Cloudflare R2 : R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
   (STORAGE_REGION est déduite de l'adresse B2 ; R2_ENDPOINT sert aux tests locaux)
   ========================================================================= */
import { createHash, createHmac } from "node:crypto";

const env = (k) => (globalThis.Netlify?.env?.get?.(k) ?? process.env[k] ?? "").trim();

export function r2Config() {
  let endpoint = env("STORAGE_ENDPOINT") || env("R2_ENDPOINT");
  const account = env("R2_ACCOUNT_ID");
  if (!endpoint && account) endpoint = `https://${account}.r2.cloudflarestorage.com`;
  if (endpoint && !/^https?:\/\//.test(endpoint)) endpoint = "https://" + endpoint;
  endpoint = endpoint.replace(/\/+$/, "");
  const b2 = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/);
  return {
    endpoint,
    bucket: env("STORAGE_BUCKET") || env("R2_BUCKET"),
    keyId: env("STORAGE_KEY_ID") || env("R2_ACCESS_KEY_ID"),
    secret: env("STORAGE_SECRET") || env("R2_SECRET_ACCESS_KEY"),
    region: env("STORAGE_REGION") || (b2 ? b2[1] : "auto"),
  };
}
export const r2Ready = () => { const c = r2Config(); return !!(c.endpoint && c.bucket && c.keyId && c.secret); };

const sha256hex = (data) => createHash("sha256").update(data).digest("hex");
const hmac = (key, data) => createHmac("sha256", key).update(data).digest();
// encodage RFC 3986 exigé par SigV4
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const encPath = (p) => p.split("/").map(enc).join("/");

function amzDate(d = new Date()) {
  const iso = d.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { long: iso, short: iso.slice(0, 8) };
}
function signingKey(secret, short, region, service = "s3") {
  return hmac(hmac(hmac(hmac("AWS4" + secret, short), region), service), "aws4_request");
}
function canonicalQuery(params) {
  return Object.keys(params).sort().map((k) => `${enc(k)}=${enc(String(params[k]))}`).join("&");
}

/** Lien signé temporaire (GET pour voir/télécharger, PUT pour déposer). */
export function presign({ method = "GET", key, expires = 3600, query = {}, date, cfg = r2Config() }) {
  const url = new URL(cfg.endpoint);
  const path = `/${cfg.bucket}/${encPath(key)}`;
  const { long, short } = amzDate(date);
  const scope = `${short}/${cfg.region}/s3/aws4_request`;
  const params = {
    ...query,
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${cfg.keyId}/${scope}`,
    "X-Amz-Date": long,
    "X-Amz-Expires": String(expires),
    "X-Amz-SignedHeaders": "host",
  };
  const cq = canonicalQuery(params);
  const canonical = [method, url.pathname.replace(/\/$/, "") + path, cq, `host:${url.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", long, scope, sha256hex(canonical)].join("\n");
  const sig = createHmac("sha256", signingKey(cfg.secret, short, cfg.region)).update(toSign).digest("hex");
  return `${url.origin}${url.pathname.replace(/\/$/, "")}${path}?${cq}&X-Amz-Signature=${sig}`;
}

/** Requête signée faite par le serveur lui-même (lire/écrire/supprimer/lister). */
export async function r2Request(method, key = "", { body, query = {}, headers = {}, cfg = r2Config() } = {}) {
  const url = new URL(cfg.endpoint);
  const path = `${url.pathname.replace(/\/$/, "")}/${cfg.bucket}${key ? "/" + encPath(key) : ""}`;
  const { long, short } = amzDate();
  const payload = body == null ? "" : body;
  const payloadHash = sha256hex(typeof payload === "string" ? payload : Buffer.from(payload));
  const h = { ...headers, host: url.host, "x-amz-content-sha256": payloadHash, "x-amz-date": long };
  const names = Object.keys(h).map((k) => k.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const cq = canonicalQuery(query);
  const canonical = [method, path, cq, names.map((n) => `${n}:${lower[n]}`).join("\n") + "\n", names.join(";"), payloadHash].join("\n");
  const scope = `${short}/${cfg.region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", long, scope, sha256hex(canonical)].join("\n");
  const sig = createHmac("sha256", signingKey(cfg.secret, short, cfg.region)).update(toSign).digest("hex");
  const auth = `AWS4-HMAC-SHA256 Credential=${cfg.keyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}`;
  const sendHeaders = { ...headers, "x-amz-content-sha256": payloadHash, "x-amz-date": long, authorization: auth };
  return fetch(`${url.origin}${path}${cq ? "?" + cq : ""}`, { method, headers: sendHeaders, body: body == null ? undefined : body });
}

/* ---------- Index des galeries (un fichier JSON dans le stockage) ---------- */
const INDEX_KEY = "index.json";
export async function readIndex() {
  const r = await r2Request("GET", INDEX_KEY);
  if (r.status === 404) return { galleries: [] };
  if (!r.ok) throw new Error(`Lecture de l'index impossible (${r.status})`);
  const data = await r.json();
  return { galleries: Array.isArray(data.galleries) ? data.galleries : [] };
}
export async function writeIndex(index) {
  const r = await r2Request("PUT", INDEX_KEY, { body: JSON.stringify(index), headers: { "content-type": "application/json" } });
  if (!r.ok) throw new Error(`Écriture de l'index impossible (${r.status})`);
}

/** Supprime tous les fichiers sous un préfixe (ex. g/portrait-camille-x7k2/). */
export async function deletePrefix(prefix) {
  let token, count = 0;
  do {
    const q = { "list-type": "2", prefix, "max-keys": "1000" };
    if (token) q["continuation-token"] = token;
    const r = await r2Request("GET", "", { query: q });
    if (!r.ok) throw new Error(`Liste impossible (${r.status})`);
    const xml = await r.text();
    const keys = [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
    for (const k of keys) { const d = await r2Request("DELETE", k); if (d.ok || d.status === 404) count++; }
    const next = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/);
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) && next ? next[1] : null;
  } while (token);
  return count;
}

/** Autorise le site (origin) à déposer et lire les photos directement dans le stockage (CORS). */
export async function setupCors(origins) {
  const rule = (o) => `<CORSRule><AllowedOrigin>${o}</AllowedOrigin><AllowedMethod>GET</AllowedMethod><AllowedMethod>PUT</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedHeader>content-type</AllowedHeader><MaxAgeSeconds>3600</MaxAgeSeconds></CORSRule>`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?><CORSConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${origins.map(rule).join("")}</CORSConfiguration>`;
  const md5 = createHash("md5").update(xml).digest("base64");
  const r = await r2Request("PUT", "", { body: xml, query: { cors: "" }, headers: { "content-type": "application/xml", "content-md5": md5 } });
  return { ok: r.ok, status: r.status, detail: r.ok ? "" : (await r.text()).slice(0, 400) };
}

/* ---------- Petits utilitaires partagés ---------- */
export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
export const todayISO = () => new Date().toISOString().slice(0, 10);
export const isExpired = (g) => !!g.expires && g.expires < todayISO();
export const hashCode = (code, salt) => sha256hex(`${salt}:${String(code).trim().toLowerCase()}`);
export const safeName = (name) => String(name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120) || "photo.jpg";
export const fullKey = (id, name) => `g/${id}/full/${name}`;
export const previewKey = (id, name) => `g/${id}/preview/${name.replace(/\.[^.]+$/, "")}.jpg`;
export { sha256hex };

/* ---------- Portfolio et avis (deux fichiers JSON dans le stockage) ---------- */
export async function readJSON(key, fallback) {
  const r = await r2Request("GET", key);
  if (r.status === 404) return structuredClone(fallback);
  if (!r.ok) throw new Error(`Lecture de ${key} impossible (${r.status})`);
  try { return { ...structuredClone(fallback), ...(await r.json()) }; } catch { return structuredClone(fallback); }
}
export async function writeJSON(key, data) {
  const r = await r2Request("PUT", key, { body: JSON.stringify(data), headers: { "content-type": "application/json" } });
  if (!r.ok) throw new Error(`Écriture de ${key} impossible (${r.status})`);
}
export const PORTFOLIO_KEY = "portfolio.json";
export const REVIEWS_KEY = "reviews.json";
export const readPortfolio = () => readJSON(PORTFOLIO_KEY, { initialized: false, series: {} });
export const readReviews = () => readJSON(REVIEWS_KEY, { reviews: [] });

/** Copie un fichier dans le stockage (ex. aperçu d'une galerie → photo d'un avis). */
export async function copyObject(fromKey, toKey, cfg = r2Config()) {
  const src = `/${cfg.bucket}/${encPath(fromKey)}`;
  const r = await r2Request("PUT", toKey, { headers: { "x-amz-copy-source": src }, cfg });
  if (!r.ok) throw new Error(`Copie impossible (${r.status})`);
}

/** Lien de lecture identique toute la journée (signé à minuit UTC, valable 7 jours) :
    le navigateur et le CDN peuvent donc garder les images en cache. */
export function stableUrl(key) {
  const d = new Date(); d.setUTCHours(0, 0, 0, 0);
  return presign({ key, expires: 7 * 24 * 3600, date: d });
}
export const SERIE_RE = /^[a-z0-9-]{1,40}$/;
export const randId = (n = 8) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join("");

/** Adresse publique (mise en cache par Netlify) d'une photo du site : voir functions/img.mjs */
export const imgUrl = (key) => `/img/${key.split("/").map(encodeURIComponent).join("/")}`;

/* ---------- Photos des galeries servies via le cache Netlify (functions/gimg.mjs) ----------
   Chaque adresse porte une signature propre À CETTE PHOTO : la connaître ne donne accès
   à aucune autre. Les clients d'une même galerie partagent donc la copie en cache,
   et Backblaze n'est lu qu'une fois par photo. */
export const galleryFileToken = (gid, file, cfg = r2Config()) =>
  createHmac("sha256", cfg.secret).update(`gimg:${gid}/${file}`).digest("base64url").slice(0, 22);
export const previewFile = (name) => previewKey("x", name).split("/").pop();
export const gimgUrl = (gid, name) => {
  const file = previewFile(name);
  return `/gimg/${gid}/${galleryFileToken(gid, file)}/${encodeURIComponent(file)}`;
};
export const HD_LINK_RE = /^https:\/\/[^\s"'<>]{4,500}$/;
