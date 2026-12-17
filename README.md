# Image2Word Pro

Application web de conversion d'images et de PDF en documents Word modifiables.

## Fonctionnalités
- Import multiple de fichiers JPG, JPEG, PNG, WEBP, BMP et PDF.
- Reconnaissance OCR avec Tesseract.js (français, anglais, espagnol, arabe, allemand et portugais).
- Conversion PDF page par page avec PDF.js.
- Édition directe du texte reconnu, avant export.
- Affichage des zones de texte détectées et de leur confiance OCR.
- Export DOCX modifiable avec le texte reconnu.
- Mode « Fidélité visuelle » : l'original est inséré dans Word comme référence, suivi de la transcription modifiable.
- Aperçu responsive et traitement local dans le navigateur.

## Installation
Node.js 20 ou supérieur recommandé.

```bash
npm install
npm run dev
```

Puis ouvrir l'adresse affichée par Vite.

## Compilation
```bash
npm run build
npm run preview
```

## Notes importantes
- Le premier lancement de l'OCR télécharge les modèles linguistiques Tesseract nécessaires.
- Le mode fidélité conserve l'image originale et fournit le texte modifiable en dessous. Il ne reconstruit pas automatiquement à l'identique chaque colonne, tableau, police ou élément graphique.
- La qualité de l'OCR dépend de la résolution, de l'orientation et de la netteté du document source.
- Les fichiers sont traités localement dans le navigateur ; ils ne sont pas envoyés à un serveur applicatif.

## Vérification continue
Le workflow GitHub Actions `.github/workflows/build.yml` installe les dépendances et compile l'application à chaque push ou pull request vers `main`.