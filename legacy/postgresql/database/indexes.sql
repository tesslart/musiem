CREATE INDEX idx_persons_era ON persons(era_id);
CREATE INDEX idx_events_era_date ON events(era_id,event_date);
CREATE INDEX idx_exhibits_era ON exhibits(era_id);
CREATE INDEX idx_events_geo ON events(latitude,longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
CREATE INDEX idx_views_item ON views(item_type,item_id,viewed_at DESC);
CREATE INDEX idx_quiz_results_user ON quiz_results(user_id,completed_at DESC);
