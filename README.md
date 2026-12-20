# Portfolio — Roxane Masson

Site statique (HTML/CSS/JS, sans framework), à héberger sur **Netlify** depuis un dépôt **GitHub**.

```
roxane-portfolio/
├── index.html              ← accueil (carrousel, expérience, matériel, avis, contact)
├── portfolio.html          ← page Portfolio : une carte par série
├── galerie.html            ← photos d'une série (galerie.html#portrait)
├── assets/
│   ├── css/style.css       ← tout le design (couleurs en haut du fichier)
│   ├── js/config.js        ← ⭐ LE fichier à modifier : contacts, séries, avis, matériel
│   ├── img/x-m5.png        ← appareil détouré (section Matériel)
│   ├── js/main.js          ← animations, carrousel, galerie
│   └── img/favicon.svg
├── photos/
│   ├── portrait/  duo/  famille/  paysage/  argentique/
├── data/photos.json        ← généré automatiquement (ne pas éditer)
├── scripts/build-photos.mjs← liste les photos → data/photos.json
└── netlify.toml            ← config Netlify (build + cache)
```

## 1. Ajouter les photos

1. Exporter depuis Lightroom : **WebP ou JPEG, 2000 px côté long, qualité 75–80** (≈ 300–500 Ko par photo).
   Ne jamais mettre les fichiers RAW ou les JPEG pleine taille : site lent + dépôt GitHub trop lourd.
2. Glisser les photos dans le bon dossier : `photos/portrait/`, `photos/duo/`, etc.
3. Nommer `01.webp`, `02.webp`… pour l'ordre. Un fichier nommé `cover.webp` devient l'image de la carte du carrousel (sinon : la 1re photo).
4. Nouvelle série ? Créer `photos/mariage/` **et** ajouter `{ id: "mariage", label: "Mariage", … }` dans `config.js`.

Le carrousel de l’accueil utilise les photos présentes dans les dossiers. Les séries vides restent accessibles depuis la page Portfolio.

## 2. Tester en local

```bash
node scripts/build-photos.mjs   # met à jour data/photos.json
npx serve .                     # ou l'extension Live Server de VS Code
```
Après extraction du ZIP, tu peux aussi ouvrir `index.html` par double-clic. La commande de construction met à jour `data/photos-local.js` pour cette prévisualisation hors ligne.

## 3. Mettre en ligne (GitHub → Netlify)

```bash
git init && git add . && git commit -m "Portfolio Roxane"
git branch -M main
git remote add origin https://github.com/<ton-compte>/roxane-portfolio.git
git push -u origin main
```
Puis sur **app.netlify.com** → *Add new site* → *Import an existing project* → GitHub → choisir le dépôt.
Les réglages de build sont lus dans `netlify.toml` : rien à remplir.

Ensuite chaque `git push` redéploie le site (et met à jour la liste des photos tout seul).

**Formulaire de contact** : Netlify → *Forms* → activer *Form detection*, puis redéployer. Les demandes arrivent dans l'onglet Forms ; ajouter une notification email dans *Forms → Form notifications*.

**Nom de domaine** : *Domain management* → ajouter par ex. `roxanemasson.fr` (≈ 8–12 €/an chez OVH/Gandi).

## 4. À compléter dans `config.js`

- [ ] `email` (son vrai mail)
- [ ] `pixieset` : URL de son espace client Pixieset (lien « Espace client » du menu)
- [ ] `reviews` : **vrais** avis clients (les actuels sont des emplacements vides)
- [ ] `gear` : son vrai matériel

## Direction artistique (proposition)

| Élément | Choix |
|---|---|
| Fond | Noir profond `#070707` + grain argentique animé |
| Texte | Blanc cassé chaud `#F4F1EC` |
| Accent | Champagne `#D9C8AD` (uniquement sur les mots en italique et les tags) |
| Surfaces | Verre dépoli blanc : `rgba(255,255,255,.055)` + flou 18 px + bordure `rgba(255,255,255,.14)` |
| Titres | *Instrument Serif* (romain + italique) — éditorial, ça fait « magazine photo » |
| Texte courant | *Manrope* — moderne, très lisible |
| Logo | Monogramme « diaphragme » (cercle + lames) + « Roxane *Masson* » |

Les couleurs se changent en haut de `style.css` (variables `--bg`, `--fg`, `--accent`).


## Espace client (galeries privées)

- **Pages** : `espace-client.html` (clients) et `admin-galeries.html` (toi, non liée dans le menu).
- **Serveur** : `netlify/functions/` (vérification des codes, liens temporaires, nettoyage quotidien des galeries expirées) + `netlify/lib/r2.mjs`.
- **Stockage des photos** : Backblaze B2 (bucket privé `roxane-galeries`, sans carte bancaire). Rien n'est dans GitHub. Cloudflare R2 marche aussi (variables `R2_…`).
- **Variables à définir dans Netlify** (Site configuration → Environment variables) :
  `STORAGE_ENDPOINT` (ex. `s3.eu-central-003.backblazeb2.com`), `STORAGE_BUCKET` (= `roxane-galeries`),
  `STORAGE_KEY_ID` (keyID), `STORAGE_SECRET` (applicationKey), `ADMIN_PASSWORD` (8 caractères minimum).
- **Autorisation de dépôt (CORS)** : réglée automatiquement à la connexion sur la page d'administration.
- Dans l'aperçu ou en ouvrant les fichiers en local, l'espace client affiche des galeries d'exemple (code `demo`).
