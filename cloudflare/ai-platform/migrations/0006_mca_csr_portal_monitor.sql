CREATE TABLE IF NOT EXISTS mca_csr_portal_snapshots (
 id TEXT PRIMARY KEY,
 snapshot_as_of TEXT NOT NULL DEFAULT '',
 as_of_label TEXT NOT NULL DEFAULT '',
 financial_year TEXT NOT NULL DEFAULT '',
 source_url TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'available',
 first_seen TEXT NOT NULL,
 last_seen TEXT NOT NULL,
 last_checked TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mca_csr_snapshot_unique
 ON mca_csr_portal_snapshots(snapshot_as_of, financial_year);
CREATE INDEX IF NOT EXISTS idx_mca_csr_snapshot_checked
 ON mca_csr_portal_snapshots(last_checked);
