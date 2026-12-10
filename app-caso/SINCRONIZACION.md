# Sincronización AWS → sistema de gestión (TI3062-13)

```
recolectar-13.py (web-13 y bd-13, cron cada hora)
        │ INSERT (collector_13, solo INSERT)
        ▼
bd-13 · ti3062_13.estado_seguridad
        │ SELECT (api_13, solo SELECT)
        ▼
web-13 · /api/estado.php  (HTTPS Let's Encrypt + X-Api-Token)
        │
        ▼
Cloudflare Pages Function /api/sync  (valida SYNC_KEY; guarda AWS_API_TOKEN)
        │
        ▼
Página ti3062-13 → módulos Usuarios y grupos, UFW, SSH, auditd, Verificación → PDF
```

Lo sincronizado queda guardado en el navegador y, al exportarlo, en `data/proyecto-13.json`, así el PDF funciona aunque el laboratorio esté apagado.
El recolector **no** lee contraseñas, hashes, llaves privadas ni secretos TOTP. Las IP públicas se enmascaran al sincronizar.

> Ninguna contraseña ni token de esta guía se sube a GitHub. Reemplaza cada `CAMBIAR_…`.

## 1. Copiar los archivos a las instancias (desde tu PC, carpeta del repo)

```bash
# web-13
scp -i key-13.pem app-caso/recolector/* app-caso/api/estado.php ubuntu@184.194.130.170:/tmp/
# bd-13 (a través de web-13)
scp -i key-13.pem -o ProxyCommand="ssh -i key-13.pem -W %h:%p ubuntu@184.194.130.170" \
    app-caso/recolector/* app-caso/estado_seguridad.sql ubuntu@10.13.2.121:/tmp/
```

## 2. bd-13: tabla y usuarios de BD

```bash
nano /tmp/estado_seguridad.sql          # cambia las 3 contraseñas
sudo mariadb < /tmp/estado_seguridad.sql
shred -u /tmp/estado_seguridad.sql      # no dejar el archivo con contraseñas
```

## 3. Recolector (en web-13 y en bd-13)

```bash
sudo install -m 750 -o root -g root /tmp/recolectar-13.py /usr/local/sbin/recolectar-13.py
sudo mkdir -p /etc/ti3062
sudo nano /etc/ti3062/collector.ini
```

Contenido de `collector.ini`:

| web-13 | bd-13 |
|---|---|
| `[client]`<br>`host=10.13.2.121`<br>`user=collector_13`<br>`password=CAMBIAR_CLAVE_COLLECTOR_WEB` | `[client]`<br>`user=collector_13`<br>`password=CAMBIAR_CLAVE_COLLECTOR_BD` |

```bash
sudo chmod 600 /etc/ti3062/collector.ini && sudo chown root:root /etc/ti3062/collector.ini
sudo recolectar-13.py --mostrar | head -40     # revisa lo que se va a guardar
sudo recolectar-13.py                          # guarda la instantánea en la BD
sudo install -m 644 /tmp/recolectar-13.cron /etc/cron.d/recolectar-13   # cada hora
```

Ejecuta `sudo recolectar-13.py` cada vez que cambies usuarios, grupos, sudoers, sshd, UFW o auditd (o espera al cron).

## 4. web-13: API de solo lectura

```bash
sudo mkdir -p /var/www/html/api
sudo install -m 644 /tmp/estado.php /var/www/html/api/estado.php
openssl rand -hex 32                           # genera el token; cópialo
sudo nano /etc/ti3062/api.ini
```

```ini
host = 10.13.2.121
dbname = ti3062_13
user = api_13
pass = CAMBIAR_CLAVE_API
token = PEGAR_TOKEN_GENERADO
```

```bash
sudo chown root:www-data /etc/ti3062/api.ini && sudo chmod 640 /etc/ti3062/api.ini
curl -sk -H "X-Api-Token: PEGAR_TOKEN_GENERADO" https://localhost/api/estado.php | head -c 300; echo
curl -sk -o /dev/null -w "%{http_code}\n" https://localhost/api/estado.php    # sin token → 401
```

## 5. web-13: certificado HTTPS válido (Let's Encrypt)

Cloudflare no acepta el certificado autofirmado. Se usa el nombre `184-194-130-170.sslip.io`, que resuelve a la IP elástica.
Requiere el puerto 80 abierto (Security Group y UFW).

```bash
sudo apt install -y certbot python3-certbot-apache
sudo certbot --apache -d 184-194-130-170.sslip.io -m patricksantibanez1@gmail.com --agree-tos --no-eff-email
# desde tu PC:
curl -s -H "X-Api-Token: PEGAR_TOKEN_GENERADO" https://184-194-130-170.sslip.io/api/estado.php | head -c 200
```

## 6. Cloudflare Pages: variables

*Workers & Pages → ti3062-13 → Settings → Variables and Secrets* (entorno Production, tipo **Secret**):

| Variable | Valor |
|---|---|
| `SYNC_KEY` | Una clave que eliges tú (la escribes en la página para sincronizar) |
| `AWS_API_URL` | `https://184-194-130-170.sslip.io/api/estado.php` |
| `AWS_API_TOKEN` | El mismo token de `api.ini` |

Luego vuelve a desplegar (nuevo commit o *Retry deployment*).

## 7. Uso

1. En la página: *Implementación → Sincronizar desde AWS*, escribe la `SYNC_KEY` y presiona **Sincronizar**.
2. Revisa Usuarios y grupos, Firewall UFW, Configuración SSH, Reglas auditd y Verificación automática.
3. *Entrega → Datos JSON → Exportar JSON*, reemplaza `data/proyecto-13.json`, commit y push.

## Controles aplicados a la integración

| Medida | Control |
|---|---|
| Usuarios de BD separados: `collector_13` solo INSERT, `api_13` solo SELECT, ambos limitados a una tabla y a un host | AC-6 |
| API con token (comparación `hash_equals`), solo GET, sin caché | IA-9, AC-3 |
| Token solo en `/etc/ti3062/api.ini` (640) y como Secret de Cloudflare; nunca en el navegador ni en el repo | IA-5 |
| HTTPS con certificado válido entre Cloudflare y web-13 | SC-8 |
| Historial de instantáneas en `estado_seguridad` | AU-12 |
| Enmascaramiento de IP públicas antes de publicar | Minimización de datos (PM-5(1)) |
