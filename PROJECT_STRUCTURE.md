# Где менять проект

Приложение сохраняет исходный стек и поток данных:

```text
HTML / JavaScript → /api → routes → controllers → models → PostgreSQL
```

| Что изменить                               | Где                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| Цвета, базовые размеры, темы               | `client/css/variables.css`                                                 |
| Музейный дизайн, шрифты, мобильные правила | `client/css/museum.css`                                                    |
| Базовые карточки, формы и сетки            | `client/css/components.css`, `layout.css`, `pages.css`                     |
| Главную страницу                           | `client/index.html`, `client/js/main.js`                                   |
| Каталог и ханов                            | `client/catalog.html`, `client/khans.html`, `client/js/catalog.js`         |
| Фильтры                                    | `client/js/filters.js`, `server/models/contentModel.js`                    |
| Статью личности, хана, эпохи, события      | `client/detail.html`, `client/js/detail.js`                                |
| Хронологию                                 | `client/timeline.html`, `client/js/timeline.js`                            |
| Карту                                      | `client/map.html`, `client/js/map.js`; данные в `locations`                |
| Маршруты                                   | `client/routes.html`, `client/js/routes.js`, `server/models/routeModel.js` |
| Глобальный поиск                           | `client/js/search.js`, `server/models/contentModel.js`                     |
| Мобильное меню                             | `client/js/navigation.js`                                                  |
| Общие frontend функции и безопасные ссылки | `client/js/ui.js`                                                          |
| HTTP запросы frontend                      | `client/js/api.js`                                                         |
| Регистрацию и вход                         | `client/js/auth.js`, `server/controllers/authController.js`                |
| Проверку токена и текущей роли             | `server/middleware/auth.js`                                                |
| Профиль, просмотры, достижения             | `client/js/profile.js`, `server/models/profileModel.js`                    |
| Викторины и проверку ответов               | `client/js/quiz.js`, `server/models/quizModel.js`                          |
| Админку и её формы                         | `client/admin.html`, `client/js/admin.js`                                  |
| CRUD и связи в транзакциях                 | `server/models/adminModel.js`                                              |
| Управление пользователями                  | `server/controllers/adminUserController.js`                                |
| Загрузку изображений                       | `server/middleware/upload.js`                                              |
| Поля разрешённых сущностей                 | `server/models/contentTypes.js`                                            |
| Серверную валидацию                        | `server/utils/validation.js`, `server/models/adminModel.js`                |
| SQL-схему исходного проекта                | `database/schema.sql`                                                      |
| Расширение схемы                           | `database/migrations/002_museum.sql`                                       |
| Индексы исходной схемы                     | `database/indexes.sql`; новые индексы в миграции                           |
| Исторические обзоры                        | `database/content/eras.js`, `persons.js`, `events.js`, `heritage.js`       |
| Начальные тематические тесты               | `database/content/quizzes.js`                                              |
| Связи и источники начальных материалов     | `database/seedMuseum.js`                                                   |
| Исправления, объединение дублей            | `database/refineMuseum.js`                                                 |
| Атрибуцию портретов и уточнения источников | `database/enrichMuseum.js`, `content/portraits.json`                       |
| Подключение к PostgreSQL                   | `server/config/database.js`                                                |
| Адреса API                                 | `server/routes/api.js`                                                     |
| Запуск, static, обработку 404              | `server/app.js`                                                            |
| Автоматические проверки                    | `scripts/check.js`, `tests/museum.test.js`, `tests/browser.cjs`            |

## Таблицы и связи

Для расширенного наполнения используются `database/content/era-sections.js`, `person-sections.js`, `event-sections.js`, `extended-events.js`, `expanded-heritage.js`, `expanded-sources.js`, `expanded-quizzes.js`. Загрузку выполняют `database/expandMuseum.js` и `database/addHistoricalEvents.js`. Тексты разделов хранятся в `content_sections` и редактируются в обычных формах админки; CSS и анимации для этого этапа не менялись. Новые миграции — `007_articles.sql`, `009_section_search.sql`, `010_legacy_questions.sql`.

Исходные таблицы сохранены: `users`, `eras`, `persons`, `events`, `exhibits`, `sources`, `content_sources`, `person_events`, `quiz_questions`, `quiz_answers`, `favorites`, `quiz_results`, `views`, `achievements`, `user_achievements`.

Добавлены: `person_categories`, `locations`, `person_locations`, `event_locations`, `person_relations`, `quizzes`, `routes`, `route_points`, `user_routes`, `schema_migrations`.

Ханы — категория в `persons`, отдельная таблица с дублированием биографий не нужна. `content_sources` связывает источники с пятью типами материалов. Прямые связи личностей, событий и мест используют FOREIGN KEY с каскадным удалением. Универсальные ссылки избранного/источников проверяются API, очищаются при удалении через админку; при прямом SQL-удалении таких записей их универсальные связи нужно очищать самостоятельно.

`schema_migrations` хранит версии наполнения. Редактирование seed-файлов не перезаписывает уже загруженные материалы: для обычного исправления используйте админку; для обновления всех установок создавайте новую версию миграции/наполнения. Пользовательские данные никогда не включаются в seed.

## Работа с кодом

Исходники страниц — сами HTML. Для изменения страницы правьте её HTML и соответствующий модуль JavaScript. Созданная hero-иллюстрация уже подключена в `client/index.html`; файл находится в `client/assets/images/`.

SQL-имена таблиц и колонок берутся из списка разрешённых полей, значения — только из параметров `$1`, `$2`. Все админские маршруты требуют актуальную роль ADMIN из БД. Правильные ответы теста не включаются в публичный GET; POST проверяет весь набор вопросов на сервере.
