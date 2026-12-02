CREATE TABLE IF NOT EXISTS applications (
 id TEXT PRIMARY KEY, org_name TEXT NOT NULL, project_title TEXT NOT NULL, funder TEXT NOT NULL,
 opportunity_title TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'lead', requested_amount REAL,
 currency TEXT NOT NULL DEFAULT 'INR', deadline TEXT, source_url TEXT NOT NULL DEFAULT '',
 next_action TEXT NOT NULL DEFAULT '', next_action_date TEXT, notes TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_applications_updated ON applications(updated_at);
CREATE INDEX IF NOT EXISTS idx_applications_org ON applications(org_name);
CREATE TABLE IF NOT EXISTS application_activity (
 id TEXT PRIMARY KEY, application_id TEXT NOT NULL, activity_type TEXT NOT NULL DEFAULT 'note',
 message TEXT NOT NULL, created_at TEXT NOT NULL,
 FOREIGN KEY(application_id) REFERENCES applications(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_activity_application ON application_activity(application_id,created_at);
CREATE TABLE IF NOT EXISTS ai_usage_daily (
 day TEXT NOT NULL, purpose TEXT NOT NULL, request_count INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day,purpose)
);
