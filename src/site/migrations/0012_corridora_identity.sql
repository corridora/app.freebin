ALTER TABLE users ADD COLUMN corridora_user_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_corridora_user_idx ON users(corridora_user_id);

-- Scoped Freebin credentials are revalidated with Corridora on browser requests.
ALTER TABLE sessions ADD COLUMN corridora_token TEXT;

-- Old sessions stop authorizing requests, but their browser-held secrets can
-- prove ownership when linking unverified legacy accounts to Corridora.
CREATE TABLE legacy_account_claims (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
INSERT INTO legacy_account_claims (token_hash, user_id, expires_at)
SELECT token_hash, user_id, expires_at FROM sessions;
DELETE FROM sessions;
