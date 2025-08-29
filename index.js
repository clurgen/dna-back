const { scanAllMediaFolders } = require("./scripts/scanner");
const { fetchTMDBData } = require("./scripts/tmdb");
// const { generateVignette } = require("./scripts/genererVignettes");
const cors = require("cors");
const express = require("express");
const app = express();
const path = require("path");

const oeuvreRoutes = require("./routes/oeuvres");
const episodeRoutes = require("./routes/episodes");
const fichierRoutes = require("./routes/fichiers");
const videosRoutes = require("./routes/videos");
// const dureeRoutes = require("./routes/duree");
const hlsRoutes = require("./routes/hls");
const sync = require("./sync");

app.use(cors());
app.use(express.json());

app.get("/api/scan", async (req, res) => {
  await scanAllMediaFolders();
});

app.use("/api/oeuvres", oeuvreRoutes);
app.use("/api/episodes", episodeRoutes);
app.use("/api/fichiers", fichierRoutes);
// app.use("/api/hls", hlsRoutes);
// app.use("/api/fichiers/duree", dureeRoutes);
app.use(
  "/api/vignettes",
  express.static(path.join(__dirname, "/scripts/public/vignettes"))
);

app.use(
  "/videos",
  express.static("C:/Users/cleme/OneDrive/Documents/Media/Transcoded")
);
app.use("/api/videos", videosRoutes);

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Serveur lancé sur http://localhost:${PORT}`);
});
