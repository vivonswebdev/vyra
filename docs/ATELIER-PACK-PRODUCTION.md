# Atelier vêtement — pack de production

Le bouton **Exporter** de l'atelier télécharge une archive ZIP à remettre à un imprimeur ou à un atelier de
broderie. Elle est fabriquée dans le navigateur ; seuls les fichiers de broderie viennent du serveur.

## Contenu de l'archive

| Fichier | Rôle |
| --- | --- |
| `fiche-technique.pdf` | Vêtement, tissu, coloris, pièces du patron, fichiers d'impression, emplacement de chaque décor, données de broderie, mises en garde. |
| `impressions/<pièce>_<L>x<H>cm_<dpi>dpi.png` | Un fichier par pièce qui porte une impression. |
| `broderie/<projet>.pes` et `.dst` | Fichiers de broderie du moteur, quand le projet a un motif. |
| `apercus/vue-3d.jpg`, `apercus/patron.jpg` | Aperçus : la vue 3D affichée et le patron à plat. |
| `LISEZ-MOI.txt` | Liste des fichiers et rappel des consignes. |

## Fichiers d'impression

- **Une pièce entière par fichier** : le rectangle de la pièce du patron (par exemple 54 × 72 cm pour le devant
  du T-shirt), à plat, sur fond transparent.
- **Taille réelle** : 300 points par pouce, et la résolution est inscrite dans le PNG. Ouvert dans un logiciel
  de mise en page ou chez l'imprimeur, il a donc ses vraies dimensions.
- **Contenu** : les textes, images et formes visibles de la pièce. Ni la broderie, ni la couleur du tissu, ni
  le grain de sérigraphie de l'aperçu.
- **Motif continu** (« Tout le vêtement ») : il est découpé pièce par pièce, comme sur le patron.
- **Pièce sans impression** : pas de fichier.

### Résolution des images importées

L'aperçu de l'atelier utilise une copie de l'image réduite à 1 600 px. Quand l'image importée est plus
grande, son fichier d'origine est gardé en pleine définition dans le navigateur (IndexedDB, par projet) et
c'est lui qui sert aux fichiers d'impression. Limites à l'import : 40 Mo et 12 000 px de côté.

Le panneau du calque affiche la netteté de l'image à sa taille d'impression, en DPI. Sous 150 DPI, il
avertit, et la fiche technique aussi. L'original ne suit pas le projet sur un autre navigateur : sans lui,
l'export se rabat sur la copie réduite.

### Navigateurs qui limitent la taille des canevas

Un devant à 300 DPI fait 6 378 × 8 504 px. Si le navigateur refuse un canevas de cette taille (certains
téléphones), l'atelier redescend à 150 puis 72 DPI, nomme les fichiers en conséquence et le signale dans la
fiche et à l'écran. Pour la pleine résolution, refaire l'export sur un ordinateur.

## Broderie

Les fichiers PES (v1) et DST sont demandés au serveur, par le même chemin que l'export de l'éditeur : contrôle
qualité du moteur, enregistrement dans l'historique des exports du projet. Si le contrôle qualité bloque
l'export, l'archive ne contient pas de fichier de broderie et la fiche en donne les raisons.

Ces fichiers n'ont pas été essayés sur une machine. La fiche le rappelle et demande un essai sur une chute du
même tissu avant toute production. Aucune compatibilité machine n'est annoncée.

## Fiche technique

- Rédigée dans la langue de l'interface (français, néerlandais, anglais). En arabe, la fiche est en anglais :
  elle s'écrit en caractères latins.
- Les dimensions sont celles du patron type de l'atelier, pas d'un tableau de tailles : à confirmer avec le
  fabricant.
- Les positions sont données depuis le milieu haut de chaque pièce, en centimètres.

## Code

- `apps/studio/src/atelier/export/production.ts` — assemblage du pack et fiche.
- `apps/studio/src/atelier/export/zip.ts`, `png.ts`, `pdf.ts` — archive, résolution PNG, PDF (sans dépendance).
- `apps/studio/src/atelier/atlas.ts` (`renderPrint`) — rendu d'une pièce à haute résolution.
- Tests : `apps/studio/test/atelier-export.test.ts`, `e2e/studio-atelier.spec.ts`.
