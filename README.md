# ti3062-13 · Sistema de Gestión del Proyecto Integrador

Sistema web de gestión, planificación y automatización del informe para la **Evaluación 4 – Proyecto Integrador de Seguridad en Infraestructura Cloud y Redes** (TI3062, INACAP La Serena). Reemplaza al informe tradicional: el documento técnico en PDF se genera a partir de los datos registrados en el sistema.

- **Autor:** Patrick Santibáñez Meza · N.° de lista 13
- **Docente:** Rodrigo Alejandro Ledezma Jaime
- **Sección:** TI3062/D-IEI-N6-P2-C3/D
- **URL publicada:** https://ti3062-13-2ig.pages.dev
- **Repositorio:** https://github.com/ElAntiYisus/ti3062-13
- **Caso implementado en AWS:** Control de acceso a laboratorio (VPC-13, web-13, bd-13)

## Módulos

| Módulo | Contenido |
|---|---|
| Panel | Indicadores calculados desde los datos: avance %, tareas por estado y rol, controles implementados, pruebas aprobadas/fallidas, riesgos residuales y evidencias |
| Planificación | Hitos, tareas (responsable, rol, fechas, dependencia, estado y captura de cumplimiento) y cronograma |
| Problemática y requerimientos | Contexto, actores, procesos, necesidades, características clave, RF/RNF, dependencias y limitaciones |
| Análisis cloud | Comparación AWS vs. Azure (servicio, seguridad, disponibilidad, costo con fuente, beneficios, limitaciones, riesgos) y selección justificada |
| Controles NIST | Controles NIST SP 800-53 Rev. 5, componentes con control de acceso e integración por capas |
| Implementación y bitácora | Sincronización con AWS, topología, Security Groups, usuarios/grupos/privilegios, firewall UFW, configuración SSH, reglas auditd, verificación automática del endurecimiento, disponibilidad y bitácora con capturas |
| Validación y cierre | Pruebas P1–P8, hallazgos, análisis CIA, riesgos residuales, Gobierno TI y mejoras |
| Documento | Datos del proyecto, botón **Generar PDF**, exportar/importar JSON |

## Datos y persistencia

- Los datos se guardan automáticamente en el navegador (IndexedDB).
- El archivo del proyecto está en [`/data/proyecto-13.json`](data/proyecto-13.json). Si el navegador no tiene datos, el sistema carga este archivo.
- **Exportar JSON** descarga el estado completo (incluidas las capturas). Para actualizar el repositorio, reemplaza `data/proyecto-13.json` con el archivo exportado.
- **Importar JSON** restaura el proyecto completo desde un archivo.
- El PDF se construye en el momento desde los datos: al modificar un dato y regenerarlo, el cambio se refleja.

## Instrucciones de uso

```bash
npm install
npm run dev        # desarrollo en http://localhost:5173
npm run build      # genera /dist para publicar
```

### Publicación en Cloudflare Pages

- Framework preset: **Vite** (o ninguno)
- Build command: `npm run build`
- Build output directory: `dist`
- Variable de entorno: `NODE_VERSION = 22`
- Nombre del proyecto: `ti3062-13` → `https://ti3062-13-2ig.pages.dev`

## Aplicación del caso

La carpeta [`app-caso/`](app-caso) contiene la aplicación desplegada en la instancia web-13 (PHP + MariaDB):

- `bd_setup.sql`: base `ti3062_13` con las tablas relacionadas `usuarios` y `registros_acceso`, y el usuario `app_13` (solo `SELECT, INSERT`, solo desde la IP de web-13). La contraseña del repositorio es un marcador: la real **no** se publica.
- `index.php`: formulario que inserta registros y vista que los lista desde la base de datos. Las credenciales se leen desde `/etc/ti3062/app.ini` (fuera del código).

## Estado en vivo desde EC2 (modelo push)

El sistema muestra la configuración real de web-13 y bd-13 (UFW, grupos, usuarios, sudoers, SSH, MFA, auditd, LUKS y cron) sin abrir conexiones entrantes en la EC2:

1. `app-caso/recolector/recolectar-13.py --agente` (servicio `agente-13`) recolecta cada 10 s. En bd-13 guarda en `ti3062_13.estado_seguridad`; en web-13 agrega ese estado y lo **envía** por HTTPS con token.
2. `functions/api/estado.ts` (Cloudflare Pages Function) valida el token y guarda el último estado en Cloudflare D1.
3. La interfaz consulta `/api/estado` cada 10 s y actualiza los módulos y el PDF (sección 5.3) cuando algo cambia.

Instalación paso a paso: [`app-caso/SINCRONIZACION.md`](app-caso/SINCRONIZACION.md).

## Tecnologías

React + TypeScript + Vite · jsPDF + jspdf-autotable · idb-keyval (IndexedDB) · Cloudflare Pages Functions + D1 · MariaDB · Python 3 (systemd)
