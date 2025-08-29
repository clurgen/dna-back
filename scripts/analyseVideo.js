const path = require("path");
const { spawnSync } = require("child_process");
const { Fichier } = require("../models"); // adapt to your project path

const EXT_VALIDES = [".mkv", ".mp4", ".avi"];

async function analyzeVideos() {
  const fichiers = await Fichier.findAll({
    where: { a_analyse_ffprobe: false },
  });

  for (const fichier of fichiers) {
    const ext = path.extname(fichier.chemin).toLowerCase();
    if (!EXT_VALIDES.includes(ext)) continue;

    const result = spawnSync("ffprobe", [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_streams",
      fichier.chemin,
    ]);

    if (result.status !== 0) {
      console.error(`Erreur ffprobe sur ${fichier.chemin}`);
      continue;
    }

    const json = JSON.parse(result.stdout.toString());
    const streams = json.streams;

    const videoCodec =
      streams.find((s) => s.codec_type === "video")?.codec_name || null;

    const audioTracks = streams
      .filter((s) => s.codec_type === "audio")
      .map((s) => ({
        index: s.index,
        lang: s.tags?.language || "und",
        codec: s.codec_name,
      }));

    const subtitleTracks = streams
      .filter((s) => s.codec_type === "subtitle")
      .map((s) => ({
        index: s.index,
        lang: s.tags?.language || "und",
        codec: s.codec_name,
      }));

    await fichier.update({
      codecs_video: videoCodec,
      audio_tracks: audioTracks,
      subtitle_tracks: subtitleTracks,
      a_analyse_ffprobe: true,
    });

    console.log(`✅ Analysé : ${fichier.chemin}`);
  }
}

analyzeVideos()
  .then(() => {
    console.log("✔️ Analyse terminée.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("❌ Erreur :", err);
    process.exit(1);
  });
