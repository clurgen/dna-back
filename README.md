# DNA — Back (API de streaming vidéo)

> API Node.js/Express qui indexe une médiathèque locale, enrichit les œuvres via TMDb, transcode les vidéos en HLS (multi-audio, sous-titres) et les sert au front [`dna-front`](https://github.com/clurgen/dna-front).

![Node](https://img.shields.io/badge/Node.js-Express_5-339933?logo=nodedotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Sequelize-4169E1?logo=postgresql&logoColor=white)
![FFmpeg](https://img.shields.io/badge/FFmpeg-HLS-007808?logo=ffmpeg&logoColor=white)
![TMDb](https://img.shields.io/badge/API-TMDb-01b4e4)

## Contexte

Projet personnel (2025). Partie serveur d'une application de streaming « maison », conçue pour ma propre médiathèque.

## Fonctionnalités

- **Scan automatique** de dossiers de médias (mp4, mkv, avi, webm, mov) : nettoyage des noms de fichiers (`parse-torrent-name`), détection saison/épisode.
- **Enrichissement TMDb** (langue `fr-FR`) : titre, description, année, affiches, fonds d'écran et logos pour le carrousel du front.
- **Transcodage HLS avec FFmpeg** : rendus « 480p » et « source », pistes audio séparées par langue, sous-titres convertis en WebVTT, playlist maître générée.
- API REST CRUD : `/api/oeuvres` (dont filtre par type), `/api/episodes`, `/api/fichiers`, `/api/videos/hls`.
- Génération de vignettes depuis les flux HLS, analyse des flux avec ffprobe.
- Protection contre la traversée de répertoire sur la route de lecture (le chemin demandé doit rester sous le dossier de transcodage).

## Stack technique

| Domaine | Outils |
|---|---|
| Serveur | Node.js, Express 5, CORS |
| Données | PostgreSQL, Sequelize (modèles `Oeuvre`, `Episode`, `Fichier`, `SousTitre`) |
| Média | FFmpeg / ffprobe (binaires fournis par `@ffmpeg-installer`), fluent-ffmpeg |
| Externe | API TMDb via Axios |

## Architecture

```
index.js          serveur Express, routes, fichiers statiques
models/           modèles Sequelize + associations
routes/           oeuvres, episodes, fichiers, videos (HLS), duree, hls
scripts/          scanner.js (scan + transcodage), tmdb.js, genererVignettes.js,
                  analyseVideo.js, backfill_hero_assets.js
sync.js           synchronisation du schéma (sequelize.sync)
```

Modèle : une **Oeuvre** (film, série, anime, série-anime) possède des **Épisodes** et des **Fichiers** ; un épisode a des **Sous-titres**.

## Installation et lancement

Prérequis : Node.js, PostgreSQL, une clé d'API TMDb.

```bash
npm install
```

1. Créer une base PostgreSQL et renseigner ses accès dans `config/config.json` (voir plus bas pour la bonne pratique).
2. Créer un `.env` (non versionné) : `TMDB_API_KEY=<votre clé>`.
3. Créer les tables : `node sync.js`.
4. Lancer : `node index.js` (port 3000) ; `GET /api/scan` déclenche l'indexation.

> Le dossier de médias/transcodage est actuellement codé en dur dans le code (chemin Windows). Il faut l'adapter avant usage. [À COMPLÉTER : variable d'environnement prévue]

## Ce que ce projet m'a appris

- Concevoir un pipeline média : détection → métadonnées → transcodage HLS multi-pistes.
- Modéliser des relations (œuvre / épisode / fichier / sous-titres) avec Sequelize.
- Manipuler FFmpeg en Node et gérer des tâches longues en séquentiel.
- Sécuriser un accès fichiers (normalisation et vérification de chemin).

## Pistes d'amélioration

- Sortir les chemins et mots de passe du code vers des variables d'environnement ; ne plus versionner `config/config.json` (fournir un `config.example.json`).
- Transcodage dans une file de tâches (worker) plutôt que dans la requête de scan.
- Authentification, pagination, validation des entrées, tests automatisés.
- Documenter l'API (OpenAPI), ajouter un script `start`, Dockerfile.
- Choisir un seul accès base (le projet contient à la fois un `Pool` `pg` dans `db.js` et Sequelize).
