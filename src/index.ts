import { env } from './config/env';
import { app } from './app';
import { pool } from './db/pool';

const PORT = env.port || 3000;

// Update database schema for new 'reposicion' status
pool.execute("ALTER TABLE pedidos MODIFY COLUMN estado ENUM('pendiente','aprobado','rechazado','entregado','devuelto','borrador','reposicion') NOT NULL DEFAULT 'pendiente'")
  .then(() => {
    console.log('Database schema check: "reposicion" state is registered in ENUM column.');
  })
  .catch(err => {
    console.error('Failed to update database schema for "reposicion" state:', err);
  });

pool.execute(`
  CREATE TABLE IF NOT EXISTS apoyos_equipos (
    id_apoyo_equipo INT NOT NULL AUTO_INCREMENT,
    unidad VARCHAR(255) NOT NULL,
    cantidad INT NULL DEFAULT 1,
    equipo VARCHAR(255) NULL,
    descripcion TEXT NULL,
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE NOT NULL,
    estado ENUM('pendiente', 'preparado', 'entregado', 'devuelto') NOT NULL DEFAULT 'pendiente',
    observacion TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_apoyo_equipo)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`)
  .then(() => pool.execute('ALTER TABLE apoyos_equipos MODIFY COLUMN equipo VARCHAR(255) NULL'))
  .then(() => pool.execute('ALTER TABLE apoyos_equipos MODIFY COLUMN cantidad INT NULL DEFAULT 1'))
  .then(() => {
    return pool.execute(`
      CREATE TABLE IF NOT EXISTS apoyos_equipos_items (
        id_detalle_equipo INT NOT NULL AUTO_INCREMENT,
        id_apoyo_equipo INT NOT NULL,
        equipo VARCHAR(255) NOT NULL,
        cantidad INT NOT NULL DEFAULT 1,
        descripcion TEXT NULL,
        PRIMARY KEY (id_detalle_equipo),
        KEY idx_aei_id_apoyo_equipo (id_apoyo_equipo),
        CONSTRAINT fk_aei_apoyos_equipos
          FOREIGN KEY (id_apoyo_equipo) REFERENCES apoyos_equipos (id_apoyo_equipo)
          ON UPDATE CASCADE
          ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  })
  .then(() => {
    console.log('Database schema check: apoyos_equipos and apoyos_equipos_items tables verified.');
  })
  .catch(err => {
    console.error('Failed to verify apoyos_equipos schema:', err);
  });

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});


