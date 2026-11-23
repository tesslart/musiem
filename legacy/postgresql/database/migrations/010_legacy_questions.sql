BEGIN;
-- Keep the original question IDs and answers; attach them to the general test.
UPDATE quiz_questions SET quiz_id=(SELECT id FROM quizzes WHERE slug='general-quiz'),
 explanation=CASE question
 WHEN 'С какими правителями связывают образование Казахского ханства?' THEN E'Керей и Жанибек связаны с ранним этапом ханской государственности.\nevents:foundation-khanate'
 WHEN 'Какой год связан с государственной независимостью Республики Казахстан?' THEN E'Закон о независимости принят 16 декабря 1991 года.\nevents:independence-1991'
 WHEN 'К какой эпохе относится Иссыкский «Золотой человек»?' THEN E'Комплекс Иссыкского кургана относится к сакскому времени.\nexhibits:issyk-golden-man'
 END
WHERE quiz_id IS NULL AND question IN(
 'С какими правителями связывают образование Казахского ханства?',
 'Какой год связан с государственной независимостью Республики Казахстан?',
 'К какой эпохе относится Иссыкский «Золотой человек»?');
UPDATE persons SET birth_year=COALESCE(birth_year,1894),death_year=COALESCE(death_year,1938) WHERE slug='saken-seifullin';
UPDATE persons SET birth_year=COALESCE(birth_year,1846),death_year=COALESCE(death_year,1945) WHERE slug='zhambyl-zhabayev';
INSERT INTO schema_migrations(version) VALUES(10) ON CONFLICT DO NOTHING;
COMMIT;
