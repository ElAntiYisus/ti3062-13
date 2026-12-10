-- ============================================================
-- TI3062 - Proyecto Integrador | N.° de lista 13
-- Base de datos: Control de acceso a laboratorio
-- Ejecutar en bd-13:  sudo mariadb < bd_setup.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS ti3062_13
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE ti3062_13;

-- Tabla 1: personas autorizadas a usar el laboratorio
CREATE TABLE IF NOT EXISTS usuarios (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  rut        VARCHAR(12)  NOT NULL UNIQUE,
  nombre     VARCHAR(100) NOT NULL,
  carrera    VARCHAR(100) NOT NULL,
  creado_en  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Tabla 2: registros de entrada/salida, relacionada con usuarios
CREATE TABLE IF NOT EXISTS registros_acceso (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id   INT          NOT NULL,
  laboratorio  VARCHAR(50)  NOT NULL,
  tipo         ENUM('entrada','salida') NOT NULL,
  fecha_hora   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_registro_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Usuario exclusivo de la aplicacion:
--  * solo puede conectarse desde la IP privada de web-13 (no '%')
--  * solo SELECT e INSERT sobre ti3062_13 (no ALL)
-- CAMBIA la contrasena antes de ejecutar y NO la subas a GitHub.
CREATE USER IF NOT EXISTS 'app_13'@'10.13.1.27' IDENTIFIED BY 'CAMBIAR_POR_CLAVE_SEGURA';
GRANT SELECT, INSERT ON ti3062_13.* TO 'app_13'@'10.13.1.27';
FLUSH PRIVILEGES;

-- Verificacion (evidencia)
SHOW TABLES;
SHOW GRANTS FOR 'app_13'@'10.13.1.27';
