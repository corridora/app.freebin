ALTER TABLE bins ADD COLUMN organization_id TEXT
  CHECK (organization_id IS NULL OR (user_id IS NULL AND is_public_demo = 0 AND public_share_token IS NULL));
CREATE INDEX bins_organization_idx ON bins(organization_id, created_at);

CREATE TABLE organization_api_keys (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);
CREATE INDEX organization_api_keys_owner_idx ON organization_api_keys(organization_id, created_at);

ALTER TABLE audit_events ADD COLUMN owner_organization_id TEXT;
