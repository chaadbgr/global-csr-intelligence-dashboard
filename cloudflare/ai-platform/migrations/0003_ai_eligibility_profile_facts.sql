ALTER TABLE funding_profiles ADD COLUMN registration_type TEXT NOT NULL DEFAULT '';
ALTER TABLE funding_profiles ADD COLUMN registration_date TEXT NOT NULL DEFAULT '';
ALTER TABLE funding_profiles ADD COLUMN csr1_status TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE funding_profiles ADD COLUMN twelve_a_status TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE funding_profiles ADD COLUMN eighty_g_status TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE funding_profiles ADD COLUMN darpan_status TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE funding_profiles ADD COLUMN audited_years INTEGER;
ALTER TABLE funding_profiles ADD COLUMN past_project_experience TEXT NOT NULL DEFAULT '';
ALTER TABLE funding_profiles ADD COLUMN organisation_documents_summary TEXT NOT NULL DEFAULT '';
