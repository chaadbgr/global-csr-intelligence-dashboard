CREATE TABLE IF NOT EXISTS funding_sources (
 id TEXT PRIMARY KEY,
 source_name TEXT NOT NULL,
 source_url TEXT NOT NULL UNIQUE,
 source_type TEXT NOT NULL DEFAULT 'official_portal',
 access_mode TEXT NOT NULL DEFAULT 'public',
 region TEXT NOT NULL DEFAULT 'India',
 description TEXT NOT NULL DEFAULT '',
 active INTEGER NOT NULL DEFAULT 1,
 last_checked TEXT,
 last_status TEXT NOT NULL DEFAULT 'not_checked',
 last_hash TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_funding_sources_active ON funding_sources(active,access_mode,last_checked);
CREATE TABLE IF NOT EXISTS funding_opportunities (
 id TEXT PRIMARY KEY,
 fingerprint TEXT NOT NULL UNIQUE,
 title TEXT NOT NULL,
 funder TEXT NOT NULL DEFAULT '',
 funding_type TEXT NOT NULL DEFAULT 'other',
 notice_status TEXT NOT NULL DEFAULT 'unknown',
 geography TEXT NOT NULL DEFAULT '',
 countries_json TEXT NOT NULL DEFAULT '[]',
 states_json TEXT NOT NULL DEFAULT '[]',
 themes_json TEXT NOT NULL DEFAULT '[]',
 amount_text TEXT NOT NULL DEFAULT '',
 amount_min REAL,
 amount_max REAL,
 currency TEXT NOT NULL DEFAULT '',
 published_date TEXT NOT NULL DEFAULT '',
 deadline TEXT NOT NULL DEFAULT '',
 applicant_types_json TEXT NOT NULL DEFAULT '[]',
 eligibility_summary TEXT NOT NULL DEFAULT '',
 fcra_notes TEXT NOT NULL DEFAULT '',
 project_summary TEXT NOT NULL DEFAULT '',
 application_route TEXT NOT NULL DEFAULT '',
 application_url TEXT NOT NULL DEFAULT '',
 source_url TEXT NOT NULL,
 source_name TEXT NOT NULL DEFAULT '',
 source_excerpt TEXT NOT NULL DEFAULT '',
 verification_state TEXT NOT NULL DEFAULT 'needs_review',
 first_seen TEXT NOT NULL,
 last_seen TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 internal_notes TEXT NOT NULL DEFAULT '',
 ai_extraction_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_funding_opportunities_status ON funding_opportunities(notice_status,deadline);
CREATE INDEX IF NOT EXISTS idx_funding_opportunities_type ON funding_opportunities(funding_type);
CREATE INDEX IF NOT EXISTS idx_funding_opportunities_funder ON funding_opportunities(funder);
CREATE INDEX IF NOT EXISTS idx_funding_opportunities_updated ON funding_opportunities(updated_at);
CREATE TABLE IF NOT EXISTS funding_profiles (
 id TEXT PRIMARY KEY,
 profile_name TEXT NOT NULL,
 org_name TEXT NOT NULL DEFAULT '',
 project_title TEXT NOT NULL DEFAULT '',
 project_summary TEXT NOT NULL DEFAULT '',
 themes_json TEXT NOT NULL DEFAULT '[]',
 beneficiaries_json TEXT NOT NULL DEFAULT '[]',
 countries_json TEXT NOT NULL DEFAULT '[]',
 states_json TEXT NOT NULL DEFAULT '[]',
 districts_json TEXT NOT NULL DEFAULT '[]',
 funding_scope TEXT NOT NULL DEFAULT 'both',
 budget_min REAL,
 budget_max REAL,
 currency TEXT NOT NULL DEFAULT 'INR',
 applicant_type TEXT NOT NULL DEFAULT 'NGO',
 fcra_status TEXT NOT NULL DEFAULT 'unknown',
 fcra_expiry TEXT NOT NULL DEFAULT '',
 prior_permission_active TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_funding_profiles_updated ON funding_profiles(updated_at);
CREATE TABLE IF NOT EXISTS funding_opportunity_versions (
 id TEXT PRIMARY KEY,
 opportunity_id TEXT NOT NULL,
 content_hash TEXT NOT NULL,
 source_excerpt TEXT NOT NULL DEFAULT '',
 ai_extraction_json TEXT NOT NULL DEFAULT '{}',
 captured_at TEXT NOT NULL,
 UNIQUE(opportunity_id,content_hash),
 FOREIGN KEY(opportunity_id) REFERENCES funding_opportunities(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_funding_versions_opportunity ON funding_opportunity_versions(opportunity_id,captured_at);
CREATE TABLE IF NOT EXISTS funding_events (
 id TEXT PRIMARY KEY,
 opportunity_id TEXT NOT NULL,
 event_type TEXT NOT NULL,
 message TEXT NOT NULL,
 created_at TEXT NOT NULL,
 FOREIGN KEY(opportunity_id) REFERENCES funding_opportunities(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_funding_events_opportunity ON funding_events(opportunity_id,created_at);
CREATE TABLE IF NOT EXISTS funding_profile_matches (
 id TEXT PRIMARY KEY,
 profile_id TEXT NOT NULL,
 opportunity_id TEXT NOT NULL,
 match_score REAL NOT NULL DEFAULT 0,
 semantic_score REAL NOT NULL DEFAULT 0,
 eligibility_gate TEXT NOT NULL DEFAULT 'review_required',
 explanation TEXT NOT NULL DEFAULT '',
 risks TEXT NOT NULL DEFAULT '',
 matched_at TEXT NOT NULL,
 UNIQUE(profile_id,opportunity_id),
 FOREIGN KEY(profile_id) REFERENCES funding_profiles(id) ON DELETE CASCADE,
 FOREIGN KEY(opportunity_id) REFERENCES funding_opportunities(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_funding_matches_profile ON funding_profile_matches(profile_id,match_score);
INSERT OR IGNORE INTO funding_sources(id,source_name,source_url,source_type,access_mode,region,description,active,created_at,updated_at)
VALUES
('src-unpartnerportal','UN Partner Portal — Partnership Opportunities','https://www.unpartnerportal.org/landing/opportunities/','partner_portal','public','Global','Public opportunity listing. Applying to an agency opportunity requires an organisation account and login.',1,datetime('now'),datetime('now')),
('src-ungm','UNGM — Procurement and Grant Support Notices','https://www.ungm.org/Public/Notice','procurement_portal','public','Global','Public UN procurement notice search. Distinguish grant support and implementing-partner calls from supplier procurement tenders.',1,datetime('now'),datetime('now')),
('src-undp','UNDP Procurement Notices','https://procurement-notices.undp.org/','multilateral_portal','public','Global','Official UNDP procurement notices; assess whether each item is an NGO partnership, grant or supplier procurement.',1,datetime('now'),datetime('now')),
('src-unops','UNOPS Grant+ Funding Opportunities','https://grantplus.unops.org/funding-opportunity','multilateral_grants','public','Global','Official UNOPS funding opportunity page. Confirm each country and applicant eligibility.',1,datetime('now'),datetime('now')),
('src-eu-funding','EU Funding & Tenders Portal','https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/home','funding_portal','public','Global','Official EU calls and tenders. Eligibility is programme and call specific; India-based applicants may not qualify for every call.',1,datetime('now'),datetime('now')),
('src-who-tdr','WHO/TDR Grants and Calls','https://tdr.who.int/grants','multilateral_grants','public','Global','Official research and implementation grants. Confirm applicant and country eligibility.',1,datetime('now'),datetime('now')),
('src-undef','UN Democracy Fund — Application Guidance','https://www.un.org/democracyfund/en/content/when-apply-and-who-can-apply','multilateral_grants','public','Global','Official UNDEF application and eligibility page; monitor for new call windows.',1,datetime('now'),datetime('now')),
('src-apf','Azim Premji Foundation — Apply for a Grant','https://azimpremjifoundation.org/apply-for-a-grant/','corporate_foundation','public','India','Foundation grant route and eligibility information. Do not assume rolling intake without checking the official page.',1,datetime('now'),datetime('now')),
('src-infosys','Infosys Foundation — Request a Grant','https://www.infosys.org/infosys-foundation/contact.html','corporate_foundation','public','India','Official foundation contact and grant inquiry route; may require direct correspondence rather than an open RFP.',1,datetime('now'),datetime('now')),
('src-iocl','IndianOil — CSR Overview','https://www.iocl.com/pages/csr-overview','corporate_csr','public','India','Official CSR programme page; track public partnership announcements and proposal guidance.',1,datetime('now'),datetime('now')),
('src-hdfc','HDFC Bank — Parivartan','https://parivartan360.in/','corporate_csr','public','India','Official programme portal. Check the current application route and active windows.',1,datetime('now'),datetime('now')),
('src-wipro','Wipro Foundation Grants','https://www.wiprofoundation.org/wipro-grants/','corporate_foundation','public','India','Official grants page; check eligibility, themes and active application windows.',1,datetime('now'),datetime('now')),
('src-jindal','Jindal Foundation — Collaborate','https://www.jindalfoundation.com/collaborate','corporate_foundation','public','India','Official collaboration and RFP route; check each call-specific eligibility and deadline.',1,datetime('now'),datetime('now')),
('src-ongc','ONGC CSR Portal','https://ongccsr.co.in/','corporate_csr','portal_login','India','Portal may require registration/login. Add public notices manually from an authorised account; automatic login scraping is not enabled.',0,datetime('now'),datetime('now')),
('src-gail','GAIL Sahaj CSR Portal','https://gailebank.gail.co.in/CSR_NGO/Home/Index','corporate_csr','portal_login','India','NGO portal may require credentials. Capture notices from your authorised login by pasting notice text or adding its URL.',0,datetime('now'),datetime('now')),
('src-csrxchange','National CSR eXchange Portal','https://www.csrxchange.gov.in/','government_csr_portal','portal_login','India','MCA portal: registered implementing agencies can apply to corporate CSR proposals; some notices may only be visible after login. Capture authenticated notices manually.',0,datetime('now'),datetime('now'));
