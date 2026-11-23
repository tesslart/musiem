const eras = require("./content/eras");
const { khans, others } = require("./content/persons");
const events = require("./content/events");
const { locations, exhibits } = require("./content/heritage");
const quizzes = require("./content/quizzes");
const image = (name) => `/assets/images/${name}.svg`;
async function seedMuseum(pool) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    // Repeat runs never overwrite edits made through the admin panel.
    const done = (
      await db.query("SELECT version FROM schema_migrations WHERE version=3")
    ).rowCount;
    if (done) {
      await db.query("COMMIT");
      return;
    }
    const ids = {};
    async function save(table, key, data) {
      const cols = Object.keys(data),
        values = Object.values(data);
      const row = (
        await db.query(
          `INSERT INTO ${table}(${cols.join(",")}) VALUES(${cols.map((_, i) => `$${i + 1}`).join(",")}) ON CONFLICT(${key}) DO NOTHING RETURNING id`,
          values,
        )
      ).rows[0];
      return (
        row?.id ||
        (await db.query(`SELECT id FROM ${table} WHERE ${key}=$1`, [data[key]]))
          .rows[0].id
      );
    }
    const sourceIds = {};
    async function source(
      title,
      url,
      publisher = "Qazaqstan Tarihy",
      type = "Историческая публикация",
    ) {
      if (sourceIds[url]) return sourceIds[url];
      const found = (
        await db.query("SELECT id FROM sources WHERE url=$1", [url])
      ).rows[0];
      const id =
        found?.id ||
        (
          await db.query(
            "INSERT INTO sources(title,url,publisher,source_type) VALUES($1,$2,$3,$4) RETURNING id",
            [title, url, publisher, type],
          )
        ).rows[0].id;
      sourceIds[url] = id;
      return id;
    }
    async function cite(type, id, title, url, publisher) {
      const sid = await source(title, url, publisher);
      await db.query(
        "INSERT INTO content_sources(source_id,content_type,content_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [sid, type, id],
      );
    }
    const chronology = "https://e-history.kz/ru/chronology";
    const archive =
      "https://archive.president.kz/ru/virtual/aza-stan-respublikasy-prezidenti-arkhivini-zh-digerleri/";
    const textbook =
      "https://e-history.kz/storage/upload/library_ru_files/iblock/9e4/9e455b4717fec7d1e82455fab0846c6f.pdf";
    for (const [
      slug,
      title,
      start_year,
      end_year,
      summary,
      description,
    ] of eras) {
      const img =
        start_year >= 1991
          ? "independence"
          : start_year >= 1900
            ? "twentieth"
            : start_year >= 1400
              ? "khanate"
              : start_year >= 500
                ? "turkic"
                : "saki";
      ids[slug] = await save("eras", "slug", {
        slug,
        title,
        start_year,
        end_year,
        summary,
        description,
        image_url: image(img),
      });
      await cite(
        "eras",
        ids[slug],
        "История Казахстана: курс лекций",
        textbook,
      );
      await cite(
        "eras",
        ids[slug],
        "Хронология истории Казахстана",
        chronology,
      );
      if (
        ["famine", "repressions", "alash", "wwii", "xx-century"].includes(slug)
      )
        await cite(
          "eras",
          ids[slug],
          "Раритеты Архива Президента Республики Казахстан",
          archive,
          "Архив Президента РК",
        );
    }
    const categories = {};
    for (const [slug, title] of [
      ["khans", "Ханы Казахского ханства"],
      ["rulers", "Правители"],
      ["scholars", "Учёные и просветители"],
      ["heroes", "Батыры и герои"],
      ["culture", "Поэты и мыслители"],
      ["politicians", "Политические деятели"],
    ])
      categories[slug] = await save("person_categories", "slug", {
        slug,
        title,
      });
    const personIds = {};
    for (const [
      slug,
      name,
      reign_start,
      reign_end,
      reign_label,
      biography,
      internal_policy,
      foreign_policy,
      territories,
      wars,
      page,
    ] of khans) {
      personIds[slug] = await save("persons", "slug", {
        slug,
        name,
        summary: biography,
        biography,
        era_id: ids["kazakh-khanate"],
        category_id: categories.khans,
        reign_start,
        reign_end,
        reign_label,
        internal_policy,
        foreign_policy,
        territories,
        wars,
        historical_notes:
          "Существуют различные версии дат и границ ханской власти. Указанные годы используются как учебный ориентир; неизвестные годы жизни не заполнены.",
        image_caption:
          "Современная условная иллюстрация эпохи, не прижизненный портрет.",
        image_url: image(
          ["kerei", "zhanibek", "abylai"].includes(slug)
            ? `person-${slug}`
            : "khanate",
        ),
      });
      await db.query(
        "UPDATE persons SET category_id=$1,reign_label=COALESCE(reign_label,$2),reign_start=COALESCE(reign_start,$3),reign_end=COALESCE(reign_end,$4),internal_policy=COALESCE(internal_policy,$5),foreign_policy=COALESCE(foreign_policy,$6),territories=COALESCE(territories,$7),wars=COALESCE(wars,$8),historical_notes=COALESCE(historical_notes,$9),image_caption=COALESCE(image_caption,$10) WHERE id=$11",
        [
          categories.khans,
          reign_label,
          reign_start,
          reign_end,
          internal_policy,
          foreign_policy,
          territories,
          wars,
          "Существуют различные версии дат правления и биографических сведений.",
          "Условная современная иллюстрация, не прижизненный портрет.",
          personIds[slug],
        ],
      );
      await cite(
        "persons",
        personIds[slug],
        page ? name : "Правители, ханы, султаны",
        page
          ? `https://e-history.kz/ru/prominent-figures/show/${page}`
          : "https://e-history.kz/ru/prominent-figures/320",
      );
      await cite(
        "persons",
        personIds[slug],
        "История Казахстана: курс лекций",
        textbook,
      );
    }
    for (const [
      slug,
      name,
      birth_year,
      death_year,
      era,
      category,
      biography,
    ] of others) {
      personIds[slug] = await save("persons", "slug", {
        slug,
        name,
        birth_year,
        death_year,
        summary: biography,
        biography,
        era_id: ids[era],
        category_id: categories[category],
        image_url: image(era === "wwii" ? "twentieth" : "default"),
        image_caption: "Символическая иллюстрация; не исторический портрет.",
      });
      await cite(
        "persons",
        personIds[slug],
        "История Казахстана: курс лекций",
        textbook,
      );
      if (slug === "shokan")
        await cite(
          "persons",
          personIds[slug],
          "Уалиханов Шокан",
          "https://e-history.kz/ru/kazakhstanika/show/10901",
        );
      if (slug === "manshuk")
        await cite(
          "persons",
          personIds[slug],
          "Маншук Маметова",
          "https://e-history.kz/ru/prominent-figures/show/12632",
        );
      if (slug === "yasawi")
        await cite(
          "persons",
          personIds[slug],
          "Mausoleum of Khoja Ahmed Yasawi",
          "https://whc.unesco.org/en/list/1103",
          "UNESCO",
        );
    }
    const eventIds = {};
    for (const [
      slug,
      title,
      start_year,
      end_year,
      year_label,
      era,
      category,
      summary,
      description,
    ] of events) {
      eventIds[slug] = await save("events", "slug", {
        slug,
        title,
        start_year,
        end_year,
        year_label,
        era_id: ids[era],
        category,
        summary,
        description,
        image_url: image(
          start_year > 1900
            ? "twentieth"
            : start_year > 1400
              ? "event-khanate"
              : "turkic",
        ),
      });
      await cite(
        "events",
        eventIds[slug],
        "Хронология истории Казахстана",
        chronology,
      );
      await cite(
        "events",
        eventIds[slug],
        "История Казахстана: курс лекций",
        textbook,
      );
      if (start_year >= 1916 && start_year < 1991)
        await cite(
          "events",
          eventIds[slug],
          "Раритеты Архива Президента Республики Казахстан",
          archive,
          "Архив Президента РК",
        );
    }
    // Do not assign modern capital coordinates to historical declarations.
    await db.query(
      "UPDATE events SET latitude=NULL,longitude=NULL WHERE slug IN($1,$2)",
      ["alash-orda", "independence-1991"],
    );
    const locationIds = {};
    for (const [
      slug,
      title,
      category,
      region,
      latitude,
      longitude,
      era,
      summary,
      description,
      url,
    ] of locations) {
      locationIds[slug] = await save("locations", "slug", {
        slug,
        title,
        category,
        region,
        latitude,
        longitude,
        era_id: ids[era],
        summary,
        description,
        image_url: image("default"),
      });
      await cite(
        "locations",
        locationIds[slug],
        title,
        url,
        url.includes("unesco") ? "UNESCO" : "Qazaqstan Tarihy",
      );
    }
    for (const [
      slug,
      title,
      category,
      year_label,
      location,
      era,
      summary,
      description,
    ] of exhibits) {
      const id = await save("exhibits", "slug", {
        slug,
        title,
        category,
        year_label,
        location,
        era_id: ids[era],
        summary,
        description,
        image_url: image(
          slug === "issyk-golden-man" ? "exhibit-golden" : "exhibit-stone",
        ),
      });
      await cite(
        "exhibits",
        id,
        "Археология — зеркало истории",
        "https://e-history.kz/ru/e-resources/show/13071",
      );
      if (slug === "tanbaly-rock-art")
        await cite(
          "exhibits",
          id,
          "Petroglyphs of Tanbaly",
          "https://whc.unesco.org/en/list/1145",
          "UNESCO",
        );
      if (slug === "alash-documents")
        await cite(
          "exhibits",
          id,
          "Раритеты Архива Президента Республики Казахстан",
          archive,
          "Архив Президента РК",
        );
    }
    const links = [
      ["foundation-khanate", ["kerei", "zhanibek"], "taraz"],
      ["kasym-strength", ["kasym", "burunduk"], "saraychik"],
      ["orbulak", ["zhangir"], "orbulak-site"],
      [
        "dzungar-wars",
        ["tauke", "abulkhair", "abylai", "kabanbai", "bogenbai", "raiymbek"],
        "ulytau",
      ],
      ["aktaban", ["bolat"], "taraz"],
      ["citizenship-1731", ["abulkhair"], "bukey"],
      ["kenesary-uprising", ["kenesary"], "ulytau"],
      ["isatai-uprising", ["isatai", "makhambet"], "bukey"],
      ["syrym-uprising", ["syrym"], "bukey"],
      [
        "alash-orda",
        ["bokeikhan", "baitursynov", "dulatov", "shokai"],
        "national-museum",
      ],
      ["war", ["momyshuly", "aliya", "manshuk"], "national-museum"],
      ["zheltoksan-event", ["kunaev"], "almaty-square"],
      ["mongol-1219", ["genghis", "juchi-person"], "otrar"],
    ];
    for (const [event, people, place] of links) {
      await db.query(
        "INSERT INTO event_locations(event_id,location_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [eventIds[event], locationIds[place]],
      );
      for (const person of people) {
        await db.query(
          "INSERT INTO person_events(person_id,event_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [personIds[person], eventIds[event]],
        );
        await db.query(
          "INSERT INTO person_locations(person_id,location_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [personIds[person], locationIds[place]],
        );
      }
    }
    for (const [slug] of khans)
      await db.query(
        "INSERT INTO person_locations(person_id,location_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [personIds[slug], locationIds.turkestan],
      );
    for (const [a, b] of [
      ["kerei", "zhanibek"],
      ["kasym", "mamash"],
      ["kasym", "haknazar"],
      ["shygai", "tauekel"],
      ["shygai", "esim"],
      ["zhangir", "tauke"],
      ["abylai", "kenesary"],
    ])
      for (const [left, right] of [
        [a, b],
        [b, a],
      ])
        await db.query(
          "INSERT INTO person_relations(person_id,related_person_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [personIds[left], personIds[right]],
        );
    for (const [slug, title, era, questions] of quizzes) {
      const quizId = await save("quizzes", "slug", {
        slug,
        title,
        description: `Проверьте знания: ${title.toLowerCase()}. После теста доступны объяснения и материалы для повторения.`,
        era_id: ids[era] || null,
      });
      for (const [
        question,
        correct,
        wrong,
        explanation,
        type,
        article,
      ] of questions) {
        const qid = (
          await db.query(
            "INSERT INTO quiz_questions(quiz_id,question,category,explanation) VALUES($1,$2,$3,$4) RETURNING id",
            [quizId, question, title, `${explanation}\n${type}:${article}`],
          )
        ).rows[0].id;
        for (const answer of [wrong[0], correct, wrong[1]])
          await db.query(
            "INSERT INTO quiz_answers(question_id,answer_text,is_correct) VALUES($1,$2,$3)",
            [qid, answer, answer === correct],
          );
      }
    }
    for (const [slug, title, points] of [
      [
        "silk-road",
        "Города Шёлкового пути",
        ["talgar", "taraz", "otrar", "turkestan"],
      ],
      ["ancient-route", "Археология степи", ["botai-site", "tanbaly", "issyk"]],
      [
        "statehood-route",
        "Память о государственности",
        ["ulytau", "saraychik", "turkestan", "national-museum"],
      ],
    ]) {
      const route = await save("routes", "slug", {
        slug,
        title,
        summary: "Учебный маршрут по историческим местам Казахстана.",
        description:
          "Откройте точки по порядку и изучите связанные эпохи, личности и источники. Это виртуальный маршрут; расстояния и дорожная доступность не рассчитываются.",
        image_url: image("default"),
      });
      for (const [index, point] of points.entries())
        await db.query(
          "INSERT INTO route_points(route_id,location_id,position) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
          [route, locationIds[point], index + 1],
        );
    }
    await db.query("INSERT INTO schema_migrations(version) VALUES(3)");
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
module.exports = { seedMuseum };
