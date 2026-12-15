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

pool.execute(`
  CREATE TABLE IF NOT EXISTS informes_tecnicos (
    id_informe INT NOT NULL AUTO_INCREMENT,
    sala VARCHAR(60) NOT NULL,
    fecha DATE NOT NULL,
    id_unidad INT NULL DEFAULT NULL,
    unidad_texto VARCHAR(255) NULL DEFAULT NULL,
    objetivo VARCHAR(500) NOT NULL,
    desarrollo LONGTEXT NOT NULL,
    tecnico_responsable VARCHAR(150) NOT NULL,
    conclusiones LONGTEXT NOT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_informe),
    KEY idx_informes_sala (sala),
    KEY idx_informes_unidad (id_unidad),
    KEY idx_informes_fecha (fecha),
    CONSTRAINT fk_informes_unidad
      FOREIGN KEY (id_unidad) REFERENCES unidades (codigo_unidad)
      ON DELETE RESTRICT ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`)
  .then(() => pool.execute('ALTER TABLE informes_tecnicos MODIFY COLUMN id_unidad INT NULL DEFAULT NULL'))
  .then(async () => {
    try {
      await pool.execute('ALTER TABLE informes_tecnicos ADD COLUMN unidad_texto VARCHAR(255) NULL DEFAULT NULL AFTER id_unidad');
    } catch (err: any) {
      if (err?.code !== 'ER_DUP_FIELDNAME') throw err;
    }
  })
  .then(() => {
    console.log('Database schema check: informes_tecnicos table verified.');
  })
  .then(() => pool.execute(`
    CREATE TABLE IF NOT EXISTS presupuestos (
      id_presupuesto INT NOT NULL AUTO_INCREMENT,
      id_informe INT NULL DEFAULT NULL,
      sala VARCHAR(60) NOT NULL,
      fecha DATE NOT NULL,
      id_unidad INT NULL DEFAULT NULL,
      unidad_texto VARCHAR(255) NULL DEFAULT NULL,
      tecnico_responsable VARCHAR(150) NOT NULL,
      descripcion TEXT NULL,
      moneda ENUM('$U', 'U$S') NOT NULL DEFAULT '$U',
      total DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      observaciones TEXT NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id_presupuesto),
      KEY idx_presupuestos_sala (sala),
      KEY idx_presupuestos_informe (id_informe),
      KEY idx_presupuestos_unidad (id_unidad),
      KEY idx_presupuestos_fecha (fecha),
      CONSTRAINT fk_presupuestos_informe
        FOREIGN KEY (id_informe) REFERENCES informes_tecnicos (id_informe)
        ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_presupuestos_unidad
        FOREIGN KEY (id_unidad) REFERENCES unidades (codigo_unidad)
        ON DELETE RESTRICT ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `))
  .then(async () => {
    try {
      await pool.execute('ALTER TABLE presupuestos ADD COLUMN descripcion TEXT NULL AFTER tecnico_responsable');
    } catch (err: any) {
      if (err?.code !== 'ER_DUP_FIELDNAME') throw err;
    }
  })
  .then(() => pool.execute(`
    CREATE TABLE IF NOT EXISTS presupuestos_items (
      id_item INT NOT NULL AUTO_INCREMENT,
      id_presupuesto INT NOT NULL,
      descripcion VARCHAR(500) NOT NULL,
      cantidad DECIMAL(10,2) NOT NULL DEFAULT 1.00,
      costo_unitario DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      subtotal DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      PRIMARY KEY (id_item),
      KEY idx_presupuestos_items_presupuesto (id_presupuesto),
      CONSTRAINT fk_presupuestos_items_presupuesto
        FOREIGN KEY (id_presupuesto) REFERENCES presupuestos (id_presupuesto)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `))
  .then(() => {
    console.log('Database schema check: presupuestos and presupuestos_items tables verified.');
  })
  .catch(err => {
    console.error('Failed to verify informes_tecnicos/presupuestos schema:', err);
  });

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});


