import { useEffect, useRef, useState } from 'react'
import type { Proyecto } from './types'
import { cargar, exportarJSON, guardar, importarJSON, proyectoSemilla } from './store'
import { indicadores } from './indicadores'
import { ListEditor, ObjForm, type Ctx } from './components'
import { generarPDF } from './pdf'
import { CAPAS } from './schema'
import { MENU, Sidebar, type Destino, type Tab } from './menu'
import { aplicarSync, fechaCL, pedirSync } from './sync'

/** Tono semántico de la paleta según el valor mostrado. */
export function tono(v: string): 'ok' | 'warn' | 'bad' | 'base' {
  const x = v.toLowerCase()
  if (['completada', 'aprobada', 'aprobadas', 'implementado', 'bajo', 'cumple'].includes(x)) return 'ok'
  if (['en progreso', 'pendiente', 'pendientes', 'medio'].includes(x)) return 'warn'
  if (['fallida', 'fallidas', 'bloqueada', 'alto', 'crítico', 'no cumple'].includes(x)) return 'bad'
  return 'base'
}

export default function App() {
  const [p, setPState] = useState<Proyecto | null>(null)
  const [dest, setDest] = useState<Destino & { n: number }>({ tab: 'panel', n: 0 })
  const [menu, setMenu] = useState(false)
  const tab = dest.tab
  const ir = (d: Destino) => setDest((x) => ({ ...d, n: x.n + 1 }))
  const setTab = (t: Tab) => ir({ tab: t })
  const [estado, setEstado] = useState('')
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    cargar().then(setPState)
  }, [])

  // Al navegar desde el menú: desplazarse a la sección (o al inicio del módulo).
  useEffect(() => {
    const id = window.setTimeout(() => {
      const el = dest.ancla ? document.getElementById(dest.ancla) : null
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      else window.scrollTo({ top: 0, behavior: 'smooth' })
    }, 30)
    return () => window.clearTimeout(id)
  }, [dest])

  const setP: Ctx['setP'] = (fn) =>
    setPState((prev) => {
      const next = fn(prev!)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        guardar(next)
          .then(() => setEstado('Guardado en el navegador'))
          .catch(() => setEstado('⚠ No se pudo guardar en el navegador'))
      }, 400)
      return next
    })

  if (!p) return <div className="loading">Cargando proyecto…</div>
  const ctx: Ctx = { p, setP }

  return (
    <div className="layout">
      <div className="app">
      <header>
        <div>
          <span className="crumb">{MENU.find((g) => g.items.some((i) => i.tab === tab))?.categoria}</span>
          <h1>Sistema de Gestión del Proyecto · TI3062-{p.meta.numeroLista}</h1>
          <small>
            {p.meta.titulo} · {p.meta.estudiante}
          </small>
        </div>
        <div className="header-actions">
          <span className="saved">{estado}</span>
          <button className="btn" onClick={() => generarPDF(p)}>
            Generar PDF
          </button>
          <button className="btn ghost menu-toggle" onClick={() => setMenu(true)}>
            ☰ Menú
          </button>
        </div>
      </header>
      <main>
        {tab === 'panel' && <Panel ctx={ctx} ir={setTab} />}
        {tab === 'plan' && <Planificacion ctx={ctx} />}
        {tab === 'problema' && (
          <>
            <ObjForm ctx={ctx} k="problematica" />
            <ListEditor ctx={ctx} k="caracteristicas" minimo="Entre 3 y 5 características clave, ligadas al diseño." />
            <ListEditor ctx={ctx} k="requerimientos" minimo="Mínimo 4 funcionales y 4 no funcionales (seguridad, disponibilidad y rendimiento)." />
          </>
        )}
        {tab === 'cloud' && <Cloud ctx={ctx} />}
        {tab === 'nist' && <Nist ctx={ctx} />}
        {tab === 'impl' && (
          <>
            <SyncAws ctx={ctx} />
            <ListEditor ctx={ctx} k="infraestructura" />
            <ListEditor ctx={ctx} k="securityGroups" />
            <ListEditor ctx={ctx} k="identidades" minimo="Se llena al sincronizar desde AWS (usuarios de los grupos _13, directorios, sudoers y métodos SSH). También puedes editarlo a mano." />
            <ListEditor ctx={ctx} k="firewall" minimo="Se llena al sincronizar desde AWS (ufw status numbered). Completa la justificación para mostrar la coherencia con los Security Groups." />
            <ListEditor ctx={ctx} k="configSsh" />
            <ListEditor ctx={ctx} k="reglasAuditd" />
            <ListEditor ctx={ctx} k="verificaciones" minimo="Calculada en cada sincronización a partir del estado real de web-13 y bd-13." />
            <ObjForm ctx={ctx} k="disponibilidad" />
            <ListEditor ctx={ctx} k="bitacora" minimo="Cada configuración con fecha, responsable, comando, justificación y captura. No incluir llaves privadas, secretos MFA ni códigos QR." />
          </>
        )}
        {tab === 'valid' && (
          <>
            <ListEditor ctx={ctx} k="pruebas" minimo="P1 a P4 obligatorias. Una prueba fallida documentada como hallazgo no resta." />
            <ListEditor ctx={ctx} k="hallazgos" />
            <ListEditor ctx={ctx} k="cia" />
            <ListEditor ctx={ctx} k="riesgos" minimo="Mínimo 3 riesgos residuales con impacto." />
            <ListEditor ctx={ctx} k="gobierno" />
            <ListEditor ctx={ctx} k="mejoras" minimo="Mínimo 3 acciones de mejora con su control NIST." />
          </>
        )}
        {tab === 'doc' && <Documento ctx={ctx} />}
      </main>
      <footer>
        {p.meta.estudiante} · N.° {p.meta.numeroLista} · <a href={p.meta.urlRepo}>{p.meta.urlRepo}</a>
      </footer>
      </div>
      <Sidebar p={p} actual={dest} ir={ir} abierto={menu} cerrar={() => setMenu(false)} />
    </div>
  )
}

function Kpi({ v, l, sub, t = 'base' }: { v: string | number; l: string; sub?: string; t?: ReturnType<typeof tono> }) {
  return (
    <div className={'kpi ' + t}>
      <div className="kpi-v">{v}</div>
      <div className="kpi-l">{l}</div>
      {sub && <div className="kpi-s">{sub}</div>}
    </div>
  )
}

function Barras({ datos }: { datos: Record<string, number> }) {
  const max = Math.max(1, ...Object.values(datos))
  return (
    <div className="bars">
      {Object.entries(datos).map(([k, v]) => (
        <div key={k} className="bar-row">
          <span>{k}</span>
          <div className="bar">
            <div className={tono(k)} style={{ width: `${(v / max) * 100}%` }} />
          </div>
          <b>{v}</b>
        </div>
      ))}
    </div>
  )
}

function Panel({ ctx, ir }: { ctx: Ctx; ir: (t: Tab) => void }) {
  const i = indicadores(ctx.p)
  const nivel = (x: number): ReturnType<typeof tono> => (x >= 75 ? 'ok' : x >= 40 ? 'warn' : 'bad')
  const altos = (i.riesgosPorNivel['Alto'] ?? 0) + (i.riesgosPorNivel['Crítico'] ?? 0)
  return (
    <>
      <section className="kpis">
        <Kpi t={nivel(i.avance)} v={`${i.avance}%`} l="Avance del proyecto" sub={`${i.completadas}/${i.totalTareas} tareas completadas`} />
        <Kpi t={nivel(i.totalControles ? (i.controlesImpl / i.totalControles) * 100 : 0)} v={`${i.controlesImpl}/${i.totalControles}`} l="Controles implementados" />
        <Kpi t={i.fallidas ? 'bad' : i.pendientes ? 'warn' : 'ok'} v={`${i.aprobadas}/${i.totalPruebas}`} l="Pruebas aprobadas" sub={`${i.fallidas} fallidas · ${i.pendientes} pendientes`} />
        <Kpi t={altos ? 'bad' : i.riesgos ? 'warn' : 'ok'} v={i.riesgos} l="Riesgos residuales" sub={`${altos} de nivel alto o crítico`} />
        <Kpi v={`${i.rf} / ${i.rnf}`} l="RF / RNF" />
        <Kpi t={i.completadasSinEvidencia ? 'warn' : 'ok'} v={i.evidencias} l="Evidencias adjuntas" sub={`${i.completadasSinEvidencia} tareas completadas sin captura`} />
        <Kpi
          t={!i.totalVerif ? 'base' : i.verifCumple === i.totalVerif ? 'ok' : i.verifCumple / i.totalVerif >= 0.5 ? 'warn' : 'bad'}
          v={i.totalVerif ? `${i.verifCumple}/${i.totalVerif}` : '—'}
          l="Endurecimiento verificado"
          sub={i.ultimaSync ? `Sync AWS: ${fechaCL(i.ultimaSync)}` : 'Sin sincronizar con AWS'}
        />
      </section>
      <div className="progress">
        <div className={nivel(i.avance)} style={{ width: `${i.avance}%` }} />
      </div>
      <div className="two">
        <section className="card">
          <h3>Tareas por estado</h3>
          <Barras datos={i.tareasPorEstado} />
        </section>
        <section className="card">
          <h3>Tareas por rol</h3>
          <Barras datos={i.tareasPorRol} />
        </section>
        <section className="card">
          <h3>Pruebas</h3>
          <Barras datos={{ Aprobadas: i.aprobadas, Fallidas: i.fallidas, Pendientes: i.pendientes }} />
        </section>
        <section className="card">
          <h3>Riesgos residuales por nivel</h3>
          <Barras datos={i.riesgosPorNivel} />
        </section>
      </div>
      <section className="card">
        <h3>Próximas tareas</h3>
        <table className="tbl">
          <thead>
            <tr>
              <th>ID</th>
              <th>Tarea</th>
              <th>Rol</th>
              <th>Término</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {ctx.p.tareas
              .filter((t) => t.estado !== 'Completada')
              .slice(0, 8)
              .map((t) => (
                <tr key={t._id}>
                  <td>{t.id}</td>
                  <td>{t.nombre}</td>
                  <td>{t.rol}</td>
                  <td>{t.termino}</td>
                  <td>
                    <span className={'badge ' + (t.estado || '').replace(/\s/g, '-').toLowerCase()}>{t.estado}</span>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        <button className="btn ghost" onClick={() => ir('plan')}>
          Ver planificación
        </button>
      </section>
    </>
  )
}

function Gantt({ ctx }: { ctx: Ctx }) {
  const tareas = ctx.p.tareas.filter((t) => t.inicio && t.termino)
  if (!tareas.length) return null
  const dia = 86400000
  const ini = Math.min(...tareas.map((t) => Date.parse(t.inicio)))
  const fin = Math.max(...tareas.map((t) => Date.parse(t.termino))) + dia
  const total = fin - ini
  return (
    <section className="card" id="cronograma">
      <h3>Cronograma</h3>
      <div className="gantt">
        {tareas.map((t) => {
          const a = Date.parse(t.inicio)
          const b = Date.parse(t.termino) + dia
          return (
            <div key={t._id} className="g-row">
              <span className="g-label">
                {t.id} {t.nombre}
              </span>
              <div className="g-track">
                <div
                  className={'g-bar ' + (t.estado || '').replace(/\s/g, '-').toLowerCase()}
                  style={{ left: `${((a - ini) / total) * 100}%`, width: `${((b - a) / total) * 100}%` }}
                  title={`${t.inicio} → ${t.termino} · ${t.estado}`}
                />
              </div>
            </div>
          )
        })}
      </div>
      <p className="muted">
        {new Date(ini).toISOString().slice(0, 10)} → {new Date(fin - dia).toISOString().slice(0, 10)}
      </p>
    </section>
  )
}

function Planificacion({ ctx }: { ctx: Ctx }) {
  return (
    <>
      <ListEditor ctx={ctx} k="hitos" minimo="Mínimo 3 hitos." />
      <ListEditor ctx={ctx} k="tareas" minimo="Mínimo 10 tareas con responsable, fechas, dependencia, estado y rol (administración, desarrollo o auditoría)." />
      <Gantt ctx={ctx} />
    </>
  )
}

function Cloud({ ctx }: { ctx: Ctx }) {
  const prov = ctx.p.proveedores
  const filas: [string, string][] = [
    ['servicio', 'Servicio equivalente'],
    ['seguridad', 'Seguridad'],
    ['disponibilidad', 'Disponibilidad'],
    ['costo', 'Costo mensual (USD)'],
    ['fuente', 'Fuente'],
    ['beneficios', 'Beneficios'],
    ['limitaciones', 'Limitaciones'],
    ['riesgos', 'Riesgos'],
  ]
  return (
    <>
      <ListEditor ctx={ctx} k="proveedores" minimo="Mínimo 2 proveedores (AWS y otro), con costo desde la calculadora oficial." />
      {prov.length > 1 && (
        <section className="card" id="comparativa">
          <h3>Tabla comparativa</h3>
          <div className="scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Criterio</th>
                  {prov.map((x) => (
                    <th key={x._id}>{x.proveedor}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map(([k, l]) => (
                  <tr key={k}>
                    <td>
                      <b>{l}</b>
                    </td>
                    {prov.map((x) => (
                      <td key={x._id}>{x[k]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <ObjForm ctx={ctx} k="seleccion" />
    </>
  )
}

function Nist({ ctx }: { ctx: Ctx }) {
  return (
    <>
      <ListEditor ctx={ctx} k="controles" minimo="Mínimo 3 controles identificados por código (ej. AC-6, IA-2(1), SC-7)." />
      <ListEditor ctx={ctx} k="componentesAcceso" />
      <section className="card" id="capas">
        <h3>Integración por capas</h3>
        <div className="capas">
          {CAPAS.map((c) => (
            <div key={c} className="capa">
              <h4>{c}</h4>
              {ctx.p.controles
                .filter((x) => x.capa === c)
                .map((x) => (
                  <div key={x._id} className="chip">
                    <b>{x.codigo}</b> {x.nombre}
                  </div>
                ))}
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function Documento({ ctx }: { ctx: Ctx }) {
  const [msg, setMsg] = useState('')
  return (
    <>
      <ObjForm ctx={ctx} k="meta" />
      <section className="card" id="pdf">
        <h3>Documento técnico</h3>
        <p>El PDF se construye en el momento a partir de los datos registrados en el sistema. Cualquier cambio en un módulo se refleja al regenerarlo.</p>
        <button className="btn" onClick={() => generarPDF(ctx.p)}>
          Generar PDF
        </button>
      </section>
      <section className="card" id="json">
        <h3>Datos del proyecto (JSON)</h3>
        <p>Los datos se guardan automáticamente en el navegador (IndexedDB). Exporta el JSON para actualizar <code>/data/proyecto-{ctx.p.meta.numeroLista}.json</code> en el repositorio.</p>
        <div className="row-actions">
          <button className="btn" onClick={() => exportarJSON(ctx.p)}>
            Exportar JSON
          </button>
          <label className="btn ghost">
            Importar JSON
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  const nuevo = await importarJSON(f)
                  ctx.setP(() => nuevo)
                  setMsg(`Proyecto restaurado desde ${f.name}.`)
                } catch (err) {
                  setMsg('Error: ' + (err as Error).message)
                }
              }}
            />
          </label>
          <button
            className="btn danger"
            onClick={() => {
              if (confirm('¿Reemplazar los datos del navegador por el archivo del repositorio?')) {
                ctx.setP(() => proyectoSemilla())
                setMsg('Proyecto restaurado desde el archivo del repositorio.')
              }
            }}
          >
            Restaurar desde repositorio
          </button>
        </div>
        {msg && <p className="msg">{msg}</p>}
      </section>
    </>
  )
}

function SyncAws({ ctx }: { ctx: Ctx }) {
  const [clave, setClave] = useState(() => {
    try {
      return sessionStorage.getItem('ti3062-13:sync') ?? ''
    } catch {
      return ''
    }
  })
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error' | 'cargando'; texto: string } | null>(null)
  const s = ctx.p.sync

  const sincronizar = async () => {
    setEstado({ tipo: 'cargando', texto: 'Consultando web-13 y bd-13…' })
    try {
      const datos = await pedirSync(clave)
      try {
        sessionStorage.setItem('ti3062-13:sync', clave)
      } catch {
        /* sin sessionStorage */
      }
      let resumen = ''
      ctx.setP((p) => {
        const r = aplicarSync(p, datos)
        resumen = r.resumen
        return r.p
      })
      setEstado({ tipo: 'ok', texto: `Sincronizado: ${resumen || 'datos actualizados'}. Exporta el JSON para dejarlo en el repositorio.` })
    } catch (e) {
      setEstado({ tipo: 'error', texto: (e as Error).message })
    }
  }

  return (
    <section className="card sync" id="sync">
      <div className="card-head">
        <h3>Sincronizar desde AWS</h3>
        {s.fecha && <span className="badge cumple">Última: {fechaCL(s.fecha)}</span>}
      </div>
      <p className="muted">
        Lee el último estado guardado por el recolector en <code>ti3062_13.estado_seguridad</code> (UFW, grupos, usuarios, sudoers, SSH, MFA, auditd, LUKS y cron) a través de la API de
        solo lectura de web-13, y actualiza los módulos y el PDF. Lo sincronizado queda guardado aunque el laboratorio se apague.
      </p>
      <div className="row-actions">
        <input
          type="password"
          className="search"
          placeholder="Clave de sincronización"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && clave && sincronizar()}
        />
        <button className="btn" disabled={!clave || estado?.tipo === 'cargando'} onClick={sincronizar}>
          {estado?.tipo === 'cargando' ? 'Sincronizando…' : 'Sincronizar'}
        </button>
      </div>
      {estado && <p className={'msg ' + estado.tipo}>{estado.texto}</p>}
      {s.instancias && (
        <p className="muted">
          Instancias: {s.instancias} · {s.resumen}
        </p>
      )}
    </section>
  )
}
