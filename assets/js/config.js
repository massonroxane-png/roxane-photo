/* =========================================================================
   CONFIG DU SITE — le SEUL fichier à modifier pour le contenu.
   Les photos sont détectées automatiquement dans /photos/<série>/ (voir README).
   ========================================================================= */

window.SITE = {
  name: "Roxane Masson",
  city: "Lyon",

  // Coordonnées (reprises de son Playbook — mets l'email réel)
  instagram: "roxane._m",
  phone: "06 50 63 79 75",
  email: "contact@exemple.fr", // TODO : son vrai email

  // Espace client (espace-client.html).
  // demo: "auto"  → vraies galeries sur Netlify ; galeries d'exemple (code « demo ») seulement
  //                 là où le serveur n'existe pas (aperçu, ouverture du fichier en local).
  // demo: true    → toujours les galeries d'exemple · demo: false → jamais.
  clientSpace: { demo: "auto" },

  // Photo d'ouverture (plein écran, format HORIZONTAL). TODO : remplacer par une
  // vraie photo paysage de Roxane, 2400 px de large minimum.
  hero: { image: "assets/img/hero.jpg", alt: "Deux silhouettes en contre-jour devant une fenêtre", focus: "50% 45%" },

  /* ---------------------------------------------------------------------
     SÉRIES = cartes du carrousel (accueil) + filtres de la page Galerie.
     id = nom du dossier dans /photos/. Un fichier "cover.jpg" = image de la carte.
     --------------------------------------------------------------------- */
  series: [
    { id: "portrait",   label: "Portrait",   kicker: "Séance solo",      desc: "Toi, ta lumière, ton style. En studio ou en ville." },
    { id: "duo",        label: "Duo",        kicker: "Couple · amis",    desc: "Deux personnes, une complicité à capturer." },
    { id: "famille",    label: "Famille",    kicker: "Petits & grands",  desc: "Des moments simples, des souvenirs pour longtemps." },
    { id: "paysage",    label: "Paysage",    kicker: "Lumières & lieux", desc: "Les endroits qui m'inspirent, à Lyon et ailleurs." },
    { id: "argentique", label: "Argentique", kicker: "Pellicule",        desc: "Le grain, la patience, l'imprévu du film." },
  ],

  /* ---------------------------------------------------------------------
     AVIS CLIENTS — ⚠️ PLACEHOLDERS : à remplacer par de VRAIS avis, avec la
     photo de la personne (et son accord pour l'afficher).
     photo : chemin d'une photo de sa séance · tags : 1 à 3 mots-clés
     --------------------------------------------------------------------- */
  reviews: [
    { name: "Prénom N.", session: "Séance portrait",   photo: "photos/portrait/cover.jpg", tags: ["Portrait", "Studio"],      text: "[Avis client à coller ici : 2 à 4 phrases sur la séance, l'ambiance et le résultat.]" },
    { name: "Prénom N.", session: "Séance duo",        photo: "photos/duo/cover.jpg",      tags: ["Duo", "Extérieur"],        text: "[Avis client à coller ici : 2 à 4 phrases sur la séance, l'ambiance et le résultat.]" },
    { name: "Prénom N.", session: "Séance portrait",   photo: "photos/portrait/03.jpg",    tags: ["Portrait"],                text: "[Avis client à coller ici : 2 à 4 phrases sur la séance, l'ambiance et le résultat.]" },
    { name: "Prénom N.", session: "Séance argentique", photo: "photos/argentique/cover.jpg", tags: ["Argentique", "Pellicule"], text: "[Avis client à coller ici : 2 à 4 phrases sur la séance, l'ambiance et le résultat.]" },
    { name: "Prénom N.", session: "Séance portrait",   photo: "photos/portrait/05.jpg",    tags: ["Portrait", "Retouche"],    text: "[Avis client à coller ici : 2 à 4 phrases sur la séance, l'ambiance et le résultat.]" },
  ],

  /* ---------------------------------------------------------------------
     MATÉRIEL — l'appareil principal (mis en scène) + le reste du sac.
     hotspots : x / y en % de l'image ; side = côté du libellé.
     Specs vérifiées sur fujifilm-x.com.
     --------------------------------------------------------------------- */
  camera: {
    brand: "Fujifilm",
    model: "X-M5",
    image: "assets/img/x-m5.png",
    alt: "Appareil photo Fujifilm X-M5 argent avec son objectif XC 15-45 mm",
    hotspots: [
      { x: 57, y: 52, side: "right", title: "XC 15-45 mm", text: "f/3.5-5.6 · stabilisé · zoom motorisé" },
      { x: 19, y: 6,  side: "left",  title: "20 simulations de film", text: "Le rendu argentique Fujifilm, directement à la prise de vue" },
      { x: 12, y: 62, side: "left",  title: "Capteur 26,1 MP", text: "X-Trans CMOS 4 rétroéclairé" },
      { x: 86, y: 14, side: "right", title: "355 g", text: "Le plus léger de la série X : il me suit partout" },
    ],
    specs: ["26,1 MP", "X-Trans CMOS 4", "X-Processor 5", "Vidéo 6,2K", "Écran orientable 3\""],
  },

  // Le reste du sac — TODO : compléter avec son vrai matériel
  gear: [
    { type: "Argentique", name: "Boîtier film", note: "Modèle à préciser" },
    { type: "Lumière",    name: "Flash / réflecteur", note: "À préciser" },
    { type: "Retouche",   name: "Lightroom · Photoshop", note: "Colorimétrie et retouche peau" },
  ],
};
