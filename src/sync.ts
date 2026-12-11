import type { Proyecto, Row } from './types'
import { uid } from './store'

/** Instantánea que genera recolectar-13.py en cada instancia (ver app-caso/recolector). */
export interface Instantanea {
  instancia: string
  recolectado: string
  /** Momento en que Cloudflare recibió el envío del agente. */
  recibido?: string
  ufw: { estado: string; defecto: string; reglas: { n: string; destino: string; accion: string; origen: string; comentario: string }[] }
  grupos: { nombre: string; gid: number; miembros: string[] }[]
  usuarios: { usuario: string; uid: number; primario: string; grupos: string[]; shell: string; metodosSsh: string; llaveSsh: boolean; totp: boolean }[]
  areas: { ruta: string; permisos: string; propietario: string; grupo: string }[]
  sudoers: { archivo: string; regla: string }[]
  sshd: Record<string, string>
  mfa: { pamGoogleAuthenticator: boolean }
  auditd: { servicio: string; reglas: { regla: string; clave: string }[] }
  luks: { dispositivo: string; tipo: string; fstype: string; tamano: string; montaje: string[]; padre: string | null }[]
  cron: { archivo: string; linea: string }[]
}

export interface DatosApp {
  usuarios: { rut: string; nombre: string; carrera: string; creado: string }[]
  registros: { id: number; rut: string; nombre: string; laboratorio: string; tipo: string; fecha: string }[]
  totalUsuarios: number
  totalRegistros: number
  entradas: number
  salidas: number
  recolectado?: string
  recibido?: string
}

export interface RespuestaSync {
  generado: string
  origen: string
  instancias: Instantanea[]
  aplicacion?: DatosApp | null
}

const ROL_POR_GRUPO: Record<string, string> = {
  administracion_13: 'Administración',
  desarrollo_13: 'Desarrollo',
  auditoria_13: 'Auditoría',
}
const CONTROL_POR_ROL: Record<string, string> = {
  Administración: 'AC-2, AC-6, IA-2(1)',
  Desarrollo: 'AC-2, AC-6',
  Auditoría: 'AC-2, AC-6, AU-12',
}

/** Valores esperados de sshd según la fase 2 del endurecimiento. */
const SSHD_ESPERADO: Record<string, string> = {
  permitrootlogin: 'no',
  passwordauthentication: 'no',
  pubkeyauthentication: 'yes',
  maxauthtries: '3',
}

const fechaCL = (iso: string) => {
  const d = new Date(iso)
  return isNaN(d.getTime()) ? iso : d.toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })
}

/** Lee el último estado que el agente de la EC2 envió (push) a Cloudflare D1. */
export async function pedirEstado(): Promise<RespuestaSync> {
  let r: Response
  try {
    r = await fetch('/api/estado', { cache: 'no-store' })
  } catch {
    throw new Error('Sin conexión con el sitio.')
  }
  const tipo = r.headers.get('Content-Type') ?? ''
  if (!tipo.includes('application/json'))
    throw new Error('La función /api/estado no está disponible (solo funciona en el sitio publicado en Cloudflare, no en npm run dev).')
  const datos = await r.json()
  if (!r.ok) throw new Error(datos.error ?? `Error ${r.status}`)
  return datos as RespuestaSync
}

/** Huella del contenido (sin marcas de tiempo) para aplicar solo cuando el servidor cambió. */
export const huellaEstado = (s: RespuestaSync) => {
  const { recolectado: _a, recibido: _b, ...app } = s.aplicacion ?? ({} as DatosApp)
  return JSON.stringify([
    [...s.instancias].sort((a, b) => a.instancia.localeCompare(b.instancia)).map(({ recolectado: _r, recibido: _x, ...resto }) => resto),
    app,
  ])
}

/** Segundos desde el último envío recibido. */
export const antiguedad = (iso?: string) => (iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000)) : Infinity)

/** Enmascara IPv4 públicas (p. ej. la IP del administrador) antes de guardarlas en el JSON público. */
export const enmascararIp = (texto: string) =>
  texto.replace(/\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g, (ip, a, b) => {
    const x = Number(a)
    const y = Number(b)
    const privada = x === 10 || x === 127 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || x === 0
    return privada ? ip : `${a}.${b}.x.x`
  })

const portControl = (destino: string) => {
  const puerto = destino.split('/')[0]
  if (puerto === '22') return 'AC-17, SC-7'
  if (puerto === '3306') return 'AC-4, SC-7'
  if (puerto === '443') return 'SC-7, SC-8'
  return 'SC-7'
}

/** Aplica la respuesta de AWS sobre el proyecto. Conserva lo escrito a mano (justificaciones, controles). */
export function aplicarSync(p: Proyecto, s: RespuestaSync): { p: Proyecto; resumen: string } {
  // web-13 primero, luego bd-13 (mismo orden que las opciones del formulario)
  const orden = (n: string) => (/web/.test(n) ? 0 : /bd/.test(n) ? 1 : 2)
  const inst = [...s.instancias].sort((a, b) => orden(a.instancia) - orden(b.instancia) || a.instancia.localeCompare(b.instancia))
  const nombres = inst.map((i) => i.instancia)
  const todas = (set: Set<string>) => nombres.filter((n) => set.has(n)).join(' y ')

  // ---- Usuarios, grupos y privilegios ----
  const porUsuario = new Map<string, { grupo: string; instancias: Set<string>; dirs: Set<string>; sudo: Set<string>; auth: Set<string> }>()
  for (const i of inst) {
    // Primero los grupos de rol conocidos; se ignoran grupos privados de usuario (admin_13, dev_13…)
    const usuariosInst = new Set(i.usuarios.map((u) => u.usuario))
    const gruposRol = i.grupos
      .filter((g) => !(usuariosInst.has(g.nombre) && !g.miembros.length))
      .sort((a, b) => Number(!(a.nombre in ROL_POR_GRUPO)) - Number(!(b.nombre in ROL_POR_GRUPO)))
    for (const g of gruposRol) {
      const miembros = new Set([...g.miembros, ...i.usuarios.filter((u) => u.primario === g.nombre).map((u) => u.usuario)])
      for (const m of miembros) {
        const u = i.usuarios.find((x) => x.usuario === m)
        const e = porUsuario.get(m) ?? { grupo: g.nombre, instancias: new Set(), dirs: new Set(), sudo: new Set(), auth: new Set() }
        e.instancias.add(i.instancia)
        i.areas.filter((a) => a.grupo === g.nombre).forEach((a) => e.dirs.add(`${a.ruta} (${a.permisos}, ${a.propietario}:${a.grupo})`))
        i.sudoers
          .filter((x) => x.regla.startsWith(`%${g.nombre}`) || x.regla.split(/\s/)[0] === m)
          .forEach((x) => e.sudo.add(x.regla.includes('=') ? x.regla.split('=').slice(1).join('=').trim() : x.regla))
        if (u) {
          const metodos = u.metodosSsh || i.sshd.authenticationmethods || ''
          const partes = [i.sshd.passwordauthentication === 'no' ? 'Solo llave pública' : 'Contraseña permitida']
          if (/keyboard-interactive/.test(metodos) && i.mfa.pamGoogleAuthenticator) partes.push('+ TOTP (MFA)')
          if (!u.llaveSsh) partes.push('(sin authorized_keys)')
          e.auth.add(`${i.instancia}: ${partes.join(' ')}`)
        }
        porUsuario.set(m, e)
      }
    }
  }
  // Las filas que vienen de la EC2 se marcan con origen 'EC2'; si el usuario ya no existe en ninguna
  // instancia, se quitan. Las filas escritas a mano se conservan. (Filas antiguas sin marca: se tratan
  // como sincronizadas si están "Implementado" y el usuario termina en _13.)
  const desdeEc2 = (r: Row) => r.origen === 'EC2' || (!r.origen && r.estado === 'Implementado' && /_13$/.test(r.usuario ?? ''))
  const identidades: Row[] = inst.length ? p.identidades.filter((r) => !desdeEc2(r) || porUsuario.has(r.usuario)) : [...p.identidades]
  for (const [usuario, e] of porUsuario) {
    const rol = ROL_POR_GRUPO[e.grupo] ?? ''
    const previo = identidades.find((r) => r.usuario === usuario)
    const fila: Row = {
      ...(previo ?? { _id: uid(), control: CONTROL_POR_ROL[rol] ?? 'AC-2, AC-6' }),
      usuario,
      grupo: e.grupo,
      rol: rol || previo?.rol || '',
      instancia: todas(e.instancias),
      directorio: [...e.dirs].join('; ') || previo?.directorio || '',
      sudo: [...e.sudo].join('; ') || 'Sin privilegios sudo',
      autenticacion: [...e.auth].join(' · '),
      estado: 'Implementado',
      origen: 'EC2',
    }
    if (previo) identidades[identidades.indexOf(previo)] = fila
    else identidades.push(fila)
  }

  // ---- Firewall UFW ----
  const firewall: Row[] = inst.flatMap((i) =>
    i.ufw.reglas.map((r) => {
      const origen = enmascararIp(r.origen)
      const previo = p.firewall.find((f) => f.instancia === i.instancia && f.destino === r.destino && f.origen === origen)
      return {
        _id: previo?._id ?? uid(),
        instancia: i.instancia,
        n: r.n,
        destino: r.destino,
        accion: r.accion,
        origen,
        justificacion: previo?.justificacion || enmascararIp(r.comentario),
        control: previo?.control || portControl(r.destino),
      }
    }),
  )

  // ---- Configuración SSH efectiva ----
  const configSsh: Row[] = inst.flatMap((i) =>
    Object.entries(i.sshd).map(([parametro, valor]) => {
      const esp = SSHD_ESPERADO[parametro] ?? ''
      return { _id: uid(), instancia: i.instancia, parametro, valor, esperado: esp, estado: esp ? (valor === esp ? 'Cumple' : 'No cumple') : '' }
    }),
  )

  // ---- Reglas auditd ----
  const reglasAuditd: Row[] = inst.flatMap((i) => i.auditd.reglas.map((r) => ({ _id: uid(), instancia: i.instancia, clave: r.clave, regla: r.regla })))

  // ---- Verificación automática ----
  const verificaciones: Row[] = []
  const v = (instancia: string, verificacion: string, valor: string, esperado: string, ok: boolean, control: string) =>
    verificaciones.push({ _id: uid(), instancia, verificacion, valor, esperado, control, estado: ok ? 'Cumple' : 'No cumple' })
  for (const i of inst) {
    const n = i.instancia
    v(n, 'UFW activo', i.ufw.estado, 'active', i.ufw.estado === 'active', 'SC-7')
    v(n, 'Política entrante de UFW', i.ufw.defecto || '-', 'deny (incoming)', /deny \(incoming\)/.test(i.ufw.defecto), 'SC-7')
    const rolesPresentes = i.grupos.filter((g) => g.nombre in ROL_POR_GRUPO).map((g) => g.nombre)
    v(n, 'Grupos por rol', rolesPresentes.join(', ') || '-', Object.keys(ROL_POR_GRUPO).join(', '), rolesPresentes.length === 3, 'AC-2')
    v(n, 'Acceso root por SSH', i.sshd.permitrootlogin ?? '-', 'no', i.sshd.permitrootlogin === 'no', 'AC-17')
    v(n, 'Contraseñas por SSH', i.sshd.passwordauthentication ?? '-', 'no', i.sshd.passwordauthentication === 'no', 'IA-2')
    v(n, 'Intentos máximos de autenticación', i.sshd.maxauthtries ?? '-', '≤ 3', Number(i.sshd.maxauthtries) <= 3, 'AC-7')
    const admin = i.usuarios.find((u) => u.grupos.includes('administracion_13') || u.primario === 'administracion_13')
    const mfaOk = !!admin && /keyboard-interactive/.test(admin.metodosSsh) && i.mfa.pamGoogleAuthenticator && admin.totp
    v(n, 'MFA TOTP para administracion_13', admin ? `${admin.usuario}: ${admin.metodosSsh || 'sin métodos'}` : 'sin usuario', 'publickey + TOTP', mfaOk, 'IA-2(1)')
    const claves = new Set(i.auditd.reglas.map((r) => r.clave).filter(Boolean))
    v(n, 'auditd activo con reglas', `${i.auditd.servicio}, ${i.auditd.reglas.length} reglas`, 'active, ≥ 5 reglas', i.auditd.servicio === 'active' && i.auditd.reglas.length >= 5, 'AU-12')
    v(n, 'Claves de auditoría', [...claves].join(', ') || '-', 'sudo, passwd, sudoers, sshd', claves.size >= 4, 'AU-2')
    const respaldos = i.luks.find((l) => l.tipo === 'crypt' && l.montaje.includes('/respaldos'))
    v(n, 'Volumen LUKS en /respaldos', respaldos ? `${respaldos.dispositivo} montado` : i.luks.length ? 'LUKS presente, no montado' : 'sin LUKS', 'crypt montado', !!respaldos, 'SC-28')
    if (/bd/.test(n)) v(n, 'Respaldo programado (cron)', i.cron.map((c) => c.linea).find((l) => /dump|respaldo/.test(l)) ?? 'sin tarea', 'cron diario', i.cron.some((c) => /dump|respaldo/.test(c.linea)), 'CP-9')
  }

  // ---- Aplicación del caso (datos en vivo de la BD de bd-13) ----
  const app = s.aplicacion
  const appRegistros: Row[] = app ? app.registros.map((r) => ({ _id: `ar${r.id}`, id: String(r.id), fecha: r.fecha, rut: r.rut, nombre: r.nombre, laboratorio: r.laboratorio, tipo: r.tipo })) : p.appRegistros
  const appUsuarios: Row[] = app ? app.usuarios.map((u, n) => ({ _id: `au${n}`, rut: u.rut, nombre: u.nombre, carrera: u.carrera, creado: u.creado })) : p.appUsuarios
  const appResumen = app
    ? `${app.totalUsuarios} usuarios · ${app.totalRegistros} registros (${app.entradas} entradas, ${app.salidas} salidas)${app.registros[0] ? ` · último: ${app.registros[0].fecha} UTC` : ''}`
    : (p.sync?.app ?? '')

  const ok = verificaciones.filter((x) => x.estado === 'Cumple').length
  const resumen = `${inst.length} instancias (${nombres.join(', ')}) · ${porUsuario.size} usuarios · ${firewall.length} reglas UFW · ${reglasAuditd.length} reglas auditd · ${ok}/${verificaciones.length} verificaciones cumplen`
  return {
    resumen,
    p: {
      ...p,
      identidades,
      firewall,
      configSsh,
      reglasAuditd,
      verificaciones,
      appRegistros,
      appUsuarios,
      sync: {
        app: appResumen,
        fecha: s.generado,
        origen: s.origen,
        instancias: inst.map((i) => `${i.instancia} (${fechaCL(i.recolectado)})`).join(', '),
        recibido: inst.map((i) => i.recibido ?? '').sort().pop() ?? '',
        resumen,
      },
    },
  }
}

export { fechaCL }
