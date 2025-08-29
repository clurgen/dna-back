const express = require("express");
const router = express.Router();
const { Episode, Fichier } = require("../models");

router.get("/", async (req, res) => {
  try {
    const episodes = await Episode.findAll();
    res.json(episodes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const episode = await Episode.findByPk(req.params.id, {
      include: Fichier,
    });
    if (!episode) return res.status(404).json({ error: "Épisode non trouvé" });
    res.json(episode);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CREATE
router.post("/", async (req, res) => {
  try {
    const episode = await Episode.create(req.body);
    res.status(201).json(episode);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// UPDATE
router.put("/:id", async (req, res) => {
  try {
    const [updated] = await Episode.update(req.body, {
      where: { id: req.params.id },
    });
    if (!updated) return res.status(404).json({ error: "Épisode non trouvé" });
    const episode = await Episode.findByPk(req.params.id);
    res.json(episode);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE
router.delete("/:id", async (req, res) => {
  const deleted = await Episode.destroy({ where: { id: req.params.id } });
  if (!deleted) return res.status(404).json({ error: "Épisode non trouvé" });
  res.status(204).send();
});

// GET /api/episodes/oeuvre/:id
router.get("/oeuvre/:id", async (req, res) => {
  try {
    const episodes = await Episode.findAll({
      where: { oeuvre_id: req.params.id },
      order: [
        ["saison", "ASC"],
        ["numero", "ASC"],
      ], // facultatif : trie les épisodes par saison puis numéro
    });
    res.json(episodes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
