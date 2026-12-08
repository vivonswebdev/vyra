# Site vitrine et application mobile

## Ce qui existe

- **Page d'accueil** (`/studio/`) : un visiteur sans compte voit la vitrine ; un compte connecté voit ses projets.
  Après une déconnexion, la vitrine s'affiche de nouveau.
- **Essai sans compte** : la maquette 3D de l'atelier tourne dans la page ; on change le vêtement, la couleur et le texte.
- **Application installable (PWA)** : manifeste `apps/studio/public/manifest.webmanifest`, icônes dans
  `apps/studio/public/icons/`, service worker `apps/studio/public/sw.js`.
  - Android et ordinateur (Chrome, Edge) : bouton « Installer l'application ».
  - iPhone et iPad (Safari) : Partager, puis « Sur l'écran d'accueil » ; le bouton affiche cette marche à suivre.
- Textes en français, néerlandais, anglais et arabe (clés `lp.*` de `apps/studio/src/i18n.ts`).

## Service worker

- Pages : réseau d'abord ; l'interface gardée en cache sert de secours hors ligne.
- Fichiers compilés et icônes : cache d'abord (leur nom change à chaque version).
- L'API n'est jamais mise en cache : comptes, projets et exports passent toujours par le réseau.
- Enregistré seulement dans la version compilée (pas en développement).

## Limites connues

- L'installation exige HTTPS (ou `localhost`) : elle ne s'active qu'une fois le site déployé sur un domaine sécurisé.
- Ce n'est pas une application des magasins (App Store, Google Play). Une version pour les magasins demanderait
  un emballage natif et des comptes développeur.
- Hors ligne, l'interface s'ouvre mais les projets ne se chargent pas : ils demandent le serveur.
- Aucun tarif n'est affiché : l'offre n'est pas encore décidée.
