const express = require("express");
const router = express.Router();
const { Oeuvre, Episode, Fichier } = require("../models");

router.get("/", async (req, res) => {
  try {
    const oeuvres = await Oeuvre.findAll();
    res.json(oeuvres);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/type/:type", async (req, res) => {
  const { type } = req.params;
  try {
    const oeuvres = await Oeuvre.findAll({
      where: { type },
      order: [["titre", "ASC"]],
    });

    res.json(oeuvres);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

router.get("/id/:id", async (req, res) => {
  try {
    const oeuvre = await Oeuvre.findByPk(req.params.id);
    if (!oeuvre) return res.status(404).json({ error: "Œuvre non trouvée" });
    res.json(oeuvre);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CREATE
router.post("/", async (req, res) => {
  try {
    const oeuvre = await Oeuvre.create(req.body);
    res.status(201).json(oeuvre);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// UPDATE
router.put("/:id", async (req, res) => {
  try {
    const [updated] = await Oeuvre.update(req.body, {
      where: { id: req.params.id },
    });
    if (!updated) return res.status(404).json({ error: "Œuvre non trouvée" });
    const oeuvre = await Oeuvre.findByPk(req.params.id);
    res.json(oeuvre);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE
router.delete("/:id", async (req, res) => {
  const deleted = await Oeuvre.destroy({ where: { id: req.params.id } });
  if (!deleted) return res.status(404).json({ error: "Œuvre non trouvée" });
  res.status(204).send();
});

module.exports = router;
