App Lookup

Backend dependencies: Flask and Gunicorn.

Local development:
  HTTPS=0 python server.py
  Open http://127.0.0.1:8000

Admin login is disabled unless ADMIN_PASSWORD is configured. The default admin
username is adminhehum27; override it with ADMIN_USERNAME if needed.

Production:
  Set SECRET_KEY to a long, unique random value.
  Set ADMIN_USERNAME and ADMIN_PASSWORD to the admin credentials.
  Set DB_PATH to a persistent, writable SQLite file path.
  Run gunicorn -b 127.0.0.1:8000 server:app behind an HTTPS reverse proxy.
  Keep HTTPS enabled (the default) so session cookies are marked Secure.
  If the app is behind a trusted proxy, set TRUSTED_PROXY_COUNT to the exact
  number of trusted forwarding proxies. Do not trust client-supplied forwarding
  headers by enabling this without a trusted proxy.
  Route /, /admin, /icons/*, /styles.css, /app.js, and /api/* to this service.

Cloudflare Tunnel (free plan): run the Flask/Gunicorn service on a machine with
persistent storage for DB_PATH, then install cloudflared and create a named
tunnel. Point the tunnel ingress at http://127.0.0.1:8000. Cloudflare Tunnel
publishes the service but does not store the SQLite database; keep the host and
DB_PATH persistent and back up the database file.

Example environment and service command:
  export ADMIN_USERNAME=adminhehum27
  export ADMIN_PASSWORD='replace-with-the-provided-password'
  export SECRET_KEY='generate-a-long-random-value'
  export DB_PATH=/var/lib/app-lookup/history.db
  export HTTPS=0
  gunicorn -b 127.0.0.1:8000 server:app

Example tunnel config (/etc/cloudflared/config.yml):
  tunnel: YOUR_TUNNEL_UUID
  credentials-file: /etc/cloudflared/YOUR_TUNNEL_UUID.json
  ingress:
    - hostname: apps.example.com
      service: http://127.0.0.1:8000
    - service: http_status:404

Create the tunnel with `cloudflared tunnel create app-lookup`, route DNS with
`cloudflared tunnel route dns app-lookup apps.example.com`, and run it with
`cloudflared tunnel run app-lookup`. Use HTTPS at the public hostname; HTTPS=0
only applies to the local origin behind the tunnel.

The backend limits each client IP to 60 search submissions per minute and
five admin login attempts per 15 minutes. A reverse proxy should also enforce
request size and rate limits appropriate for the deployment.

No raw pasted text is stored. Browser history is device/browser-specific, not
account-based. Failed syncs stay queued in the browser and retry while the page
is open. Detection is heuristic; numeric IDs in prose can be false positives.
Country-specific links use the US storefront. Provider logos are loaded from
external sites and may not appear when offline.

Admin shows the latest 5000 server records; the database retains all records.
Standalone HTML use is supported, but server sync and admin access require the
backend. Auto redirect uses the same tab. Clearing local history does not
delete server records.
