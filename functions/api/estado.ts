// ============================================================
// Cloudflare Pages Function: /api/estado  (TI3062-13)
// Modelo push: el agente de la EC2 (web-13) envía su estado cada 10 s.
//   POST  → valida el token (Authorization: Bearer INGEST_TOKEN), enmascara IP públicas
//           y guarda el último estado de cada instancia en Cloudflare D1.
//   GET   → entrega el último estado guardado a la interfaz web (solo lectura).
// La EC2 no acepta conexiones entrantes para esto: solo sale por HTTPS hacia Cloudflare.
// Configuración (Pages > Settings):
//   Bindings  → D1 database, nombre de variable: DB
//   Variables → INGEST_TOKEN (Secret), el mismo de /etc/ti3062/agente.ini
// ============================================================
interface Stmt {
  bind(...valores: unknown[]): Stmt
  run(): Promise<unknown>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
}
interface D1 {
  prepare(sql: string): Stmt
  batch(sentencias: Stmt[]): Promise<unknown>
}
interface Env {
  DB?: D1
  INGEST_TOKEN?: string
}
type Ctx = { request: Request; env: Env }

const MAX_BYTES = 1_000_000
const CREAR =
  'CREATE TABLE IF NOT EXISTS estado (instancia TEXT PRIMARY KEY, contenido TEXT NOT NULL, recolectado TEXT, recibido TEXT NOT NULL)'
const CREAR_APP = 'CREATE TABLE IF NOT EXISTS aplicacion (id INTEGER PRIMARY KEY CHECK (id = 1), contenido TEXT NOT NULL, recibido TEXT NOT NULL)'

const json = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })

/** Comparación en tiempo constante del token. */
function iguales(a: string, b: string) {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  let d = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return d === 0
}

/** Enmascara IPv4 públicas (p. ej. la IP del administrador en UFW) antes de guardar. */
const enmascarar = (v: unknown): unknown => {
  if (typeof v === 'string')
    return v.replace(/\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g, (ip, a, b) => {
      const x = Number(a)
      const y = Number(b)
      const privada = x === 10 || x === 127 || x === 0 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168)
      return privada ? ip : `${a}.${b}.x.x`
    })
  if (Array.isArray(v)) return v.map(enmascarar)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enmascarar(x)]))
  return v
}

export const onRequestPost = async ({ request, env }: Ctx) => {
  if (!env.DB || !env.INGEST_TOKEN) return json(500, { error: 'Falta el binding D1 "DB" o el secreto INGEST_TOKEN.' })
  const auth = request.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ') || !iguales(auth.slice(7).trim(), env.INGEST_TOKEN)) return json(401, { error: 'No autorizado' })

  const texto = await request.text()
  if (texto.length > MAX_BYTES) return json(413, { error: 'Carga demasiado grande' })
  let datos: { instancias?: unknown; aplicacion?: unknown }
  try {
    datos = JSON.parse(texto)
  } catch {
    return json(400, { error: 'JSON inválido' })
  }
  const lista = Array.isArray(datos.instancias) ? datos.instancias : []
  const validas = lista.filter(
    (i): i is Record<string, unknown> & { instancia: string } =>
      !!i && typeof i === 'object' && typeof (i as { instancia?: unknown }).instancia === 'string' && /^[a-z0-9-]{1,30}$/.test((i as { instancia: string }).instancia),
  )
  if (!validas.length || validas.length > 5) return json(400, { error: 'Se esperan entre 1 y 5 instancias válidas' })

  const ahora = new Date().toISOString()
  await env.DB.batch([env.DB.prepare(CREAR), env.DB.prepare(CREAR_APP)])
  const app = datos.aplicacion && typeof datos.aplicacion === 'object' && !Array.isArray(datos.aplicacion) ? datos.aplicacion : null
  await env.DB.batch([
    ...(app
      ? [
          env.DB.prepare(
            'INSERT INTO aplicacion (id, contenido, recibido) VALUES (1, ?1, ?2) ON CONFLICT(id) DO UPDATE SET contenido = excluded.contenido, recibido = excluded.recibido',
          ).bind(JSON.stringify(enmascarar(app)), ahora),
        ]
      : []),
    ...validas.map((i) =>
      env
        .DB!.prepare(
          'INSERT INTO estado (instancia, contenido, recolectado, recibido) VALUES (?1, ?2, ?3, ?4) ' +
            'ON CONFLICT(instancia) DO UPDATE SET contenido = excluded.contenido, recolectado = excluded.recolectado, recibido = excluded.recibido',
        )
        .bind(i.instancia, JSON.stringify(enmascarar(i)), String(i.recolectado ?? ''), ahora),
    ),
  ])
  return json(200, { ok: true, guardadas: validas.map((i) => i.instancia), aplicacion: !!app, recibido: ahora })
}

export const onRequestGet = async ({ env }: Ctx) => {
  if (!env.DB) return json(500, { error: 'Falta el binding D1 "DB" en Cloudflare Pages.' })
  type Fila = { contenido: string; recibido: string }
  let filas: Fila[] = []
  let app: Fila | undefined
  try {
    filas = (await env.DB.prepare('SELECT contenido, recibido FROM estado ORDER BY instancia DESC').all<Fila>()).results
    app = (await env.DB.prepare('SELECT contenido, recibido FROM aplicacion WHERE id = 1').all<Fila>()).results[0]
  } catch {
    // las tablas se crean con el primer envío del agente
  }
  return json(200, {
    generado: new Date().toISOString(),
    origen: 'Agente EC2 (push cada 10 s) -> Cloudflare D1',
    instancias: filas.map((f) => ({ ...JSON.parse(f.contenido), recibido: f.recibido })),
    aplicacion: app ? { ...JSON.parse(app.contenido), recibido: app.recibido } : null,
  })
}
