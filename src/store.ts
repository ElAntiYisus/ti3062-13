import { get, set } from 'idb-keyval'
import seed from '../data/proyecto-13.json'
import type { Proyecto, Row } from './types'
import { listSchemas } from './schema'

const KEY = 'ti3062-13:proyecto'

export const uid = () => Math.random().toString(36).slice(2, 10)

/** Normaliza un proyecto importado: agrega _id faltantes y listas vacías. */
export function normalizar(data: unknown): Proyecto {
  if (!data || typeof data !== 'object') throw new Error('El archivo no contiene un proyecto válido.')
  const p = structuredClone(data) as Proyecto
  if (!p.meta || !Array.isArray(p.tareas)) throw new Error('El archivo no tiene la estructura del proyecto (meta, tareas…).')
  for (const k of Object.keys(listSchemas) as (keyof typeof listSchemas)[]) {
    const arr = (p[k] ?? []) as Row[]
    p[k] = arr.map((r) => ({ ...r, _id: r._id || uid() })) as never
  }
  p.problematica ??= {}
  p.seleccion ??= {}
  p.disponibilidad ??= {}
  p.sync ??= {}
  p.version ??= 1
  return p
}

export function proyectoSemilla(): Proyecto {
  return normalizar(seed)
}

export async function cargar(): Promise<Proyecto> {
  try {
    const guardado = await get<Proyecto>(KEY)
    if (guardado) return normalizar(guardado)
  } catch {
    /* sin IndexedDB: se usa la semilla */
  }
  return proyectoSemilla()
}

export async function guardar(p: Proyecto) {
  await set(KEY, p)
}

export function exportarJSON(p: Proyecto) {
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `proyecto-${p.meta.numeroLista || 'NN'}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

export async function importarJSON(file: File): Promise<Proyecto> {
  const texto = await file.text()
  return normalizar(JSON.parse(texto))
}

/** Comprime una imagen a JPEG (máx. 1400 px de ancho) y la devuelve como data URL. */
export function comprimirImagen(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const max = 1400
      const esc = Math.min(1, max / img.width)
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * esc)
      c.height = Math.round(img.height * esc)
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0, c.width, c.height)
      resolve(c.toDataURL('image/jpeg', 0.82))
      URL.revokeObjectURL(img.src)
    }
    img.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    img.src = URL.createObjectURL(file)
  })
}
