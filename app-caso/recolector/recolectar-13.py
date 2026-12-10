#!/usr/bin/env python3
# ============================================================
# TI3062 - Proyecto Integrador | N.° de lista 13
# Recolector del estado de seguridad de la instancia (web-13 / bd-13)
# Lee UFW, grupos, usuarios, areas, sudoers, sshd efectivo, MFA,
# auditd, LUKS y cron, y guarda una instantanea JSON en la tabla
# ti3062_13.estado_seguridad (usuario collector_13, solo INSERT).
# No recolecta contrasenas, hashes, llaves ni secretos TOTP.
#
# Uso:  sudo /usr/local/sbin/recolectar-13.py           (guarda en la BD)
#       sudo /usr/local/sbin/recolectar-13.py --mostrar  (solo imprime el JSON)
# Credenciales: /etc/ti3062/collector.ini (600 root:root), formato [client]
# ============================================================
import base64, datetime, glob, grp, json, os, pwd, re, socket, subprocess, sys

SUFIJO = "_13"
CNF = "/etc/ti3062/collector.ini"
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
    r = subprocess.run(["mariadb", f"--defaults-extra-file={CNF}", "ti3062_13"], input=sql, text=True, capture_output=True)
    if r.returncode != 0:
        sys.exit("Error al guardar en la BD: " + r.stderr.strip())


if __name__ == "__main__":
    if os.geteuid() != 0:
        sys.exit("Ejecutar con sudo (se necesita leer ufw, sudoers y auditd).")
    datos = instantanea()
    if "--mostrar" in sys.argv:
        print(json.dumps(datos, ensure_ascii=False, indent=2))
    else:
        guardar(datos)
        print(f"Instantanea de {datos['instancia']} guardada ({datos['recolectado']}).")
