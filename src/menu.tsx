import { useState } from 'react'
import type { Proyecto } from './types'

export type Tab = 'panel' | 'plan' | 'problema' | 'cloud' | 'nist' | 'impl' | 'valid' | 'doc'

/** Destino del menú: módulo (tab) + sección dentro del módulo (ancla). */
export interface Destino {
  tab: Tab
  ancla?: string
}

interface Item extends Destino {
  label: string
  /** Clave de lista en el proyecto para mostrar el contador de registros. */
  lista?: keyof Proyecto
}

export const MENU: { categoria: string; items: Item[] }[] = [
  { categoria: 'General', items: [{ tab: 'panel', label: 'Panel de indicadores' }] },
  {
    categoria: 'Planificación',
    items: [
      { tab: 'plan', ancla: 'hitos', label: 'Hitos', lista: 'hitos' },
      { tab: 'plan', ancla: 'tareas', label: 'Tareas', lista: 'tareas' },
      { tab: 'plan', ancla: 'cronograma', label: 'Cronograma' },
    ],
  },
  {
    categoria: 'Análisis',
    items: [
      { tab: 'problema', ancla: 'problematica', label: 'Problemática' },
      { tab: 'problema', ancla: 'caracteristicas', label: 'Características clave', lista: 'caracteristicas' },
      { tab: 'problema', ancla: 'requerimientos', label: 'Requerimientos', lista: 'requerimientos' },
      { tab: 'cloud', ancla: 'proveedores', label: 'Alternativas cloud', lista: 'proveedores' },
      { tab: 'cloud', ancla: 'comparativa', label: 'Tabla comparativa' },
      { tab: 'cloud', ancla: 'seleccion', label: 'Selección justificada' },
    ],
  },
  {
    categoria: 'Seguridad NIST',
    items: [
      { tab: 'nist', ancla: 'controles', label: 'Controles SP 800-53', lista: 'controles' },
      { tab: 'nist', ancla: 'componentesAcceso', label: 'Control de acceso', lista: 'componentesAcceso' },
      { tab: 'nist', ancla: 'capas', label: 'Integración por capas' },
    ],
  },
  {
    categoria: 'Implementación',
    items: [
      { tab: 'impl', ancla: 'sync', label: 'Estado en vivo (EC2)' },
      { tab: 'impl', ancla: 'infraestructura', label: 'Topología y direccionamiento', lista: 'infraestructura' },
      { tab: 'impl', ancla: 'securityGroups', label: 'Security Groups', lista: 'securityGroups' },
      { tab: 'impl', ancla: 'identidades', label: 'Usuarios y grupos', lista: 'identidades' },
      { tab: 'impl', ancla: 'firewall', label: 'Firewall UFW', lista: 'firewall' },
      { tab: 'impl', ancla: 'configSsh', label: 'Configuración SSH', lista: 'configSsh' },
      { tab: 'impl', ancla: 'reglasAuditd', label: 'Reglas auditd', lista: 'reglasAuditd' },
      { tab: 'impl', ancla: 'verificaciones', label: 'Verificación automática', lista: 'verificaciones' },
      { tab: 'impl', ancla: 'disponibilidad', label: 'Disponibilidad y respaldo' },
      { tab: 'impl', ancla: 'bitacora', label: 'Bitácora', lista: 'bitacora' },
    ],
  },
  {
    categoria: 'Aplicación del caso',
    items: [
      { tab: 'impl', ancla: 'appRegistros', label: 'Registros de acceso', lista: 'appRegistros' },
      { tab: 'impl', ancla: 'appUsuarios', label: 'Usuarios de la app', lista: 'appUsuarios' },
    ],
  },
  {
    categoria: 'Validación y cierre',
    items: [
      { tab: 'valid', ancla: 'pruebas', label: 'Pruebas', lista: 'pruebas' },
      { tab: 'valid', ancla: 'hallazgos', label: 'Hallazgos', lista: 'hallazgos' },
      { tab: 'valid', ancla: 'cia', label: 'Análisis CIA', lista: 'cia' },
      { tab: 'valid', ancla: 'riesgos', label: 'Riesgos residuales', lista: 'riesgos' },
      { tab: 'valid', ancla: 'gobierno', label: 'Gobierno TI', lista: 'gobierno' },
      { tab: 'valid', ancla: 'mejoras', label: 'Acciones de mejora', lista: 'mejoras' },
    ],
  },
  {
    categoria: 'Entrega',
    items: [
      { tab: 'doc', ancla: 'meta', label: 'Datos del proyecto' },
      { tab: 'doc', ancla: 'pdf', label: 'Documento PDF' },
      { tab: 'doc', ancla: 'json', label: 'Datos JSON' },
    ],
  },
]

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

export function Sidebar({
  p,
  actual,
  ir,
  abierto,
  cerrar,
}: {
  p: Proyecto
  actual: Destino
  ir: (d: Destino) => void
  abierto: boolean
  cerrar: () => void
}) {
  const [q, setQ] = useState('')
  const t = norm(q.trim())
  const grupos = MENU.map((g) => ({
    ...g,
    items: t ? g.items.filter((i) => norm(i.label).includes(t) || norm(g.categoria).includes(t)) : g.items,
  })).filter((g) => g.items.length)

  return (
    <>
      {abierto && <div className="backdrop" onClick={cerrar} />}
      <aside className={'sidebar' + (abierto ? ' open' : '')}>
        <div className="side-brand">
          <span className="dot" />
          <div>
            <b>TI3062-{p.meta.numeroLista}</b>
            <small>Gestión del proyecto</small>
          </div>
        </div>
        <input className="side-search" placeholder="Buscar sección…" value={q} onChange={(e) => setQ(e.target.value)} />
        <nav className="side-nav">
          {grupos.map((g) => (
            <div key={g.categoria} className="side-group">
              <div className="side-cat">{g.categoria}</div>
              {g.items.map((i) => {
                const activo = actual.tab === i.tab && (actual.ancla ?? '') === (i.ancla ?? '')
                const n = i.lista ? (p[i.lista] as unknown[]).length : null
                return (
                  <button
                    key={i.label}
                    className={'side-item' + (activo ? ' active' : actual.tab === i.tab ? ' in-tab' : '')}
                    onClick={() => {
                      ir(i)
                      cerrar()
                    }}
                  >
                    <span>{i.label}</span>
                    {n !== null && <span className="side-count">{n}</span>}
                  </button>
                )
              })}
            </div>
          ))}
          {!grupos.length && <p className="muted side-empty">Sin resultados para “{q}”.</p>}
        </nav>
      </aside>
    </>
  )
}
