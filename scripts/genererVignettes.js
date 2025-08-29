const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { Episode, Fichier } = require("../models");

async function genererVignettes() {
  const episodes = await Episode.findAll({
    include: [{ model: Fichier, where: { format: "hls" }, required: false }],
  });

  const outDir = path.join(__dirname, "public/vignettes");
  fs.mkdirSync(outDir, { recursive: true });

  for (const ep of episodes) {
    const f = ep.Fichiers?.[0] || ep.Fichier; // selon ta relation
    if (!f || !f.chemin) continue;

    // Choisir une playlist existante
    const candidates = [
      path.join(f.chemin, "source", "index.m3u8"),
      path.join(f.chemin, "480p", "index.m3u8"),
      path.join(f.chemin, "index.m3u8"), // master
    ];
    const input = candidates.find((p) => fs.existsSync(p));
    if (!input) continue;

    const vignette = path.join(outDir, `${ep.id}.jpg`);
    if (fs.existsSync(vignette)) continue;

    // Timestamp: 25% de la durée, borne [10s ; durée-1]
    const d = Number(f.duree || 60);
    const t = Math.max(10, Math.min(Math.floor(d * 0.25), d - 1));

    try {
      // -ss APRÈS -i pour précision sur HLS
      execFileSync(
        "ffmpeg",
        [
          "-i",
          input,
          "-ss",
          String(t),
          "-frames:v",
          "1",
          "-vf",
          "scale=320:-1",
          "-q:v",
          "3",
          "-y",
          vignette,
        ],
        { stdio: "ignore" }
      );

      console.log(`✔ Vignette créée pour épisode ${ep.id}`);
    } catch (e) {
      console.error(`❌ Erreur vignette ${ep.id}:`, e.message);
    }
  }

  console.log("✅ Génération des vignettes terminée.");
}

genererVignettes();
