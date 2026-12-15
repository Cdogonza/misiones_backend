const mysql = require('mysql2/promise');
require('dotenv').config();

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'misiones',
  });

  try {
    const dbName = process.env.DB_NAME || 'misiones';

    const [tables] = await conn.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'inspecciones'`,
      [dbName],
    );

    if (tables.length === 0) {
      await conn.query(`
        CREATE TABLE inspecciones (
          id INT NOT NULL AUTO_INCREMENT,
          id_unidad INT NOT NULL,
          equipo VARCHAR(255) NOT NULL,
          componente VARCHAR(255) NOT NULL,
          nro_serie VARCHAR(255) NULL DEFAULT NULL,
          cantidad INT NOT NULL DEFAULT 1,
          PRIMARY KEY (id),
          INDEX idx_inspecciones_id_unidad (id_unidad),
          INDEX idx_inspecciones_nro_serie (nro_serie),
          CONSTRAINT fk_inspecciones_unidad
            FOREIGN KEY (id_unidad) REFERENCES unidades (codigo_unidad)
            ON UPDATE CASCADE ON DELETE RESTRICT,
          CONSTRAINT chk_inspecciones_cantidad CHECK (cantidad >= 1)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
      `);
      console.log('Tabla inspecciones creada correctamente.');
      return;
    }

    // Asegurar que no haya valores nulos o inválidos en cantidad antes de alterar
    await conn.query(`UPDATE inspecciones SET cantidad = 1 WHERE cantidad IS NULL OR cantidad < 1`);

    // Verificar clave primaria
    const [pkRows] = await conn.query(
      `SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'inspecciones' AND CONSTRAINT_TYPE = 'PRIMARY KEY'`,
      [dbName],
    );

    if (pkRows.length === 0) {
      await conn.query(`
        ALTER TABLE inspecciones
        MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT PRIMARY KEY
      `);
      console.log('PRIMARY KEY AUTO_INCREMENT agregada a inspecciones.id');
    } else {
      await conn.query(`
        ALTER TABLE inspecciones
        MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT
      `);
    }

    // Normalizar columnas
    await conn.query(`
      ALTER TABLE inspecciones
      MODIFY COLUMN id_unidad INT NOT NULL,
      MODIFY COLUMN equipo VARCHAR(255) NOT NULL,
      MODIFY COLUMN componente VARCHAR(255) NOT NULL,
      MODIFY COLUMN nro_serie VARCHAR(255) NULL DEFAULT NULL,
      MODIFY COLUMN cantidad INT NOT NULL DEFAULT 1
    `);
    console.log('Columnas de inspecciones normalizadas.');

    // Verificar e instalar índice sobre id_unidad
    const [idxRows] = await conn.query(
      `SELECT INDEX_NAME FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'inspecciones' AND INDEX_NAME = 'idx_inspecciones_id_unidad'`,
      [dbName],
    );
    if (idxRows.length === 0) {
      await conn.query(`CREATE INDEX idx_inspecciones_id_unidad ON inspecciones (id_unidad)`);
      console.log('Índice idx_inspecciones_id_unidad creado.');
    }

    // Verificar e instalar índice sobre nro_serie
    const [idxSerieRows] = await conn.query(
      `SELECT INDEX_NAME FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'inspecciones' AND INDEX_NAME = 'idx_inspecciones_nro_serie'`,
      [dbName],
    );
    if (idxSerieRows.length === 0) {
      await conn.query(`CREATE INDEX idx_inspecciones_nro_serie ON inspecciones (nro_serie)`);
      console.log('Índice idx_inspecciones_nro_serie creado.');
    }

    // Verificar e instalar FK hacia unidades(codigo_unidad)
    const [fkRows] = await conn.query(
      `SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'inspecciones' AND CONSTRAINT_TYPE = 'FOREIGN KEY'
       AND CONSTRAINT_NAME = 'fk_inspecciones_unidad'`,
      [dbName],
    );
    if (fkRows.length === 0) {
      await conn.query(`
        ALTER TABLE inspecciones
        ADD CONSTRAINT fk_inspecciones_unidad
        FOREIGN KEY (id_unidad) REFERENCES unidades (codigo_unidad)
        ON UPDATE CASCADE ON DELETE RESTRICT
      `);
      console.log('FK fk_inspecciones_unidad agregada.');
    }

    // Verificar e instalar CHECK (cantidad >= 1)
    const [chkRows] = await conn.query(
      `SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'inspecciones' AND CONSTRAINT_TYPE = 'CHECK'
       AND CONSTRAINT_NAME = 'chk_inspecciones_cantidad'`,
      [dbName],
    );
    if (chkRows.length === 0) {
      await conn.query(`
        ALTER TABLE inspecciones
        ADD CONSTRAINT chk_inspecciones_cantidad CHECK (cantidad >= 1)
      `);
      console.log('CHECK chk_inspecciones_cantidad agregado.');
    }

    const [createRes] = await conn.query('SHOW CREATE TABLE inspecciones');
    console.log('Esquema final:\n', createRes[0]['Create Table']);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Error migrando tabla inspecciones:', err);
  process.exit(1);
});
