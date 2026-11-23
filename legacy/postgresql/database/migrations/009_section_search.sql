BEGIN;
CREATE INDEX IF NOT EXISTS idx_content_sections_search ON content_sections USING GIN(to_tsvector('russian',heading||' '||body));
INSERT INTO schema_migrations(version) VALUES(9) ON CONFLICT DO NOTHING;
COMMIT;
