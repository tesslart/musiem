// Versioned corrections retain original IDs and migrate links from duplicate seed entries.
async function refineMuseum(pool) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    if (
      (await db.query("SELECT version FROM schema_migrations WHERE version=4"))
        .rowCount
    ) {
      await db.query("COMMIT");
      return;
    }
    for (const [canonical, legacy] of [
      ["kerei", "kerei-khan"],
      ["zhanibek", "zhanibek-khan"],
      ["abylai", "abylai-khan"],
    ]) {
      const rows = (
        await db.query(
          "SELECT id,slug FROM persons WHERE slug=ANY($1::text[])",
          [[canonical, legacy]],
        )
      ).rows;
      const from = rows.find((r) => r.slug === canonical)?.id,
        to = rows.find((r) => r.slug === legacy)?.id;
      if (!from || !to) continue;
      await db.query(
        "UPDATE persons old SET category_id=n.category_id,reign_label=n.reign_label,reign_start=n.reign_start,reign_end=n.reign_end,internal_policy=n.internal_policy,foreign_policy=n.foreign_policy,historical_notes=n.historical_notes,territories=n.territories,wars=n.wars,image_caption=n.image_caption FROM persons n WHERE old.id=$1 AND n.id=$2",
        [to, from],
      );
      await db.query(
        "INSERT INTO content_sources(source_id,content_type,content_id) SELECT source_id,'persons',$1 FROM content_sources WHERE content_type='persons' AND content_id=$2 ON CONFLICT DO NOTHING",
        [to, from],
      );
      for (const [table, col] of [
        ["person_events", "event_id"],
        ["person_locations", "location_id"],
      ])
        await db.query(
          `INSERT INTO ${table}(person_id,${col}) SELECT $1,${col} FROM ${table} WHERE person_id=$2 ON CONFLICT DO NOTHING`,
          [to, from],
        );
      await db.query(
        "INSERT INTO person_relations(person_id,related_person_id) SELECT CASE WHEN person_id=$2 THEN $1 ELSE person_id END,CASE WHEN related_person_id=$2 THEN $1 ELSE related_person_id END FROM person_relations WHERE (person_id=$2 OR related_person_id=$2) AND NOT(person_id=$1 OR related_person_id=$1) ON CONFLICT DO NOTHING",
        [to, from],
      );
      await db.query(
        "INSERT INTO favorites(user_id,item_type,item_id,created_at) SELECT user_id,'persons',$1,created_at FROM favorites WHERE item_type='persons' AND item_id=$2 ON CONFLICT DO NOTHING",
        [to, from],
      );
      await db.query(
        "DELETE FROM favorites WHERE item_type='persons' AND item_id=$1",
        [from],
      );
      await db.query(
        "UPDATE views SET item_id=$1 WHERE item_type='persons' AND item_id=$2",
        [to, from],
      );
      await db.query(
        "DELETE FROM content_sources WHERE content_type='persons' AND content_id=$1",
        [from],
      );
      await db.query("DELETE FROM persons WHERE id=$1", [from]);
    }
    // Correct an invented day in the original seed; keep the traditional year range.
    await db.query(
      "UPDATE events SET event_date=NULL,start_year=1465,end_year=1466 WHERE slug='formation-kazakh-khanate'",
    );
    // The original article remains addressable, but duplicate events are consolidated.
    const old = (
        await db.query(
          "SELECT id FROM events WHERE slug='formation-kazakh-khanate'",
        )
      ).rows[0],
      newEvent = (
        await db.query("SELECT id FROM events WHERE slug='foundation-khanate'")
      ).rows[0];
    if (old && newEvent) {
      for (const [table, col] of [
        ["person_events", "person_id"],
        ["event_locations", "location_id"],
      ])
        await db.query(
          `INSERT INTO ${table}(event_id,${col}) SELECT $1,${col} FROM ${table} WHERE event_id=$2 ON CONFLICT DO NOTHING`,
          [old.id, newEvent.id],
        );
      await db.query(
        "INSERT INTO content_sources(source_id,content_type,content_id) SELECT source_id,'events',$1 FROM content_sources WHERE content_type='events' AND content_id=$2 ON CONFLICT DO NOTHING",
        [old.id, newEvent.id],
      );
      await db.query(
        "DELETE FROM content_sources WHERE content_type='events' AND content_id=$1",
        [newEvent.id],
      );
      await db.query("DELETE FROM events WHERE id=$1", [newEvent.id]);
    }
    // A location link expresses geographic context, never an invented burial claim.
    await db.query(
      "DELETE FROM person_locations WHERE location_id IN(SELECT id FROM locations WHERE slug='turkestan') AND person_id IN(SELECT p.id FROM persons p JOIN person_categories c ON c.id=p.category_id WHERE c.slug='khans')",
    );
    const placeFor = {
      "kerei-khan": "taraz",
      "zhanibek-khan": "taraz",
      burunduk: "otrar",
      kasym: "saraychik",
      mamash: "saraychik",
      tahir: "talgar",
      buidash: "talgar",
      haknazar: "otrar",
      shygai: "turkestan",
      tauekel: "turkestan",
      esim: "turkestan",
      zhangir: "orbulak-site",
      tauke: "turkestan",
      bolat: "taraz",
      abulkhair: "bukey",
      "abylai-khan": "ulytau",
      kenesary: "ulytau",
    };
    for (const [person, place] of Object.entries(placeFor))
      await db.query(
        "INSERT INTO person_locations(person_id,location_id) SELECT p.id,l.id FROM persons p CROSS JOIN locations l WHERE p.slug=$1 AND l.slug=$2 ON CONFLICT DO NOTHING",
        [person, place],
      );
    // Add a chronology entry for each reign, with exactly the same uncertainty as the biography.
    const khans = (
      await db.query(
        "SELECT p.id,p.name,p.slug,p.reign_start,p.reign_end,p.reign_label,p.summary,p.biography,p.image_url,p.era_id FROM persons p JOIN person_categories c ON c.id=p.category_id WHERE c.slug='khans'",
      )
    ).rows;
    for (const p of khans) {
      const event = (
        await db.query(
          "INSERT INTO events(title,slug,start_year,end_year,year_label,category,summary,description,image_url,era_id) VALUES($1,$2,$3,$4,$5,'Правление',$6,$7,$8,$9) ON CONFLICT(slug) DO UPDATE SET slug=EXCLUDED.slug RETURNING id",
          [
            `Правление: ${p.name}`,
            `reign-${p.slug}`,
            p.reign_start,
            p.reign_end,
            p.reign_label,
            p.summary,
            p.biography +
              " Существуют различные версии границ правления; датировка условная.",
            p.image_url,
            p.era_id,
          ],
        )
      ).rows[0];
      await db.query(
        "INSERT INTO person_events(person_id,event_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [p.id, event.id],
      );
      await db.query(
        "INSERT INTO content_sources(source_id,content_type,content_id) SELECT source_id,'events',$1 FROM content_sources WHERE content_type='persons' AND content_id=$2 ON CONFLICT DO NOTHING",
        [event.id, p.id],
      );
    }
    for (const [type, slug, title, url, publisher] of [
      [
        "persons",
        "aliya",
        "99 лет со дня рождения Алии Молдагуловой",
        "https://aliya-museum.kz/ru/243-99-let-so-dnya-rozhdeniya-moldagulovoj-alii-nurmukhamedovny",
        "Мемориальный музей Алии Молдагуловой",
      ],
      [
        "events",
        "tenge",
        "День национальной валюты",
        "https://www.gov.kz/org/mfa-erevan/press/news/details/460377",
        "Министерство иностранных дел РК",
      ],
    ]) {
      const sid = (
        await db.query(
          "INSERT INTO sources(title,url,publisher,source_type) VALUES($1,$2,$3,$4) RETURNING id",
          [title, url, publisher, "Официальная публикация"],
        )
      ).rows[0].id;
      await db.query(
        `INSERT INTO content_sources(source_id,content_type,content_id) SELECT $1,$2,id FROM ${type} WHERE slug=$3`,
        [sid, type, slug],
      );
    }
    await db.query(
      "UPDATE exhibits SET image_url='/assets/images/golden-man-hero.png',description=description||' Изображение: современная художественная интерпретация, созданная с помощью ИИ; не фотография находки.' WHERE slug='issyk-golden-man'",
    );
    await db.query("INSERT INTO schema_migrations(version) VALUES(4)");
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
module.exports = { refineMuseum };
