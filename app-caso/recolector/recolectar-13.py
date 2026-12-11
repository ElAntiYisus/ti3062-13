#!/usr/bin/env python3
# ============================================================
# TI3062 - Proyecto Integrador | N.° de lista 13
# Agente de estado de seguridad (web-13 / bd-13) - modelo PUSH
# Lee UFW, grupos, usuarios, areas, sudoers, sshd efectivo, MFA,
# auditd, LUKS y cron. No lee contrasenas, hashes, llaves ni secretos TOTP.
#
#  web-13: cada 10 s recolecta, agrega el ultimo estado de bd-13 (leido de la BD)
#          y lo ENVIA por HTTPS a Cloudflare (/api/estado) con un token.
#          La instancia no abre puertos ni acepta conexiones para esto.
#  bd-13 : no tiene salida a internet; cada 10 s recolecta y, si cambio,
#          guarda la instantanea en ti3062_13.estado_seguridad.
#  Solo se envia/guarda cuando el estado cambia, o como latido cada 60 s.
#
# Uso:  sudo recolectar-13.py --mostrar   (imprime el JSON, no guarda)
#       sudo recolectar-13.py             (una instantanea: guarda en BD y envia si hay URL)
#       sudo recolectar-13.py --agente    (ciclo continuo; lo usa agente-13.service)
# Archivos (600 root:root):
#   /etc/ti3062/collector.ini  [client] usuario collector_13 (solo INSERT)
#   /etc/ti3062/agente.ini     [agente] url, token, intervalo, latido   (solo web-13)
#                              [client] usuario api_13 (solo SELECT) para leer bd-13 y la app
#  web-13 tambien envia los datos de la aplicacion del caso (usuarios y ultimos
#  50 registros de acceso), con RUT y nombre enmascarados antes de salir de la EC2.
# ============================================================
import base64, configparser, datetime, glob, grp, hashlib, json, os, pwd, re, socket, subprocess, sys, time, urllib.error, urllib.request

SUFIJO = "_13"
CNF = "/etc/ti3062/collector.ini"
CNF_AGENTE = "/etc/ti3062/agente.ini"
SSHD_CLAVES = [
    "permitrootlogin", "passwordauthentication", "pubkeyauthentication",
    "kbdinteractiveauthentication", "authenticationmethods", "maxauthtries",
    "clientaliveinterval", "clientalivecountmax", "maxsessions", "allowgroups", "usepam",
]


def run(cmd):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        return r.stdout if r.returncode == 0 else ""
    except (OSError, subprocess.TimeoutExpired):
        return ""


def ufw():
    verbose = run(["ufw", "status", "verbose"])
    numbered = run(["ufw", "status", "numbered"])
    estado = (re.search(r"^Status:\s*(\S+)", verbose, re.M) or [None, "desconocido"])[1]
    defecto = (re.search(r"^Default:\s*(.+)$", verbose, re.M) or [None, ""])[1].strip()
    reglas = []
    for linea in numbered.splitlines():
        m = re.match(r"^\[\s*(\d+)\]\s+(.+?)\s{2,}(ALLOW|DENY|REJECT|LIMIT)(?:\s+(IN|OUT|FWD))?\s+(.+?)\s*$", linea)
        if not m:
            continue
        origen, comentario = m.group(5), ""
        if "#" in origen:
            origen, comentario = [x.strip() for x in origen.split("#", 1)]
        reglas.append({
            "n": m.group(1), "destino": m.group(2).strip(),
            "accion": f"{m.group(3)} {m.group(4) or 'IN'}", "origen": origen, "comentario": comentario,
        })
    return {"estado": estado, "defecto": defecto, "reglas": reglas}


def grupos():
    # Se excluyen los grupos privados de cada usuario (admin_13, dev_13...): solo grupos de rol
    privados = {u.pw_name for u in pwd.getpwall() if grp.getgrgid(u.pw_gid).gr_name == u.pw_name}
    return [{"nombre": g.gr_name, "gid": g.gr_gid, "miembros": sorted(g.gr_mem)}
            for g in grp.getgrall() if g.gr_name.endswith(SUFIJO) and not (g.gr_name in privados and not g.gr_mem)]


def usuarios():
    salida = []
    for u in pwd.getpwall():
        if u.pw_uid < 1000 or u.pw_uid >= 65534:
            continue
        gs = sorted(g.gr_name for g in grp.getgrall() if u.pw_name in g.gr_mem)
        primario = grp.getgrgid(u.pw_gid).gr_name
        cfg = run(["sshd", "-T", "-C", f"user={u.pw_name},host=localhost,addr=127.0.0.1"])
        metodos = (re.search(r"^authenticationmethods\s+(.+)$", cfg, re.M) or [None, ""])[1]
        salida.append({
            "usuario": u.pw_name, "uid": u.pw_uid, "primario": primario, "grupos": gs,
            "shell": u.pw_shell, "home": u.pw_dir, "metodosSsh": metodos,
            "llaveSsh": os.path.isfile(os.path.join(u.pw_dir, ".ssh", "authorized_keys")),
            "totp": os.path.isfile(os.path.join(u.pw_dir, ".google_authenticator")),
        })
    return salida


def areas():
    salida = []
    for ruta in sorted(glob.glob("/srv/areas/*")):
        st = os.stat(ruta)
        salida.append({
            "ruta": ruta, "permisos": oct(st.st_mode & 0o7777)[2:],
            "propietario": pwd.getpwuid(st.st_uid).pw_name, "grupo": grp.getgrgid(st.st_gid).gr_name,
        })
    return salida


def sudoers():
    lineas = []
    for f in sorted(glob.glob("/etc/sudoers.d/*")):
        try:
            for l in open(f, encoding="utf-8"):
                l = l.strip()
                if l and not l.startswith("#") and not l.startswith("Defaults"):
                    lineas.append({"archivo": f, "regla": l})
        except OSError:
            pass
    return lineas


def sshd():
    cfg = run(["sshd", "-T"])
    return {k: v for k, v in re.findall(r"^(\S+)\s+(.+)$", cfg, re.M) if k in SSHD_CLAVES}


def mfa():
    pam = ""
    try:
        pam = open("/etc/pam.d/sshd", encoding="utf-8").read()
    except OSError:
        pass
    return {"pamGoogleAuthenticator": bool(re.search(r"^\s*auth\s+\S+\s+pam_google_authenticator\.so", pam, re.M))}


def auditd():
    reglas = []
    for l in run(["auditctl", "-l"]).splitlines():
        if l.strip() and l.strip() != "No rules":
            k = re.search(r"-k\s+(\S+)|key=(\S+)", l)
            reglas.append({"regla": l.strip(), "clave": (k.group(1) or k.group(2)) if k else ""})
    activo = run(["systemctl", "is-active", "auditd"]).strip()
    return {"servicio": activo or "inactivo", "reglas": reglas}


def luks():
    try:
        datos = json.loads(run(["lsblk", "-J", "-o", "NAME,TYPE,FSTYPE,SIZE,MOUNTPOINTS"]) or "{}")
    except ValueError:
        datos = {}
    salida = []

    def recorrer(nodos, padre=None):
        for n in nodos or []:
            if n.get("fstype") == "crypto_LUKS" or n.get("type") == "crypt":
                salida.append({
                    "dispositivo": n.get("name"), "tipo": n.get("type"), "fstype": n.get("fstype"),
                    "tamano": n.get("size"), "montaje": [m for m in (n.get("mountpoints") or []) if m],
                    "padre": padre,
                })
            recorrer(n.get("children"), n.get("name"))

    recorrer(datos.get("blockdevices"))
    return salida


def cron():
    salida = []
    for f in sorted(glob.glob("/etc/cron.d/*")):
        if "13" not in os.path.basename(f):
            continue
        try:
            for l in open(f, encoding="utf-8"):
                l = l.strip()
                if l and not l.startswith("#") and "=" not in l.split()[0]:
                    salida.append({"archivo": f, "linea": l})
        except OSError:
            pass
    return salida


def instantanea():
    return {
        "instancia": socket.gethostname(),
        "recolectado": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "ufw": ufw(), "grupos": grupos(), "usuarios": usuarios(), "areas": areas(),
        "sudoers": sudoers(), "sshd": sshd(), "mfa": mfa(), "auditd": auditd(),
        "luks": luks(), "cron": cron(),
    }


def guardar(datos):
    # base64 evita cualquier inyeccion: el JSON nunca se concatena como texto SQL
    b64 = base64.b64encode(json.dumps(datos, ensure_ascii=False).encode()).decode()
    inst = base64.b64encode(datos["instancia"].encode()).decode()
    sql = ("INSERT INTO estado_seguridad (instancia, contenido) "
           f"VALUES (CONVERT(FROM_BASE64('{inst}') USING utf8mb4), CONVERT(FROM_BASE64('{b64}') USING utf8mb4));")
    r = subprocess.run(["mariadb", f"--defaults-extra-file={CNF}", "--default-character-set=utf8mb4", "ti3062_13"], input=sql, text=True, capture_output=True)
    if r.returncode != 0:
        raise RuntimeError("BD: " + r.stderr.strip())


def leer_bd13():
    """Ultima instantanea de bd-13 guardada en la BD (usuario api_13, solo SELECT)."""
    try:
        r = subprocess.run(
            ["mariadb", f"--defaults-extra-file={CNF_AGENTE}", "--default-character-set=utf8mb4", "--batch", "--raw", "--skip-column-names", "ti3062_13",
             "-e", "SELECT contenido FROM estado_seguridad WHERE instancia = 'bd-13' ORDER BY id DESC LIMIT 1"],
            text=True, capture_output=True, timeout=15)
    except (OSError, subprocess.TimeoutExpired) as e:
        log(f"No se pudo leer bd-13 desde la BD: {e}")
        return None
    if r.returncode != 0 or not r.stdout.strip():
        if r.stderr.strip():
            log(f"No se pudo leer bd-13 desde la BD: {r.stderr.strip()}")
        return None
    try:
        return json.loads(r.stdout.strip())
    except ValueError:
        return None


SQL_APP = """
SELECT JSON_OBJECT(
  'usuarios', (SELECT JSON_ARRAYAGG(JSON_OBJECT('rut', rut, 'nombre', nombre, 'carrera', carrera,
               'creado', DATE_FORMAT(creado_en, '%Y-%m-%d %H:%i:%s')) ORDER BY id) FROM usuarios),
  'registros', (SELECT JSON_ARRAYAGG(JSON_OBJECT('id', r.id, 'rut', u.rut, 'nombre', u.nombre,
               'laboratorio', r.laboratorio, 'tipo', r.tipo,
               'fecha', DATE_FORMAT(r.fecha_hora, '%Y-%m-%d %H:%i:%s')) ORDER BY r.id DESC)
               FROM (SELECT * FROM registros_acceso ORDER BY id DESC LIMIT 50) r JOIN usuarios u ON u.id = r.usuario_id),
  'totalUsuarios', (SELECT COUNT(*) FROM usuarios),
  'totalRegistros', (SELECT COUNT(*) FROM registros_acceso),
  'entradas', (SELECT COUNT(*) FROM registros_acceso WHERE tipo = 'entrada'),
  'salidas', (SELECT COUNT(*) FROM registros_acceso WHERE tipo = 'salida'))
"""


def enmascarar_rut(rut):
    rut = str(rut or "")
    cuerpo, _, dv = rut.partition("-")
    return ("*" * max(0, len(cuerpo) - 3)) + cuerpo[-3:] + (f"-{dv}" if dv else "")


def enmascarar_nombre(nombre):
    partes = str(nombre or "").split()
    return " ".join(partes[:1] + [p[0] + "." for p in partes[1:]])


def leer_app():
    """Datos de la aplicacion del caso (api_13, solo SELECT). Minimizacion: RUT y nombre enmascarados."""
    try:
        r = subprocess.run(
            ["mariadb", f"--defaults-extra-file={CNF_AGENTE}", "--default-character-set=utf8mb4", "--batch", "--raw", "--skip-column-names", "ti3062_13", "-e", SQL_APP],
            text=True, capture_output=True, timeout=15)
    except (OSError, subprocess.TimeoutExpired) as e:
        log(f"No se pudo leer la aplicacion: {e}")
        return None
    if r.returncode != 0 or not r.stdout.strip():
        if r.stderr.strip():
            log(f"No se pudo leer la aplicacion: {r.stderr.strip()}")
        return None
    try:
        app = json.loads(r.stdout.strip())
    except ValueError:
        return None
    for k in ("usuarios", "registros"):  # MariaDB puede devolver el arreglo como texto
        if isinstance(app.get(k), str):
            app[k] = json.loads(app[k])
        app[k] = app.get(k) or []
    for k in ("totalUsuarios", "totalRegistros", "entradas", "salidas"):
        app[k] = int(app.get(k) or 0)
    for x in app["usuarios"] + app["registros"]:
        x["rut"] = enmascarar_rut(x.get("rut"))
        x["nombre"] = enmascarar_nombre(x.get("nombre"))
    app["recolectado"] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    return app


def enviar(url, token, instancias, aplicacion=None):
    carga = {"instancias": instancias}
    if aplicacion:
        carga["aplicacion"] = aplicacion
    cuerpo = json.dumps(carga, ensure_ascii=False).encode()
    req = urllib.request.Request(url, data=cuerpo, method="POST", headers={
        "Content-Type": "application/json", "Authorization": f"Bearer {token}",
        "User-Agent": "ti3062-13-agente/1.0"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return r.status


def huella(*instantaneas):
    """Resumen del estado sin la marca de tiempo, para detectar cambios."""
    limpio = [{k: v for k, v in (i or {}).items() if k != "recolectado"} for i in instantaneas]
    return hashlib.sha256(json.dumps(limpio, sort_keys=True).encode()).hexdigest()


def config_agente():
    cfg = configparser.RawConfigParser()
    cfg.read(CNF_AGENTE)
    sec = cfg["agente"] if cfg.has_section("agente") else {}
    return {
        "url": sec.get("url", "").strip(), "token": sec.get("token", "").strip(),
        "intervalo": max(5, int(sec.get("intervalo", "10"))), "latido": max(10, int(sec.get("latido", "60"))),
    }


_ultimos_logs = {}


def log(msg):
    # No repite un mismo mensaje mas de una vez cada 5 minutos (evita llenar el journal cada 10 s)
    ahora = time.monotonic()
    if ahora - _ultimos_logs.get(msg, -1e9) < 300:
        return
    _ultimos_logs[msg] = ahora
    print(f"{datetime.datetime.now():%Y-%m-%d %H:%M:%S} {msg}", flush=True)


def agente():
    c = config_agente()
    modo = f"envio a {c['url']}" if c["url"] else "solo BD (sin URL de envio)"
    log(f"Agente iniciado en {socket.gethostname()}: cada {c['intervalo']} s, latido {c['latido']} s, {modo}")
    h_bd = h_envio = None
    t_bd = t_envio = 0.0
    while True:
        inicio = time.monotonic()
        try:
            datos = instantanea()
            h = huella(datos)
            if h != h_bd or inicio - t_bd >= c["latido"]:
                try:
                    guardar(datos)
                    h_bd, t_bd = h, inicio
                except Exception as e:  # sin BD el agente sigue enviando
                    log(f"No se guardo en la BD: {e}")
            if c["url"]:
                lote = [datos]
                bd = leer_bd13()
                if bd:
                    lote.append(bd)
                app = leer_app()
                he = huella(*lote, app)
                if he != h_envio or inicio - t_envio >= c["latido"]:
                    estado = enviar(c["url"], c["token"], lote, app)
                    if he != h_envio:
                        log(f"Cambio detectado: enviado ({estado}) {', '.join(i['instancia'] for i in lote)}")
                    h_envio, t_envio = he, inicio
        except urllib.error.HTTPError as e:
            log(f"Cloudflare respondio {e.code}: {e.read()[:200].decode(errors='replace')}")
        except Exception as e:
            log(f"Error: {e}")
        time.sleep(max(1.0, c["intervalo"] - (time.monotonic() - inicio)))


if __name__ == "__main__":
    if os.geteuid() != 0:
        sys.exit("Ejecutar con sudo (se necesita leer ufw, sudoers y auditd).")
    if "--agente" in sys.argv:
        agente()
    datos = instantanea()
    if "--mostrar" in sys.argv:
        print(json.dumps(datos, ensure_ascii=False, indent=2))
        sys.exit(0)
    try:
        guardar(datos)
        print(f"Instantanea de {datos['instancia']} guardada en la BD ({datos['recolectado']}).")
    except Exception as e:
        print(f"No se guardo en la BD: {e}")
    c = config_agente()
    if c["url"]:
        lote = [datos] + ([bd] if (bd := leer_bd13()) else [])
        app = leer_app()
        extra = f" + aplicacion ({app['totalUsuarios']} usuarios, {app['totalRegistros']} registros)" if app else ""
        print(f"Enviado a Cloudflare: HTTP {enviar(c['url'], c['token'], lote, app)} ({', '.join(i['instancia'] for i in lote)}{extra})")
