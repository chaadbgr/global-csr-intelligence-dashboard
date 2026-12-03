CREATE TABLE IF NOT EXISTS google_auth_challenges (
 nonce_hash TEXT PRIMARY KEY,
 created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 consumed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_google_auth_challenges_expiry ON google_auth_challenges(expires_at);

CREATE TABLE IF NOT EXISTS google_auth_links (
 google_sub TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 created_at TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_google_auth_links_user ON google_auth_links(user_id);

CREATE TABLE IF NOT EXISTS google_users (
 id TEXT PRIMARY KEY,
 sub TEXT NOT NULL UNIQUE,
 email TEXT NOT NULL UNIQUE,
 name TEXT,
 status TEXT NOT NULL DEFAULT 'active',
 created_at TEXT NOT NULL,
 last_login_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_google_users_status ON google_users(status);

CREATE TABLE IF NOT EXISTS google_sessions (
 token_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 revoked_at TEXT,
 last_seen_at TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES google_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_google_sessions_user ON google_sessions(user_id,expires_at);
