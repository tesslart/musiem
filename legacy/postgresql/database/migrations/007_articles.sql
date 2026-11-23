BEGIN;
CREATE TABLE IF NOT EXISTS content_sections(
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 content_type VARCHAR(30) NOT NULL CHECK(content_type IN('eras','persons','events','exhibits','locations')),
 content_id BIGINT NOT NULL,
 heading VARCHAR(200) NOT NULL CHECK(length(trim(heading))>0),
 body TEXT NOT NULL CHECK(length(trim(body))>0),
 position INTEGER NOT NULL CHECK(position>0),
 UNIQUE(content_type,content_id,position)
);
ALTER TABLE locations ALTER COLUMN latitude DROP NOT NULL;
ALTER TABLE locations ALTER COLUMN longitude DROP NOT NULL;
ALTER TABLE locations ADD COLUMN IF NOT EXISTS coordinates_note TEXT;
CREATE INDEX IF NOT EXISTS idx_content_sections_item ON content_sections(content_type,content_id,position);
INSERT INTO schema_migrations(version) VALUES(7) ON CONFLICT DO NOTHING;
COMMIT;
