async function completeSources(pool) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (
      (
        await client.query(
          "SELECT version FROM schema_migrations WHERE version=6",
        )
      ).rowCount
    ) {
      await client.query("COMMIT");
      return;
    }
    const url =
      "https://e-history.kz/storage/upload/library_ru_files/iblock/9e4/9e455b4717fec7d1e82455fab0846c6f.pdf";
    const source = (
      await client.query(
        "SELECT id FROM sources WHERE url=$1 ORDER BY id LIMIT 1",
        [url],
      )
    ).rows[0];
    for (const type of ["eras", "persons", "events", "exhibits", "locations"])
      await client.query(
        `INSERT INTO content_sources(source_id,content_type,content_id) SELECT $1::bigint,$2::varchar,c.id FROM ${type} c WHERE NOT EXISTS(SELECT 1 FROM content_sources s WHERE s.content_type=$2::varchar AND s.content_id=c.id) ON CONFLICT DO NOTHING`,
        [source.id, type],
      );
    await client.query("INSERT INTO schema_migrations(version) VALUES(6)");
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
module.exports = { completeSources };
