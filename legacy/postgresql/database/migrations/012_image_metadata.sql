-- Add attribution without replacing historical texts or user accounts.
DO $$
DECLARE target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['eras','persons','events','exhibits','locations','routes'] LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS image_alt text, ADD COLUMN IF NOT EXISTS image_source text, ADD COLUMN IF NOT EXISTS image_caption text, ADD COLUMN IF NOT EXISTS image_note text, ADD COLUMN IF NOT EXISTS image_author text, ADD COLUMN IF NOT EXISTS image_license text, ADD COLUMN IF NOT EXISTS image_license_url text', target);
  END LOOP;
END $$;
