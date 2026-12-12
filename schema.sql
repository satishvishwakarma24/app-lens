CREATE TABLE IF NOT EXISTS searches (
  event TEXT PRIMARY KEY,
  visitor TEXT NOT NULL,
  platform TEXT NOT NULL,
  id TEXT NOT NULL,
  time TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_attempts (
  ip TEXT NOT NULL,
  time INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_sessions (
  token TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_attempts_ip_time ON login_attempts(ip, time);
CREATE INDEX IF NOT EXISTS admin_sessions_expires_at ON admin_sessions(expires_at);
