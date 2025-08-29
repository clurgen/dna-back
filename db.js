const { Pool } = require("pg");

const pool = new Pool({
  user: "postgres", // adapte si besoin
  host: "localhost",
  database: "media_db",
  password: "password", // ton mot de passe PostgreSQL
  port: 5432,
});

module.exports = pool;
