const db = require("../config/database");
const { fields, publicTypes } = require("./contentTypes");
const { bad, pagination, positiveId } = require("../utils/validation");
function validate(type) {
  if (!publicTypes.includes(type)) throw bad("Неизвестный раздел.");
}
function filters(type, query = {}) {
  const params = [],
    where = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replaceAll("?", `$${params.length}`));
  };
  if (query.q) {
    const title = type === "persons" ? "name" : "title";
    add(
      `(${title} ILIKE ? OR summary ILIKE ? OR to_tsvector('russian',${title}||' '||summary) @@ plainto_tsquery('russian',?))`,
      `%${String(query.q).slice(0, 180)}%`,
    );
    params.push(String(query.q).slice(0, 180));
    where[where.length - 1] = where
      .at(-1)
      .replace(
        /plainto_tsquery\('russian',\$\d+\)/,
        `plainto_tsquery('russian',$${params.length})`,
      );
    where[where.length - 1] =
      `(${where.at(-1)} OR EXISTS(SELECT 1 FROM content_sections s WHERE s.content_type='${type}' AND s.content_id=${type}.id AND to_tsvector('russian',s.heading||' '||s.body) @@ plainto_tsquery('russian',$${params.length})))`;
  }
  if (query.era && type !== "eras") add("era_id=?", positiveId(query.era));
  if (query.category && fields[type].includes("category"))
    add("category=?", String(query.category));
  if (query.personCategory && type === "persons")
    add("category_id=?", positiveId(query.personCategory));
  if (query.khans === "true" && type === "persons")
    where.push(
      "category_id IN(SELECT id FROM person_categories WHERE slug='khans')",
    );
  if (query.excludeKhans === "true" && type === "persons")
    where.push(
      "category_id NOT IN(SELECT id FROM person_categories WHERE slug='khans')",
    );
  if (query.region && type === "locations")
    add("region=?", String(query.region));
  const yearCol =
    type === "persons"
      ? "COALESCE(reign_start,birth_year)"
      : type === "events" || type === "eras"
        ? "start_year"
        : null;
  if (query.century && yearCol) {
    const century = Number(query.century);
    if (!Number.isInteger(century) || century === 0)
      throw bad("Некорректный век.");
    add(
      `${yearCol} BETWEEN ? AND ? + 99`,
      century > 0 ? (century - 1) * 100 + 1 : century * 100,
    );
  }
  for (const key of ["from", "to"])
    if (query[key] && yearCol) {
      if (!Number.isInteger(Number(query[key]))) throw bad("Некорректный год.");
      add(`${yearCol}${key === "from" ? ">=" : "<="}?`, Number(query[key]));
    }
  return { params, sql: where.length ? " WHERE " + where.join(" AND ") : "" };
}
async function list(type, query = {}) {
  validate(type);
  const { params, sql } = filters(type, query);
  const { limit, offset } = pagination(query);
  const order =
    type === "events" || type === "eras"
      ? "start_year NULLS LAST,id"
      : query.khans === "true"
        ? "reign_start NULLS LAST,id"
        : "id";
  params.push(limit, offset);
  return (
    await db.query(
      `SELECT id,${fields[type].join(",")} FROM ${type}${sql} ORDER BY ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    )
  ).rows;
}
async function getBySlug(type, slug) {
  validate(type);
  const aliases = {
    persons: {
      kerei: "kerei-khan",
      zhanibek: "zhanibek-khan",
      abylai: "abylai-khan",
    },
    events: { "foundation-khanate": "formation-kazakh-khanate" },
  };
  const actual = aliases[type]?.[slug] || slug;
  const row = (
    await db.query(
      `SELECT id,${fields[type].join(",")} FROM ${type} WHERE slug=$1`,
      [actual],
    )
  ).rows[0];
  if (!row) return null;
  row.sources = (
    await db.query(
      "SELECT s.id,s.title,s.author,s.year,s.publisher,s.url,s.source_type FROM sources s JOIN content_sources cs ON cs.source_id=s.id WHERE cs.content_type=$1 AND cs.content_id=$2 ORDER BY s.id",
      [type, row.id],
    )
  ).rows;
  row.related = {};
  row.sections = (
    await db.query(
      "SELECT heading,body,position FROM content_sections WHERE content_type=$1 AND content_id=$2 ORDER BY position",
      [type, row.id],
    )
  ).rows;
  if (row.era_id)
    row.era = (
      await db.query("SELECT id,title,slug FROM eras WHERE id=$1", [row.era_id])
    ).rows[0];
  const relations = {
    persons: [
      ["events", "person_events", "person_id", "event_id"],
      ["locations", "person_locations", "person_id", "location_id"],
      ["persons", "person_relations", "person_id", "related_person_id"],
    ],
    events: [
      ["persons", "person_events", "event_id", "person_id"],
      ["locations", "event_locations", "event_id", "location_id"],
    ],
    locations: [
      ["persons", "person_locations", "location_id", "person_id"],
      ["events", "event_locations", "location_id", "event_id"],
    ],
  };
  for (const [target, join, own, other] of relations[type] || []) {
    const title = target === "persons" ? "name" : "title";
    row.related[target] = (
      await db.query(
        `SELECT c.id,c.${title} title,c.slug,c.image_url,c.image_alt,c.image_caption,c.image_note,c.image_source,c.image_author,c.image_license,c.image_license_url,c.summary FROM ${target} c JOIN ${join} r ON r.${other}=c.id WHERE r.${own}=$1 ORDER BY c.id LIMIT 20`,
        [row.id],
      )
    ).rows;
  }
  if (type === "eras")
    for (const target of ["persons", "events", "exhibits", "locations"])
      row.related[target] = await list(target, { era: row.id, limit: 8 });
  return row;
}
async function searchAll(q) {
  const results = await Promise.all(
    publicTypes.map((type) => {
      const title = type === "persons" ? "name" : "title";
      return db.query(
        `SELECT id,${title} title,slug,'${type}' type,summary FROM ${type} WHERE to_tsvector('russian',${title}||' '||summary) @@ plainto_tsquery('russian',$1) OR ${title} ILIKE $2 OR EXISTS(SELECT 1 FROM content_sections s WHERE s.content_type='${type}' AND s.content_id=${type}.id AND to_tsvector('russian',s.heading||' '||s.body) @@ plainto_tsquery('russian',$1)) ORDER BY id LIMIT 6`,
        [q, `%${q}%`],
      );
    }),
  );
  return results.flatMap((r) => r.rows);
}
async function timeline(query) {
  const events = await list("events", query);
  if (!events.length) return [];
  const persons = (
    await db.query(
      "SELECT pe.event_id,p.id,p.name,p.slug FROM person_events pe JOIN persons p ON p.id=pe.person_id WHERE pe.event_id=ANY($1::bigint[])",
      [events.map((e) => e.id)],
    )
  ).rows;
  const eras = (await db.query("SELECT id,title FROM eras")).rows;
  return events.map((e) => ({
    ...e,
    era_title: eras.find((er) => er.id === e.era_id)?.title,
    persons: persons.filter((p) => p.event_id === e.id),
  }));
}
async function options() {
  return {
    eras: (
      await db.query("SELECT id,title FROM eras ORDER BY start_year NULLS LAST")
    ).rows,
    personCategories: (
      await db.query("SELECT id,title,slug FROM person_categories ORDER BY id")
    ).rows,
    ...Object.fromEntries(
      await Promise.all(
        ["events", "exhibits", "locations"].map(async (t) => [
          t,
          (
            await db.query(
              `SELECT DISTINCT category FROM ${t} ORDER BY category`,
            )
          ).rows.map((r) => r.category),
        ]),
      ),
    ),
    regions: (
      await db.query("SELECT DISTINCT region FROM locations ORDER BY region")
    ).rows.map((r) => r.region),
  };
}
async function stats() {
  const result = {};
  for (const type of publicTypes)
    result[type] = Number(
      (await db.query(`SELECT COUNT(*) count FROM ${type}`)).rows[0].count,
    );
  result.khans = Number(
    (
      await db.query(
        "SELECT COUNT(*) count FROM persons p JOIN person_categories c ON c.id=p.category_id WHERE c.slug='khans'",
      )
    ).rows[0].count,
  );
  return result;
}
module.exports = {
  list,
  getBySlug,
  searchAll,
  timeline,
  options,
  stats,
  validate,
};
