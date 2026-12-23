PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_iterations INTEGER NOT NULL,
  org_level TEXT NOT NULL CHECK (org_level IN (
    'PLN Pusat', 'Unit Induk', 'Unit Pelaksana', 'Unit Layanan', 'Gardu Induk', 'Lainnya'
  )),
  org_unit TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('root', 'admin', 'input_only')),
  created_by TEXT,
  created_at TEXT NOT NULL,
  disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiration ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY,
  module TEXT NOT NULL CHECK (module IN ('apd', 'ba', 'pembukuan')),
  org_level TEXT NOT NULL,
  org_unit TEXT NOT NULL,
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS records_scope ON records(module, org_level, org_unit, created_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip_hash TEXT NOT NULL,
  attempted_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_attempts_time ON login_attempts(ip_hash, attempted_at);
