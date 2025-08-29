require("dotenv").config();
const axios = require("axios");
const API_KEY = process.env.TMDB_API_KEY;

async function searchTMDb(title) {
  try {
    const res = await axios.get("https://api.themoviedb.org/3/search/multi", {
      params: {
        api_key: API_KEY,
        query: title,
        language: "fr-FR",
      },
    });

    return res.data.results[0] || null;
  } catch (err) {
    console.error("Erreur TMDb pour", title, err.message);
    return null;
  }
}

module.exports = { searchTMDb };
