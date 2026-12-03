ALTER TABLE app_users ADD COLUMN full_name TEXT;
ALTER TABLE app_users ADD COLUMN city TEXT;
ALTER TABLE app_users ADD COLUMN state TEXT;
ALTER TABLE app_users ADD COLUMN country TEXT;

ALTER TABLE auth_challenges ADD COLUMN full_name TEXT;
ALTER TABLE auth_challenges ADD COLUMN city TEXT;
ALTER TABLE auth_challenges ADD COLUMN state TEXT;
ALTER TABLE auth_challenges ADD COLUMN country TEXT;

ALTER TABLE google_users ADD COLUMN full_name TEXT;
ALTER TABLE google_users ADD COLUMN phone TEXT;
ALTER TABLE google_users ADD COLUMN city TEXT;
ALTER TABLE google_users ADD COLUMN state TEXT;
ALTER TABLE google_users ADD COLUMN country TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_google_users_phone
  ON google_users(phone)
  WHERE phone IS NOT NULL;
