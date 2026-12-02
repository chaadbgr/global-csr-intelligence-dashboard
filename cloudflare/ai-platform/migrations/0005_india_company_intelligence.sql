ALTER TABLE funding_sources ADD COLUMN company_id TEXT;
ALTER TABLE funding_sources ADD COLUMN priority INTEGER NOT NULL DEFAULT 50;
ALTER TABLE funding_opportunities ADD COLUMN company_id TEXT;
CREATE INDEX IF NOT EXISTS idx_funding_sources_company_priority ON funding_sources(company_id,active,priority,last_checked);

CREATE TABLE IF NOT EXISTS companies (
 id TEXT PRIMARY KEY,
 company_name TEXT NOT NULL,
 cin TEXT NOT NULL DEFAULT '',
 website TEXT NOT NULL DEFAULT '',
 investor_relations_url TEXT NOT NULL DEFAULT '',
 headquarters_city TEXT NOT NULL DEFAULT '',
 headquarters_state TEXT NOT NULL DEFAULT '',
 operating_locations_json TEXT NOT NULL DEFAULT '[]',
 industry_sector TEXT NOT NULL DEFAULT '',
 company_size_bucket TEXT NOT NULL DEFAULT 'unknown',
 company_size_evidence TEXT NOT NULL DEFAULT '',
 listed_status TEXT NOT NULL DEFAULT 'unknown',
 listed_symbol TEXT NOT NULL DEFAULT '',
 section135_status TEXT NOT NULL DEFAULT 'unknown',
 financial_year TEXT NOT NULL DEFAULT '',
 net_worth_inr REAL,
 investment_in_plant_equipment_inr REAL,
 turnover_inr REAL,
 net_profit_inr REAL,
 csr_spend_inr REAL,
 csr_spend_year TEXT NOT NULL DEFAULT '',
 csr_budget_inr REAL,
 public_priorities_json TEXT NOT NULL DEFAULT '[]',
 geographic_focus_json TEXT NOT NULL DEFAULT '[]',
 existing_partners_json TEXT NOT NULL DEFAULT '[]',
 public_decision_makers_json TEXT NOT NULL DEFAULT '[]',
 decision_pattern_json TEXT NOT NULL DEFAULT '{}',
 source_refs_json TEXT NOT NULL DEFAULT '[]',
 last_scan_at TEXT,
 last_scan_status TEXT NOT NULL DEFAULT 'not_scanned',
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_companies_geo_industry ON companies(headquarters_state,industry_sector);
CREATE INDEX IF NOT EXISTS idx_companies_size_csr ON companies(company_size_bucket,section135_status);
CREATE INDEX IF NOT EXISTS idx_companies_updated ON companies(updated_at);

CREATE TABLE IF NOT EXISTS company_signals (
 id TEXT PRIMARY KEY,
 company_id TEXT NOT NULL,
 signal_type TEXT NOT NULL,
 signal_title TEXT NOT NULL DEFAULT '',
 signal_text TEXT NOT NULL DEFAULT '',
 verbatim_quote TEXT NOT NULL DEFAULT '',
 public_person TEXT NOT NULL DEFAULT '',
 public_designation TEXT NOT NULL DEFAULT '',
 signal_date TEXT NOT NULL DEFAULT '',
 geography TEXT NOT NULL DEFAULT '',
 theme TEXT NOT NULL DEFAULT '',
 partner_name TEXT NOT NULL DEFAULT '',
 amount_text TEXT NOT NULL DEFAULT '',
 source_name TEXT NOT NULL DEFAULT '',
 source_url TEXT NOT NULL,
 source_type TEXT NOT NULL DEFAULT '',
 evidence_grade TEXT NOT NULL DEFAULT 'secondary',
 confidence TEXT NOT NULL DEFAULT 'low',
 decision_implication TEXT NOT NULL DEFAULT '',
 model_id TEXT NOT NULL DEFAULT '',
 content_hash TEXT NOT NULL,
 first_seen TEXT NOT NULL,
 last_seen TEXT NOT NULL,
 created_at TEXT NOT NULL,
 UNIQUE(company_id,content_hash),
 FOREIGN KEY(company_id) REFERENCES companies(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_company_signals_company_date ON company_signals(company_id,signal_date);
CREATE INDEX IF NOT EXISTS idx_company_signals_type ON company_signals(signal_type,confidence);

CREATE TABLE IF NOT EXISTS company_decision_insights (
 company_id TEXT PRIMARY KEY,
 stated_priorities_json TEXT NOT NULL DEFAULT '[]',
 demonstrated_priorities_json TEXT NOT NULL DEFAULT '[]',
 public_decision_makers_json TEXT NOT NULL DEFAULT '[]',
 geography_pattern_json TEXT NOT NULL DEFAULT '[]',
 partnership_model_json TEXT NOT NULL DEFAULT '[]',
 typical_project_scopes_json TEXT NOT NULL DEFAULT '[]',
 decision_factors_json TEXT NOT NULL DEFAULT '[]',
 likely_next_focus_json TEXT NOT NULL DEFAULT '[]',
 evidence_signal_ids_json TEXT NOT NULL DEFAULT '[]',
 inference_explanation TEXT NOT NULL DEFAULT '',
 confidence TEXT NOT NULL DEFAULT 'low',
 model_id TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL,
 FOREIGN KEY(company_id) REFERENCES companies(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO companies(
 id,company_name,website,investor_relations_url,headquarters_city,headquarters_state,
 operating_locations_json,industry_sector,company_size_bucket,company_size_evidence,
 listed_status,listed_symbol,section135_status,financial_year,public_priorities_json,
 geographic_focus_json,existing_partners_json,source_refs_json,last_scan_status,created_at,updated_at
) VALUES
('co-ganesh-consumer','Ganesh Consumer Products Limited','https://ganeshconsumer.com/','https://ganeshconsumer.com/investor-relations/','Kolkata','West Bengal','["Kolkata","West Bengal"]','FMCG / packaged foods','unknown','Size category not calculated from current audited financial statements. FY 2025-26 annual report is a public source for CSR and governance signals.','listed','GANESHCP','csr_committee_disclosed','FY 2025-26','["health","education","environment","animal welfare","empowerment of underprivileged groups"]','["West Bengal","India"]','[]','["https://ganeshconsumer.com/investor-relations/","https://nsearchives.nseindia.com/annual_reports/AR_30742_GANESHCP_2025_2026_A_8958308_27082026190341.pdf"]','seeded_not_scanned',datetime('now'),datetime('now')),
('co-linc','Linc Limited','https://linclimited.com/','https://linclimited.com/investors/investor-annual-reports/','Kolkata','West Bengal','["Kolkata","West Bengal"]','Writing instruments / consumer products','unknown','Size category requires verification from current audited turnover, net profit and net worth disclosures.','listed','LINC','csr_activity_disclosed','FY 2025-26','["education","tribal welfare"]','["West Bengal","India"]','["Friends of Tribals Society"]','["https://linclimited.com/investors/investor-annual-reports/"]','seeded_not_scanned',datetime('now'),datetime('now')),
('co-dpsc','DPSC Limited','https://www.dpscl.com/','https://www.mseindia.co.in/SX-Content/Listing/Annual-Reports/2024/DPSCLTD-2024.pdf','Kolkata','West Bengal','["West Burdwan","Kolkata","West Bengal"]','Power / electricity utility','unknown','CSR implementing-partner and district project evidence found in FY 2023-24 annual-report copy. Company size category not verified.','listed','DPSCLTD','csr_activity_disclosed','FY 2023-24','["health","menstrual hygiene","community medical camps","water access"]','["West Burdwan","Kolkata","West Bengal"]','["Hindol","Anahat For Change Foundation","Marwari Relief Society","Rakhi Sangha"]','["https://www.mseindia.co.in/SX-Content/Listing/Annual-Reports/2024/DPSCLTD-2024.pdf"]','seeded_not_scanned',datetime('now'),datetime('now')),
('co-ecl','Eastern Coalfields Limited','https://www.easterncoal.nic.in/','https://www.easterncoal.nic.in/annualreport/annualreport24-25.pdf','Sanctoria / Asansol','West Bengal','["Paschim Bardhaman","Asansol","West Bengal","Godda","Jharkhand"]','Coal mining / energy PSU','large_public_enterprise','Government-owned mining PSU; not a small-company target. Included as a regional benchmark and implementing-partner history source.','public_sector','ECL','csr_activity_disclosed','FY 2024-25','["education","water supply","livelihood enhancement","skill development","rural development","health and nutrition"]','["Paschim Bardhaman","Asansol","West Bengal","Godda","Jharkhand"]','["Sanctoria Village Samity","Sreema Pratibandhi Kalyan Kendra","Indira Gandhi Vocational & Welfare Trust"]','["https://www.easterncoal.nic.in/annualreport/annualreport24-25.pdf"]','seeded_not_scanned',datetime('now'),datetime('now')),
('co-wbwml','West Bengal Waste Management Limited','https://www.wbwml.com/','https://www.wbwml.com/wp-content/uploads/2021/09/CSR-Policy-and-Annual-Action-plan-for-FY-2021-22.pdf','West Bengal','West Bengal','["West Bengal"]','Waste management / environment','unknown','Company CSR policy source is FY 2021-22 and is historical; current company size and policy must be refreshed.','unknown','','csr_policy_disclosed','FY 2021-22','["women empowerment","education","health care","skill development","rural development","natural resource management"]','["West Bengal","local areas around operating sites"]','[]','["https://www.wbwml.com/wp-content/uploads/2021/09/CSR-Policy-and-Annual-Action-plan-for-FY-2021-22.pdf"]','seeded_not_scanned',datetime('now'),datetime('now'));

INSERT OR IGNORE INTO funding_sources(
 id,source_name,source_url,source_type,access_mode,region,description,active,priority,created_at,updated_at
) VALUES
('src-wb-csr-portal','West Bengal Government CSR Portal','https://csr.wb.gov.in/','state_csr_portal','public','West Bengal, India','District/sector/project-led CSR matching; companies can express interest in listed projects and implementing agencies can submit proposals. Portal may have OTP-gated features.',1,1,datetime('now'),datetime('now')),
('src-mca-csr-exchange-public','MCA National CSR eXchange Portal — Public Gateway','https://csrxchange.gov.in/','government_csr_portal','public','India','Public gateway and corporate/implementing-agency discovery. Actual corporate RFP/RFF dashboard functions may require login.',1,2,datetime('now'),datetime('now')),
('src-bse-corporate-announcements','BSE Corporate Announcements','https://www.bseindia.com/corporates/ann.html','exchange_disclosures','public','India','Listed company filings, annual reports, board/CSR committee changes and corporate announcements. Extract public decision signals, never private intent.',1,3,datetime('now'),datetime('now')),
('src-nse-corporate-filings','NSE Corporate Filings & Announcements','https://www.nseindia.com/companies-listing/corporate-filings-announcements','exchange_disclosures','public','India','Listed company annual reports, board/CSR committee disclosures and public strategic statements.',1,4,datetime('now'),datetime('now')),
('src-company-ganesh-ir','Ganesh Consumer Products — Investor Relations & CSR','https://ganeshconsumer.com/investor-relations/','company_governance','public','Kolkata, West Bengal, India','Company investor relations and board/CSR committee disclosures; current public evidence only.',1,5,datetime('now'),datetime('now')),
('src-company-ganesh-ar26','Ganesh Consumer Products — FY 2025-26 Annual Report (NSE archive)','https://nsearchives.nseindia.com/annual_reports/AR_30742_GANESHCP_2025_2026_A_8958308_27082026190341.pdf','company_annual_report','public','Kolkata, West Bengal, India','Issuer annual report filed with NSE; extract CSR themes, committee names, stated decision roles, project spend and partner information.',1,5,datetime('now'),datetime('now')),
('src-company-linc-ar','Linc Limited — Annual Reports','https://linclimited.com/investors/investor-annual-reports/','company_annual_report','public','Kolkata, West Bengal, India','Issuer annual report archive; look for CSR projects, annual spends, locations, implementing partners and governance signals.',1,5,datetime('now'),datetime('now')),
('src-company-dpsc-ar','DPSC Limited — Annual Report FY 2023-24 (MSE archive)','https://www.mseindia.co.in/SX-Content/Listing/Annual-Reports/2024/DPSCLTD-2024.pdf','company_annual_report','public','West Burdwan / Kolkata, West Bengal, India','Exchange-hosted annual report with named local partners and district-level CSR projects; historical evidence, not a current RFP.',1,5,datetime('now'),datetime('now')),
('src-company-ecl-ar','Eastern Coalfields — Annual Report FY 2024-25','https://www.easterncoal.nic.in/annualreport/annualreport24-25.pdf','company_annual_report','public','Paschim Bardhaman, West Bengal / Jharkhand, India','Official PSU annual report with CSR allocation, project locations, implementing agencies and partner history.',1,5,datetime('now'),datetime('now')),
('src-company-wbwml-policy','West Bengal Waste Management — CSR Policy FY 2021-22','https://www.wbwml.com/wp-content/uploads/2021/09/CSR-Policy-and-Annual-Action-plan-for-FY-2021-22.pdf','company_csr_policy','public','West Bengal, India','Historical official CSR policy; capture priorities and empanelment language, but mark the source period as stale until a newer policy is found.',1,6,datetime('now'),datetime('now'));

UPDATE funding_sources SET company_id='co-ganesh-consumer' WHERE id IN ('src-company-ganesh-ir','src-company-ganesh-ar26');
UPDATE funding_sources SET company_id='co-linc' WHERE id='src-company-linc-ar';
UPDATE funding_sources SET company_id='co-dpsc' WHERE id='src-company-dpsc-ar';
UPDATE funding_sources SET company_id='co-ecl' WHERE id='src-company-ecl-ar';
UPDATE funding_sources SET company_id='co-wbwml' WHERE id='src-company-wbwml-policy';

UPDATE funding_sources SET priority=CASE WHEN region LIKE '%India%' OR region LIKE '%West Bengal%' OR source_type LIKE 'company_%' THEN 1 ELSE 50 END
WHERE priority=50;

INSERT OR IGNORE INTO companies(
 id,company_name,website,investor_relations_url,headquarters_city,headquarters_state,
 operating_locations_json,industry_sector,company_size_bucket,company_size_evidence,
 listed_status,listed_symbol,section135_status,financial_year,csr_spend_inr,csr_spend_year,csr_budget_inr,
 public_priorities_json,geographic_focus_json,existing_partners_json,source_refs_json,last_scan_status,created_at,updated_at
) VALUES
('co-logica-infoway','Logica Infoway Limited','https://www.logicainfoway.com/','https://www.logicainfoway.com/investor-relations/','Kolkata','West Bengal','["Kolkata","West Bengal"]','Technology distribution / IT retail','large','FY 2024-25 turnover disclosed at ₹1,111.63 crore; exceeds the ₹500 crore turnover ceiling for medium MSME classification. Investment data not used to infer micro/small/medium.','listed','LOGICAINFO','disclosed_applicable','FY 2024-25',941000,'FY 2024-25',941000,'["education","skill development","women empowerment","vocational training","healthcare","food support","community welfare"]','["Kolkata","West Bengal"]','["Rotary Club of Calcutta Metropolitan Trust","Abhinna","Health, Energy, and Rehabilitation Trust"]','["https://www.logicainfoway.com/wp-content/uploads/2025/09/Realligned-Annual-Report-2024-25.pdf"]','seeded_not_scanned',datetime('now'),datetime('now')),
('co-khadim','Khadim India Limited','https://www.khadims.com/','https://www.khadims.com/pages/annual-report','Kolkata','West Bengal','["Kolkata","West Bengal","Sundarbans","Hooghly"]','Footwear / retail','unknown','Current MSME category not inferred. FY 2024-25 annual report discloses CSR spend and West Bengal-based projects; obtain plant/equipment investment and turnover from current audited accounts before classifying.','listed','KHADIM','disclosed_applicable','FY 2024-25',1660000,'FY 2024-25',1960000,'["education","skill development","livelihoods","environment","nutrition","health"]','["West Bengal","Sundarbans","Hooghly","Kolkata"]','["Nature Care Initiative","Resurrection","Pathchala"]','["https://www.khadims.com/pages/annual-report","https://nsearchives.nseindia.com/annual_reports/AR_27834_KHADIM_2024_2025_A_12459490_28082025185811.pdf"]','seeded_not_scanned',datetime('now'),datetime('now')),
('co-tega','Tega Industries Limited','https://www.tegaindustries.com/','https://www.tegaindustries.com/investors/annual-reports/','Kolkata','West Bengal','["Kolkata","Kalyani","South 24 Parganas","Sundarbans","West Bengal"]','Industrial equipment / mining technology','unknown','FY 2025-26 CSR annual action plan allocates ₹3.2899 crore. Do not treat CSR spend as MSME classification; audited investment and turnover evidence required.','listed','TEGA','disclosed_applicable','FY 2025-26',NULL,'',32899385.49,'["education","tribal education","health","women empowerment","livelihoods","environment","water conservation","culture"]','["Kolkata","Kalyani","South 24 Parganas","Sundarbans","West Bengal"]','["Gram Samriddhi Foundation","Rotary Club of Calcutta Metropolitan","Autism Society West Bengal","Samskritiki Shreyaskar","Swapnoduron Shiksha Niketan"]','["https://www.tegaindustries.com/csr-overview/","https://www.tegaindustries.com/images/media/Annual_Report_2024-25.pdf"]','seeded_not_scanned',datetime('now'),datetime('now')),
('co-cesc','CESC Limited','https://www.cesc.co.in/','https://www.cesc.co.in/index.php/annualReports','Kolkata','West Bengal','["Kolkata","Howrah","North 24 Parganas","South 24 Parganas","West Bengal"]','Power utility / electricity distribution','large','Large listed power utility; included for district-level NGO partnership intelligence, not as a small-company target.','listed','CESC','disclosed_applicable','FY 2025-26',NULL,'',NULL,'["education","health","environment","employment generation","livelihood","community development","disability support","sanitation"]','["Kolkata","Howrah","North 24 Parganas","South 24 Parganas","West Bengal"]','["Reach India Trust","George College of Management and Science","RP-Sanjiv Goenka Group CSR Trust"]','["https://www.cesc.co.in/corporate/csr","https://www.cesc.co.in/index.php/annualReports","https://www.cesc.co.in/storage/uploads/annual_action_plan/CESC%20-%20Annual%20Action%20Plan.pdf"]','seeded_not_scanned',datetime('now'),datetime('now')),
('co-shyam-steel','Shyam Steel Manufacturing Limited','https://ssml.industries/','https://ssml.industries/csr','Kolkata','West Bengal','["Kolkata","West Bengal","industrial operating areas"]','Steel manufacturing','unknown','Private company. Public CSR policy page found; company size and current CSR expenditure require audited financial disclosure.','private','','disclosed_applicable','unknown',NULL,'',NULL,'[]','["West Bengal","operating areas subject to verification"]','[]','["https://ssml.industries/csr"]','seeded_not_scanned',datetime('now'),datetime('now'));

INSERT OR IGNORE INTO funding_sources(
 id,source_name,source_url,source_type,access_mode,region,description,active,priority,company_id,created_at,updated_at
) VALUES
('src-company-logica-ar','Logica Infoway — Annual Report FY 2024-25','https://www.logicainfoway.com/wp-content/uploads/2025/09/Realligned-Annual-Report-2024-25.pdf','company_annual_report','public','Kolkata, West Bengal, India','CSR spends: ₹5 lakh Rotary Club of Calcutta Metropolitan Trust; ₹4 lakh Abhinna; ₹41,000 Health, Energy, and Rehabilitation Trust. Official annual report evidence for local donor/partner signals.','1',1,'co-logica-infoway',datetime('now'),datetime('now')),
('src-company-khadim-ar','Khadim India — Annual Report Archive','https://www.khadims.com/pages/annual-report','company_annual_report','public','Kolkata, West Bengal, India','FY 2024-25 CSR themes include education, skills, livelihoods, environment and nutrition; local project evidence includes Nature Care Initiative, Resurrection and Pathchala.','1',1,'co-khadim',datetime('now'),datetime('now')),
('src-company-khadim-nse','Khadim India — FY 2024-25 Annual Report (NSE archive)','https://nsearchives.nseindia.com/annual_reports/AR_27834_KHADIM_2024_2025_A_12459490_28082025185811.pdf','company_annual_report','public','Kolkata, West Bengal, India','Official exchange annual report, CSR committee and local area preference evidence.','1',1,'co-khadim',datetime('now'),datetime('now')),
('src-company-tega-csr','Tega Industries — CSR Overview and FY 2025-26 Annual Action Plan','https://www.tegaindustries.com/csr-overview/','company_csr_policy','public','Kolkata, West Bengal, India','Current annual action plan budget ₹3.2899 crore; theme, project and implementation route evidence.','1',1,'co-tega',datetime('now'),datetime('now')),
('src-company-tega-ar','Tega Industries — Annual Report FY 2024-25','https://www.tegaindustries.com/images/media/Annual_Report_2024-25.pdf','company_annual_report','public','Kolkata, West Bengal, India','Historic implementing agency and exact West Bengal district project/spend data including South 24 Parganas, Kolkata, North 24 Parganas and Kalyani.','1',1,'co-tega',datetime('now'),datetime('now')),
('src-company-cesc-csr','CESC — Corporate CSR','https://www.cesc.co.in/corporate/csr','company_csr_policy','public','Kolkata, West Bengal, India','Current official CSR themes and public application/program information.','1',1,'co-cesc',datetime('now'),datetime('now')),
('src-company-cesc-reports','CESC — Annual Report Archive','https://www.cesc.co.in/index.php/annualReports','company_annual_report','public','Kolkata, West Bengal, India','CSR Committee governance, public decision-makers, implementing partners and district delivery model in West Bengal.','1',1,'co-cesc',datetime('now'),datetime('now')),
('src-company-shyam-csr','Shyam Steel Manufacturing — CSR Policy and Annual Disclosures','https://ssml.industries/csr','company_csr_policy','public','West Bengal, India','Private manufacturing company CSR page. Extract current annual reports, implementing partners, contact/application routes and public decision signals; do not assume open RFP.','1',1,'co-shyam-steel',datetime('now'),datetime('now')),
('src-mca-cdm-csr-data','MCA Corporate Data Management — CSR Data (FY 2024-25)','https://www.mcacdm.nic.in/csr-data.php','government_csr_database','public','India','Ministry of Corporate Affairs CSR MIS: state, district, sector and company expenditure evidence for prospect discovery. Treat historical spend as signal, not RFP.','1',1,NULL,datetime('now'),datetime('now'));

UPDATE funding_sources SET priority=CASE WHEN company_id IS NOT NULL THEN 1 WHEN source_type IN ('government_csr_database','state_csr_portal','government_csr_portal','exchange_disclosures') THEN 2 ELSE priority END;