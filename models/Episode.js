module.exports = (sequelize, DataTypes) => {
  const Episode = sequelize.define(
    "Episode",
    {
      titre: { type: DataTypes.STRING },
      numero: { type: DataTypes.INTEGER },
      saison: { type: DataTypes.INTEGER },
    },
    {
      tableName: "episode", // <- à adapter selon ta table réelle
    }
  );

  Episode.associate = (models) => {
    Episode.hasOne(models.Fichier, { foreignKey: "episode_id" });
    Episode.belongsTo(models.Oeuvre, { foreignKey: "oeuvre_id" });
  };

  return Episode;
};
