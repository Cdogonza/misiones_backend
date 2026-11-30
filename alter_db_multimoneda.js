const mysql = require('mysql2/promise');
require('dotenv').config();

async function main() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'misiones',
  });

  try {
    console.log('Altering table repuestos...');
    await pool.execute("ALTER TABLE repuestos ADD COLUMN moneda VARCHAR(10) NOT NULL DEFAULT '$U';");
    console.log('Column moneda added to table repuestos successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_FIELDNAME') {
      console.log('Column moneda already exists in repuestos');
    } else {
      console.error('Error adding column moneda to repuestos:', err.message);
    }
  }

  try {
    console.log('Altering table mantenimiento_repuestos...');
    await pool.execute("ALTER TABLE mantenimiento_repuestos ADD COLUMN moneda VARCHAR(10) NOT NULL DEFAULT '$U';");
    console.log('Column moneda added to table mantenimiento_repuestos successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_FIELDNAME') {
      console.log('Column moneda already exists in mantenimiento_repuestos');
    } else {
      console.error('Error adding column moneda to mantenimiento_repuestos:', err.message);
    }
  } finally {
    await pool.end();
  }
}

main().catch(console.error);
