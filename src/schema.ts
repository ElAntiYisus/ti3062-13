import type { Field, ListKey, ObjKey } from './types'

export const ROLES = ['Administración', 'Desarrollo', 'Auditoría']
export const ESTADOS_TAREA = ['Pendiente', 'En progreso', 'Completada', 'Bloqueada']
export const ESTADOS_CONTROL = ['Implementado', 'En progreso', 'Pendiente']
export const ESTADOS_PRUEBA = ['Aprobada', 'Fallida', 'Pendiente']
export const CAPAS = ['Identidad', 'Red', 'Aplicación', 'Proveedor']
export const NIVELES = ['Bajo', 'Medio', 'Alto', 'Crítico']
export const INSTANCIAS = ['web-13', 'bd-13']
export const CUMPLE = ['Cumple', 'No cumple']

export const listSchemas: Record<ListKey, { titulo: string; fields: Field[] }> = {
  hitos: {
    titulo: 'Hitos',
    fields: [
      { key: 'id', label: 'ID' },
      { key: 'nombre', label: 'Hito', wide: true },
      { key: 'inicio', label: 'Inicio', type: 'date' },
      { key: 'termino', label: 'Término', type: 'date' },
      { key: 'entregable', label: 'Entregable', wide: true },
    ],
  },
  tareas: {
    titulo: 'Tareas',
    fields: [
      { key: 'id', label: 'ID' },
      { key: 'nombre', label: 'Tarea', wide: true },
      { key: 'hito', label: 'Hito' },
      { key: 'rol', label: 'Rol responsable', type: 'select', options: ROLES },
      { key: 'responsable', label: 'Responsable' },
      { key: 'inicio', label: 'Inicio', type: 'date' },
      { key: 'termino', label: 'Término', type: 'date' },
      { key: 'dependencia', label: 'Dependencia' },
      { key: 'estado', label: 'Estado', type: 'select', options: ESTADOS_TAREA },
      { key: 'evidencia', label: 'Evidencia de cumplimiento (qué muestra la captura)', type: 'textarea', wide: true },
      { key: 'imagen', label: 'Captura de la tarea completada', type: 'image', wide: true },
    ],
  },
  caracteristicas: {
    titulo: 'Características clave del problema',
    fields: [
      { key: 'id', label: 'ID' },
      { key: 'caracteristica', label: 'Característica', wide: true },
      { key: 'impactoDiseno', label: 'Impacto en el diseño', type: 'textarea', wide: true },
    ],
  },
  requerimientos: {
    titulo: 'Requerimientos',
    fields: [
      { key: 'id', label: 'ID (RF-XX / RNF-XX)' },
      { key: 'tipo', label: 'Tipo', type: 'select', options: ['Funcional', 'No funcional'] },
      { key: 'categoria', label: 'Categoría', type: 'select', options: ['Funcionalidad', 'Seguridad', 'Disponibilidad', 'Rendimiento'] },
      { key: 'descripcion', label: 'Descripción', type: 'textarea', wide: true },
      { key: 'control', label: 'Control NIST asociado' },
    ],
  },
  proveedores: {
    titulo: 'Alternativas cloud',
    fields: [
      { key: 'proveedor', label: 'Proveedor' },
      { key: 'servicio', label: 'Servicio equivalente', type: 'textarea', wide: true },
      { key: 'seguridad', label: 'Seguridad', type: 'textarea', wide: true },
      { key: 'disponibilidad', label: 'Disponibilidad', type: 'textarea', wide: true },
      { key: 'costo', label: 'Costo mensual estimado (USD)' },
      { key: 'detalleCosto', label: 'Detalle del costo', type: 'textarea', wide: true },
      { key: 'fuente', label: 'Fuente (calculadora oficial)', wide: true },
      { key: 'beneficios', label: 'Beneficios', type: 'textarea', wide: true },
      { key: 'limitaciones', label: 'Limitaciones', type: 'textarea', wide: true },
      { key: 'riesgos', label: 'Riesgos', type: 'textarea', wide: true },
    ],
  },
  componentesAcceso: {
    titulo: 'Componentes con control de acceso',
    fields: [
      { key: 'componente', label: 'Componente' },
      { key: 'tipo', label: 'Tipo', type: 'select', options: ['Usuarios', 'Roles', 'API', 'Base de datos', 'Endpoint', 'Red'] },
      { key: 'mecanismo', label: 'Mecanismo de control', type: 'textarea', wide: true },
      { key: 'rolProtector', label: 'Rol protector', type: 'textarea', wide: true },
      { key: 'control', label: 'Control NIST' },
    ],
  },
  controles: {
    titulo: 'Controles NIST SP 800-53 Rev. 5',
    fields: [
      { key: 'codigo', label: 'Código' },
      { key: 'nombre', label: 'Nombre' },
      { key: 'riesgo', label: 'Riesgo mitigado', type: 'textarea', wide: true },
      { key: 'punto', label: 'Punto de aplicación', type: 'textarea', wide: true },
      { key: 'capa', label: 'Capa', type: 'select', options: CAPAS },
      { key: 'requerimiento', label: 'Requerimiento asociado' },
      { key: 'justificacion', label: 'Justificación e impacto', type: 'textarea', wide: true },
      { key: 'estado', label: 'Estado', type: 'select', options: ESTADOS_CONTROL },
    ],
  },
  infraestructura: {
    titulo: 'Topología y direccionamiento',
    fields: [
      { key: 'componente', label: 'Componente' },
      { key: 'nombre', label: 'Nombre' },
      { key: 'identificador', label: 'Identificador AWS' },
      { key: 'valor', label: 'Valor / configuración', type: 'textarea', wide: true },
      { key: 'proposito', label: 'Propósito', type: 'textarea', wide: true },
    ],
  },
  securityGroups: {
    titulo: 'Reglas de Security Groups',
    fields: [
      { key: 'grupo', label: 'Security Group' },
      { key: 'puerto', label: 'Puerto' },
      { key: 'protocolo', label: 'Protocolo' },
      { key: 'origen', label: 'Origen', wide: true },
      { key: 'justificacion', label: 'Justificación', type: 'textarea', wide: true },
      { key: 'control', label: 'Control NIST' },
    ],
  },
  identidades: {
    titulo: 'Usuarios, grupos y privilegios',
    fields: [
      { key: 'usuario', label: 'Usuario' },
      { key: 'grupo', label: 'Grupo' },
      { key: 'rol', label: 'Rol', type: 'select', options: ROLES },
      { key: 'instancia', label: 'Instancia(s)', type: 'select', options: ['web-13 y bd-13', 'web-13', 'bd-13'] },
      { key: 'directorio', label: 'Directorio de área y permisos', wide: true },
      { key: 'sudo', label: 'Privilegios sudo (/etc/sudoers.d/13-roles)', type: 'textarea', wide: true },
      { key: 'autenticacion', label: 'Autenticación SSH', wide: true },
      { key: 'control', label: 'Control NIST' },
      { key: 'estado', label: 'Estado', type: 'select', options: ESTADOS_CONTROL },
    ],
  },
  firewall: {
    titulo: 'Reglas del firewall UFW',
    fields: [
      { key: 'instancia', label: 'Instancia', type: 'select', options: INSTANCIAS },
      { key: 'n', label: 'N.°' },
      { key: 'destino', label: 'Puerto / destino' },
      { key: 'accion', label: 'Acción' },
      { key: 'origen', label: 'Origen' },
      { key: 'justificacion', label: 'Justificación (coherencia con el Security Group)', type: 'textarea', wide: true },
      { key: 'control', label: 'Control NIST' },
    ],
  },
  configSsh: {
    titulo: 'Configuración SSH efectiva (sshd -T)',
    fields: [
      { key: 'instancia', label: 'Instancia', type: 'select', options: INSTANCIAS },
      { key: 'parametro', label: 'Parámetro' },
      { key: 'valor', label: 'Valor' },
      { key: 'esperado', label: 'Esperado' },
      { key: 'estado', label: 'Estado', type: 'select', options: CUMPLE },
    ],
  },
  reglasAuditd: {
    titulo: 'Reglas de auditoría (auditctl -l)',
    fields: [
      { key: 'instancia', label: 'Instancia', type: 'select', options: INSTANCIAS },
      { key: 'clave', label: 'Clave (-k)' },
      { key: 'regla', label: 'Regla', wide: true },
    ],
  },
  verificaciones: {
    titulo: 'Verificación automática del endurecimiento',
    fields: [
      { key: 'instancia', label: 'Instancia', type: 'select', options: INSTANCIAS },
      { key: 'verificacion', label: 'Verificación', wide: true },
      { key: 'valor', label: 'Valor leído en la instancia', wide: true },
      { key: 'esperado', label: 'Esperado' },
      { key: 'control', label: 'Control NIST' },
      { key: 'estado', label: 'Estado', type: 'select', options: CUMPLE },
    ],
  },
  appRegistros: {
    titulo: 'Registros de acceso (aplicación en EC2)',
    fields: [
      { key: 'id', label: 'N.°' },
      { key: 'fecha', label: 'Fecha y hora (UTC)' },
      { key: 'rut', label: 'RUT (enmascarado)' },
      { key: 'nombre', label: 'Nombre (enmascarado)' },
      { key: 'laboratorio', label: 'Laboratorio' },
      { key: 'tipo', label: 'Tipo', type: 'select', options: ['entrada', 'salida'] },
    ],
  },
  appUsuarios: {
    titulo: 'Usuarios registrados (aplicación en EC2)',
    fields: [
      { key: 'rut', label: 'RUT (enmascarado)' },
      { key: 'nombre', label: 'Nombre (enmascarado)' },
      { key: 'carrera', label: 'Carrera' },
      { key: 'creado', label: 'Creado (UTC)' },
    ],
  },
  bitacora: {
    titulo: 'Bitácora de implementación',
    fields: [
      { key: 'fecha', label: 'Fecha', type: 'date' },
      { key: 'categoria', label: 'Categoría', type: 'select', options: ['Red', 'Security Groups', 'Instancias', 'Aplicación', 'Endurecimiento', 'Disponibilidad', 'Auditoría'] },
      { key: 'configuracion', label: 'Configuración realizada', type: 'textarea', wide: true },
      { key: 'comando', label: 'Comando / archivo aplicado', type: 'textarea', wide: true },
      { key: 'responsable', label: 'Responsable (rol)', type: 'select', options: ROLES },
      { key: 'referencia', label: 'Tarea / control' },
      { key: 'justificacion', label: 'Justificación', type: 'textarea', wide: true },
      { key: 'evidenciaTitulo', label: 'Título de la evidencia', wide: true },
      { key: 'evidenciaDescripcion', label: 'Descripción de la evidencia', type: 'textarea', wide: true },
      { key: 'imagen', label: 'Captura', type: 'image', wide: true },
    ],
  },
  pruebas: {
    titulo: 'Pruebas de validación',
    fields: [
      { key: 'id', label: 'ID' },
      { key: 'objetivo', label: 'Objetivo', type: 'textarea', wide: true },
      { key: 'comando', label: 'Comando ejecutado', type: 'textarea', wide: true },
      { key: 'esperado', label: 'Resultado esperado', wide: true },
      { key: 'obtenido', label: 'Resultado obtenido', type: 'textarea', wide: true },
      { key: 'estado', label: 'Estado', type: 'select', options: ESTADOS_PRUEBA },
      { key: 'control', label: 'Control NIST' },
      { key: 'imagen', label: 'Captura', type: 'image', wide: true },
    ],
  },
  hallazgos: {
    titulo: 'Hallazgos',
    fields: [
      { key: 'id', label: 'ID' },
      { key: 'descripcion', label: 'Hallazgo', type: 'textarea', wide: true },
      { key: 'clasificacion', label: 'Clasificación', type: 'select', options: ['Falla', 'Desviación', 'Comportamiento esperado', 'Riesgo'] },
      { key: 'requerimiento', label: 'RF / RNF' },
      { key: 'control', label: 'Control NIST' },
      { key: 'impacto', label: 'Riesgo e impacto', type: 'textarea', wide: true },
      { key: 'correccion', label: 'Corrección / mejora', type: 'textarea', wide: true },
    ],
  },
  cia: {
    titulo: 'Análisis CIA',
    fields: [
      { key: 'dimension', label: 'Dimensión', type: 'select', options: ['Confidencialidad', 'Integridad', 'Disponibilidad'] },
      { key: 'controles', label: 'Controles que la protegen', type: 'textarea', wide: true },
      { key: 'verificacion', label: 'Verificación (prueba)', type: 'textarea', wide: true },
      { key: 'impacto', label: 'Impacto operativo', type: 'textarea', wide: true },
    ],
  },
  riesgos: {
    titulo: 'Riesgos residuales',
    fields: [
      { key: 'id', label: 'ID' },
      { key: 'riesgo', label: 'Riesgo', type: 'textarea', wide: true },
      { key: 'impacto', label: 'Impacto', type: 'textarea', wide: true },
      { key: 'probabilidad', label: 'Probabilidad', type: 'select', options: NIVELES },
      { key: 'nivel', label: 'Nivel', type: 'select', options: NIVELES },
      { key: 'tratamiento', label: 'Tratamiento', type: 'textarea', wide: true },
    ],
  },
  gobierno: {
    titulo: 'Coherencia con Gobierno TI',
    fields: [
      { key: 'dimension', label: 'Dimensión', type: 'select', options: ['Identidad', 'Acceso', 'Monitoreo', 'Continuidad', 'Respaldo'] },
      { key: 'practica', label: 'Práctica aplicada', type: 'textarea', wide: true },
      { key: 'evidencia', label: 'Evidencia / control', type: 'textarea', wide: true },
    ],
  },
  mejoras: {
    titulo: 'Acciones de mejora',
    fields: [
      { key: 'id', label: 'ID' },
      { key: 'accion', label: 'Acción', type: 'textarea', wide: true },
      { key: 'control', label: 'Control NIST' },
      { key: 'impacto', label: 'Impacto esperado', type: 'textarea', wide: true },
      { key: 'prioridad', label: 'Prioridad', type: 'select', options: ['Alta', 'Media', 'Baja'] },
    ],
  },
}

export const objSchemas: Record<ObjKey, { titulo: string; fields: Field[] }> = {
  meta: {
    titulo: 'Datos del proyecto',
    fields: [
      { key: 'titulo', label: 'Título del proyecto', wide: true },
      { key: 'caso', label: 'Caso / aplicación' },
      { key: 'estudiante', label: 'Estudiante' },
      { key: 'numeroLista', label: 'N.° de lista (NN)' },
      { key: 'asignatura', label: 'Asignatura' },
      { key: 'seccion', label: 'Sección' },
      { key: 'docente', label: 'Docente' },
      { key: 'sede', label: 'Sede' },
      { key: 'urlSistema', label: 'URL del sistema', wide: true },
      { key: 'urlRepo', label: 'URL del repositorio', wide: true },
      { key: 'urlApp', label: 'URL de la aplicación del caso', wide: true },
    ],
  },
  problematica: {
    titulo: 'Problemática',
    fields: [
      { key: 'contexto', label: 'Contexto', type: 'textarea', wide: true },
      { key: 'actores', label: 'Actores', type: 'textarea', wide: true },
      { key: 'procesos', label: 'Procesos afectados', type: 'textarea', wide: true },
      { key: 'necesidades', label: 'Necesidades críticas', type: 'textarea', wide: true },
      { key: 'dependencias', label: 'Dependencias', type: 'textarea', wide: true },
      { key: 'limitaciones', label: 'Limitaciones', type: 'textarea', wide: true },
    ],
  },
  seleccion: {
    titulo: 'Selección justificada',
    fields: [
      { key: 'proveedor', label: 'Proveedor seleccionado' },
      { key: 'justificacion', label: 'Justificación contra RF/RNF', type: 'textarea', wide: true },
      { key: 'gobiernoTI', label: 'Alineación con Gobierno TI', type: 'textarea', wide: true },
    ],
  },
  disponibilidad: {
    titulo: 'Disponibilidad y respaldo',
    fields: [
      { key: 'zona', label: 'Zona de disponibilidad' },
      { key: 'justificacionZona', label: 'Justificación de la zona', type: 'textarea', wide: true },
      { key: 'respaldo', label: 'Respaldo automatizado (cron)', type: 'textarea', wide: true },
      { key: 'restauracion', label: 'Restauración probada', type: 'textarea', wide: true },
      { key: 'snapshots', label: 'Snapshots de volúmenes', type: 'textarea', wide: true },
    ],
  },
}
