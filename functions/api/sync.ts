// ============================================================
// Cloudflare Pages Function: GET /api/sync
// Puente entre la página y la API de solo lectura de web-13.
// - La página envía la clave de sincronización (X-Sync-Key), que se compara con SYNC_KEY.
// - El token hacia AWS (AWS_API_TOKEN) nunca llega al navegador.
// Variables (Cloudflare Pages > Settings > Variables, tipo Secret):
//   SYNC_KEY, AWS_API_URL (https://184-194-130-170.sslip.io/api/estado.php), AWS_API_TOKEN
// ============================================================
interface Env {
  SYNC_KEY?: string
  AWS_API_URL?: string
  AWS_API_TOKEN?: string
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })

/** Comparación en tiempo constante para no filtrar la clave por tiempos de respuesta. */
function iguales(a: string, b: string) {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  let d = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return d === 0
}

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.SYNC_KEY || !env.AWS_API_URL || !env.AWS_API_TOKEN)
    return json(500, { error: 'Faltan las variables SYNC_KEY, AWS_API_URL o AWS_API_TOKEN en Cloudflare.' })
  if (!iguales(request.headers.get('X-Sync-Key') ?? '', env.SYNC_KEY)) return json(401, { error: 'Clave de sincronización incorrecta.' })

  try {
    const r = await fetch(env.AWS_API_URL, {
      headers: { 'X-Api-Token': env.AWS_API_TOKEN, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    })
    const cuerpo = await r.text()
    if (!r.ok) return json(502, { error: `La API de web-13 respondió ${r.status}.`, detalle: cuerpo.slice(0, 200) })
    return new Response(cuerpo, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })
  } catch {
    return json(504, { error: 'No se pudo contactar a web-13. ¿Está encendido el laboratorio de AWS?' })
  }
}
