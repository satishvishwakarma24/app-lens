App Lookup

Backend dependencies: Flask and Gunicorn.

Local development:
  HTTPS=0 python server.py
  Open http://127.0.0.1:8000

Admin login is disabled unless ADMIN_PASSWORD is configured.

Production:
  Set SECRET_KEY to a long, unique random value.
  Set ADMIN_PASSWORD to a strong password.
  Set DB_PATH to a persistent, writable SQLite file path.
  Run gunicorn -b 127.0.0.1:8000 server:app behind an HTTPS reverse proxy.
  Keep HTTPS enabled (the default) so session cookies are marked Secure.
  If the app is behind a trusted proxy, set TRUSTED_PROXY_COUNT to the exact
  number of trusted forwarding proxies. Do not trust client-supplied forwarding
  headers by enabling this without a trusted proxy.
  Route /, /admin, /icons/*, /styles.css, /app.js, and /api/* to this service.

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
