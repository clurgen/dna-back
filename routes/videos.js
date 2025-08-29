const express = require("express");
const router = express.Router();
const fs = require("fs");
const path = require("path");

const BASE_VIDEO_DIR = "C:/Users/cleme/OneDrive/Documents/Media/Transcoded";

router.get("/hls", (req, res) => {
  const cheminBrut = req.query.chemin;
  if (!cheminBrut) return res.status(400).send("Paramètre 'chemin' requis");

  // 1. Décoder et normaliser
  const cheminDecode = decodeURIComponent(cheminBrut);
  const cheminAbsolu = path.normalize(cheminDecode);
  const baseNormalise = path.normalize(BASE_VIDEO_DIR);

  // 2. Vérification sécurisée
  if (!cheminAbsolu.startsWith(baseNormalise)) {
    console.log("cheminAbsolu refusé :", cheminAbsolu);
    return res.status(403).send("Chemin invalide ou non autorisé");
  }

  // 3. Fichier m3u8
  const fichierM3U8 = path.join(cheminAbsolu, "index.m3u8");
  console.log(fichierM3U8);
  if (!fs.existsSync(fichierM3U8)) {
    return res.status(404).send("Fichier m3u8 non trouvé");
  }

  console.log(fichierM3U8);

  res.sendFile(fichierM3U8);
});

module.exports = router;
