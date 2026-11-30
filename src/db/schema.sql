-- Esquema inicial para:
-- 1) `usuarios`: credenciales para login/register
-- 2) `historial`: registro de eventos (log) de acciones

CREATE TABLE IF NOT EXISTS usuarios (
  idusuario INT NOT NULL AUTO_INCREMENT,
  usuario VARCHAR(45) NOT NULL,
  correo VARCHAR(45) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  oficina VARCHAR(100) NOT NULL,
  rol ENUM('integrante', 'admin', 'superAdmin') NOT NULL DEFAULT 'integrante',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (idusuario),
  UNIQUE KEY uq_usuarios_usuario (usuario),
  UNIQUE KEY uq_usuarios_correo (correo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS historial (
  idhistorial INT NOT NULL AUTO_INCREMENT,
  historial_date DATETIME NULL,
  historial_user VARCHAR(45) NULL,
  historial_email VARCHAR(45) NULL,
  historial_evento VARCHAR(255) NULL,
  PRIMARY KEY (idhistorial)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS equipos (
  codigo_equipo INT NOT NULL AUTO_INCREMENT,
  equipo VARCHAR(255) NOT NULL,
  PRIMARY KEY (codigo_equipo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS unidades (
  codigo_unidad INT NOT NULL AUTO_INCREMENT,
  unidad VARCHAR(255) NOT NULL,
  nombre_de_la_unidad VARCHAR(255) NOT NULL,
  ambito VARCHAR(255) NULL,
  PRIMARY KEY (codigo_unidad)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS componentes (
  codigo_componente INT NOT NULL AUTO_INCREMENT,
  codigo_equipo INT NOT NULL,
  componente VARCHAR(255) NOT NULL,
  serie VARCHAR(255) NULL,
  total INT NULL,
  codigo_unidad INT NULL,
  ubicacion VARCHAR(255) NULL,
  estado VARCHAR(100) NULL,
  Nro_alta VARCHAR(45) NULL,
  Nro_baja VARCHAR(45) NULL,
  lugar VARCHAR(255) NULL,
  clasificacion VARCHAR(255) NULL,
  observacion VARCHAR(255) NULL,
  PRIMARY KEY (codigo_componente),
  KEY idx_componentes_codigo_equipo (codigo_equipo),
  KEY idx_componentes_codigo_unidad (codigo_unidad),
  CONSTRAINT fk_componentes_equipos
    FOREIGN KEY (codigo_equipo) REFERENCES equipos (codigo_equipo)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_componentes_unidades
    FOREIGN KEY (codigo_unidad) REFERENCES unidades (codigo_unidad)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Pedidos de componentes
CREATE TABLE IF NOT EXISTS pedidos (
  idpedido    INT          NOT NULL AUTO_INCREMENT,
  idusuario   INT          NOT NULL,
  estado      ENUM('pendiente','aprobado','rechazado','entregado')
                           NOT NULL DEFAULT 'pendiente',
  created_at  DATETIME     NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (idpedido),
  KEY idx_pedidos_idusuario (idusuario),
  CONSTRAINT fk_pedidos_usuarios
    FOREIGN KEY (idusuario) REFERENCES usuarios (idusuario)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS pedidos_detalle (
  iddetalle         INT NOT NULL AUTO_INCREMENT,
  idpedido          INT NOT NULL,
  codigo_componente INT NOT NULL,
  cantidad          INT NOT NULL,
  PRIMARY KEY (iddetalle),
  KEY idx_pdet_idpedido (idpedido),
  KEY idx_pdet_codigo_componente (codigo_componente),
  CONSTRAINT fk_pdet_pedidos
    FOREIGN KEY (idpedido) REFERENCES pedidos (idpedido)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT fk_pdet_componentes
    FOREIGN KEY (codigo_componente) REFERENCES componentes (codigo_componente)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tabla de mantenimiento
CREATE TABLE IF NOT EXISTS mantenimiento (
    id_mantenimiento INT AUTO_INCREMENT PRIMARY KEY,
    fecha_entrada DATE,
    cantidad INT NULL DEFAULT 1,
    equipo TEXT,
    marca TEXT,
    nro_serie VARCHAR(57),
    procedencia VARCHAR(255),
    entrega VARCHAR(255),
    recibe VARCHAR(255),
    tel_contacto BIGINT,
    correo_electronico VARCHAR(255) NULL,
    calidad VARCHAR(255),
    desc_inicial TEXT,
    ubicacion VARCHAR(255),
    estado VARCHAR(255),
    presupuesto VARCHAR(255),
    desc_final TEXT,
    tecnico VARCHAR(255),
    fecha_final DATE,
    id_boleta VARCHAR(50) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tabla de repuestos
CREATE TABLE IF NOT EXISTS repuestos (
  idrepuestos INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(45) NULL,
  descripcion VARCHAR(45) NULL,
  costo DOUBLE NULL,
  stock INT NOT NULL DEFAULT 0,
  moneda VARCHAR(10) NOT NULL DEFAULT '$U',
  PRIMARY KEY (idrepuestos)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tabla relacionadora mantenimiento_repuestos
CREATE TABLE IF NOT EXISTS mantenimiento_repuestos (
  id_mantenimiento_repuestos INT NOT NULL AUTO_INCREMENT,
  id_mantenimiento INT NOT NULL,
  id_repuesto INT NOT NULL,
  cantidad INT NOT NULL DEFAULT 1,
  costo_unitario DOUBLE NOT NULL DEFAULT 0,
  moneda VARCHAR(10) NOT NULL DEFAULT '$U',
  PRIMARY KEY (id_mantenimiento_repuestos),
  KEY idx_mr_id_mantenimiento (id_mantenimiento),
  KEY idx_mr_id_repuesto (id_repuesto),
  CONSTRAINT fk_mr_mantenimiento
    FOREIGN KEY (id_mantenimiento) REFERENCES mantenimiento (id_mantenimiento)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT fk_mr_repuestos
    FOREIGN KEY (id_repuesto) REFERENCES repuestos (idrepuestos)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tabla de apoyos
CREATE TABLE IF NOT EXISTS apoyos (
  id_apoyo INT NOT NULL AUTO_INCREMENT,
  fecha_solicitud DATE NOT NULL,
  unidad_solicitante VARCHAR(255) NOT NULL,
  motivo TEXT NOT NULL,
  fecha_coordinacion DATE NULL DEFAULT NULL,
  realizado TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id_apoyo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tabla de apoyos equipos (Cabecera)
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

-- Tabla de ítems de apoyos equipos (Detalle)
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



