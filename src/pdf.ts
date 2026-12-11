import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { Proyecto, Row } from './types'
import { indicadores } from './indicadores'
import { CAPAS } from './schema'

// Las fuentes estándar de jsPDF usan WinAnsi: se normalizan símbolos fuera de ese juego.
const limpiar = (s: string | undefined) =>
  (s ?? '')
    .replace(/[→⇒]/g, '->')
    .replace(/[←]/g, '<-')
    .replace(/[≈]/g, '~')
    .replace(/[≤]/g, '<=')
    .replace(/[≥]/g, '>=')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[•]/g, '-')
    .replace(/[✓✔]/g, 'OK')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '')

const ROJO: [number, number, number] = [200, 16, 46]
const GRIS: [number, number, number] = [90, 90, 90]

export function generarPDF(p: Proyecto) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 18
  const CW = W - M * 2
  let y = M
  let figura = 0
  const ind = indicadores(p)
  const generado = new Date()

  const nueva = () => {
    doc.addPage()
    y = M + 4
  }
  const espacio = (h: number) => {
    if (y + h > H - 18) nueva()
  }
  const h1 = (t: string) => {
    nueva()
    doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(...ROJO)
    doc.text(limpiar(t), M, y)
    y += 3
    doc.setDrawColor(...ROJO).setLineWidth(0.6).line(M, y, M + CW, y)
    y += 8
  }
  const h2 = (t: string) => {
    espacio(14)
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(40, 40, 40)
    doc.text(limpiar(t), M, y)
    y += 6
  }
  const parrafo = (t: string | undefined, opts: { negrita?: string } = {}) => {
    if (!t && !opts.negrita) return
    doc.setFontSize(10).setTextColor(30, 30, 30)
    if (opts.negrita) {
      espacio(6)
      doc.setFont('helvetica', 'bold').text(limpiar(opts.negrita), M, y)
      y += 5
    }
    doc.setFont('helvetica', 'normal')
    const lineas = doc.splitTextToSize(limpiar(t || 'Sin información registrada.'), CW) as string[]
    for (const l of lineas) {
      espacio(5)
      doc.text(l, M, y)
      y += 4.8
    }
    y += 2.5
  }
  const tabla = (head: string[], body: (string | undefined)[][], colStyles: Record<number, object> = {}) => {
    if (!body.length) {
      parrafo('Sin registros.')
      return
    }
    autoTable(doc, {
      startY: y,
      head: [head.map(limpiar)],
      body: body.map((r) => r.map((c) => limpiar(c))),
      margin: { left: M, right: M, top: M + 4, bottom: 18 },
      theme: 'grid',
      styles: { fontSize: 7.8, cellPadding: 1.6, valign: 'top', lineColor: [210, 210, 210], lineWidth: 0.2 },
      headStyles: { fillColor: ROJO, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 248, 248] },
      columnStyles: colStyles,
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6
  }
  const evidencia = (img: string, titulo: string, descripcion: string, referencia: string) => {
    figura++
    let w = CW
    let h = 0
    try {
      const prop = doc.getImageProperties(img)
      h = (prop.height * w) / prop.width
      if (h > 120) {
        h = 120
        w = (prop.width * h) / prop.height
      }
    } catch {
      return
    }
    espacio(h + 26)
    doc.setFont('helvetica', 'bold').setFontSize(9.5).setTextColor(30, 30, 30)
    doc.text(limpiar(`Evidencia ${figura}. ${titulo || 'Sin título'}`), M, y)
    y += 4.5
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(...GRIS)
    const ref = doc.splitTextToSize(limpiar(`Referencia: ${referencia || '-'}`), CW) as string[]
    doc.text(ref, M, y)
    y += ref.length * 4 + 1
    doc.addImage(img, 'JPEG', M + (CW - w) / 2, y, w, h)
    doc.setDrawColor(200).setLineWidth(0.2).rect(M + (CW - w) / 2, y, w, h)
    y += h + 4
    const d = doc.splitTextToSize(limpiar(descripcion || ''), CW) as string[]
    doc.setFontSize(8.5).setTextColor(...GRIS)
    for (const l of d) {
      espacio(4.5)
      doc.text(l, M, y)
      y += 4
    }
    y += 5
  }
  const col = (rows: Row[], ...keys: string[]) => rows.map((r) => keys.map((k) => r[k]))

  // ===== 0. Portada =====
  doc.setFillColor(...ROJO).rect(0, 0, W, 14, 'F')
  doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(255)
  doc.text(limpiar(`${p.meta.asignatura || ''} · ${p.meta.sede || ''}`), M, 9)
  y = 60
  doc.setTextColor(30, 30, 30).setFontSize(22)
  const tit = doc.splitTextToSize(limpiar(p.meta.titulo), CW) as string[]
  doc.text(tit, M, y)
  y += tit.length * 9 + 2
  doc.setFont('helvetica', 'normal').setFontSize(13).setTextColor(...GRIS)
  doc.text(limpiar(`Documento técnico del proyecto · Caso: ${p.meta.caso || ''}`), M, y)
  y += 16
  tabla(
    ['Campo', 'Valor'],
    [
      ['Estudiante', p.meta.estudiante],
      ['N.° de lista (NN)', p.meta.numeroLista],
      ['Asignatura', p.meta.asignatura],
      ['Sección', p.meta.seccion],
      ['Docente', p.meta.docente],
      ['Fecha de generación', generado.toLocaleString('es-CL')],
      ['URL del sistema', p.meta.urlSistema],
      ['URL del repositorio', p.meta.urlRepo],
      ['URL de la aplicación del caso', p.meta.urlApp],
    ],
    { 0: { cellWidth: 55, fontStyle: 'bold' } },
  )
  tabla(
    ['Avance', 'Controles implementados', 'Pruebas aprobadas', 'Riesgos residuales', 'Evidencias'],
    [[`${ind.avance}%`, `${ind.controlesImpl}/${ind.totalControles}`, `${ind.aprobadas}/${ind.totalPruebas}`, String(ind.riesgos), String(ind.evidencias)]],
  )

  // ===== 1. Planificación =====
  h1('1. Planificación y gestión')
  parrafo(
    `Avance calculado: ${ind.avance}% (${ind.completadas} de ${ind.totalTareas} tareas completadas). Tareas por estado: ${Object.entries(ind.tareasPorEstado)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}. Tareas por rol: ${Object.entries(ind.tareasPorRol)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}.`,
  )
  h2('1.1 Hitos')
  tabla(['ID', 'Hito', 'Inicio', 'Término', 'Entregable'], col(p.hitos, 'id', 'nombre', 'inicio', 'termino', 'entregable'))
  h2('1.2 Tareas por rol')
  tabla(
    ['ID', 'Tarea', 'Hito', 'Rol', 'Responsable', 'Inicio', 'Término', 'Dep.', 'Estado'],
    col(p.tareas, 'id', 'nombre', 'hito', 'rol', 'responsable', 'inicio', 'termino', 'dependencia', 'estado'),
    { 1: { cellWidth: 45 } },
  )
  // Cronograma (Gantt)
  const tg = p.tareas.filter((t) => t.inicio && t.termino)
  if (tg.length) {
    h2('1.3 Cronograma')
    const dia = 86400000
    const ini = Math.min(...tg.map((t) => Date.parse(t.inicio)))
    const fin = Math.max(...tg.map((t) => Date.parse(t.termino))) + dia
    const lx = M + 52
    const lw = CW - 52
    const rh = 5.5
    espacio(tg.length * rh + 12)
    doc.setFontSize(7).setTextColor(...GRIS).setFont('helvetica', 'normal')
    doc.text(new Date(ini).toISOString().slice(0, 10), lx, y)
    doc.text(new Date(fin - dia).toISOString().slice(0, 10), lx + lw, y, { align: 'right' })
    y += 3
    for (const t of tg) {
      espacio(rh)
      const a = Date.parse(t.inicio)
      const b = Date.parse(t.termino) + dia
      doc.setTextColor(40, 40, 40)
      doc.text(limpiar(`${t.id} ${t.nombre}`).slice(0, 38), M, y + 3.8)
      doc.setFillColor(238, 238, 238).rect(lx, y + 0.8, lw, rh - 1.6, 'F')
      const color: [number, number, number] =
        t.estado === 'Completada' ? [46, 125, 50] : t.estado === 'En progreso' ? [230, 140, 0] : t.estado === 'Bloqueada' ? [120, 120, 120] : ROJO
      doc.setFillColor(...color).rect(lx + ((a - ini) / (fin - ini)) * lw, y + 0.8, Math.max(1.5, ((b - a) / (fin - ini)) * lw), rh - 1.6, 'F')
      y += rh
    }
    y += 3
    doc.setFontSize(7).setTextColor(...GRIS).text('Verde: completada · Naranjo: en progreso · Rojo: pendiente · Gris: bloqueada', M, y)
    y += 6
  }
  // Evidencias de tareas
  const tImg = p.tareas.filter((t) => t.imagen)
  const sinEvid = p.tareas.filter((t) => t.estado === 'Completada' && !t.imagen)
  if (tImg.length || sinEvid.length) {
    h2('1.4 Evidencias de tareas')
    if (sinEvid.length) parrafo(sinEvid.map((t) => `${t.id} ${t.nombre}`).join('; '), { negrita: 'Tareas completadas sin captura adjunta' })
    for (const t of tImg)
      evidencia(t.imagen, `${t.id} - ${t.nombre}`, t.evidencia || '', `Tarea ${t.id} · Hito ${t.hito || '-'} · ${t.rol || '-'} · ${t.estado || '-'} · ${t.inicio || ''} a ${t.termino || ''}`)
  }

  // ===== 2. Problemática =====
  h1('2. Problemática, requerimientos, dependencias y limitaciones')
  parrafo(p.problematica.contexto, { negrita: 'Contexto' })
  parrafo(p.problematica.actores, { negrita: 'Actores' })
  parrafo(p.problematica.procesos, { negrita: 'Procesos afectados' })
  parrafo(p.problematica.necesidades, { negrita: 'Necesidades críticas' })
  h2('2.1 Características clave')
  tabla(['ID', 'Característica', 'Impacto en el diseño'], col(p.caracteristicas, 'id', 'caracteristica', 'impactoDiseno'), { 0: { cellWidth: 14 } })
  h2('2.2 Requerimientos funcionales')
  tabla(
    ['ID', 'Descripción', 'Control'],
    col(p.requerimientos.filter((r) => r.tipo === 'Funcional'), 'id', 'descripcion', 'control'),
    { 0: { cellWidth: 18 }, 2: { cellWidth: 28 } },
  )
  h2('2.3 Requerimientos no funcionales')
  tabla(
    ['ID', 'Categoría', 'Descripción', 'Control'],
    col(p.requerimientos.filter((r) => r.tipo === 'No funcional'), 'id', 'categoria', 'descripcion', 'control'),
    { 0: { cellWidth: 18 }, 1: { cellWidth: 26 }, 3: { cellWidth: 28 } },
  )
  h2('2.4 Dependencias y limitaciones')
  parrafo(p.problematica.dependencias, { negrita: 'Dependencias' })
  parrafo(p.problematica.limitaciones, { negrita: 'Limitaciones' })

  // ===== 3. Alternativas cloud =====
  h1('3. Alternativas cloud y selección')
  const crit: [string, string][] = [
    ['servicio', 'Servicio equivalente'],
    ['seguridad', 'Seguridad'],
    ['disponibilidad', 'Disponibilidad'],
    ['costo', 'Costo mensual estimado (USD)'],
    ['detalleCosto', 'Detalle del costo'],
    ['fuente', 'Fuente'],
    ['beneficios', 'Beneficios'],
    ['limitaciones', 'Limitaciones'],
    ['riesgos', 'Riesgos'],
  ]
  h2('3.1 Tabla comparativa')
  tabla(
    ['Criterio', ...p.proveedores.map((x) => x.proveedor)],
    crit.map(([k, l]) => [l, ...p.proveedores.map((x) => x[k])]),
    { 0: { cellWidth: 32, fontStyle: 'bold' } },
  )
  h2('3.2 Selección justificada')
  parrafo(p.seleccion.proveedor, { negrita: 'Proveedor seleccionado' })
  parrafo(p.seleccion.justificacion, { negrita: 'Justificación contra requerimientos' })
  parrafo(p.seleccion.gobiernoTI, { negrita: 'Alineación con Gobierno TI' })

  // ===== 4. Controles NIST =====
  h1('4. Controles de seguridad NIST SP 800-53 Rev. 5')
  h2('4.1 Componentes con control de acceso')
  tabla(['Componente', 'Tipo', 'Mecanismo', 'Rol protector', 'Control'], col(p.componentesAcceso, 'componente', 'tipo', 'mecanismo', 'rolProtector', 'control'))
  h2('4.2 Controles seleccionados')
  tabla(
    ['Código', 'Nombre', 'Riesgo mitigado', 'Punto de aplicación', 'Capa', 'Req.', 'Estado'],
    col(p.controles, 'codigo', 'nombre', 'riesgo', 'punto', 'capa', 'requerimiento', 'estado'),
    { 0: { cellWidth: 16, fontStyle: 'bold' } },
  )
  h2('4.3 Justificación de controles')
  for (const c of p.controles) parrafo(c.justificacion, { negrita: `${c.codigo} ${c.nombre}` })
  h2('4.4 Integración por capas')
  tabla(
    ['Capa', 'Controles', 'Rol técnico'],
    CAPAS.map((capa) => {
      const cs = p.controles.filter((c) => c.capa === capa)
      return [capa, cs.map((c) => `${c.codigo} ${c.nombre}`).join('\n') || '-', cs.map((c) => c.punto).join('\n') || '-']
    }),
    { 0: { cellWidth: 24, fontStyle: 'bold' } },
  )

  // ===== 5. Implementación =====
  h1('5. Implementación')
  h2('5.1 Topología y direccionamiento')
  tabla(['Componente', 'Nombre', 'Identificador', 'Configuración', 'Propósito'], col(p.infraestructura, 'componente', 'nombre', 'identificador', 'valor', 'proposito'))
  h2('5.2 Security Groups')
  tabla(['Grupo', 'Puerto', 'Protocolo', 'Origen', 'Justificación', 'Control'], col(p.securityGroups, 'grupo', 'puerto', 'protocolo', 'origen', 'justificacion', 'control'))
  h2('5.3 Endurecimiento de sistemas operativos')
  parrafo('Cada rol tiene un usuario y un grupo propios en ambas instancias, con privilegios sudo limitados a sus funciones (mínimo privilegio).', { negrita: 'Usuarios, grupos y privilegios' })
  if (p.identidades.length)
    tabla(
      ['Usuario / grupo', 'Directorio de área', 'Privilegios sudo', 'Autenticación', 'Control', 'Estado'],
      p.identidades.map((r) => [
        `${r.usuario || '-'}\n${r.grupo || '-'}\n${r.rol || ''} · ${r.instancia || ''}`,
        r.directorio,
        r.sudo,
        r.autenticacion,
        r.control,
        r.estado,
      ]),
      { 0: { cellWidth: 32, fontStyle: 'bold' }, 4: { cellWidth: 18 }, 5: { cellWidth: 24 } },
    )
  if (p.sync?.fecha)
    parrafo(
      `Las tablas de esta sección se obtuvieron automáticamente de las instancias mediante un modelo push: el agente agente-13 (recolectar-13.py) de web-13 lee el sistema operativo cada 10 s, agrega el estado de bd-13 (que su propio agente guarda en ti3062_13.estado_seguridad, ya que bd-13 no tiene salida a internet) y lo envía por HTTPS a una función de Cloudflare que valida un token y guarda el último estado en Cloudflare D1. La EC2 no acepta conexiones entrantes para este flujo. Estado aplicado: ${new Date(p.sync.fecha).toLocaleString('es-CL')} (hora de Chile); instantáneas: ${p.sync.instancias || '-'}.`,
      { negrita: 'Origen de los datos' },
    )
  if (p.firewall.length) {
    parrafo('Reglas activas de UFW en cada instancia (ufw status numbered), coherentes con los Security Groups.', { negrita: 'Firewall del sistema operativo (UFW)' })
    tabla(['Instancia', 'N.°', 'Puerto / destino', 'Acción', 'Origen', 'Justificación', 'Control'], col(p.firewall, 'instancia', 'n', 'destino', 'accion', 'origen', 'justificacion', 'control'), {
      0: { cellWidth: 17 },
      1: { cellWidth: 9 },
    })
  }
  if (p.configSsh.length) {
    parrafo('Valores efectivos de OpenSSH leídos con sshd -T.', { negrita: 'Configuración SSH' })
    tabla(['Instancia', 'Parámetro', 'Valor', 'Esperado', 'Estado'], col(p.configSsh, 'instancia', 'parametro', 'valor', 'esperado', 'estado'))
  }
  if (p.reglasAuditd.length) {
    parrafo('Reglas cargadas en auditd (auditctl -l).', { negrita: 'Auditoría (auditd)' })
    tabla(['Instancia', 'Clave', 'Regla'], col(p.reglasAuditd, 'instancia', 'clave', 'regla'), { 0: { cellWidth: 17 }, 1: { cellWidth: 22 } })
  }
  if (p.verificaciones.length) {
    const ok = p.verificaciones.filter((v) => v.estado === 'Cumple').length
    parrafo(`${ok} de ${p.verificaciones.length} verificaciones cumplen el valor esperado.`, { negrita: 'Verificación automática del endurecimiento' })
    tabla(['Instancia', 'Verificación', 'Valor leído', 'Esperado', 'Control', 'Estado'], col(p.verificaciones, 'instancia', 'verificacion', 'valor', 'esperado', 'control', 'estado'), {
      0: { cellWidth: 17 },
    })
  }
  parrafo('Comandos y archivos aplicados en el endurecimiento, tomados de la bitácora.', { negrita: 'Registro de endurecimiento' })
  tabla(
    ['Fecha', 'Configuración', 'Comando / archivo', 'Justificación', 'Ref.'],
    col(p.bitacora.filter((b) => b.categoria === 'Endurecimiento' || b.categoria === 'Auditoría'), 'fecha', 'configuracion', 'comando', 'justificacion', 'referencia'),
  )
  h2('5.4 Disponibilidad y respaldo')
  parrafo(`${p.disponibilidad.zona || ''}. ${p.disponibilidad.justificacionZona || ''}`, { negrita: 'Zona de disponibilidad' })
  parrafo(p.disponibilidad.respaldo, { negrita: 'Respaldo automatizado' })
  parrafo(p.disponibilidad.restauracion, { negrita: 'Restauración probada' })
  parrafo(p.disponibilidad.snapshots, { negrita: 'Snapshots' })
  h2('5.5 Aplicación del caso en funcionamiento')
  if (p.appRegistros.length || p.appUsuarios.length) {
    parrafo(
      `Datos leídos en vivo desde la base ti3062_13 (bd-13) por el agente de web-13 y enviados a Cloudflare: ${p.sync?.app || '-'}. Por minimización de datos, el RUT y el nombre se enmascaran en la EC2 antes del envío; las fechas están en UTC.`,
      { negrita: 'Control de acceso a laboratorio' },
    )
    if (p.appRegistros.length)
      tabla(['N.°', 'Fecha y hora (UTC)', 'RUT', 'Nombre', 'Laboratorio', 'Tipo'], col(p.appRegistros.slice(0, 20), 'id', 'fecha', 'rut', 'nombre', 'laboratorio', 'tipo'))
    if (p.appUsuarios.length) tabla(['RUT', 'Nombre', 'Carrera', 'Creado (UTC)'], col(p.appUsuarios, 'rut', 'nombre', 'carrera', 'creado'))
  } else parrafo('Sin datos recibidos de la aplicación.')
  h2('5.6 Bitácora de implementación')
  tabla(
    ['Fecha', 'Categoría', 'Configuración', 'Responsable', 'Ref.'],
    col(p.bitacora, 'fecha', 'categoria', 'configuracion', 'responsable', 'referencia'),
    { 0: { cellWidth: 19 }, 1: { cellWidth: 24 } },
  )
  h2('5.7 Evidencias de implementación')
  const conImg = p.bitacora.filter((b) => b.imagen)
  if (!conImg.length) parrafo('Sin capturas adjuntas.')
  for (const b of conImg)
    evidencia(
      b.imagen,
      b.evidenciaTitulo || b.configuracion,
      [b.evidenciaDescripcion, b.comando ? `Comando: ${b.comando}` : ''].filter(Boolean).join(' · '),
      `${b.referencia || '-'} · ${b.fecha || ''} · Responsable: ${b.responsable || '-'}`,
    )

  // ===== 6. Validación =====
  h1('6. Validación')
  h2('6.1 Pruebas técnicas')
  tabla(
    ['ID', 'Objetivo', 'Comando', 'Esperado', 'Obtenido', 'Estado', 'Control'],
    col(p.pruebas, 'id', 'objetivo', 'comando', 'esperado', 'obtenido', 'estado', 'control'),
    { 0: { cellWidth: 10, fontStyle: 'bold' } },
  )
  h2('6.2 Verificación de controles')
  tabla(
    ['Control', 'Estado', 'Pruebas asociadas', 'Resultado'],
    p.controles.map((c) => {
      const base = c.codigo.split('(')[0].trim()
      const ps = p.pruebas.filter((x) => (x.control || '').includes(base))
      return [
        `${c.codigo} ${c.nombre}`,
        c.estado,
        ps.map((x) => x.id).join(', ') || '-',
        ps.map((x) => `${x.id}: ${x.estado}`).join(', ') || 'Sin prueba asociada',
      ]
    }),
  )
  h2('6.3 Hallazgos')
  tabla(
    ['ID', 'Hallazgo', 'Clasificación', 'Corrección / mejora'],
    col(p.hallazgos, 'id', 'descripcion', 'clasificacion', 'correccion'),
    { 0: { cellWidth: 12 } },
  )
  h2('6.4 Contraste con requerimientos y NIST')
  tabla(['Hallazgo', 'RF/RNF', 'Control NIST', 'Riesgo e impacto'], col(p.hallazgos, 'id', 'requerimiento', 'control', 'impacto'), { 0: { cellWidth: 16 } })
  const pImg = p.pruebas.filter((x) => x.imagen)
  if (pImg.length) {
    h2('6.5 Evidencias de pruebas')
    for (const x of pImg) evidencia(x.imagen, `${x.id} - ${x.objetivo}`, `Obtenido: ${x.obtenido || '-'} · Comando: ${x.comando || '-'}`, `Prueba ${x.id} · Control ${x.control || '-'} · ${x.estado}`)
  }

  // ===== 7. Evaluación final =====
  h1('7. Evaluación final')
  h2('7.1 Análisis CIA')
  tabla(['Dimensión', 'Controles', 'Verificación', 'Impacto operativo'], col(p.cia, 'dimension', 'controles', 'verificacion', 'impacto'), { 0: { cellWidth: 26, fontStyle: 'bold' } })
  h2('7.2 Riesgos residuales')
  tabla(['ID', 'Riesgo', 'Impacto', 'Prob.', 'Nivel', 'Tratamiento'], col(p.riesgos, 'id', 'riesgo', 'impacto', 'probabilidad', 'nivel', 'tratamiento'), { 0: { cellWidth: 11 } })
  h2('7.3 Coherencia con Gobierno TI')
  tabla(['Dimensión', 'Práctica aplicada', 'Evidencia / control'], col(p.gobierno, 'dimension', 'practica', 'evidencia'), { 0: { cellWidth: 26, fontStyle: 'bold' } })
  h2('7.4 Acciones de mejora')
  tabla(['ID', 'Acción', 'Control NIST', 'Impacto esperado', 'Prioridad'], col(p.mejoras, 'id', 'accion', 'control', 'impacto', 'prioridad'), { 0: { cellWidth: 11 } })

  // Encabezado y pie en todas las páginas (excepto portada)
  const n = doc.getNumberOfPages()
  for (let i = 2; i <= n; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...GRIS)
    doc.text(limpiar(`${p.meta.asignatura} · Proyecto ${p.meta.numeroLista} · ${p.meta.estudiante}`), M, 10)
    doc.text(limpiar(`Generado por el sistema el ${generado.toLocaleString('es-CL')}`), W - M, 10, { align: 'right' })
    doc.setDrawColor(220).setLineWidth(0.2).line(M, 12, W - M, 12)
    doc.text(`Página ${i} de ${n}`, W - M, H - 8, { align: 'right' })
    doc.text(limpiar(p.meta.urlSistema || ''), M, H - 8)
  }

  doc.save(`documento-tecnico-ti3062-${p.meta.numeroLista || 'NN'}.pdf`)
}
