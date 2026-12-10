import { useState } from 'react'
import type { Field, ListKey, ObjKey, Proyecto, Row } from './types'
import { listSchemas, objSchemas } from './schema'
import { comprimirImagen, uid } from './store'

export interface Ctx {
  p: Proyecto
  setP: (fn: (p: Proyecto) => Proyecto) => void
}

function Input({ f, value, onChange }: { f: Field; value: string; onChange: (v: string) => void }) {
  if (f.type === 'textarea') return <textarea value={value} rows={3} onChange={(e) => onChange(e.target.value)} />
  if (f.type === 'date') return <input type="date" value={value} onChange={(e) => onChange(e.target.value)} />
  if (f.type === 'select')
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {f.options!.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    )
  if (f.type === 'image')
    return (
      <div className="img-field">
        {value ? <img src={value} alt="evidencia" /> : <span className="muted">Sin captura adjunta</span>}
        <div className="row-actions">
          <label className="btn small">
            {value ? 'Reemplazar captura' : 'Adjuntar captura'}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (file) onChange(await comprimirImagen(file))
                e.target.value = ''
              }}
            />
          </label>
          {value && (
            <button className="btn small ghost" onClick={() => onChange('')}>
              Quitar
            </button>
          )}
        </div>
      </div>
    )
  return <input value={value} onChange={(e) => onChange(e.target.value)} />
}

export function ObjForm({ ctx, k }: { ctx: Ctx; k: ObjKey }) {
  const s = objSchemas[k]
  const obj = ctx.p[k]
  return (
    <section className="card" id={k}>
      <h3>{s.titulo}</h3>
      <div className="grid">
        {s.fields.map((f) => (
          <label key={f.key} className={f.wide ? 'wide' : ''}>
            <span>{f.label}</span>
            <Input f={f} value={obj[f.key] ?? ''} onChange={(v) => ctx.setP((p) => ({ ...p, [k]: { ...p[k], [f.key]: v } }))} />
          </label>
        ))}
      </div>
    </section>
  )
}

/** Resumen corto de una fila para mostrar cuando está colapsada. */
function resumen(r: Row, fields: Field[]) {
  return fields
    .filter((f) => f.type !== 'image' && f.type !== 'textarea')
    .slice(0, 4)
    .map((f) => r[f.key])
    .filter(Boolean)
    .join(' · ')
}

export function ListEditor({ ctx, k, minimo }: { ctx: Ctx; k: ListKey; minimo?: string }) {
  const s = listSchemas[k]
  const rows = ctx.p[k] as Row[]
  const [abierto, setAbierto] = useState<string | null>(null)
  const [filtro, setFiltro] = useState('')

  const setRows = (fn: (rows: Row[]) => Row[]) => ctx.setP((p) => ({ ...p, [k]: fn(p[k] as Row[]) }))
  const upd = (id: string, key: string, v: string) => setRows((rs) => rs.map((r) => (r._id === id ? { ...r, [key]: v } : r)))
  const add = () => {
    const nuevo = { _id: uid() } as Row
    setRows((rs) => [...rs, nuevo])
    setAbierto(nuevo._id)
  }
  const del = (id: string) => {
    if (confirm('¿Eliminar este registro?')) setRows((rs) => rs.filter((r) => r._id !== id))
  }
  const mover = (i: number, d: number) =>
    setRows((rs) => {
      const j = i + d
      if (j < 0 || j >= rs.length) return rs
      const c = [...rs]
      ;[c[i], c[j]] = [c[j], c[i]]
      return c
    })

  const visibles = filtro
    ? rows.filter((r) => Object.entries(r).some(([key, v]) => key !== 'imagen' && v?.toLowerCase().includes(filtro.toLowerCase())))
    : rows

  return (
    <section className="card" id={k}>
      <div className="card-head">
        <h3>
          {s.titulo} <span className="count">{rows.length}</span>
        </h3>
        <div className="row-actions">
          {rows.length > 6 && <input className="search" placeholder="Buscar…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />}
          <button className="btn" onClick={add}>
            + Agregar
          </button>
        </div>
      </div>
      {minimo && <p className="muted">{minimo}</p>}
      {visibles.map((r) => {
        const i = rows.indexOf(r)
        const open = abierto === r._id
        return (
          <div key={r._id} className={'item' + (open ? ' open' : '')}>
            <div className="item-head" onClick={() => setAbierto(open ? null : r._id)}>
              <span className="chev">{open ? '▾' : '▸'}</span>
              <span className="item-title">{resumen(r, s.fields) || <em className="muted">Nuevo registro</em>}</span>
              {r.estado && <span className={'badge ' + r.estado.replace(/\s/g, '-').toLowerCase()}>{r.estado}</span>}
              {r.imagen && <span className="badge evid">📷</span>}
            </div>
            {open && (
              <div className="item-body">
                <div className="grid">
                  {s.fields.map((f) => (
                    <label key={f.key} className={f.wide ? 'wide' : ''}>
                      <span>{f.label}</span>
                      <Input f={f} value={r[f.key] ?? ''} onChange={(v) => upd(r._id, f.key, v)} />
                    </label>
                  ))}
                </div>
                <div className="row-actions end">
                  <button className="btn small ghost" onClick={() => mover(i, -1)}>
                    ↑
                  </button>
                  <button className="btn small ghost" onClick={() => mover(i, 1)}>
                    ↓
                  </button>
                  <button className="btn small danger" onClick={() => del(r._id)}>
                    Eliminar
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
