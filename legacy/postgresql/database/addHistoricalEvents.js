const events = require("./content/extended-events");
const sourceData = require("./content/expanded-sources");
const newSources = {
  talas: [
    "Историческое значение Таласской битвы 751 года",
    "https://e-history.kz/ru/news/show/32021",
    "Qazaqstan Tarihy",
  ],
  batuCampaign: [
    "Учебный материал об Улусе Джучи и западном походе",
    "https://e-history.kz/media/scorm/84/text/text.htm",
    "Qazaqstan Tarihy",
  ],
  kasymArticle: [
    "Касым хан",
    "https://e-history.kz/ru/prominent-figures/show/12640",
    "Qazaqstan Tarihy",
  ],
  unKazakhstan: [
    "Постоянное представительство Республики Казахстан при ООН",
    "https://www.gov.kz/org/mfa-kazakhstanun",
    "Министерство иностранных дел РК",
  ],
};
async function addHistoricalEvents(pool) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    if (
      (await db.query("SELECT version FROM schema_migrations WHERE version=11"))
        .rowCount
    ) {
      await db.query("COMMIT");
      return;
    }
    let sairam = (
      await db.query("SELECT id FROM locations WHERE slug='sairam'")
    ).rows[0];
    if (!sairam) {
      sairam = (
        await db.query(
          "INSERT INTO locations(slug,title,category,region,era_id,summary,description,coordinates_note,image_url) SELECT 'sairam','Сайрам','Города Шёлкового пути','Шымкент',id,$1,$2,$3,'/assets/images/default.svg' FROM eras WHERE slug='kazakh-khanate' RETURNING id",
          [
            "Исторический город южного Казахстана.",
            "Сайрам связан с городской культурой и политикой казахских и среднеазиатских правителей. В публикации о Касыме описываются обстоятельства перехода города под его власть.",
            "Надёжная пара координат в использованной публикации отсутствует; маркер не создаётся.",
          ],
        )
      ).rows[0];
    }
    if (
      !(
        await db.query(
          "SELECT id FROM content_sections WHERE content_type='locations' AND content_id=$1",
          [sairam.id],
        )
      ).rowCount
    )
      for (const [index, section] of [
        [
          "Город и политические связи",
          "Сайрам участвовал в хозяйственных связях степи и оседлых центров. Его политическое положение менялось в зависимости от борьбы правителей. Письменные сведения о Касыме описывают переговоры и переход города под ханскую власть в начале XVI века.",
        ],
        [
          "Историческое значение",
          "История города помогает понять роль южных центров для степного государства. Военные сообщения необходимо сопоставлять с археологическими и городскими исследованиями. Отсутствие проверенных координат не мешает изучать документы и связи с личностями.",
        ],
      ].entries())
        await db.query(
          "INSERT INTO content_sections(content_type,content_id,heading,body,position) VALUES('locations',$1,$2,$3,$4)",
          [sairam.id, ...section, index + 1],
        );
    for (const [
      slug,
      title,
      startYear,
      endYear,
      label,
      era,
      key,
      people,
      places,
      ...sections
    ] of events) {
      let row = (await db.query("SELECT id FROM events WHERE slug=$1", [slug]))
        .rows[0];
      if (!row)
        row = (
          await db.query(
            "INSERT INTO events(slug,title,start_year,end_year,year_label,era_id,category,summary,description,image_url) SELECT $1,$2,$3,$4,$5,id,$6,$7,$8,$9 FROM eras WHERE slug=$10 RETURNING id",
            [
              slug,
              title,
              startYear,
              endYear,
              label,
              "Политика",
              sections[0],
              sections[1],
              startYear < 1800
                ? "/assets/images/turkic.svg"
                : "/assets/images/twentieth.svg",
              era,
            ],
          )
        ).rows[0];
      if (
        !(
          await db.query(
            "SELECT id FROM content_sections WHERE content_type='events' AND content_id=$1 LIMIT 1",
            [row.id],
          )
        ).rowCount
      )
        for (const [index, body] of sections.entries())
          await db.query(
            "INSERT INTO content_sections(content_type,content_id,heading,body,position) VALUES('events',$1,$2,$3,$4)",
            [
              row.id,
              [
                "Предпосылки и причины",
                "Ход события",
                "Последствия и историческое значение",
              ][index],
              body,
              index + 1,
            ],
          );
      const [sourceTitle, url, publisher] = newSources[key] || sourceData[key];
      let source = (
        await db.query("SELECT id FROM sources WHERE url=$1", [url])
      ).rows[0];
      if (!source)
        source = (
          await db.query(
            "INSERT INTO sources(title,url,publisher,source_type) VALUES($1,$2,$3,$4) RETURNING id",
            [
              sourceTitle,
              url,
              publisher,
              "Официальная или историческая публикация",
            ],
          )
        ).rows[0];
      await db.query(
        "INSERT INTO content_sources(content_type,content_id,source_id) VALUES('events',$1,$2) ON CONFLICT DO NOTHING",
        [row.id, source.id],
      );
      for (const person of people)
        await db.query(
          "INSERT INTO person_events(event_id,person_id) SELECT $1,id FROM persons WHERE slug=$2 ON CONFLICT DO NOTHING",
          [row.id, person],
        );
      for (const place of places)
        await db.query(
          "INSERT INTO event_locations(event_id,location_id) SELECT $1,id FROM locations WHERE slug=$2 ON CONFLICT DO NOTHING",
          [row.id, place],
        );
      if (slug === "sayram-kasym")
        await db.query(
          "INSERT INTO content_sources(content_type,content_id,source_id) VALUES('locations',$1,$2) ON CONFLICT DO NOTHING",
          [sairam.id, source.id],
        );
    }
    await db.query("INSERT INTO schema_migrations(version) VALUES(11)");
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
module.exports = { addHistoricalEvents };
