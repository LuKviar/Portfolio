<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/img/lv-monogramme-creme.svg">
    <img src="assets/img/lv-monogramme-bordeaux.svg" alt="LV" width="160">
  </picture>
</p>

<h1 align="center">Lukas Vachet · Portfolio</h1>

<p align="center">
  Support IT · Systèmes &amp; réseau · Cybersécurité<br>
  <code>· — · ·   · · · —</code>
</p>

Le portfolio de Lukas Vachet, alternant en support informatique chez Armosa et étudiant en Mastère Cybersécurité & Cloud à l'IPSSI. Site statique, sans framework ni dépendance, aux couleurs de l'identité visuelle LV.

## Ce que contient le site

| Section | Contenu |
| --- | --- |
| Accueil | Présentation et terminal animé |
| Parcours | Alternance, formation et prochaines étapes |
| Compétences | Microsoft 365, réseau et sécurité, cloud, développement |
| Projets | Glyco, sites web, homelab, documentation réseau, mod Minecraft, applications Wear OS |
| Contact | Formulaire (Netlify Forms), LinkedIn et GitHub |

## Détails de conception

- **Identité LV :** fond espresso, bordeaux, cuivre et or-soleil ; titres en Space Grotesk, texte en IBM Plex Sans, terminal en JetBrains Mono. Les polices sont hébergées dans le dépôt.
- **Logo en morse :** au premier chargement, les initiales s'écrivent au rythme du morse (L · — · ·, V · · · —, 1,26 s). Sur mobile, un appui sur le logo les joue en vibration.
- **Fond en circuit imprimé :** des pistes à 45° parcourues par des signaux, qui se mettent en pause quand l'onglet est caché.
- **Thèmes Nuit et Jour :** mémorisés d'une visite à l'autre.
- **Accessibilité :** navigation au clavier, lien d'évitement, contrastes vérifiés, mouvements réduits respectés.

## Arborescence

```
.
├── index.html          la page
├── style.css           styles et jetons de la charte LV
├── script.js           interactions (thème, menu, terminal, filtres, formulaire, fond)
├── assets/
│   ├── fonts/          Space Grotesk, IBM Plex Sans, JetBrains Mono (woff2)
│   └── img/            logo, favicon, image de partage
├── BlackJack/          Valentine's Pirate Casino (jeu, Netlify Functions)
├── Bonnechere/         site du restaurant Bonne Chère
└── Site_Lucie/         site de L'instant coiffure by Lucie
```

## Lancer en local

Aucune installation n'est nécessaire : ouvre `index.html` dans un navigateur, ou lance un petit serveur pour que les chemins se comportent comme en ligne.

```bash
python -m http.server 8000
# puis http://localhost:8000
```

## Mise en ligne

Le formulaire de contact utilise **Netlify Forms** : il fonctionne dès que le site est déployé sur Netlify (le formulaire est détecté automatiquement). Hors de Netlify, il affiche un message d'erreur et renvoie vers LinkedIn.

## Licence

Code et contenus © Lukas Vachet. Les polices sont distribuées sous licence SIL Open Font License.
