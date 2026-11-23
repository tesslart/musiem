const db = require("../config/database");
const { fields, publicTypes } = require("./contentTypes");
const { bad, positiveId, pagination, safeUrl } = require("../utils/validation");
const required = {
  eras: ["title", "slug", "summary", "description"],
  persons: ["name", "slug", "summary", "biography"],
  events: ["title", "slug", "summary", "description"],
  exhibits: ["title", "slug", "category", "summary", "description"],
  locations: ["title", "slug", "category", "region", "summary", "description"],
  sources: ["title", "source_type"],
  quizzes: ["title", "slug", "description"],
  routes: ["title", "slug", "summary", "description"],
};
function validate(type) {
  if (!Object.hasOwn(fields, type)) throw bad("Неизвестный раздел.");
}
function normalize(type, data, creating = false) {
  validate(type);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw bad();
  const result = {};
  for (const key of fields[type])
    if (Object.hasOwn(data, key)) {
      let value = data[key];
      if (value === "") value = null;
      if (type === "events" && key === "category" && value === null)
        value = "Политика";
      if (value !== null) {
        if (/(_id|_year|_start|_end)$/.test(key) || key === "year") {
          value = Number(value);
          if (
            !Number.isSafeInteger(value) ||
            (key.endsWith("_id") && value < 1)
          )
            throw bad(`Поле ${key}: требуется целое число.`);
        } else if (["latitude", "longitude"].includes(key)) {
          value = Number(value);
          if (
            !Number.isFinite(value) ||
            Math.abs(value) > (key === "latitude" ? 90 : 180)
          )
            throw bad("Координаты вне допустимого диапазона.");
        } else {
          if (typeof value !== "string" || value.length > 30000)
            throw bad(`Некорректное поле ${key}.`);
          value = value.trim();
        }
        if (key === "slug" && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
          throw bad("Slug: латинские буквы, цифры и дефисы.");
        if (
          ["image_url", "url", "image_source", "image_license_url"].includes(
            key,
          )
        )
          value = safeUrl(value, { image: key === "image_url" });
        if (key === "event_date" && !/^\d{4}-\d{2}-\d{2}$/.test(value))
          throw bad("Дата: YYYY-MM-DD.");
      }
      if ((value === null || value === "") && required[type].includes(key))
        throw bad(`Заполните ${key}.`);
      result[key] = value;
    }
  if (creating)
    for (const key of required[type])
      if (result[key] === undefined) throw bad(`Заполните ${key}.`);
  validatePeriods(result);
  return result;
}
function validatePeriods(result) {
  for (const [a, b] of [
    ["start_year", "end_year"],
    ["birth_year", "death_year"],
    ["reign_start", "reign_end"],
  ])
    if (result[a] != null && result[b] != null && result[b] < result[a])
      throw bad("Конец периода не может предшествовать началу.");
}
async function stats() {
  return {
    ...(await require("./contentModel").stats()),
    users: Number(
      (await db.query("SELECT COUNT(*) count FROM users")).rows[0].count,
    ),
    quizzes: Number(
      (await db.query("SELECT COUNT(*) count FROM quizzes")).rows[0].count,
    ),
    quiz_results: Number(
      (await db.query("SELECT COUNT(*) count FROM quiz_results")).rows[0].count,
    ),
    popular: await popular(),
  };
}
async function popular() {
  const result = [];
  for (const type of publicTypes) {
    const title = type === "persons" ? "name" : "title";
    result.push(
      ...(
        await db.query(
          `SELECT c.id,c.${title} title,c.slug,'${type}' type,COUNT(v.id)::integer views FROM ${type} c JOIN views v ON v.item_type=$1 AND v.item_id=c.id GROUP BY c.id ORDER BY COUNT(v.id) DESC LIMIT 5`,
          [type],
        )
      ).rows,
    );
  }
  return result.sort((a, b) => b.views - a.views).slice(0, 8);
}
async function list(type, query = {}) {
  validate(type);
  const { limit, offset } = pagination(query);
  const title = type === "persons" ? "name" : "title";
  const params = [limit, offset],
    where = [];
  if (query.q) {
    params.push(`%${String(query.q).slice(0, 180)}%`);
    where.push(`${title} ILIKE $3`);
  }
  if (query.khans === "true" && type === "persons")
    where.push(
      "category_id IN(SELECT id FROM person_categories WHERE slug='khans')",
    );
  if (query.era && fields[type].includes("era_id")) {
    params.push(positiveId(query.era));
    where.push(`era_id=$${params.length}`);
  }
  return (
    await db.query(
      `SELECT id,${fields[type].join(",")} FROM ${type}${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY id DESC LIMIT $1 OFFSET $2`,
      params,
    )
  ).rows;
}
async function relations(client, type, id, data) {
  if (publicTypes.includes(type) && Object.hasOwn(data, "sections")) {
    if (
      !Array.isArray(data.sections) ||
      data.sections.length > 20 ||
      data.sections.some(
        (s) =>
          typeof s.heading !== "string" ||
          !s.heading.trim() ||
          s.heading.length > 200 ||
          typeof s.body !== "string" ||
          !s.body.trim() ||
          s.body.length > 30000,
      )
    )
      throw bad(
        "Раздел статьи: заголовок и текст обязательны, максимум 20 разделов.",
      );
    await client.query(
      "DELETE FROM content_sections WHERE content_type=$1 AND content_id=$2",
      [type, id],
    );
    for (const [index, s] of data.sections.entries())
      await client.query(
        "INSERT INTO content_sections(content_type,content_id,heading,body,position) VALUES($1,$2,$3,$4,$5)",
        [type, id, s.heading.trim(), s.body.trim(), index + 1],
      );
  }
  // Replace only explicitly submitted relations; edits to text preserve links.
  const configs = [];
  if (publicTypes.includes(type))
    configs.push([
      "sourceIds",
      "content_sources",
      "content_id",
      "source_id",
      "sources",
    ]);
  if (type === "persons")
    configs.push(
      ["eventIds", "person_events", "person_id", "event_id", "events"],
      [
        "locationIds",
        "person_locations",
        "person_id",
        "location_id",
        "locations",
      ],
      [
        "personIds",
        "person_relations",
        "person_id",
        "related_person_id",
        "persons",
      ],
    );
  if (type === "events")
    configs.push(
      ["personIds", "person_events", "event_id", "person_id", "persons"],
      [
        "locationIds",
        "event_locations",
        "event_id",
        "location_id",
        "locations",
      ],
    );
  if (type === "routes")
    configs.push([
      "locationIds",
      "route_points",
      "route_id",
      "location_id",
      "locations",
    ]);
  for (const [key, table, own, other, target] of configs) {
    if (!Object.hasOwn(data, key)) continue;
    if (!Array.isArray(data[key]) || data[key].length > 100)
      throw bad("Связи должны быть списком ID.");
    const ids = [...new Set(data[key].map(positiveId))];
    if (type === "persons" && key === "personIds" && ids.includes(Number(id)))
      throw bad("Нельзя связать личность с самой собой.");
    if (table === "content_sources") {
      await client.query(
        "DELETE FROM content_sources WHERE content_type=$1 AND content_id=$2",
        [type, id],
      );
      for (const linked of ids)
        await client.query(
          "INSERT INTO content_sources(content_type,content_id,source_id) VALUES($1,$2,$3)",
          [type, id, linked],
        );
    } else {
      await client.query(`DELETE FROM ${table} WHERE ${own}=$1`, [id]);
      for (const [index, linked] of ids.entries())
        await client.query(
          `INSERT INTO ${table}(${own},${other}${table === "route_points" ? ",position" : ""}) VALUES($1,$2${table === "route_points" ? ",$3" : ""})`,
          table === "route_points" ? [id, linked, index + 1] : [id, linked],
        );
    }
  }
  if (type === "quizzes" && Object.hasOwn(data, "questions")) {
    if (
      !Array.isArray(data.questions) ||
      data.questions.length < 1 ||
      data.questions.length > 50
    )
      throw bad("Тест должен содержать 1–50 вопросов.");
    await client.query("DELETE FROM quiz_questions WHERE quiz_id=$1", [id]);
    for (const question of data.questions) {
      if (
        typeof question.question !== "string" ||
        !question.question.trim() ||
        typeof question.explanation !== "string" ||
        !Array.isArray(question.answers) ||
        question.answers.length < 2 ||
        question.answers.length > 6 ||
        question.answers.filter((a) => a.isCorrect === true).length !== 1 ||
        question.answers.some(
          (a) => typeof a.text !== "string" || !a.text.trim(),
        )
      )
        throw bad("Вопрос: текст, объяснение, 2–6 ответов и один правильный.");
      const qid = (
        await client.query(
          "INSERT INTO quiz_questions(quiz_id,question,category,explanation) VALUES($1,$2,$3,$4) RETURNING id",
          [id, question.question, "Викторина", question.explanation],
        )
      ).rows[0].id;
      for (const answer of question.answers)
        await client.query(
          "INSERT INTO quiz_answers(question_id,answer_text,is_correct) VALUES($1,$2,$3)",
          [qid, answer.text, answer.isCorrect === true],
        );
    }
  }
}
async function write(type, id, data) {
  const normalized = normalize(type, data, !id),
    cols = Object.keys(normalized);
  if (!cols.length) throw bad("Нет данных для сохранения.");
  if (type === "quizzes" && !id && !data.questions)
    throw bad("Добавьте вопросы викторины.");
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    let row;
    const vals = Object.values(normalized);
    if (id) {
      positiveId(id);
      const existing = (
        await client.query(
          `SELECT ${fields[type].join(",")} FROM ${type} WHERE id=$1 FOR UPDATE`,
          [id],
        )
      ).rows[0];
      if (!existing) {
        await client.query("ROLLBACK");
        return null;
      }
      // Check periods against the retained fields for partial PUT requests.
      validatePeriods({ ...existing, ...normalized });
      vals.push(id);
      row = (
        await client.query(
          `UPDATE ${type} SET ${cols.map((c, i) => `${c}=$${i + 1}`).join(",")} WHERE id=$${vals.length} RETURNING id,${fields[type].join(",")}`,
          vals,
        )
      ).rows[0];
    } else
      row = (
        await client.query(
          `INSERT INTO ${type}(${cols.join(",")}) VALUES(${cols.map((_, i) => `$${i + 1}`).join(",")}) RETURNING id,${fields[type].join(",")}`,
          vals,
        )
      ).rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return null;
    }
    await relations(client, type, row.id, data);
    await client.query("COMMIT");
    return row;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
async function one(type, id) {
  validate(type);
  positiveId(id);
  const row = (
    await db.query(
      `SELECT id,${fields[type].join(",")} FROM ${type} WHERE id=$1`,
      [id],
    )
  ).rows[0];
  if (!row) return null;
  if (publicTypes.includes(type))
    row.sections = (
      await db.query(
        "SELECT heading,body FROM content_sections WHERE content_type=$1 AND content_id=$2 ORDER BY position",
        [type, id],
      )
    ).rows;
  if (publicTypes.includes(type))
    row.sourceIds = (
      await db.query(
        "SELECT source_id FROM content_sources WHERE content_type=$1 AND content_id=$2",
        [type, id],
      )
    ).rows.map((r) => r.source_id);
  if (type === "quizzes")
    row.questions = (
      await db.query(
        "SELECT q.question,q.explanation,json_agg(json_build_object('text',a.answer_text,'isCorrect',a.is_correct) ORDER BY a.id) answers FROM quiz_questions q JOIN quiz_answers a ON a.question_id=q.id WHERE q.quiz_id=$1 GROUP BY q.id ORDER BY q.id",
        [id],
      )
    ).rows;
  for (const [key, table, own, other] of type === "persons"
    ? [
        ["eventIds", "person_events", "person_id", "event_id"],
        ["locationIds", "person_locations", "person_id", "location_id"],
        ["personIds", "person_relations", "person_id", "related_person_id"],
      ]
    : type === "events"
      ? [
          ["personIds", "person_events", "event_id", "person_id"],
          ["locationIds", "event_locations", "event_id", "location_id"],
        ]
      : type === "routes"
        ? [["locationIds", "route_points", "route_id", "location_id"]]
        : [])
    row[key] = (
      await db.query(
        `SELECT ${other} FROM ${table} WHERE ${own}=$1${table === "route_points" ? " ORDER BY position" : ""}`,
        [id],
      )
    ).rows.map((r) => r[other]);
  return row;
}
async function remove(type, id) {
  validate(type);
  positiveId(id);
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const removed = await client.query(
      `DELETE FROM ${type} WHERE id=$1 RETURNING id`,
      [id],
    );
    if (publicTypes.includes(type)) {
      await client.query(
        "DELETE FROM content_sections WHERE content_type=$1 AND content_id=$2",
        [type, id],
      );
      await client.query(
        "DELETE FROM content_sources WHERE content_type=$1 AND content_id=$2",
        [type, id],
      );
      await client.query(
        "DELETE FROM favorites WHERE item_type=$1 AND item_id=$2",
        [type, id],
      );
      await client.query(
        "DELETE FROM views WHERE item_type=$1 AND item_id=$2",
        [type, id],
      );
    }
    await client.query("COMMIT");
    return removed.rowCount;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
async function users(query = {}) {
  const { limit, offset } = pagination(query);
  return (
    await db.query(
      "SELECT id,name,email,role,created_at FROM users WHERE name ILIKE $1 OR email ILIKE $1 ORDER BY id DESC LIMIT $2 OFFSET $3",
      [`%${String(query.q || "").slice(0, 160)}%`, limit, offset],
    )
  ).rows;
}
async function setUserRole(id, role) {
  positiveId(id);
  if (!["USER", "ADMIN"].includes(role)) throw bad("Некорректная роль.");
  return (
    await db.query(
      "UPDATE users SET role=$1 WHERE id=$2 RETURNING id,name,email,role,created_at",
      [role, id],
    )
  ).rows[0];
}
module.exports = {
  stats,
  list,
  one,
  create: (type, data) => write(type, null, data),
  update: write,
  remove,
  users,
  setUserRole,
  fields,
  required,
  popular,
};
