require("dotenv").config();
const axios = require("axios");
const parseVideoName = require("parse-torrent-name");
const fg = require("fast-glob");
const path = require("path");
const { searchTMDb } = require("./tmdb");
const { Oeuvre, Episode, Fichier, SousTitre } = require("../models");
const API_KEY = process.env.TMDB_API_KEY;
const ffmpeg = require("fluent-ffmpeg");
const { path: ffmpegPath } = require("@ffmpeg-installer/ffmpeg");
const { path: ffprobePath } = require("@ffprobe-installer/ffprobe");
ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);
const fs = require("fs");

const VIDEO_EXTENSIONS = [".mp4", ".mkv", ".avi", ".webm", ".mov"];
const searchedTitles = new Map();
const TRANSCODE_ROOT = "C:/Users/cleme/OneDrive/Documents/Media/Transcoded";
const SAFE = (s) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // accents
    .replace(/[<>:"/\\|?*]+/g, " ") // interdits Windows
    .replace(/\s+/g, "_") // espaces -> _
    .trim();

function genererTitreEpisode(nomOeuvre, saison, numero) {
  const s = String(saison).padStart(2, "0");
  const e = String(numero).padStart(2, "0");
  return `${nomOeuvre} - S${s}E${e}`;
}

function cleanTitle(fileName) {
  let cleaned = fileName
    .replace(/\[.*?\]/g, "")
    .replace(/\.(mp4|mkv|avi|webm|mov)$/i, "")
    .replace(/^N°\s*\d+\s*-\s*\d{4}\s*Walt Disney\s*-\s*/i, "")
    .replace(/[-_.]/g, " ")
    .replace(/(s\d{1,2}e\d{1,2})/i, "")
    .replace(/episode\s?\d+/i, "")
    .replace(/\d{3,4}p/i, "")
    .replace(
      /multi|french|vostfr|Dreamworks|BDRIP|DVDRIP|WEB[- ]DL|WEBRIP|TRUEFRENCH|AV1|HD|mHDgz/gi,
      ""
    )
    .replace(/blu[-\s]?ray|x264|xvid|hdtv|x265|hevc|aac|dts/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  console.log(cleaned);

  const noiseWords = [
    "multi",
    "french",
    "vostfr",
    "bdrip",
    "bluray",
    "dvdrip",
    "hdtv",
    "x264",
    "x265",
    "xvid",
    "webrip",
    "web-dl",
    "nf",
    "amazon",
    "ac3",
    "dts",
    "subs",
    "truefrench",
    "subfrench",
    "dreamworks",
    "disney",
  ];
  for (const word of noiseWords) {
    cleaned = cleaned.replace(new RegExp(`\\b${word}\\b`, "gi"), "");
  }

  const parsed = parseVideoName(cleaned);
  if (parsed?.title && parsed.title.length > 2) {
    cleaned = parsed.title;
  }

  // console.log("test", parsed, cleaned);
  return cleaned;
}

function determineCategory(filePath) {
  const parts = filePath.toLowerCase().split("/");
  if (parts.includes("films")) return "film";
  if (parts.includes("series")) return "serie";
  if (parts.includes("serie anime")) return "serie-anime";
  if (parts.includes("anime")) return "anime";
  return "inconnu";
}

// Node/axios
const TMDB = axios.create({
  baseURL: "https://api.themoviedb.org/3",
  params: { api_key: process.env.TMDB_API_KEY }, // => ajouté à toutes les requêtes
});

// movie = /movie/{id}, tv = /tv/{id}
async function fetchHeroAssets(tmdbId, type = "tv") {
  const tmdbType = type === "film" ? "movie" : "tv";

  const { data } = await TMDB.get(`/${tmdbType}/${tmdbId}`, {
    params: {
      language: "fr-FR",
      append_to_response: "images",
      include_image_language: "fr,en,null",
    },
  });

  const backdrop =
    data.backdrop_path ?? data.images?.backdrops?.[0]?.file_path ?? null;

  const logos = data.images?.logos ?? [];
  const pick = (langs) =>
    langs.map((l) => logos.find((x) => x.iso_639_1 === l)).find(Boolean) ||
    logos[0];

  const logo =
    (pick(["fr"]) || pick(["en"]) || pick([null]))?.file_path ?? null;

  return { backdrop_path: backdrop, logo_path: logo };
}

function extractEpisodeInfo(filePath) {
  const file = path.basename(filePath);
  const lower = file.toLowerCase();

  // 0) Supprimer les résolutions pour éviter "848x480", "1920x1080", etc.
  const noRes = lower
    .replace(/\b\d{3,4}x\d{3,4}\b/g, " ") // 848x480, 1920x1080...
    .replace(/\b(240|360|480|576|720|1080|1440|2160|4320)p\b/g, " ");

  // 1) s01e02 / S1E3
  let m = noRes.match(/s0?(\d{1,2})e(\d{1,3})/i);
  if (m) {
    return { saison: parseInt(m[1], 10), episode: parseInt(m[2], 10) };
  }

  // 2) 1x02 (avec bornes pour éviter les résolutions)
  m = noRes.match(/(?:^|\D)(\d{1,2})x(\d{1,3})(?:\D|$)/);
  if (m) {
    const s = parseInt(m[1], 10);
    const e = parseInt(m[2], 10);
    if (s > 0 && s <= 25 && e > 0 && e <= 150) {
      // bornes raisonnables
      return { saison: s, episode: e };
    }
  }

  // 3) "Ep 12" / "Episode 5" / "E07"
  m = noRes.match(
    /(?:^|[^a-z])e(?:p(?:isode)?)?[^\d]{0,3}(\d{1,3})(?:[^0-9]|$)/i
  );
  if (m) {
    const ep = parseInt(m[1], 10);
    if (ep > 0 && ep <= 150) return { saison: 1, episode: ep };
  }

  // 4) Saison depuis le chemin (si dispo)
  const ancestors = [];
  let dir = path.dirname(filePath);
  for (let i = 0; i < 3; i++) {
    const b = path.basename(dir);
    if (!b || b === path.parse(dir).root) break;
    ancestors.push(b.toLowerCase());
    dir = path.dirname(dir);
  }
  const findSeasonIn = (s) =>
    s.match(/(?:saison|season)\s*0?(\d{1,2})\b/i)?.[1] ||
    s.match(/(?:^|[^a-z])s0?(\d{1,2})(?:[^a-z0-9]|$)/i)?.[1] ||
    null;
  let saisonDir = null;
  for (const a of ancestors) {
    const v = findSeasonIn(a);
    if (v) {
      saisonDir = parseInt(v, 10);
      break;
    }
  }

  // 5) Dernier recours : nombre isolé raisonnable
  const cleaned = noRes.replace(/\b(19|20)\d{2}\b/g, "");
  m = cleaned.match(/(?:^|\D)(\d{1,3})(?:\D|$)/);
  if (m) {
    const num = parseInt(m[1], 10);
    if (num > 0 && num <= 150) return { saison: saisonDir ?? 1, episode: num };
  }

  return { saison: saisonDir ?? 1, episode: null };
}

function toPosix(p) {
  return p.replace(/\\/g, "/");
}

function mapLang(code = "und") {
  const c = String(code).toLowerCase();
  return (
    {
      fre: "fr",
      fra: "fr",
      eng: "en",
      jpn: "ja",
      spa: "es",
      deu: "de",
      ger: "de",
    }[c] ||
    c ||
    "und"
  );
}
function labelFor(lang) {
  return (
    {
      fr: "Français",
      en: "English",
      ja: "日本語",
      es: "Español",
      de: "Deutsch",
      und: "Unknown",
    }[lang] || lang.toUpperCase()
  );
}

async function transcodeToHLS(inputPath, outputFolder, episodeId) {
  // Nettoyage / création
  if (fs.existsSync(outputFolder)) fs.rmSync(outputFolder, { recursive: true });
  fs.mkdirSync(outputFolder, { recursive: true });

  // Probe
  const meta = await new Promise((resolve) => {
    ffmpeg.ffprobe(inputPath, (_err, data) => resolve(data || {}));
  });
  const vStream =
    (meta.streams || []).find((s) => s.codec_type === "video") || {};
  const duration = Number(meta.format?.duration || 0);

  const audioStreams = (meta.streams || [])
    .filter((s) => s.codec_type === "audio")
    .map((s, rel) => ({
      rel,
      lang: mapLang(s.tags?.language || s.tags?.LANGUAGE || "und"),
      label: s.tags?.title || labelFor(mapLang(s.tags?.language || "und")),
      channels: s.channels || 2,
    }));

  const baseName = path.basename(inputPath, path.extname(inputPath));
  const inputDir = path.dirname(inputPath);
  const srtPath = path.join(inputDir, `${baseName}.srt`);
  const subsDir = path.join(outputFolder, "subs");

  // Renditions
  const renditions = [{ name: "480p" }, { name: "source" }];

  const abs = (p) => toPosix(path.resolve(p));
  const isH264 = String(vStream.codec_name || "").toLowerCase() === "h264";
  const is420 = /^yuv420/.test(String(vStream.pix_fmt || ""));
  const canCopySource = isH264 && is420; // H.264 8-bit 4:2:0

  // --- Tasks factories (pour exécuter séquentiellement) ---
  const makeVideoTask = (r) => () => {
    const dir = path.join(outputFolder, r.name);
    fs.mkdirSync(dir, { recursive: true });

    const segPathFF = "file:" + abs(path.join(dir, "segment_%05d.ts"));
    const outM3U8 = abs(path.join(dir, "index.m3u8"));

    let opts;
    if (r.name === "480p") {
      // ré-encodage rapide + scale
      opts = [
        "-map",
        "0:v:0",
        "-an",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
        "-pix_fmt",
        "yuv420p",
        "-profile:v",
        "high",
        "-level:v",
        "4.1",
        "-g",
        "48",
        "-keyint_min",
        "48",
        "-sc_threshold",
        "0",
        "-vsync",
        "cfr",
        "-vf",
        "scale=-2:480,setsar=1,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-hls_time",
        "6",
        "-hls_list_size",
        "0",
        "-hls_flags",
        "independent_segments",
        "-hls_segment_type",
        "mpegts",
        "-hls_segment_filename",
        segPathFF,
      ];
    } else {
      // variante "source"
      opts = canCopySource
        ? [
            "-map",
            "0:v:0",
            "-an",
            "-c:v",
            "copy",
            "-vsync",
            "cfr",
            "-hls_time",
            "6",
            "-hls_list_size",
            "0",
            "-hls_segment_type",
            "mpegts",
            "-hls_segment_filename",
            segPathFF,
          ]
        : [
            "-map",
            "0:v:0",
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "22",
            "-pix_fmt",
            "yuv420p",
            "-profile:v",
            "high",
            "-level:v",
            "4.1",
            "-g",
            "48",
            "-keyint_min",
            "48",
            "-sc_threshold",
            "0",
            "-vsync",
            "cfr",
            "-vf",
            "scale=trunc(iw/2)*2:trunc(ih/2)*2",
            "-hls_time",
            "6",
            "-hls_list_size",
            "0",
            "-hls_flags",
            "independent_segments",
            "-hls_segment_type",
            "mpegts",
            "-hls_segment_filename",
            segPathFF,
          ];
    }

    return new Promise((res, rej) => {
      ffmpeg(inputPath)
        .inputOptions(["-fflags", "+genpts"])
        .outputOptions(opts)
        .output(outM3U8)
        .on("start", (cmd) => console.log("FFmpeg:", cmd))
        .on("end", res)
        .on("error", rej)
        .run();
    });
  };

  const makeAudioTask = (a) => () => {
    const dir = path.join(outputFolder, "audio", a.lang);
    fs.mkdirSync(dir, { recursive: true });

    const segPathFF = "file:" + abs(path.join(dir, "segment_%05d.ts"));
    const outM3U8 = abs(path.join(dir, "index.m3u8"));

    return new Promise((res, rej) => {
      ffmpeg(inputPath)
        .outputOptions([
          "-map",
          `0:a:${a.rel}`,
          "-vn",
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-ac",
          String(Math.min(2, a.channels || 2)),
          "-ar",
          "48000",
          "-hls_time",
          "6",
          "-hls_list_size",
          "0",
          "-hls_flags",
          "independent_segments",
          "-hls_segment_filename",
          segPathFF,
        ])
        .output(outM3U8)
        .on("start", (cmd) => console.log("FFmpeg:", cmd))
        .on("end", res)
        .on("error", rej)
        .run();
    });
  };

  // Vidéo + audio en séquentiel (plus stable/rapide sur CPU)
  for (const t of [
    ...renditions.map(makeVideoTask),
    ...audioStreams.map(makeAudioTask),
  ]) {
    await t();
  }

  // -------- Sous-titres (inchangé) --------
  const textSubCodecs = new Set(["subrip", "ass", "ssa", "mov_text", "text"]);
  const subtitleTracks = [];
  const subtitleTasks = [];

  const subStreams = (meta.streams || [])
    .filter((s) => s.codec_type === "subtitle")
    .map((s, rel) => ({
      rel,
      codec: (s.codec_name || "").toLowerCase(),
      lang: mapLang(s.tags?.language || s.tags?.LANGUAGE || "und"),
      label: s.tags?.title || labelFor(mapLang(s.tags?.language || "und")),
    }));

  for (const s of subStreams) {
    if (!textSubCodecs.has(s.codec)) continue;
    const file = `${baseName}.${s.lang}.${String(s.rel).padStart(2, "0")}.vtt`;
    const out = abs(path.join(subsDir, file));
    fs.mkdirSync(subsDir, { recursive: true });

    subtitleTasks.push(
      new Promise((res) => {
        ffmpeg(inputPath)
          .outputOptions(["-map", `0:s:${s.rel}`, "-f", "webvtt"])
          .save(out)
          .on("end", async () => {
            subtitleTracks.push({ lang: s.lang, label: s.label, file });
            try {
              if (typeof SousTitre?.create === "function") {
                await SousTitre.create({
                  langue: s.lang,
                  format: "vtt",
                  chemin: out,
                  episode_id: episodeId,
                });
              }
            } catch {}
            res();
          })
          .on("error", (e, _o, err) => {
            console.error(e?.message || e);
            if (err) console.error(err);
            res();
          });
      })
    );
  }

  if (fs.existsSync(srtPath)) {
    const file = `${baseName}.fr.vtt`;
    const out = abs(path.join(subsDir, file));
    fs.mkdirSync(subsDir, { recursive: true });
    subtitleTasks.push(
      new Promise((res) => {
        ffmpeg(srtPath)
          .outputOptions(["-f", "webvtt"])
          .save(out)
          .on("end", async () => {
            subtitleTracks.push({ lang: "fr", label: "Français", file });
            try {
              if (typeof SousTitre?.create === "function") {
                await SousTitre.create({
                  langue: "fr",
                  format: "vtt",
                  chemin: out,
                  episode_id: episodeId,
                });
              }
            } catch {}
            res();
          })
          .on("error", () => res());
      })
    );
  }

  await Promise.all(subtitleTasks);

  // Master playlist (identique à ton code)
  const masterPath = path.join(outputFolder, "index.m3u8");
  let m3u = "#EXTM3U\n";
  if (subtitleTracks.length) {
    const defLang =
      subtitleTracks.find((t) => t.lang === "fr")?.lang ||
      subtitleTracks[0].lang;
    for (const t of subtitleTracks) {
      const uri = toPosix(path.join("subs", t.file));
      const def = t.lang === defLang ? ",DEFAULT=YES" : "";
      m3u += `#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",LANGUAGE="${t.lang}",NAME="${t.label}"${def},AUTOSELECT=YES,URI="${uri}"\n`;
    }
  }
  if (audioStreams.length) {
    const defaultLang =
      audioStreams.find((a) => a.lang === "fr")?.lang || audioStreams[0].lang;
    for (const a of audioStreams) {
      const uri = toPosix(path.join("audio", a.lang, "index.m3u8"));
      const def = a.lang === defaultLang ? ",DEFAULT=YES" : "";
      const ch = a.channels >= 6 ? ',CHANNELS="6"' : ',CHANNELS="2"';
      m3u += `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",LANGUAGE="${a.lang}",NAME="${a.label}"${def},AUTOSELECT=YES${ch},URI="${uri}"\n`;
    }
  }
  for (const r of renditions) {
    const reso =
      r.name === "480p"
        ? "854x480"
        : `${vStream.width || 1920}x${vStream.height || 1080}`;
    const bw = r.name === "480p" ? 800_000 : 5_000_000;
    let line = `#EXT-X-STREAM-INF:BANDWIDTH=${bw},RESOLUTION=${reso}`;
    if (audioStreams.length) line += `,AUDIO="aud"`;
    if (subtitleTracks.length) line += `,SUBTITLES="subs"`;
    m3u += `${line}\n${toPosix(path.join(r.name, "index.m3u8"))}\n`;
  }
  fs.writeFileSync(masterPath, m3u);

  return duration || null;
}

async function createOrFindOeuvre(cleanedTitle, type) {
  const existing = await Oeuvre.findOne({
    where: { titre: cleanedTitle, type },
  });
  if (existing) return existing;

  if (searchedTitles.has(cleanedTitle)) return searchedTitles.get(cleanedTitle);

  const result = await searchTMDb(cleanedTitle, type);

  let annee = null;
  let image_url = null;
  let description = null;
  let tmdb_id = null;
  let tmdb_data = null;

  if (result) {
    const detailed = await TMDB.get(
      `/${type === "film" ? "movie" : "tv"}/${result.id}`,
      {
        params: { language: "fr-FR" },
      }
    )
      .then((r) => r.data)
      .catch(() => null);

    console.log(detailed);

    image_url = result.poster_path
      ? `https://image.tmdb.org/t/p/w500${result.poster_path}`
      : null;
    annee =
      result.release_date?.split("-")[0] ??
      result.first_air_date?.split("-")[0] ??
      null;
    description = (detailed?.overview || result.overview || "").trim() || null;
    tmdb_id = result.id;
    tmdb_data = detailed
      ? {
          titre_original: detailed.original_title || detailed.original_name,
          genres: detailed.genres?.map((g) => g.name),
          duree: detailed.runtime || detailed.episode_run_time?.[0] || null,
          pays: detailed.production_countries?.map((c) => c.name),
          saisons: detailed.number_of_seasons,
          episodes: detailed.number_of_episodes,
          statut: detailed.status,
          langues: detailed.spoken_languages?.map((l) => l.name),
          note: detailed.vote_average,
          trailer:
            detailed.videos?.results?.find(
              (v) => v.type === "Trailer" && v.site === "YouTube"
            )?.key || null,
          tagline: detailed.tagline,
        }
      : null;
  } else {
    console.warn(`❌ TMDb introuvable pour : ${cleanedTitle}`);
  }

  if (!cleanedTitle || !type) {
    console.warn(
      `createOrFindOeuvre: données invalides – titre=${cleanedTitle}, type=${type}`
    );
    return null;
  }

  try {
    const oeuvre = await Oeuvre.create({
      titre: cleanedTitle,
      type,
      annee,
      image_url,
      description,
      tmdb_id, // null si non trouvé
      tmdb_data,
    });

    if (oeuvre.tmdb_id) {
      let { backdrop_path, logo_path } = await fetchHeroAssets(
        oeuvre.tmdb_id,
        oeuvre.type
      );
      // backdrop_path = "https://image.tmdb.org/t/p/" + backdrop_path;
      // logo_path = "https://image.tmdb.org/t/p/" + logo_path;
      await oeuvre.update({
        hero_backdrop_path: backdrop_path,
        hero_logo_path: logo_path,
        tmdb_data: {
          ...(oeuvre.tmdb_data || {}),
          hero: { backdrop_path, logo_path },
        },
      });
    }
    searchedTitles.set(cleanedTitle, oeuvre);
    return oeuvre;
  } catch (error) {
    console.error(
      `Erreur lors de la création de l'œuvre "${cleanedTitle}" :`,
      error.message
    );
    return null;
  }
}

async function scanMediaFolder(folderPath) {
  const entries = await fg(`${folderPath}/**/*.{mp4,mkv,avi,webm,mov}`);
  const category = determineCategory(folderPath);
  const œuvresTraitées = new Map();

  for (const file of entries) {
    const ext = path.extname(file).toLowerCase();
    const filename = path.basename(file, ext);
    const parts = file.split("/");
    const cleanedTitle = cleanTitle(filename);
    let duration = null;

    const baseTitle =
      category === "film" ? cleanedTitle : getSeriesTitle(file, cleanedTitle);

    function getSeriesTitle(file, fallback) {
      let dir = path.dirname(file);

      // dossier de saison ? ("Saison 1", "Season 2", "S01", "s1", …)
      const isSeasonDir = (name) =>
        /^(?:saison|season)\s*0?\d{1,2}$|^s0?\d{1,2}$/i.test(name);

      // remonte tant qu'on est dans un dossier de saison
      while (isSeasonDir(path.basename(dir))) {
        dir = path.dirname(dir);
      }

      const title = path.basename(dir);

      // évite les dossiers “Series/Anime/Films” s’il n’y a pas de saison
      if (/^(series?|serie anime|anime|films?)$/i.test(title)) {
        return fallback; // repli : titre nettoyé depuis le nom de fichier
      }
      return title;
    }
    // dossier parent = titre de l'œuvre
    const oeuvreTitle = baseTitle; // pour TMDb / affichage
    const oeuvreDir = SAFE(baseTitle);

    let oeuvre;
    if (œuvresTraitées.has(oeuvreTitle)) {
      oeuvre = œuvresTraitées.get(oeuvreTitle);
    } else {
      oeuvre = await createOrFindOeuvre(oeuvreTitle, category);
      if (!oeuvre) {
        console.warn(`❌ Impossible de trouver TMDb pour : ${oeuvreTitle}`);
        continue;
      }
      œuvresTraitées.set(oeuvreTitle, oeuvre);
      console.log(`✅ Œuvre ajoutée : ${oeuvre.titre}`);
    }

    let saisonNum = 1;
    let episodeNum = null;

    if (category !== "film") {
      const { saison, episode } = extractEpisodeInfo(file);
      saisonNum = saison;
      episodeNum = episode;

      const hlsOutputDir = path.join(
        TRANSCODE_ROOT,
        oeuvreDir,
        `S${String(saisonNum).padStart(2, "0")}E${String(episodeNum).padStart(
          2,
          "0"
        )}`
      );
      fs.mkdirSync(hlsOutputDir, { recursive: true });

      if (!fs.existsSync(path.join(hlsOutputDir, "index.m3u8"))) {
        try {
          console.log(`⏳ Transcodage : ${file}`);
          duration = await transcodeToHLS(file, hlsOutputDir); // <= on passe seulement le dossier
          console.log(`✅ Transcodage terminé : ${hlsOutputDir}`);
        } catch (err) {
          console.error(`❌ Échec transcodage pour ${file} :`, err.message);
          continue;
        }
      }
      // console.log("Test2 : ", file, filename, oeuvre.id, saisonNum, episodeNum);

      try {
        const episodeKey = {
          oeuvre_id: oeuvre.id,
          saison: saisonNum,
          numero: episodeNum,
        };
        const [episodeObj] = await Episode.findOrCreate({
          where: episodeKey,
          defaults: {
            ...episodeKey,
            titre: genererTitreEpisode(oeuvre.titre, saisonNum, episodeNum),
          },
        });

        const [fileRow] = await Fichier.findOrCreate({
          where: { episode_id: episodeObj.id, format: "hls" },
          defaults: {
            chemin: hlsOutputDir,
            format: "hls",
            duree: duration,
            oeuvre_id: oeuvre.id,
          },
        });

        console.log(
          `🎬 Episode ajouté : ${filename} (S${saisonNum}E${episodeNum ?? "?"})`
        );
      } catch (err) {
        console.error(
          `❌ Erreur lors de l'insertion de l'épisode ou du fichier :`,
          err.message
        );
        console.error("Infos :", {
          titre: filename,
          episode: episodeNum,
          saison: saisonNum,
          chemin: file,
          format: ext.replace(".", ""),
        });
      }
    } else {
      const hlsOutputDir = path.join(
        TRANSCODE_ROOT,
        "Films",
        SAFE(oeuvreTitle)
      );
      fs.mkdirSync(hlsOutputDir, { recursive: true });

      duration = await transcodeToHLS(file, hlsOutputDir);

      // Si déjà transcodé, on saute
      if (!fs.existsSync(path.join(hlsOutputDir, "index.m3u8"))) {
        try {
          console.log(`⏳ Transcodage : ${file}`);
          duration = await transcodeToHLS(file, hlsOutputDir);
          console.log(`✅ Transcodage terminé : ${hlsOutputDir}`);
        } catch (err) {
          console.error(`❌ Échec transcodage pour ${file} :`, err.message);
          continue;
        }
      }

      await Fichier.create({
        chemin: hlsOutputDir,
        format: "hls",
        duree: duration,
        oeuvre_id: oeuvre.id,
        episode_id: null,
      });

      console.log(`🎞️ Film ajouté : ${filename}`);
    }
  }
}

async function scanAllMediaFolders() {
  const mediaFolders = [
    "C:/Users/cleme/OneDrive/Documents/Media/Anime",
    "C:/Users/cleme/OneDrive/Documents/Media/Films",
  ];
  for (const folder of mediaFolders) {
    await scanMediaFolder(folder);
  }
}

module.exports = { scanAllMediaFolders };
