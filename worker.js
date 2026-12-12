const SESSION_SECONDS = 3600;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function cookieValue(request, name) {
  const cookies = request.headers.get("Cookie") || "";
  return cookies.split(";").map((x) => x.trim()).find((x) => x.startsWith(name + "="))?.slice(name.length + 1);
}

function sessionCookie(token, maxAge = SESSION_SECONDS) {
  return "admin_session=" + token + "; Max-Age=" + maxAge + "; Path=/; HttpOnly; Secure; SameSite=Strict";
}

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

async function sameSecret(a, b) {
  const [left, right] = await Promise.all([digest(a), digest(b)]);
  let result = left.length ^ right.length;
  for (let i = 0; i < left.length; i++) result |= left[i] ^ right[i];
  return result === 0;
}

function validPayload(payload) {
  return payload && ["event", "visitor", "platform", "id", "time"].every(
    (key) => typeof payload[key] === "string" && payload[key].length > 0 && payload[key].length <= 200,
  );
}

function validApp(platform, id) {
  return (platform === "google-play" && /^[A-Za-z]\w*(?:\.[A-Za-z]\w*)+$/.test(id)) ||
    (platform === "app-store" && /^\d{5,15}$/.test(id));
}

async function authenticated(request, env) {
  const token = cookieValue(request, "admin_session");
  if (!token) return false;
  const row = await env.app_lens_db.prepare(
    "SELECT token FROM admin_sessions WHERE token = ? AND expires_at > ?",
  ).bind(token, Date.now()).first();
  return Boolean(row);
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/api/search" && request.method === "POST") {
    const payload = await request.json().catch(() => null);
    if (!validPayload(payload) || !validApp(payload.platform, payload.id)) return new Response(null, { status: 400 });
    await env.app_lens_db.prepare(
      "INSERT OR IGNORE INTO searches (event, visitor, platform, id, time) VALUES (?, ?, ?, ?, ?)",
    ).bind(payload.event, payload.visitor, payload.platform, payload.id, payload.time).run();
    return new Response(null, { status: 204 });
  }
  if (url.pathname === "/api/admin/login" && request.method === "POST") {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const now = Date.now();
    await env.app_lens_db.prepare("DELETE FROM login_attempts WHERE time < ?").bind(now - 900000).run();
    const count = await env.app_lens_db.prepare("SELECT COUNT(*) AS count FROM login_attempts WHERE ip = ?").bind(ip).first();
    if (Number(count?.count || 0) >= 5) return new Response(null, { status: 429 });
    await env.app_lens_db.prepare("INSERT INTO login_attempts (ip, time) VALUES (?, ?)").bind(ip, now).run();
    const payload = await request.json().catch(() => null);
    const usernameOk = payload && await sameSecret(String(payload.username || ""), String(env.ADMIN_USERNAME || ""));
    const passwordOk = payload && env.ADMIN_PASSWORD && await sameSecret(String(payload.password || ""), String(env.ADMIN_PASSWORD));
    if (!usernameOk || !passwordOk) return new Response(null, { status: 401 });
    const token = crypto.randomUUID() + crypto.randomUUID();
    await env.app_lens_db.prepare("INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)").bind(token, now + SESSION_SECONDS * 1000).run();
    return new Response(null, { status: 204, headers: { "Set-Cookie": sessionCookie(token) } });
  }
  if (url.pathname === "/api/admin/history" && request.method === "GET") {
    if (!await authenticated(request, env)) return new Response(null, { status: 401 });
    const result = await env.app_lens_db.prepare("SELECT event, visitor, platform, id, time FROM searches ORDER BY rowid DESC LIMIT 5000").all();
    return json(result.results || []);
  }
  if (url.pathname === "/api/admin/logout" && request.method === "POST") {
    const token = cookieValue(request, "admin_session");
    if (token) await env.app_lens_db.prepare("DELETE FROM admin_sessions WHERE token = ?").bind(token).run();
    return new Response(null, { status: 204, headers: { "Set-Cookie": sessionCookie("", 0) } });
  }
  return new Response("Not found", { status: 404 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, env);
    return env.ASSETS.fetch(request);
  },
};
