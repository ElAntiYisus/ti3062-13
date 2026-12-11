-- ============================================================
-- TI3062 - Proyecto Integrador | N.° de lista 13
-- Estado de seguridad de las instancias (lo llena el recolector)
-- Ejecutar en bd-13:  sudo mariadb < estado_seguridad.sql
-- CAMBIA las 3 contrasenas antes de ejecutar y NO las subas a GitHub.
-- ============================================================
USE ti3062_13;

-- Una fila por instantanea de cada instancia (historial = trazabilidad, AU-12)
CREATE TABLE IF NOT EXISTS estado_seguridad (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  instancia       VARCHAR(30)  NOT NULL,
  recolectado_en  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  contenido       LONGTEXT     NOT NULL CHECK (JSON_VALID(contenido)),
  INDEX idx_instancia (instancia, id)
) ENGINE=InnoDB;

-- Minimo privilegio (AC-6): cada componente tiene su propio usuario.
-- Recolector de web-13: solo INSERT en la tabla, solo desde web-13
CREATE USER IF NOT EXISTS 'collector_13'@'10.13.1.27' IDENTIFIED BY 'CAMBIAR_CLAVE_COLLECTOR_WEB';
GRANT INSERT ON ti3062_13.estado_seguridad TO 'collector_13'@'10.13.1.27';

-- Recolector de bd-13: solo INSERT, solo por socket local
CREATE USER IF NOT EXISTS 'collector_13'@'localhost' IDENTIFIED BY 'CAMBIAR_CLAVE_COLLECTOR_BD';
GRANT INSERT ON ti3062_13.estado_seguridad TO 'collector_13'@'localhost';

-- Lector del agente de web-13 (lee el estado de bd-13 para enviarlo a Cloudflare): solo SELECT, solo desde web-13
CREATE USER IF NOT EXISTS 'api_13'@'10.13.1.27' IDENTIFIED BY 'CAMBIAR_CLAVE_API';
GRANT SELECT ON ti3062_13.estado_seguridad TO 'api_13'@'10.13.1.27';
-- Lectura de la aplicacion del caso (solo SELECT) para mostrarla en vivo
GRANT SELECT ON ti3062_13.usuarios TO 'api_13'@'10.13.1.27';
GRANT SELECT ON ti3062_13.registros_acceso TO 'api_13'@'10.13.1.27';

FLUSH PRIVILEGES;

-- Verificacion (evidencia; ocultar hashes en la captura)
SHOW GRANTS FOR 'collector_13'@'10.13.1.27';
SHOW GRANTS FOR 'collector_13'@'localhost';
SHOW GRANTS FOR 'api_13'@'10.13.1.27';
