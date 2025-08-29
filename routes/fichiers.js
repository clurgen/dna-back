const express = require("express");
const router = express.Router();
const { Fichier } = require("../models");

router.get("/", async (req, res) => {
  try {
    const fichiers = await Fichier.findAll();
    res.json(fichiers);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const fichier = await Fichier.findByPk(req.params.id);
    if (!fichier) return res.status(404).json({ error: "Fichier non trouvé" });
    res.json(fichier);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CREATE
router.post("/", async (req, res) => {
  try {
    const fichier = await Fichier.create(req.body);
    res.status(201).json(fichier);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// UPDATE
router.put("/:id", async (req, res) => {
  try {
    const [updated] = await Fichier.update(req.body, {
      where: { id: req.params.id },
    });
    if (!updated) return res.status(404).json({ error: "Fichier non trouvé" });
    const fichier = await Fichier.findByPk(req.params.id);
    res.json(fichier);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE
router.delete("/:id", async (req, res) => {
  const deleted = await Fichier.destroy({ where: { id: req.params.id } });
  if (!deleted) return res.status(404).json({ error: "Fichier non trouvé" });
  res.status(204).send();
});

// GET /api/fichiers/episode/:id
router.get("/episode/:id", async (req, res) => {
  try {
    const fichier = await Fichier.findAll({
      where: { episode_id: req.params.id },
    });
    res.json(fichier);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/oeuvre/:id", async (req, res) => {
  try {
    const fichier = await Fichier.findAll({
      where: { oeuvre_id: req.params.id },
    });
    res.json(fichier);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
