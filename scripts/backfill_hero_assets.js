#!/usr/bin/env node
require("dotenv").config();
const axios = require("axios");
const { Op } = require("sequelize");
// ajuste le chemin si besoin
const { Oeuvre } = require("../models");

const TMDB = axios.create({
  baseURL: "https://api.themoviedb.org/3",
  params: { api_key: process.env.TMDB_API_KEY },
  timeout: 15000,
});

// mappe ton type interne -> type TMDB
const mapType = (t) => (t === "film" ? "movie" : "tv");

async function fetchHeroAssets(tmdbId, type) {
  const tmdbType = mapType(type);
  const { data } = await TMDB.get(`/${tmdbType}/${tmdbId}`, {
    params: {
      language: "fr-FR",
      append_to_response: "images",
      include_image_language: "fr,en,null",
    },
  });

  const backdrop =
    data.backdrop_path || data.images?.backdrops?.[0]?.file_path || null;

  const logos = data.images?.logos || [];
  const pick = (langs) =>
    langs.map((l) => logos.find((x) => x.iso_639_1 === l)).find(Boolean) ||
    logos[0] ||
    null;

  const logo =
    (pick(["fr"]) || pick(["en"]) || pick([null]))?.file_path || null;
  return { backdrop_path: backdrop, logo_path: logo };
}

// petit utilitaire d'attente pour limiter le débit
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--force"); // met à jour même si déjà présent
  const dry = args.includes("--dry"); // n'écrit rien
  const limitArg = args.find((a) => a.startsWith("--limit="));
  const offsetArg = args.find((a) => a.startsWith("--offset="));
  const limit = limitArg ? parseInt(limitArg.split("=")[1], 10) : 500;
  const offset = offsetArg ? parseInt(offsetArg.split("=")[1], 10) : 0;
  const IMG = "https://image.tmdb.org/t/p/";

  if (!process.env.TMDB_API_KEY) {
    console.error("TMDB_API_KEY manquante dans l'environnement.");
    process.exit(1);
  }

  // filtre : avec tmdb_id, et (champs vides OU --force)
  const where = {
    tmdb_id: { [Op.ne]: null },
  };
  if (!force) {
    where[Op.or] = [
      { hero_backdrop_path: { [Op.is]: null } },
      { hero_logo_path: { [Op.is]: null } },
    ];
  }

  const rows = await Oeuvre.findAll({
    where,
    order: [["id", "ASC"]],
    limit,
    offset,
  });

  console.log(
    `Trouvé ${rows.length} œuvre(s) à traiter${force ? " (force)" : ""}${
      dry ? " [dry-run]" : ""
    }.`
  );

  let ok = 0,
    ko = 0;

  for (const o of rows) {
    try {
      if (!o.tmdb_id) {
        console.log(`- #${o.id} "${o.titre}": tmdb_id absent, skip.`);
        continue;
      }

      const { backdrop_path, logo_path } = await fetchHeroAssets(
        o.tmdb_id,
        o.type
      );

      if (!backdrop_path && !logo_path) {
        console.log(`- #${o.id} "${o.titre}": aucun visuel trouvé.`);
        ko++;
        // évite de boucler sans fin si non-force: on laisse null
      } else {
        console.log(
          `- #${o.id} "${o.titre}": ` +
            `backdrop=${backdrop_path ? "OK" : "∅"}, logo=${
              logo_path ? "OK" : "∅"
            }`
        );

        if (!dry) {
          await o.update({
            hero_backdrop_path: backdrop_path ?? o.hero_backdrop_path ?? null,
            hero_logo_path: logo_path ?? o.hero_logo_path ?? null,
            tmdb_data: {
              ...(o.tmdb_data || {}),
              hero: { backdrop_path, logo_path },
            },
          });
        }
        ok++;
      }

      // TMDB rate-limit safe
      await sleep(250);
    } catch (e) {
      const status = e.response?.status;
      console.error(
        `! #${o.id} "${o.titre}" — erreur ${status || ""}: ${e.message}`
      );
      // backoff simple si 429
      if (status === 429) {
        console.log("   Rate limit — pause 2s…");
        await sleep(2000);
      }
      ko++;
    }
  }

  console.log(`Terminé. OK=${ok}, Échecs=${ko}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
