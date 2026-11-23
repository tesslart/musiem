const fs = require("node:fs/promises");
const path = require("node:path");
const sources = require("./content/expanded-sources");
const eraArticles = require("./content/era-sections");
const biographies = require("./content/person-sections");
const eventArticles = require("./content/event-sections");
const heritage = require("./content/expanded-heritage");
const quizBank = require("./content/expanded-quizzes");
const { publicTypes } = require("../server/models/contentTypes");
async function expandMuseum(pool) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    if (
      (await db.query("SELECT version FROM schema_migrations WHERE version=8"))
        .rowCount
    ) {
      await db.query("COMMIT");
      return;
    }
    const sourceIds = {};
    for (const [key, [title, url, publisher]] of Object.entries(sources)) {
      const existing = (
        await db.query(
          "SELECT id FROM sources WHERE url=$1 ORDER BY id LIMIT 1",
          [url],
        )
      ).rows[0];
      sourceIds[key] =
        existing?.id ||
        (
          await db.query(
            "INSERT INTO sources(title,url,publisher,source_type) VALUES($1,$2,$3,$4) RETURNING id",
            [title, url, publisher, "Научная или официальная публикация"],
          )
        ).rows[0].id;
    }
    async function save(type, data) {
      const existing = (
        await db.query(`SELECT id FROM ${type} WHERE slug=$1`, [data.slug])
      ).rows[0];
      if (existing) return existing.id;
      const columns = Object.keys(data);
      return (
        await db.query(
          `INSERT INTO ${type}(${columns.join(",")}) VALUES(${columns.map((_, i) => `$${i + 1}`).join(",")}) RETURNING id`,
          Object.values(data),
        )
      ).rows[0].id;
    }
    async function cite(type, id, keys) {
      for (const key of keys) {
        if (!sourceIds[key]) throw new Error(`Unknown source ${key}`);
        await db.query(
          "INSERT INTO content_sources(source_id,content_type,content_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
          [sourceIds[key], type, id],
        );
      }
    }
    async function sections(type, id, values) {
      if (
        (
          await db.query(
            "SELECT id FROM content_sections WHERE content_type=$1 AND content_id=$2 LIMIT 1",
            [type, id],
          )
        ).rowCount
      )
        return;
      for (const [index, [heading, body]] of values.entries())
        await db.query(
          "INSERT INTO content_sections(content_type,content_id,heading,body,position) VALUES($1,$2,$3,$4,$5)",
          [type, id, heading, body, index + 1],
        );
    }
    const eras = Object.fromEntries(
      (await db.query("SELECT id,slug FROM eras")).rows.map((e) => [
        e.slug,
        e.id,
      ]),
    );
    const categories = Object.fromEntries(
      (await db.query("SELECT id,slug FROM person_categories")).rows.map(
        (e) => [e.slug, e.id],
      ),
    );
    for (const [
      slug,
      name,
      era,
      category,
      source,
      summary,
      ...texts
    ] of biographies.additional) {
      const id = await save("persons", {
        slug,
        name,
        summary,
        biography: summary,
        era_id: eras[era],
        category_id: categories[category],
        image_url: "/assets/images/default.svg",
        image_caption: "Тематическая иллюстрация, не исторический портрет.",
      });
      await sections(
        "persons",
        id,
        texts.map((body, i) => [
          [
            "Исторический контекст",
            "Деятельность",
            "Вклад и историческое значение",
          ][i],
          body,
        ]),
      );
      await cite("persons", id, [source, "textbook"]);
    }
    for (const [
      slug,
      title,
      start_year,
      year_label,
      era,
      category,
      source,
      ...texts
    ] of eventArticles.additional) {
      const id = await save("events", {
        slug,
        title,
        start_year,
        year_label,
        era_id: eras[era],
        category,
        summary: texts[0],
        description: texts[1],
        image_url: "/assets/images/twentieth.svg",
      });
      await sections(
        "events",
        id,
        texts.map((body, i) => [
          ["Предпосылки и причины", "Ход события", "Последствия и значение"][i],
          body,
        ]),
      );
      await cite("events", id, [source, "textbook"]);
    }
    for (const [
      slug,
      title,
      category,
      region,
      era,
      summary,
      source,
      context,
      significance,
    ] of heritage.locations) {
      const id = await save("locations", {
        slug,
        title,
        category,
        region,
        era_id: eras[era],
        summary,
        description: context,
        latitude: null,
        longitude: null,
        coordinates_note:
          "Точная пара координат не подтверждена использованными источниками. Маркер не создаётся.",
        image_url: "/assets/images/default.svg",
      });
      await sections("locations", id, [
        ["История и исследования", context],
        ["Историческое значение", significance],
        [
          "География и сохранение",
          "Памятник представлен как историческое место в указанном регионе. Без сверки с опубликованной картой нельзя задавать точный маркер. Для интерпретации находок важны положение в комплексе и археологический слой; современные границы участка не совпадают автоматически с границами древнего поселения.",
        ],
      ]);
      await cite("locations", id, [source]);
    }
    for (const [
      slug,
      title,
      category,
      year_label,
      location,
      era,
      material,
      source,
      summary,
      description,
    ] of heritage.exhibits) {
      const id = await save("exhibits", {
        slug,
        title,
        category,
        year_label,
        location,
        era_id: eras[era],
        summary,
        description,
        image_url: "/assets/images/exhibit-stone.svg",
      });
      await sections("exhibits", id, [
        [
          "Происхождение и материал",
          `Место или культурная среда: ${location}. Материал: ${material}. Датировка: ${year_label}. Характеристика относится к опубликованной группе находок или произведению; музейный инвентарный номер и неустановленное место хранения не добавлены.`,
        ],
        ["Описание и историческое значение", description],
      ]);
      await cite("exhibits", id, [source]);
    }
    const eraHeadings = [
      "Политическая история",
      "Государственное устройство",
      "Общество и хозяйство",
      "Культура",
      "Религия и представления",
      "Территории и исторические связи",
    ];
    for (const row of (await db.query("SELECT id,slug FROM eras")).rows) {
      const texts = eraArticles[row.slug];
      if (texts) {
        await sections(
          "eras",
          row.id,
          texts.map((body, i) => [eraHeadings[i], body]),
        );
        await cite("eras", row.id, ["textbook"]);
      }
    }
    await cite("eras", eras.botai, ["botai", "horses"]);
    for (const slug of ["turkic", "western-turkic", "turgesh", "turkic-states"])
      await cite("eras", eras[slug], ["turkic"]);
    for (const slug of [
      "alash",
      "famine",
      "repressions",
      "collectivization",
      "xx-century",
      "kazakhstan-20-century",
    ])
      await cite("eras", eras[slug], ["archive"]);
    const personRows = (await db.query("SELECT id,slug,era_id FROM persons"))
      .rows;
    for (const row of personRows) {
      const texts =
        biographies.khans[row.slug] || biographies.persons[row.slug];
      if (!texts) continue;
      const headings = biographies.khans[row.slug]
        ? [
            "Происхождение",
            "Приход к власти",
            "Политика, войны и дипломатия",
            "Реформы и историческое значение",
          ]
        : [
            "Исторический контекст",
            "Деятельность",
            "Вклад и историческое значение",
          ];
      await sections(
        "persons",
        row.id,
        texts.map((body, i) => [headings[i], body]),
      );
      await cite("persons", row.id, ["textbook"]);
    }
    const eventRows = (await db.query("SELECT id,slug,title FROM events")).rows;
    for (const row of eventRows) {
      let texts = eventArticles.events[row.slug];
      if (row.slug.startsWith("reign-")) {
        const personSlug = row.slug.slice(6);
        const article = biographies.khans[personSlug];
        if (article) texts = [article[1], article[2], article[3]];
      }
      if (texts) {
        await sections(
          "events",
          row.id,
          texts.map((body, i) => [
            [
              "Предпосылки и причины",
              "Ход и участники",
              "Последствия и значение",
            ][i],
            body,
          ]),
        );
        await cite("events", row.id, ["textbook"]);
      }
    }
    const exhibitContexts = {
      "issyk-golden-man": [
        "Иссыкский курган",
        "Золото, ткань и другие материалы погребального комплекса",
        "Комплекс включает многочисленные золотые детали одежды, а не монолитную золотую фигуру. Реконструкция костюма зависит от положения украшений и археологической документации. Пол и статус погребённого обсуждаются; современная иллюстрация не является фотографией оригинала.",
      ],
      "turkic-stone-sculptures": [
        "Мемориальные комплексы тюркского времени",
        "Камень",
        "Изваяния изучают вместе с оградами, ориентацией и другими элементами мемориального комплекса. Образ человека и изображённые предметы помогают обсуждать статус и ритуал. Нельзя все отдельные стоячие камни без различения называть одинаковыми портретными изваяниями.",
      ],
      "tanbaly-rock-art": [
        "Ландшафт Танбалы",
        "Наскальная поверхность",
        "Группы изображений относятся к разным эпохам. Совместное расположение не означает одновременное создание. Контекст ландшафта, техника нанесения и перекрытия фигур позволяют обсуждать датировку и значение сцен.",
      ],
      "botai-pottery": [
        "Поселение Ботай",
        "Обожжённая глина",
        "Форма, орнамент и технологические следы раскрывают навыки изготовления сосудов. Для датировки важны слой и соседние находки. Использование керамики исследуют по следам содержимого, не приписывая каждому сосуду одну предполагаемую функцию.",
      ],
      "issyk-bowl": [
        "Иссыкский погребальный комплекс",
        "Серебро",
        "На чаше сохранилась короткая надпись. Предложены разные прочтения, но общепризнанной расшифровки нет. Поэтому в статье не приводится неподтверждённый перевод как установленный текст.",
      ],
      "karakhanid-coins": [
        "Городские центры Центральной Азии",
        "Металл; состав зависит от монетного типа",
        "Нумизматический анализ учитывает легенду, вес, тип и место чеканки. Монета в более позднем слое не обязательно датирует весь слой годом её выпуска. Коллекция представлена как обзор подлинной исторической категории, без придуманного конкретного экземпляра.",
      ],
      "alash-documents": [
        "Архивные фонды движения Алаш",
        "Бумажные документы и печатные тексты",
        "Переписка, программные материалы и свидетельства участников позволяют восстановить политические задачи. Происхождение документа и условия составления важны для оценки. Архивный шифр не приводится без проверки конкретного дела.",
      ],
      "saka-weapons": [
        "Археологические комплексы сакского времени",
        "Металл; технологический состав различается",
        "Наконечники стрел и клинковое оружие изучают по форме, технологии и контексту. Тип предмета может служить ориентиром датировки, но не определяет автоматически принадлежность конкретного человека. Здесь представлен обзор находок, а не неподтверждённый музейный паспорт.",
      ],
      "saka-armour": [
        "Вооружение и защитное снаряжение раннего железного века",
        "Материалы реконструируются для конкретных комплексов",
        "Защитное снаряжение требует особенно осторожной реконструкции: украшенный костюм нельзя автоматически считать боевым доспехом. Сравнение археологических находок и изображений помогает обсуждать защиту воина. Для конкретного комплекта необходима публикация памятника.",
      ],
      "traditional-clothing": [
        "Казахская этнографическая традиция",
        "Ткань, подкладка, декоративные материалы",
        "Шапан различался по крою, тканям и орнаменту. Повседневная и праздничная одежда могла выражать статус и условия хозяйства. Этнографическое описание следует связывать с временем и регионом, не считая один образец единственным неизменным национальным костюмом.",
      ],
    };
    for (const row of (await db.query("SELECT id,slug FROM exhibits")).rows) {
      const values = exhibitContexts[row.slug];
      if (values)
        await sections("exhibits", row.id, [
          [
            "Происхождение и материал",
            `Происхождение: ${values[0]}. Материал: ${values[1]}.`,
          ],
          ["Историческое значение и интерпретация", values[2]],
        ]);
    }
    const placeContexts = {
      turkestan: [
        "Тимуридская архитектура",
        "Монументальное здание возводилось в 1389–1405 годах, позже жизни Яссауи. Внутренние пространства и строительные решения позволяют изучать архитектурную программу Тимура. Значение места соединяет культ памяти святого и последующую политическую историю Туркестана.",
        "unescoYasawi",
      ],
      tanbaly: [
        "Археологический ландшафт",
        "Петроглифы исследуют вместе с поселениями и погребениями. Разновременность изображений показывает длительное использование пространства. Отдельная сцена может иметь несколько интерпретаций; современное название не раскрывает точно мировоззрение каждого древнего автора.",
        "unescoTanbaly",
      ],
      otrar: [
        "Город и оазис",
        "Отрар был связан с земледелием, торговлей и производством ремесленных изделий. Завоевание XIII века является одним из этапов, а не всей историей города. Археология позволяет исследовать разрушение и последующее восстановление отдельных районов.",
        "textbook",
      ],
      taraz: [
        "Средневековый торговый центр",
        "Тараз связывал степное окружение с оседлой городской экономикой. Архитектура и находки отражают различные эпохи. Современный город и конкретные археологические участки нельзя считать одним полностью сохранившимся средневековым ансамблем.",
        "textbook",
      ],
      talgar: [
        "Талхиз и Шёлковый путь",
        "Городище показывает развитие ремесла и обмена в предгорьях. Письменные сведения сопоставляют с археологическими комплексами. Серийная номинация UNESCO связывает Талгар с другими центрами, сохраняя самостоятельную историю каждого компонента.",
        "unescoSilk",
      ],
      "botai-site": [
        "Исследования энеолита",
        "Остатки жилищ, керамика и кости животных являются основной базой исследования. Использование лошадей обсуждается вместе с генетическими данными. Ботай нельзя представлять как документально известную столицу единой древней державы.",
        "botai",
      ],
      issyk: [
        "История сакского комплекса",
        "Изучение погребения позволило реконструировать одежду с золотым декором. Документация положения находок важна для такой реконструкции. Вещи и биологические материалы рассматриваются совместно; дискуссии о личности погребённого сохраняются.",
        "textbook",
      ],
      ulytau: [
        "Регион исторической памяти",
        "Улытау связан с памятниками джучидского времени и позднейшей историей степи. Это обширный регион, а не одна точка события. Для конкретного мавзолея, поселения или археологического участка нужны собственная публикация и координаты.",
        "textbook",
      ],
      "almaty-square": [
        "Место декабрьских событий",
        "Пространство площади связано с протестами 1986 года и последующей памятью об участниках. Современное благоустройство не совпадает с обстановкой того времени. Свидетельства и документы важны для реконструкции конкретного эпизода.",
        "archive",
      ],
      "national-museum": [
        "Современная музейная институция",
        "Национальный музей объединяет материалы разных эпох. Экспозиционный образ может включать оригинал, копию и реконструкцию; для научного описания важно различать их. Виртуальная карточка не приписывает музею каждый предмет других археологических комплексов.",
        "textbook",
      ],
      "orbulak-site": [
        "Проблема локализации битвы",
        "Историческое значение Орбулака не означает точного установления всех позиций войск. Предлагались различные реконструкции с использованием рельефа и преданий. Непроверенная точка снята с карты, а описание и связи с Жангиром сохранены.",
        "textbook",
      ],
      saraychik: [
        "Город степных государств",
        "Сарайшык участвовал в торговых связях и политической истории ордынского и ногайского мира. Сведения о Касыме связывают его с городом. Для каждого погребального отождествления нужна отдельная аргументация, а не только современная традиция.",
        "textbook",
      ],
      bukey: [
        "Исторический регион Внутренней Орды",
        "Букеевская Орда охватывала пространство между Волгой и Уралом и имеет собственную административную историю. Восстание Исатая и Махамбета происходило в этом контексте. Общий регион нельзя представить точным маркером одной битвы.",
        "textbook",
      ],
    };
    for (const row of (await db.query("SELECT id,slug FROM locations")).rows) {
      const values = placeContexts[row.slug];
      if (values) {
        await sections("locations", row.id, [
          [values[0], values[1]],
          [
            "География и источники",
            "Географическое положение рассматривается по использованным публикациям. Современные границы и памятные сооружения не подтверждают точную локализацию каждого исторического эпизода. При отсутствии надёжной пары координат карточка остаётся доступной без маркера.",
          ],
        ]);
        await cite("locations", row.id, [values[2]]);
      }
    }
    // Replace old guessed coordinates with only the officially published pairs.
    await db.query(
      "UPDATE locations SET latitude=NULL,longitude=NULL,coordinates_note='Точные координаты не подтверждены использованными публикациями; маркер не создаётся.' WHERE slug=ANY($1::text[])",
      [
        Object.keys(placeContexts).filter(
          (slug) => !["turkestan", "tanbaly"].includes(slug),
        ),
      ],
    );
    await db.query(
      "UPDATE locations SET latitude=$1,longitude=$2,coordinates_note=$3 WHERE slug=$4",
      [
        43 + 17 / 60 + 51.7 / 3600,
        68 + 16 / 60 + 15.8 / 3600,
        "Координаты UNESCO: N43 17 51.7 E68 16 15.8.",
        "turkestan",
      ],
    );
    await db.query(
      "UPDATE locations SET latitude=$1,longitude=$2,coordinates_note=$3 WHERE slug=$4",
      [
        43 + 48 / 60 + 12 / 3600,
        75 + 32 / 60 + 6 / 3600,
        "Координаты UNESCO: N43 48 12 E75 32 6.",
        "tanbaly",
      ],
    );
    const people = Object.fromEntries(
      (await db.query("SELECT id,slug FROM persons")).rows.map((r) => [
        r.slug,
        r.id,
      ]),
    );
    const places = Object.fromEntries(
      (await db.query("SELECT id,slug FROM locations")).rows.map((r) => [
        r.slug,
        r.id,
      ]),
    );
    const historicalEvents = Object.fromEntries(
      (await db.query("SELECT id,slug FROM events")).rows.map((r) => [
        r.slug,
        r.id,
      ]),
    );
    const relations = [
      ["tole-bi", "reign-tauke", "turkestan"],
      ["kazybek-bi", "reign-tauke", "turkestan"],
      ["aiteke-bi", "reign-tauke", "turkestan"],
      ["kurmangazy", "isatai-uprising", "bukey"],
      ["amangeldy-imanov", "uprising-1916", "turgay"],
      ["saken-seifullin", "ssr-1936", "national-museum"],
      ["khiuaz-dospanova", "war", "national-museum"],
      ["zhambyl-zhabayev", "war", "national-museum"],
      ["satpayev", "academy-1946", "national-museum"],
      ["kasym", "kasym-strength", "sygnak"],
      ["burunduk", "kasym-strength", "sauran"],
    ];
    for (const [person, event, place] of relations) {
      if (!people[person] || !historicalEvents[event] || !places[place])
        throw new Error("Missing linked material");
      await db.query(
        "INSERT INTO person_events(person_id,event_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [people[person], historicalEvents[event]],
      );
      await db.query(
        "INSERT INTO person_locations(person_id,location_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [people[person], places[place]],
      );
    }
    for (const [a, b] of [
      ["tole-bi", "tauke"],
      ["kazybek-bi", "tauke"],
      ["aiteke-bi", "tauke"],
      ["tole-bi", "kazybek-bi"],
      ["kazybek-bi", "aiteke-bi"],
    ])
      for (const [left, right] of [
        [a, b],
        [b, a],
      ])
        await db.query(
          "INSERT INTO person_relations(person_id,related_person_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [people[left], people[right]],
        );
    for (const [event, place] of [
      ["yasawi-unesco", "turkestan"],
      ["tanbaly-unesco", "tanbaly"],
      ["silk-road-unesco", "koylyk"],
      ["silk-road-unesco", "kulan"],
      ["silk-road-unesco", "akyrtas"],
      ["silk-road-unesco", "kostobe"],
      ["silk-road-unesco", "ornek"],
    ])
      await db.query(
        "INSERT INTO event_locations(event_id,location_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [historicalEvents[event], places[place]],
      );
    for (const [slug, questions] of Object.entries(quizBank)) {
      const quiz = (
        await db.query("SELECT id,title FROM quizzes WHERE slug=$1", [slug])
      ).rows[0];
      if (!quiz) throw new Error(`Quiz not found ${slug}`);
      for (const [
        question,
        correct,
        distractors,
        explanation,
        type,
        article,
      ] of questions) {
        if (
          (
            await db.query(
              "SELECT id FROM quiz_questions WHERE quiz_id=$1 AND question=$2",
              [quiz.id, question],
            )
          ).rowCount
        )
          continue;
        const qid = (
          await db.query(
            "INSERT INTO quiz_questions(quiz_id,question,category,explanation) VALUES($1,$2,$3,$4) RETURNING id",
            [
              quiz.id,
              question,
              quiz.title,
              `${explanation}\n${type}:${article}`,
            ],
          )
        ).rows[0].id;
        for (const [index, answer] of [
          distractors[0],
          correct,
          distractors[1],
        ].entries())
          await db.query(
            "INSERT INTO quiz_answers(question_id,answer_text,is_correct) VALUES($1,$2,$3)",
            [qid, answer, index === 1],
          );
      }
    }
    // Check known seed records only; administrators may have their own drafts.
    const expected = {
      eras: Object.keys(eraArticles),
      persons: [
        ...Object.keys(biographies.khans),
        ...Object.keys(biographies.persons),
        ...biographies.additional.map((r) => r[0]),
      ],
      events: [
        ...Object.keys(eventArticles.events),
        ...Object.keys(biographies.khans).map((slug) => "reign-" + slug),
        ...eventArticles.additional.map((r) => r[0]),
      ],
      exhibits: [
        ...Object.keys(exhibitContexts),
        ...heritage.exhibits.map((r) => r[0]),
      ],
      locations: [
        ...Object.keys(placeContexts),
        ...heritage.locations.map((r) => r[0]),
      ],
    };
    for (const type of publicTypes) {
      const missing = (
        await db.query(
          `SELECT c.slug FROM ${type} c WHERE c.slug=ANY($2::text[]) AND NOT EXISTS(SELECT 1 FROM content_sections s WHERE s.content_type=$1 AND s.content_id=c.id)`,
          [type, expected[type]],
        )
      ).rows;
      if (missing.length)
        throw new Error(
          `Missing article sections: ${type} ${missing.map((r) => r.slug).join(",")}`,
        );
    }
    await db.query("INSERT INTO schema_migrations(version) VALUES(8)");
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
module.exports = { expandMuseum };
