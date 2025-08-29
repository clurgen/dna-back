const { sequelize } = require("./models");

sequelize
  .sync({ alter: true }) // ou { force: true } pour tout reset
  .then(() => {
    console.log("Tables synchronisées");
  })
  .catch((err) => {
    console.error("Erreur de sync :", err);
  });
