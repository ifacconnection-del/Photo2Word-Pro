# Image2Word Pro — Ultimate Workspace

Application web en français pour convertir des photos et des PDF en transcriptions Word modifiables.

## Fonctions
- Import multiple de fichiers JPG, JPEG, PNG, WEBP, BMP et PDF.
- OCR par Tesseract.js avec français, anglais, espagnol, arabe, allemand et portugais.
- Conversion PDF page par page avec PDF.js et navigation dans les pages.
- Prétraitement OCR optionnel : niveaux de gris et amélioration du contraste.
- Transcription modifiable page par page, avec niveau de confiance et zones de mots détectées.
- Reconstruction DOCX page par page : image source en arrière-plan et zones de texte Word flottantes, modifiables, repositionnées à partir des coordonnées des lignes OCR.
- Mise à l'échelle des coordonnées OCR selon les dimensions de chaque page ; les retouches du texte gardent les positions détectées lorsque le nombre de lignes reste identique.
- Interface adaptative mobile/ordinateur et application installable (PWA) avec shell hors ligne.
- Traitement des documents dans le navigateur ; aucun serveur applicatif ne reçoit les fichiers.

## Démarrage
Node.js 20 ou supérieur.

```bash
npm install
npm run dev
```

## Production

```bash
npm run build
npm run preview
```

Le workflow GitHub Actions `.github/workflows/build.yml` vérifie la compilation sur les pushes de branches et les pull requests vers `main`.

## Limites à connaître
- L'OCR dépend de la qualité, de l'orientation et de la netteté de la source. Le contraste amélioré peut aider certains scans, mais ne remplace pas une correction de perspective ou un vrai débruitage avancé.
- Le DOCX replace chaque ligne OCR dans une zone Word flottante à la position géométrique détectée et conserve l'image originale en arrière-plan. Les coordonnées dépendent de la précision OCR ; la police, la graisse, les couleurs, les tableaux, les colonnes et les éléments graphiques ne sont pas encore détectés/recréés fidèlement. La reconstruction est donc géométrique, pas une copie typographique pixel par pixel.
- Les modèles linguistiques Tesseract sont téléchargés lors de leur première utilisation. L'application hors ligne peut ouvrir son interface mise en cache, mais une langue OCR non encore téléchargée nécessite une connexion.
- Le mode PWA met en cache l'interface et les ressources locales de l'application ; les bibliothèques externes et les modèles OCR ne sont pas garantis hors ligne lors de la première visite.
