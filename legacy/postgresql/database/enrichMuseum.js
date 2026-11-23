const portraits = require("./content/portraits.json");
async function enrichMuseum(pool) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    if (
      (await db.query("SELECT version FROM schema_migrations WHERE version=5"))
        .rowCount
    ) {
      await db.query("COMMIT");
      return;
    }
    await db.query(
      "UPDATE sources SET url=REPLACE(url,'https://history.kz/','https://e-history.kz/'),author='Под ред. К. С. Каражана',year=2009,publisher='КазНУ им. аль-Фараби / Нур-пресс' WHERE url LIKE '%9e455b4717fec7d1e82455fab0846c6f.pdf'",
    );
    for (const portrait of portraits) {
      await db.query(
        "UPDATE persons SET image_url=$1,image_caption=$2 WHERE slug=$3",
        [
          `/assets/images/${portrait.filename}`,
          `Изображение из публикации Qazaqstan Tarihy (e-history.kz). Источник: ${portrait.url}. Художественный образ не является прижизненным портретом.`,
          portrait.slug,
        ],
      );
      let sid = (
        await db.query("SELECT id FROM sources WHERE url=$1", [portrait.url])
      ).rows[0]?.id;
      if (!sid)
        sid = (
          await db.query(
            "INSERT INTO sources(title,url,publisher,source_type) VALUES($1,$2,'Qazaqstan Tarihy','Историческая статья') RETURNING id",
            [portrait.slug, portrait.url],
          )
        ).rows[0].id;
      await db.query(
        "INSERT INTO content_sources(source_id,content_type,content_id) SELECT $1,'persons',id FROM persons WHERE slug=$2 ON CONFLICT DO NOTHING",
        [sid, portrait.slug],
      );
    }
    await db.query(
      "DELETE FROM content_sources WHERE content_type='persons' AND content_id IN(SELECT id FROM persons WHERE slug='zhanibek-khan') AND source_id IN(SELECT id FROM sources WHERE url='https://e-history.kz/ru/prominent-figures/show/12623')",
    );
    await db.query(
      "UPDATE sources SET year=NULL WHERE title='II Всеказахский съезд и автономия Алаш' AND year=1917",
    );
    await db.query("INSERT INTO schema_migrations(version) VALUES(5)");
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
module.exports = { enrichMuseum };
