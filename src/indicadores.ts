import type { Proyecto } from './types'

const contar = <T extends Record<string, string>>(arr: T[], key: string) =>
  arr.reduce<Record<string, number>>((acc, r) => {
    const v = r[key] || 'Sin definir'
    acc[v] = (acc[v] ?? 0) + 1
    return acc
  }, {})

/** Indicadores calculados automáticamente desde los datos del proyecto. */
export function indicadores(p: Proyecto) {
  const totalTareas = p.tareas.length
  const completadas = p.tareas.filter((t) => t.estado === 'Completada').length
  const enProgreso = p.tareas.filter((t) => t.estado === 'En progreso').length
  // Avance ponderado: completada = 1, en progreso = 0,5
  const avance = totalTareas ? Math.round(((completadas + enProgreso * 0.5) / totalTareas) * 100) : 0

  const controlesImpl = p.controles.filter((c) => c.estado === 'Implementado').length
  const aprobadas = p.pruebas.filter((x) => x.estado === 'Aprobada').length
  const fallidas = p.pruebas.filter((x) => x.estado === 'Fallida').length
  const pendientes = p.pruebas.filter((x) => x.estado !== 'Aprobada' && x.estado !== 'Fallida').length
  const evidencias = p.bitacora.filter((b) => b.imagen).length + p.pruebas.filter((x) => x.imagen).length + p.tareas.filter((t) => t.imagen).length
  const completadasSinEvidencia = p.tareas.filter((t) => t.estado === 'Completada' && !t.imagen).length
  const verifCumple = p.verificaciones.filter((v) => v.estado === 'Cumple').length

  return {
    avance,
    totalTareas,
    completadas,
    tareasPorEstado: contar(p.tareas, 'estado'),
    tareasPorRol: contar(p.tareas, 'rol'),
    controlesImpl,
    totalControles: p.controles.length,
    aprobadas,
    fallidas,
    pendientes,
    totalPruebas: p.pruebas.length,
    riesgos: p.riesgos.length,
    riesgosPorNivel: contar(p.riesgos, 'nivel'),
    rf: p.requerimientos.filter((r) => r.tipo === 'Funcional').length,
    rnf: p.requerimientos.filter((r) => r.tipo === 'No funcional').length,
    hallazgos: p.hallazgos.length,
    evidencias,
    completadasSinEvidencia,
    verifCumple,
    totalVerif: p.verificaciones.length,
    ultimaSync: p.sync?.fecha ?? '',
    registrosBitacora: p.bitacora.length,
  }
}
