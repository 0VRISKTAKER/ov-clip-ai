CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued','processing','retrying','blocked','complete','failed','cancelled')),
  progress INTEGER NOT NULL DEFAULT 0,
  stage TEXT NOT NULL DEFAULT 'queued',
  settings_json TEXT NOT NULL,
  result_json TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS jobs_status_updated ON jobs(status, updated_at);

-- Automatically issued anonymous guest sessions. Tokens are stored only as SHA-256 hashes.
CREATE TABLE IF NOT EXISTS guest_sessions (
  token_hash TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS guest_sessions_ip_created ON guest_sessions(ip_hash, created_at);

-- Every uploaded source is scoped to the guest session that created it.
CREATE TABLE IF NOT EXISTS upload_sessions (
  object_id TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL,
  upload_id TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- Jobs and their rendered clips are private to the session that submitted them.
CREATE TABLE IF NOT EXISTS job_sessions (
  job_id TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
