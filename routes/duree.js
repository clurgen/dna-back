const express = require("express");
const router = express.Router();
const ffmpeg = require("fluent-ffmpeg");
const fs = require("fs");
const path = require("path");

router.get("/", (req, res) => {
  const chemin = req.query.chemin;
  if (!chemin) return res.status(400).send("Paramètre 'chemin' requis");

  const cheminFichier = path.join("D:/", chemin);
  if (!fs.existsSync(cheminFichier))
    return res.status(404).send("Fichier introuvable");

  ffmpeg.ffprobe(cheminFichier, (err, metadata) => {
    if (err) {
      console.error("Erreur ffprobe :", err.message);
      return res.status(500).send("Erreur d’analyse vidéo");
    }
    const duree = metadata.format.duration;
    res.json({ duree }); // durée en secondes (float)
  });
});

module.exports = router;
