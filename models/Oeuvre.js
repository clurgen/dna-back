module.exports = (sequelize, DataTypes) => {
  const Oeuvre = sequelize.define("Oeuvre", {
    titre: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT },
    type: {
      type: DataTypes.ENUM("film", "serie", "anime", "serie-anime"),
      allowNull: false,
    },
    annee: { type: DataTypes.INTEGER },
    image_url: { type: DataTypes.STRING },
    tmdb_id: { type: DataTypes.STRING },
    hero_backdrop_path: { type: DataTypes.STRING },
    hero_logo_path: { type: DataTypes.STRING },
    tmdb_data: { type: DataTypes.JSONB }, // ⬅️ nouvelle ligne ici
  });

  Oeuvre.associate = (models) => {
    Oeuvre.hasMany(models.Episode, { foreignKey: "oeuvre_id" });
    Oeuvre.hasMany(models.Fichier, { foreignKey: "oeuvre_id" });
  };

  return Oeuvre;
};
