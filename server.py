import hmac
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager

from flask import Flask, jsonify, redirect, request, send_from_directory, session
from werkzeug.middleware.proxy_fix import ProxyFix


ROOT = os.path.dirname(os.path.abspath(__file__))
ICON_DIR = os.path.join(ROOT, "icons")
DB = os.environ.get("DB_PATH", os.path.join(ROOT, "history.db"))
PASSWORD = os.environ.get("ADMIN_PASSWORD")
USERNAME = os.environ.get("ADMIN_USERNAME", "adminhehum27")
TRUSTED_PROXY_COUNT = int(os.environ.get("TRUSTED_PROXY_COUNT", "0"))

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Strict",
    SESSION_COOKIE_SECURE=os.environ.get("HTTPS", "1") == "1",
    MAX_CONTENT_LENGTH=8192,
)

if TRUSTED_PROXY_COUNT:
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=TRUSTED_PROXY_COUNT)

os.makedirs(os.path.dirname(DB) or ".", exist_ok=True)


@contextmanager
def db():
    connection = sqlite3.connect(DB, timeout=10)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        connection.close()


with db() as connection:
    connection.execute(
        "CREATE TABLE IF NOT EXISTS searches "
        "(event TEXT PRIMARY KEY, visitor TEXT, platform TEXT, id TEXT, time TEXT)"
    )
    connection.execute("CREATE TABLE IF NOT EXISTS attempts (ip TEXT, time REAL)")
    connection.execute(
        "CREATE TABLE IF NOT EXISTS search_attempts (ip TEXT, time REAL)"
    )
    connection.execute(
        "CREATE INDEX IF NOT EXISTS attempts_ip_time ON attempts(ip, time)"
    )
    connection.execute(
        "CREATE INDEX IF NOT EXISTS attempts_time ON attempts(time)"
    )
    connection.execute(
        "CREATE INDEX IF NOT EXISTS search_attempts_time ON search_attempts(time)"
    )
    connection.execute(
        "CREATE INDEX IF NOT EXISTS search_attempts_ip_time "
        "ON search_attempts(ip, time)"
    )


@app.after_request
def add_security_headers(response):
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
    )
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self'; "
        "img-src 'self' https://appark.ai https://cdn.brandfetch.io data:; "
        "style-src 'self'; "
        "script-src 'self'; "
        "connect-src 'self'; "
        "base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    )
    if app.config["SESSION_COOKIE_SECURE"]:
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000"
        )
    return response


@app.get("/")
@app.get("/admin")
def index():
    return send_from_directory(ROOT, "index.html")


@app.get("/admin/")
def admin_slash():
    return redirect("/admin", code=308)


@app.get("/styles.css")
@app.get("/app.js")
def asset():
    return send_from_directory(ROOT, request.path.lstrip("/"), max_age=0)


@app.get("/icons/<path:filename>")
@app.get("/admin/icons/<path:filename>")
def icon(filename):
    return send_from_directory(ICON_DIR, filename, max_age=31536000)


@app.post("/api/search")
def search():
    payload = request.get_json(silent=True)
    fields = ["event", "visitor", "platform", "id", "time"]
    if not isinstance(payload, dict) or not all(
        isinstance(payload.get(key), str) and 0 < len(payload[key]) <= 200
        for key in fields
    ):
        return "", 400

    platform, app_id = payload["platform"], payload["id"]
    is_google_id = re.fullmatch(
        r"(?:[A-Za-z]\w*\.)+[A-Za-z]\w*", app_id, flags=re.ASCII
    )
    is_apple_id = re.fullmatch(r"\d{5,15}", app_id)
    if not (
        (platform == "google-play" and is_google_id)
        or (platform == "app-store" and is_apple_id)
    ):
        return "", 400

    now = time.time()
    ip = request.remote_addr or ""
    with db() as connection:
        connection.execute("BEGIN IMMEDIATE")
        connection.execute("DELETE FROM search_attempts WHERE time<?", (now - 60,))
        count = connection.execute(
            "SELECT count(*) FROM search_attempts WHERE ip=?", (ip,)
        ).fetchone()[0]
        if count >= 60:
            return "", 429
        connection.execute(
            "INSERT INTO search_attempts VALUES(?, ?)", (ip, now)
        )
        connection.execute(
            "INSERT OR IGNORE INTO searches VALUES(?, ?, ?, ?, ?)",
            [payload[key] for key in fields],
        )
    return "", 204


@app.post("/api/admin/login")
def login():
    if not PASSWORD:
        return "", 503

    ip = request.remote_addr or ""
    now = time.time()
    with db() as connection:
        connection.execute("DELETE FROM attempts WHERE time<?", (now - 900,))
        count = connection.execute(
            "SELECT count(*) FROM attempts WHERE ip=?", (ip,)
        ).fetchone()[0]
        if count >= 5:
            return "", 429
        connection.execute("INSERT INTO attempts VALUES(?, ?)", (ip, now))

    payload = request.get_json(silent=True)
    username = payload.get("username", "") if isinstance(payload, dict) else ""
    password = payload.get("password", "") if isinstance(payload, dict) else ""
    if (
        not isinstance(username, str)
        or not isinstance(password, str)
        or not hmac.compare_digest(username.encode(), USERNAME.encode())
        or not hmac.compare_digest(password.encode(), PASSWORD.encode())
    ):
        return "", 401

    session.clear()
    session["admin"] = now
    return "", 204


@app.get("/api/admin/history")
def history():
    authenticated_at = session.get("admin")
    if (
        not isinstance(authenticated_at, (int, float))
        or time.time() - authenticated_at > 3600
    ):
        return "", 401
    with db() as connection:
        rows = connection.execute(
            "SELECT * FROM searches ORDER BY rowid DESC LIMIT 5000"
        )
        return jsonify([dict(row) for row in rows])


@app.post("/api/admin/logout")
def logout():
    session.clear()
    return "", 204


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000)
