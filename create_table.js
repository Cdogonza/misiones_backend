const mysql = require('mysql2/promise');
require('dotenv').config();

async function run() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });
  
  await conn.query(`
    CREATE TABLE IF NOT EXISTS apoyos (
      id_apoyo INT NOT NULL AUTO_INCREMENT,
      fecha_solicitud DATE NOT NULL,
      unidad_solicitante VARCHAR(255) NOT NULL,
      motivo TEXT NOT NULL,
      fecha_coordinacion DATE NULL DEFAULT NULL,
      realizado TINYINT(1) NOT NULL DEFAULT 0,
      PRIMARY KEY (id_apoyo)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  
  console.log("Table apoyos created successfully!");
  await conn.end();
}

run().catch(console.error);
