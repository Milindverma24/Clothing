-- Customer marketing-email consent, edited from Account > Settings.
-- Order and account emails are transactional and are not controlled by these flags.
-- Additive only: existing customers start opted out until they choose otherwise.

ALTER TABLE users ADD COLUMN IF NOT EXISTS pref_new_drops BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pref_recommendations BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pref_newsletter BOOLEAN NOT NULL DEFAULT FALSE;
