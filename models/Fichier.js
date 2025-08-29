module.exports = (sequelize, DataTypes) => {
  const Fichier = sequelize.define(
    "Fichier",
    {
      chemin: { type: DataTypes.STRING, allowNull: false },
      duree: { type: DataTypes.FLOAT },
      format: { type: DataTypes.STRING },
    },
    {
      tableName: "fichier", // optionnel mais recommandé
    }
  );

  Fichier.associate = (models) => {
    Fichier.belongsTo(models.Episode, { foreignKey: "episode_id" });
    Fichier.belongsTo(models.Oeuvre, { foreignKey: "oeuvre_id" });
  };

  return Fichier;
};
