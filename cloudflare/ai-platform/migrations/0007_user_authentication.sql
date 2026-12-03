CREATE TABLE IF NOT EXISTS app_users (
 id TEXT PRIMARY KEY,
 email TEXT NOT NULL UNIQUE,
 phone TEXT NOT NULL UNIQUE,
 email_verified_at TEXT NOT NULL,
 phone_verified_at TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'active',
 created_at TEXT NOT NULL,
 last_login_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_app_users_status ON app_users(status);

CREATE TABLE IF NOT EXISTS auth_challenges (
 id TEXT PRIMARY KEY,
 purpose TEXT NOT NULL CHECK(purpose IN ('register','login')),
 email TEXT NOT NULL,
 phone TEXT NOT NULL,
 email_code_hash TEXT NOT NULL,
 phone_code_hash TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 consumed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_auth_challenges_identity ON auth_challenges(email,phone,purpose,created_at);
CREATE INDEX IF NOT EXISTS idx_auth_challenges_expiry ON auth_challenges(expires_at);

CREATE TABLE IF NOT EXISTS app_sessions (
 token_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 revoked_at TEXT,
 last_seen_at TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON app_sessions(user_id,expires_at);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
 key_hash TEXT PRIMARY KEY,
 window_start INTEGER NOT NULL,
 hit_count INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE applications ADD COLUMN owner_user_id TEXT;
UPDATE applications SET owner_user_id='__admin__' WHERE owner_user_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_applications_owner_updated ON applications(owner_user_id,updated_at);

ALTER TABLE funding_profiles ADD COLUMN owner_user_id TEXT;
UPDATE funding_profiles SET owner_user_id='__admin__' WHERE owner_user_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_funding_profiles_owner_updated ON funding_profiles(owner_user_id,updated_at);

ALTER TABLE funding_sources ADD COLUMN owner_user_id TEXT;
CREATE INDEX IF NOT EXISTS idx_funding_sources_owner ON funding_sources(owner_user_id,active);

ALTER TABLE funding_opportunities ADD COLUMN owner_user_id TEXT;
CREATE INDEX IF NOT EXISTS idx_funding_opportunities_owner_updated ON funding_opportunities(owner_user_id,updated_at);
