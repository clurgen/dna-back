module.exports = (sequelize, DataTypes) => {
  const SousTitre = sequelize.define(
    "SousTitre",
    {
      langue: DataTypes.STRING,
      chemin: DataTypes.STRING,
      format: DataTypes.STRING,
      episode_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: "episode",
          key: "id",
        },
      },
    },
    {
      tableName: "sous_titres",
    }
  );

  SousTitre.associate = (models) => {
    SousTitre.belongsTo(models.Episode, { foreignKey: "episode_id" });
  };

  return SousTitre;
};
