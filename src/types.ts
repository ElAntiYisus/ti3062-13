export type Row = { _id: string } & Record<string, string>

export interface Proyecto {
  version: number
  meta: Record<string, string>
  hitos: Row[]
  tareas: Row[]
  problematica: Record<string, string>
  caracteristicas: Row[]
  requerimientos: Row[]
  proveedores: Row[]
  seleccion: Record<string, string>
  componentesAcceso: Row[]
  controles: Row[]
  infraestructura: Row[]
  securityGroups: Row[]
  identidades: Row[]
  firewall: Row[]
  configSsh: Row[]
  reglasAuditd: Row[]
  verificaciones: Row[]
  /** Datos en vivo de la aplicación del caso (RUT y nombre enmascarados). */
  appUsuarios: Row[]
  appRegistros: Row[]
  /** Última sincronización con AWS (fecha, origen, instancias, resumen). */
  sync: Record<string, string>
  disponibilidad: Record<string, string>
  bitacora: Row[]
  pruebas: Row[]
  hallazgos: Row[]
  cia: Row[]
  riesgos: Row[]
  gobierno: Row[]
  mejoras: Row[]
}

export type ListKey = {
  [K in keyof Proyecto]: Proyecto[K] extends Row[] ? K : never
}[keyof Proyecto]

export type ObjKey = 'meta' | 'problematica' | 'seleccion' | 'disponibilidad'

export type FieldType = 'text' | 'textarea' | 'date' | 'select' | 'image'

export interface Field {
  key: string
  label: string
  type?: FieldType
  options?: string[]
  wide?: boolean
}
