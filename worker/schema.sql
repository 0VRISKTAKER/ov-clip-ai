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
