# Estado en vivo EC2 → Cloudflare (modelo push) · TI3062-13

```
bd-13 · agente-13 (cada 10 s) ──INSERT si cambió──▶ ti3062_13.estado_seguridad
                                                          │ SELECT (api_13)
web-13 · agente-13 (cada 10 s) ◀──────────────────────────┘
        │ HTTPS POST + token (solo salida, sin puertos entrantes)
        ▼
Cloudflare Pages Function /api/estado ── valida token ──▶ Cloudflare D1 (último estado)
        │ GET
        ▼
Interfaz web: "Estado en vivo (EC2)" → módulos Usuarios y grupos, UFW, SSH, auditd, Verificación
               y "Aplicación del caso" (usuarios y registros de acceso) → PDF
```

- La EC2 **envía** su estado; no acepta conexiones entrantes para esto (no hay API en web-13).
- bd-13 no tiene salida a internet: su agente guarda en la BD y el agente de web-13 lo incluye en el envío.
- web-13 también envía los datos de la aplicación (`usuarios` y últimos 50 `registros_acceso`), con RUT y nombre enmascarados en la EC2 (`*****111-1`, `test t.`).
- Solo se envía cuando el estado cambia, más un latido cada 60 s (indicador "En línea").
- No se recolectan contraseñas, hashes, llaves ni secretos TOTP. Las IP públicas se enmascaran al recibir.
- D1 guarda el último estado: la página lo muestra aunque el laboratorio esté apagado.

> Ningún token ni contraseña se sube a GitHub.

## 1. Cloudflare

1. **Crear la base D1:** *Storage & Databases → D1 SQL Database → Create* → nombre `ti3062-13`. (La tabla la crea la función sola.)
2. **Vincularla al proyecto:** *Workers & Pages → ti3062-13 → Settings → Bindings → Add → D1 database* → Variable name `DB`, base `ti3062-13`.
3. **Token de ingesta:** *Settings → Variables and secrets → Add* → tipo **Secret**, nombre `INGEST_TOKEN`, valor = `openssl rand -hex 32` (generado en web-13, ver paso 3).
4. Borrar las variables antiguas `SYNC_KEY`, `AWS_API_URL` y `AWS_API_TOKEN` si existen.
5. Hacer `git push` (o *Retry deployment*) para que tome el binding y el secreto.

## 2. Copiar archivos (PowerShell, carpeta `ti3062-13`)

```powershell
scp -i ..\key-13.pem app-caso\recolector\recolectar-13.py app-caso\recolector\agente-13.service ubuntu@184.194.130.170:/tmp/
scp -i ..\key-13.pem -o ProxyCommand="ssh -i ..\key-13.pem -W %h:%p ubuntu@184.194.130.170" app-caso\recolector\recolectar-13.py app-caso\recolector\agente-13.service app-caso\recolector\recolectar-13.cron ubuntu@10.13.2.121:/tmp/
```

## 3. web-13

```bash
# quitar la API anterior (ya no se aceptan conexiones para esto)
sudo rm -rf /var/www/html/api /etc/ti3062/api.ini /etc/cron.d/recolectar-13

sudo install -m 750 /tmp/recolectar-13.py /usr/local/sbin/recolectar-13.py
openssl rand -hex 32        # este valor va en INGEST_TOKEN (Cloudflare) y en agente.ini
read -s -p "Token de ingesta: " TOK; echo
read -s -p "Clave de api_13: " C3; echo
printf '[agente]\nurl = https://ti3062-13-2ig.pages.dev/api/estado\ntoken = %s\nintervalo = 10\nlatido = 60\n\n[client]\nhost = 10.13.2.121\nuser = api_13\npassword = %s\n' "$TOK" "$C3" \
  | sudo tee /etc/ti3062/agente.ini >/dev/null
sudo chmod 600 /etc/ti3062/agente.ini && sudo chown root:root /etc/ti3062/agente.ini

sudo recolectar-13.py                       # prueba: guarda en BD y envía una vez (debe decir HTTP 200)
sudo install -m 644 /tmp/agente-13.service /etc/systemd/system/agente-13.service
sudo systemctl daemon-reload && sudo systemctl enable --now agente-13
systemctl status agente-13 --no-pager
journalctl -u agente-13 -n 20 --no-pager
```

## 4. bd-13

```bash
# permiso de solo lectura sobre las tablas de la aplicación para el agente
sudo mariadb -e "GRANT SELECT ON ti3062_13.usuarios TO 'api_13'@'10.13.1.27'; GRANT SELECT ON ti3062_13.registros_acceso TO 'api_13'@'10.13.1.27'; FLUSH PRIVILEGES;"

sudo rm -f /etc/cron.d/recolectar-13
sudo install -m 750 /tmp/recolectar-13.py /usr/local/sbin/recolectar-13.py
sudo install -m 644 /tmp/agente-13.service /etc/systemd/system/agente-13.service
sudo install -m 644 /tmp/recolectar-13.cron /etc/cron.d/recolectar-13     # limpieza: conserva 1 día de historial
sudo systemctl daemon-reload && sudo systemctl enable --now agente-13
journalctl -u agente-13 -n 10 --no-pager
```

bd-13 no lleva `agente.ini`: sin URL, su agente solo guarda en la BD (usa `/etc/ti3062/collector.ini`).

## 5. Uso

- Página → *Implementación → Estado en vivo (EC2)*: muestra web-13 y bd-13 "En línea" y aplica los cambios automáticamente.
- Prueba en vivo: en web-13 `sudo groupadd prueba_13` → en ≤ 10 s aparece en la página → `sudo groupdel prueba_13`.
- Para dejarlo en el repositorio: *Entrega → Exportar JSON* → reemplazar `data/proyecto-13.json` → commit y push.

## Controles aplicados

| Medida | Control |
|---|---|
| Modelo push: la EC2 solo inicia conexiones salientes HTTPS; no hay puerto ni API expuestos para la integración | SC-7 |
| Token de ingesta (Bearer, comparación en tiempo constante) guardado como Secret en Cloudflare y en `agente.ini` (600 root) | IA-5, IA-9 |
| `collector_13` solo INSERT y `api_13` solo SELECT, limitados a una tabla y a un host | AC-6 |
| Servicio systemd con `NoNewPrivileges`, `ProtectSystem=full`, `ProtectHome=read-only`, `PrivateTmp` | CM-7 |
| Historial de instantáneas en `estado_seguridad` (1 día) y último estado en D1 | AU-12 |
| Enmascaramiento de IP públicas al recibir | Minimización de datos |
