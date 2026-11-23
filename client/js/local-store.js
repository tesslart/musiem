// Educational, browser-local data layer. This is NOT server authentication.
const CONTENT = ["eras", "persons", "events", "exhibits", "locations"];
const KEY = "qh_school_v1";
let loading;
let queue = Promise.resolve();
const copy = (value) => structuredClone(value);
const same = (a, b) => String(a) === String(b);
const now = () => new Date().toISOString();
function error(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}
function id(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) error("Некорректный ID.");
  return String(number);
}
function read() {
  const raw = localStorage.getItem(KEY);
  if (!raw)
    return {
      changes: {},
      deleted: {},
      users: [],
      favorites: [],
      views: [],
      results: [],
      routes: [],
    };
  try {
    return JSON.parse(raw);
  } catch {
    error(
      "Повреждены локальные данные. Сбросьте учебные данные на странице входа.",
    );
  }
}
function persist(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    error(
      "Не удалось сохранить данные браузера. Проверьте доступ к localStorage и свободное место; изменения не сохранены.",
    );
  }
}
async function dataset() {
  if (!loading)
    loading = fetch("/data/museum.json")
      .then((response) => {
        if (!response.ok)
          throw new Error("Не удалось загрузить материалы музея.");
        return response.json();
      })
      .catch((e) => {
        loading = null;
        throw e;
      });
  return loading;
}
function rows(data, state, type) {
  if (!Object.hasOwn(data, type) || !Array.isArray(data[type]))
    error("Неизвестный раздел.");
  const changes = state.changes[type] || {};
  const deleted = state.deleted[type] || [];
  return [
    ...data[type].filter((row) => !Object.hasOwn(changes, row.id)),
    ...Object.values(changes),
  ].filter((row) => !deleted.includes(String(row.id)));
}
function put(state, type, record) {
  state.changes[type] ||= {};
  state.changes[type][record.id] = record;
}
function get(data, state, type, value) {
  return rows(data, state, type).find((row) => same(row.id, value));
}
function page(items, query) {
  const limit = Number(query.get("limit") ?? 24),
    offset = Number(query.get("offset") ?? 0);
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0
  )
    error("Некорректная пагинация.");
  return items.slice(offset, offset + limit);
}
function text(value) {
  return String(value ?? "")
    .toLocaleLowerCase("ru")
    .replaceAll("ё", "е");
}
function periodStart(row, type) {
  return type === "persons"
    ? (row.reign_start ?? row.birth_year ?? row.death_year)
    : row.start_year;
}
function periodEnd(row, type) {
  if (type === "persons")
    return row.reign_start != null
      ? (row.reign_end ?? row.reign_start)
      : (row.death_year ?? row.birth_year);
  if (row.start_year == null) return row.start_year;
  // An era without an end year is still ongoing; an event is a single year.
  return (
    row.end_year ??
    (type === "eras" ? new Date().getFullYear() : row.start_year)
  );
}
function centuryRange(century) {
  const start = century > 0 ? (century - 1) * 100 + 1 : century * 100;
  return [start, start + 99];
}
function centuryOf(value) {
  return value > 0 ? Math.ceil(value / 100) : Math.floor(value / 100) || 1;
}
function availableCenturies(items, type) {
  const dated = items.filter((row) => periodStart(row, type) != null);
  // Deep prehistory would add hundreds of empty-looking centuries to the list.
  const starts = dated
    .map((row) => periodStart(row, type))
    .filter((value) => value >= -10000);
  if (!starts.length) return [];
  const result = [];
  const last = centuryOf(new Date().getFullYear());
  for (let century = centuryOf(Math.min(...starts)); century <= last; century++) {
    if (century === 0) continue;
    const [from, to] = centuryRange(century);
    if (
      dated.some(
        (row) => periodStart(row, type) <= to && periodEnd(row, type) >= from,
      )
    )
      result.push(century);
  }
  return result;
}
function sections(data, row, type) {
  return (
    row.sections ??
    data.content_sections
      .filter((s) => s.content_type === type && same(s.content_id, row.id))
      .sort((a, b) => a.position - b.position)
  );
}
function matches(data, row, type, query) {
  const words = text(query).trim().split(/\s+/).filter(Boolean);
  const value = text(
    [
      row.title,
      row.name,
      row.summary,
      row.description,
      row.biography,
      ...sections(data, row, type).flatMap((s) => [s.heading, s.body]),
    ].join(" "),
  );
  return words.every((word) => value.includes(word));
}
function list(data, state, type, query, admin = false) {
  if (!Object.hasOwn(data.meta.fields, type)) error("Неизвестный раздел.");
  const khans = data.person_categories.find((c) => c.slug === "khans")?.id;
  const year = (row) => periodStart(row, type);
  const finish = (row) => periodEnd(row, type);
  for (const key of ["from", "to", "century"])
    if (
      query.get(key) &&
      (!Number.isInteger(Number(query.get(key))) ||
        (key === "century" && Number(query.get(key)) === 0))
    )
      error("Некорректный год или век.");
  let found = rows(data, state, type).filter((row) => {
    if (query.get("q") && !matches(data, row, type, query.get("q")))
      return false;
    if (
      query.get("era") &&
      type !== "eras" &&
      !same(row.era_id, id(query.get("era")))
    )
      return false;
    if (query.get("category") && row.category !== query.get("category"))
      return false;
    if (query.get("region") && row.region !== query.get("region")) return false;
    if (type === "persons") {
      if (
        query.get("personCategory") &&
        !same(row.category_id, id(query.get("personCategory")))
      )
        return false;
      if (query.get("khans") === "true" && !same(row.category_id, khans))
        return false;
      if (query.get("excludeKhans") === "true" && same(row.category_id, khans))
        return false;
    }
    if (
      query.get("from") &&
      (finish(row) == null || finish(row) < Number(query.get("from")))
    )
      return false;
    if (
      query.get("to") &&
      (year(row) == null || year(row) > Number(query.get("to")))
    )
      return false;
    if (query.get("century")) {
      const [start, end] = centuryRange(Number(query.get("century")));
      if (year(row) == null || finish(row) < start || year(row) > end)
        return false;
    }
    return true;
  });
  found.sort((a, b) =>
    admin
      ? Number(b.id) - Number(a.id)
      : ["events", "eras"].includes(type) ||
          query.get("khans") === "true" ||
          query.get("sort") === "chronology"
        ? (year(a) ?? Infinity) - (year(b) ?? Infinity) ||
          Number(a.id) - Number(b.id)
        : Number(a.id) - Number(b.id),
  );
  return page(found, query);
}
function ids(data, row, key, table, own, other) {
  return (
    row[key] ??
    data[table]
      .filter((r) => same(r[own], row.id))
      .sort((a, b) => (a.position || 0) - (b.position || 0))
      .map((r) => r[other])
  );
}
function relatedIds(data, state, row, type, target) {
  if (type === "persons") {
    const config = {
      events: ["eventIds", "person_events", "event_id"],
      locations: ["locationIds", "person_locations", "location_id"],
      persons: ["personIds", "person_relations", "related_person_id"],
    }[target];
    return ids(data, row, config[0], config[1], "person_id", config[2]);
  }
  if (type === "events") {
    if (target === "persons")
      return (
        row.personIds ??
        rows(data, state, "persons")
          .filter((p) =>
            relatedIds(data, state, p, "persons", "events").some((v) =>
              same(v, row.id),
            ),
          )
          .map((p) => p.id)
      );
    return ids(
      data,
      row,
      "locationIds",
      "event_locations",
      "event_id",
      "location_id",
    );
  }
  return rows(data, state, target)
    .filter((p) =>
      relatedIds(data, state, p, target, "locations").some((v) =>
        same(v, row.id),
      ),
    )
    .map((p) => p.id);
}
function questions(data, row) {
  return (
    row.questions ??
    data.quiz_questions
      .filter((q) => same(q.quiz_id, row.id))
      .map((q) => ({
        ...q,
        answers: data.quiz_answers
          .filter((a) => same(a.question_id, q.id))
          .map((a) => ({
            id: a.id,
            text: a.answer_text,
            isCorrect: a.is_correct,
          })),
      }))
  );
}
function detail(data, state, type, row) {
  const result = { ...row };
  if (CONTENT.includes(type)) {
    result.sourceIds =
      row.sourceIds ??
      data.content_sources
        .filter((s) => s.content_type === type && same(s.content_id, row.id))
        .map((s) => s.source_id);
    result.sources = result.sourceIds
      .map((value) => get(data, state, "sources", value))
      .filter(Boolean);
    result.sections = sections(data, row, type);
    result.era = row.era_id ? get(data, state, "eras", row.era_id) : null;
    result.related = {};
    const targets = {
      persons: ["events", "locations", "persons"],
      events: ["persons", "locations"],
      locations: ["persons", "events"],
    };
    for (const target of targets[type] || []) {
      const values = relatedIds(data, state, row, type, target);
      result.related[target] = rows(data, state, target)
        .filter((r) => values.some((v) => same(v, r.id)))
        .slice(0, 20)
        .map((r) => ({ ...r, title: r.title || r.name }));
      if (type === "persons" || type === "events")
        result[
          target === "persons"
            ? "personIds"
            : target === "events"
              ? "eventIds"
              : "locationIds"
        ] = values;
    }
    if (type === "eras")
      for (const target of CONTENT.filter((t) => t !== "eras"))
        result.related[target] = list(
          data,
          state,
          target,
          new URLSearchParams({ era: row.id, limit: 8 }),
        );
  }
  if (type === "routes") {
    result.locationIds = ids(
      data,
      row,
      "locationIds",
      "route_points",
      "route_id",
      "location_id",
    );
    result.points = result.locationIds
      .map((value, index) => {
        const place = get(data, state, "locations", value);
        return place ? { ...place, position: index + 1 } : null;
      })
      .filter(Boolean);
    result.point_count = result.points.length;
  }
  if (type === "quizzes") result.questions = questions(data, row);
  return result;
}
function stats(data, state) {
  const result = Object.fromEntries(
    CONTENT.map((type) => [type, rows(data, state, type).length]),
  );
  const category = data.person_categories.find((c) => c.slug === "khans");
  result.khans = rows(data, state, "persons").filter((p) =>
    same(p.category_id, category?.id),
  ).length;
  return result;
}
function publicUser(user) {
  const { passwordHash, salt, ...safe } = user;
  return safe;
}
function me(state, required = true) {
  const session = localStorage.getItem("qh_token");
  const user = state.users.find((u) => session === `school:${u.id}`);
  if (!user && required) error("Войдите в учебный профиль.", 401);
  return user;
}
function resolve(data, state, items) {
  return items.flatMap((item) => {
    const row = get(data, state, item.item_type, item.item_id);
    return row
      ? [
          {
            ...item,
            ...row,
            title: row.title || row.name,
            type: item.item_type,
          },
        ]
      : [];
  });
}
function profile(data, state, user) {
  const views = state.views.filter((v) => same(v.user_id, user.id));
  const results = state.results.filter((v) => same(v.user_id, user.id));
  const achievements = data.achievements
    .filter(
      (a) =>
        ({
          first_view: views.length >= 1,
          ten_views: views.length >= 10,
          five_quizzes: results.length >= 5,
        })[a.code],
    )
    .map((a) => ({ ...a, received_at: user.created_at }));
  return {
    stats: {
      materials: views.length,
      eras: views.filter((v) => v.item_type === "eras").length,
      persons: views.filter((v) => v.item_type === "persons").length,
      exhibits: views.filter((v) => v.item_type === "exhibits").length,
      quizzes: results.length,
      average: results.length
        ? Math.round(
            results.reduce((sum, r) => sum + r.percent, 0) / results.length,
          )
        : 0,
    },
    favorites: resolve(
      data,
      state,
      state.favorites.filter((v) => same(v.user_id, user.id)),
    ),
    history: resolve(data, state, views).slice(-30),
    results: results.toReversed().slice(0, 30),
    achievements,
    routes: state.routes
      .filter((v) => same(v.user_id, user.id))
      .map((v) => get(data, state, "routes", v.route_id))
      .filter(Boolean),
  };
}
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 100000,
      salt: new TextEncoder().encode(salt),
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
async function saveUser(state, body, existing) {
  const name = String(body.name ?? existing?.name ?? "").trim(),
    email = String(body.email ?? existing?.email ?? "")
      .trim()
      .toLowerCase();
  if (
    name.length < 2 ||
    name.length > 80 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    error("Укажите имя (2–80 символов) и корректный email.");
  if (state.users.some((u) => u.email === email && !same(u.id, existing?.id)))
    error("Этот email уже занят в данном браузере.");
  const user = {
    ...existing,
    id: existing?.id || crypto.randomUUID(),
    name,
    email,
    role: body.role ?? existing?.role ?? "USER",
    created_at: existing?.created_at || now(),
  };
  if (!["USER", "ADMIN"].includes(user.role)) error("Некорректная роль.");
  if (!existing || body.password) {
    if (
      typeof body.password !== "string" ||
      body.password.length < 8 ||
      body.password.length > 128
    )
      error(
        "Пароль: от 8 до 128 символов. Используйте учебный, не настоящий пароль.",
      );
    user.salt = crypto.randomUUID();
    user.passwordHash = await passwordHash(body.password, user.salt);
  }
  state.users = [...state.users.filter((u) => !same(u.id, user.id)), user];
  return user;
}
function safeLink(value, image = false) {
  if (!value) return;
  if (
    image &&
    /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(value) &&
    value.length < 1000000
  )
    return;
  if (image && /^\/(?!\/)[^\\\s]+$/.test(value)) return;
  try {
    if (["http:", "https:"].includes(new URL(value).protocol)) return;
  } catch {}
  error(
    "Ссылка должна использовать http/https; для изображения допустим локальный путь.",
  );
}
function normalize(data, state, type, body, existing) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    error("Некорректные данные.");
  const record = { ...existing };
  for (const key of data.meta.fields[type])
    if (Object.hasOwn(body, key)) {
      let value = body[key] === "" ? null : body[key];
      if (value != null) {
        if (
          /(?:_id|_year|_start|_end)$/.test(key) ||
          ["year", "latitude", "longitude"].includes(key)
        ) {
          value = Number(value);
          if (
            !Number.isFinite(value) ||
            (!["latitude", "longitude"].includes(key) &&
              !Number.isSafeInteger(value))
          )
            error(`Некорректное число: ${key}`);
        } else {
          if (
            typeof value !== "string" ||
            value.length > (key === "image_url" ? 1000000 : 30000)
          )
            error(`Некорректное поле: ${key}`);
          value = value.trim();
        }
        if (
          ["url", "image_url", "image_source", "image_license_url"].includes(
            key,
          )
        )
          safeLink(value, key === "image_url");
      }
      record[key] = value;
    }
  for (const key of data.meta.required[type])
    if (typeof record[key] !== "string" || !record[key].trim())
      error(`Заполните ${key}.`);
  if (record.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.slug))
    error("Slug: латиница, цифры и дефисы.");
  if (
    record.slug &&
    rows(data, state, type).some(
      (r) => r.slug === record.slug && !same(r.id, existing?.id),
    )
  )
    error("Такой slug уже существует.");
  for (const [start, end] of [
    ["start_year", "end_year"],
    ["birth_year", "death_year"],
    ["reign_start", "reign_end"],
  ])
    if (
      record[start] != null &&
      record[end] != null &&
      record[start] > record[end]
    )
      error("Конец периода не может предшествовать началу.");
  for (const [key, max] of [
    ["latitude", 90],
    ["longitude", 180],
  ])
    if (record[key] != null && Math.abs(record[key]) > max)
      error("Координаты вне диапазона.");
  for (const [key, target] of [
    ["era_id", "eras"],
    ["category_id", "person_categories"],
  ])
    if (record[key] != null && !get(data, state, target, id(record[key])))
      error(`Не найдено значение ${key}.`);
  for (const [key, target] of [
    ["sourceIds", "sources"],
    ["personIds", "persons"],
    ["locationIds", "locations"],
    ["eventIds", "events"],
  ])
    if (Object.hasOwn(body, key)) {
      if (!Array.isArray(body[key]) || body[key].length > 100)
        error("Связи должны быть списком ID.");
      record[key] = [...new Set(body[key].map(id))];
      for (const value of record[key])
        if (!get(data, state, target, value))
          error("Связанный материал не найден.");
      if (
        type === "persons" &&
        key === "personIds" &&
        record[key].some((v) => same(v, existing?.id))
      )
        error("Нельзя связать личность с самой собой.");
    }
  if (Object.hasOwn(body, "sections")) {
    if (
      !Array.isArray(body.sections) ||
      body.sections.length > 20 ||
      body.sections.some(
        (s) =>
          !s ||
          typeof s.heading !== "string" ||
          !s.heading.trim() ||
          s.heading.length > 200 ||
          typeof s.body !== "string" ||
          !s.body.trim() ||
          s.body.length > 30000,
      )
    )
      error("Заполните заголовки и текст разделов статьи.");
    record.sections = copy(body.sections);
  }
  if (type === "quizzes" && (!existing || Object.hasOwn(body, "questions"))) {
    if (
      !Array.isArray(body.questions) ||
      body.questions.length < 1 ||
      body.questions.length > 50 ||
      body.questions.some(
        (q) =>
          !q ||
          typeof q.question !== "string" ||
          !q.question.trim() ||
          typeof q.explanation !== "string" ||
          !Array.isArray(q.answers) ||
          q.answers.length < 2 ||
          q.answers.length > 6 ||
          q.answers.filter((a) => a?.isCorrect === true).length !== 1 ||
          q.answers.some(
            (a) => !a || typeof a.text !== "string" || !a.text.trim(),
          ),
      )
    )
      error("Викторина: 1–50 вопросов, 2–6 ответов и один правильный ответ.");
    record.questions = body.questions.map((q) => ({
      ...q,
      id: crypto.randomUUID(),
      answers: q.answers.map((a) => ({ ...a, id: crypto.randomUUID() })),
    }));
  }
  record.id =
    existing?.id ||
    String(
      Math.max(
        0,
        ...data[type].map((r) => Number(r.id)),
        ...Object.keys(state.changes[type] || {}).map(Number),
        ...(state.deleted[type] || []).map(Number),
      ) + 1,
    );
  return record;
}
async function upload(form) {
  const file = form.get("image");
  if (!(file instanceof File) || file.size > 5 * 1024 * 1024)
    error("Выберите PNG/JPEG/WebP до 5 МБ.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const valid =
    (bytes[0] === 137 &&
      bytes[1] === 80 &&
      bytes[2] === 78 &&
      bytes[3] === 71) ||
    (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
    (new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
      new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP");
  if (!valid) error("Файл не является PNG/JPEG/WebP.");
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    error("Не удалось прочитать изображение.");
  }
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height)),
    canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL("image/webp", 0.8);
  if (url.length >= 1000000)
    error("Изображение слишком большое для учебного хранилища браузера.");
  return { url };
}
async function handle(data, state, path, options) {
  const url = new URL(path, "https://museum.local"),
    query = url.searchParams,
    parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent),
    method = (options.method || "GET").toUpperCase();
  const body =
    options.body instanceof FormData
      ? options.body
      : options.body
        ? JSON.parse(options.body)
        : {};
  const [area, a, b, c] = parts;
  if (area === "health") return { status: "ok", storage: "browser" };
  if (area === "stats") return stats(data, state);
  if (area === "options") {
    const scope = query.get("type");
    const available = {};
    if (CONTENT.includes(scope)) {
      const khanCategory = data.person_categories.find(
        (c) => c.slug === "khans",
      )?.id;
      const items = rows(data, state, scope).filter(
        (row) =>
          query.get("khans") !== "true" || same(row.category_id, khanCategory),
      );
      available.eras = [
        ...new Set(
          items.filter((r) => r.era_id != null).map((r) => String(r.era_id)),
        ),
      ];
      available.centuries = availableCenturies(items, scope);
    }
    return {
      available,
      eras: list(data, state, "eras", new URLSearchParams({ limit: 100 })).map(
        (r) => ({ id: r.id, title: r.title }),
      ),
      personCategories: data.person_categories,
      ...Object.fromEntries(
        ["events", "exhibits", "locations"].map((type) => [
          type,
          [
            ...new Set(
              rows(data, state, type)
                .map((r) => r.category)
                .filter(Boolean),
            ),
          ].sort(),
        ]),
      ),
      regions: [
        ...new Set(
          rows(data, state, "locations")
            .map((r) => r.region)
            .filter(Boolean),
        ),
      ].sort(),
    };
  }
  if (area === "content") {
    if (!CONTENT.includes(a)) error("Неизвестный раздел.");
    if (!b) return list(data, state, a, query);
    const alias = {
      kerei: "kerei-khan",
      zhanibek: "zhanibek-khan",
      abylai: "abylai-khan",
      "foundation-khanate": "formation-kazakh-khanate",
    };
    const row = rows(data, state, a).find(
      (r) => r.slug === (Object.hasOwn(alias, b) ? alias[b] : b),
    );
    if (!row) error("Материал не найден.", 404);
    return detail(data, state, a, row);
  }
  if (area === "search")
    return text(query.get("q")).trim().length < 2
      ? []
      : CONTENT.flatMap((type) =>
          rows(data, state, type)
            .filter((row) => matches(data, row, type, query.get("q")))
            .sort(
              (left, right) =>
                Number(
                  text(right.title || right.name).includes(
                    text(query.get("q")),
                  ),
                ) -
                  Number(
                    text(left.title || left.name).includes(
                      text(query.get("q")),
                    ),
                  ) || Number(left.id) - Number(right.id),
            )
            .slice(0, 6)
            .map((r) => ({ ...r, title: r.title || r.name, type })),
        );
  if (area === "timeline")
    return list(data, state, "events", query).map((row) => ({
      ...row,
      era_title: get(data, state, "eras", row.era_id)?.title,
      persons: relatedIds(data, state, row, "events", "persons")
        .map((v) => get(data, state, "persons", v))
        .filter(Boolean),
    }));
  if (area === "daily")
    return Object.fromEntries(
      ["events", "persons", "exhibits"].map((type) => {
        const items = list(
          data,
          state,
          type,
          new URLSearchParams({ limit: 100 }),
        );
        return [
          type,
          items[Math.floor(Date.now() / 86400000) % items.length] || null,
        ];
      }),
    );
  if (area === "popular")
    return state.views
      .map((v) => ({
        ...v,
        views: state.views.filter(
          (r) => r.item_type === v.item_type && same(r.item_id, v.item_id),
        ).length,
      }))
      .filter(
        (v, i, all) =>
          all.findIndex(
            (r) => r.item_type === v.item_type && same(r.item_id, v.item_id),
          ) === i,
      )
      .flatMap((v) => {
        const row = get(data, state, v.item_type, v.item_id);
        return row
          ? [
              {
                ...row,
                title: row.title || row.name,
                type: v.item_type,
                views: v.views,
              },
            ]
          : [];
      })
      .sort((x, y) => y.views - x.views)
      .slice(0, 8);
  if (area === "auth") {
    if (a === "me") return publicUser(me(state));
    if (method !== "POST") error("Неизвестный запрос.", 404);
    if (a === "demo") {
      const role = body.role === "ADMIN" ? "ADMIN" : "USER",
        demoId = `demo-${role.toLowerCase()}`;
      let user = state.users.find((u) => u.id === demoId);
      if (!user) {
        user = {
          id: demoId,
          name: role === "ADMIN" ? "Учебный администратор" : "Гость музея",
          email: `${demoId}@museum.example`,
          role,
          created_at: now(),
        };
        state.users.push(user);
      }
      return { token: `school:${user.id}`, user: publicUser(user) };
    }
    if (a === "register") {
      const user = await saveUser(state, { ...body, role: "USER" });
      return { token: `school:${user.id}`, user: publicUser(user) };
    }
    if (a === "login") {
      const user = state.users.find(
        (u) =>
          u.email ===
          String(body.email || "")
            .trim()
            .toLowerCase(),
      );
      if (
        !user?.passwordHash ||
        typeof body.password !== "string" ||
        (await passwordHash(body.password, user.salt)) !== user.passwordHash
      )
        error("Неверный email или учебный пароль.", 401);
      return { token: `school:${user.id}`, user: publicUser(user) };
    }
  }
  if (area === "quizzes")
    return rows(data, state, "quizzes").map((q) => ({
      ...q,
      question_count: questions(data, q).length,
    }));
  if (area === "quiz") {
    const quiz = get(
      data,
      state,
      "quizzes",
      a === "submit"
        ? body.quizId
        : query.get("id") || rows(data, state, "quizzes")[0]?.id,
    );
    if (!quiz) error("Викторина не найдена.", 404);
    const items = questions(data, quiz);
    if (!a)
      return items.map((q) => ({
        id: q.id,
        question: q.question,
        category: q.category,
        answers: q.answers.map((answer) => ({
          id: answer.id,
          text: answer.text,
        })),
      }));
    if (a === "submit" && method === "POST") {
      if (
        !items.length ||
        !body.answers ||
        Array.isArray(body.answers) ||
        Object.keys(body.answers).length !== items.length
      )
        error("Ответьте на все вопросы.");
      const review = items.map((q) => {
        const selected = q.answers.find((v) => same(v.id, body.answers[q.id])),
          correct = q.answers.find((v) => v.isCorrect);
        if (!selected || !correct) error("Ответ не принадлежит вопросу.");
        const [explanation, link] = String(q.explanation || "").split("\n"),
          [type, slug] = (link || "").split(":");
        return {
          questionId: q.id,
          question: q.question,
          correct: !!selected.isCorrect,
          selectedAnswer: selected.text,
          correctAnswer: correct.text,
          explanation,
          recommendation:
            CONTENT.includes(type) && slug ? { type, slug } : null,
        };
      });
      const score = review.filter((r) => r.correct).length,
        total = items.length,
        percent = Math.round((score / total) * 100),
        user = me(state, false);
      if (user)
        state.results.push({
          id: crypto.randomUUID(),
          user_id: user.id,
          quiz_id: quiz.id,
          title: quiz.title,
          score,
          total_questions: total,
          percent,
          completed_at: now(),
        });
      return { score, total, percent, review, saved: !!user };
    }
  }
  if (area === "routes" && method === "GET") {
    if (!a)
      return rows(data, state, "routes").map((r) =>
        detail(data, state, "routes", r),
      );
    const route = rows(data, state, "routes").find((r) => r.slug === a);
    if (!route) error("Маршрут не найден.", 404);
    return detail(data, state, "routes", route);
  }
  const user = me(state);
  if (area === "profile") return profile(data, state, user);
  if (area === "favorites" || area === "views") {
    if (area === "favorites" && method === "GET")
      return resolve(
        data,
        state,
        state.favorites.filter((v) => same(v.user_id, user.id)),
      );
    const type =
        method === "DELETE" ? a : body.itemType || body.type || body.item_type,
      value = method === "DELETE" ? b : body.itemId || body.id || body.item_id;
    if (!CONTENT.includes(type) || !get(data, state, type, id(value)))
      error("Материал не найден.", 404);
    const entries = state[area],
      index = entries.findIndex(
        (v) =>
          same(v.user_id, user.id) &&
          v.item_type === type &&
          same(v.item_id, value),
      );
    if (method === "DELETE") {
      if (index >= 0) entries.splice(index, 1);
      return null;
    }
    if (index < 0)
      entries.push({
        user_id: user.id,
        item_type: type,
        item_id: String(value),
        created_at: now(),
        viewed_at: now(),
      });
    else if (area === "views") entries[index].viewed_at = now();
    return { saved: true };
  }
  if (area === "routes" && b === "save") {
    if (!get(data, state, "routes", id(a))) error("Маршрут не найден.", 404);
    state.routes = state.routes.filter(
      (r) => !(same(r.user_id, user.id) && same(r.route_id, a)),
    );
    if (method === "POST") state.routes.push({ user_id: user.id, route_id: a });
    return null;
  }
  if (area === "admin") {
    if (user.role !== "ADMIN") error("Нужны права учебного ADMIN.", 403);
    if (a === "meta") return data.meta;
    if (a === "stats")
      return {
        ...stats(data, state),
        users: state.users.length,
        quizzes: rows(data, state, "quizzes").length,
        quiz_results: state.results.length,
        popular: await handle(data, state, "/popular", {}),
      };
    if (a === "upload" && method === "POST") return upload(body);
    if (a === "users") {
      const existing = state.users.find((u) => same(u.id, b));
      if (method === "GET") {
        if (b)
          return existing
            ? publicUser(existing)
            : error("Пользователь не найден.", 404);
        const found = state.users.filter((u) =>
          text(u.name + u.email).includes(text(query.get("q"))),
        );
        return page(found, query).map(publicUser);
      }
      if (b && !existing) error("Пользователь не найден.", 404);
      if (same(user.id, b) && (method === "DELETE" || body.role === "USER"))
        error("Нельзя удалить свой профиль или понизить свою роль.");
      if (method === "DELETE") {
        state.users = state.users.filter((u) => !same(u.id, b));
        for (const table of ["favorites", "views", "results", "routes"])
          state[table] = state[table].filter((v) => !same(v.user_id, b));
        return null;
      }
      if (c === "role") {
        if (!["USER", "ADMIN"].includes(body.role)) error("Некорректная роль.");
        existing.role = body.role;
        return publicUser(existing);
      }
      return publicUser(await saveUser(state, body, existing));
    }
    if (!Object.hasOwn(data.meta.fields, a)) error("Неизвестный раздел.");
    const existing = b ? get(data, state, a, id(b)) : null;
    if (b && !existing) error("Запись не найдена.", 404);
    if (method === "GET")
      return b
        ? detail(data, state, a, existing)
        : list(data, state, a, query, true);
    if (method === "DELETE") {
      if (
        a === "eras" &&
        ["persons", "events", "exhibits", "locations", "quizzes"].some((type) =>
          rows(data, state, type).some((r) => same(r.era_id, b)),
        )
      )
        error("Эпоха используется материалами. Сначала измените их эпоху.");
      state.deleted[a] ||= [];
      state.deleted[a].push(String(b));
      delete state.changes[a]?.[b];
      const relationKeys = {
        sources: "sourceIds",
        persons: "personIds",
        events: "eventIds",
        locations: "locationIds",
      };
      if (relationKeys[a]) {
        for (const type of [...CONTENT, "routes"])
          for (const item of rows(data, state, type)) {
            const full = detail(data, state, type, item),
              key = relationKeys[a];
            if (
              Array.isArray(full[key]) &&
              full[key].some((value) => same(value, b))
            )
              put(state, type, {
                ...item,
                [key]: full[key].filter((value) => !same(value, b)),
              });
          }
      }
      for (const table of ["favorites", "views"])
        state[table] = state[table].filter(
          (v) => !(v.item_type === a && same(v.item_id, b)),
        );
      return null;
    }
    if (!["POST", "PUT"].includes(method))
      error("Метод не поддерживается.", 405);
    const record = normalize(data, state, a, body, existing);
    // Keep both sides of person/event links consistent, as in the old editor.
    if (
      (a === "persons" && Object.hasOwn(body, "eventIds")) ||
      (a === "events" && Object.hasOwn(body, "personIds"))
    ) {
      const target = a === "persons" ? "events" : "persons";
      const ownKey = a === "persons" ? "eventIds" : "personIds";
      const otherKey = a === "persons" ? "personIds" : "eventIds";
      for (const item of rows(data, state, target)) {
        const current = relatedIds(data, state, item, target, a);
        const linked = record[ownKey].some((value) => same(value, item.id));
        if (linked !== current.some((value) => same(value, record.id)))
          put(state, target, {
            ...item,
            [otherKey]: [
              ...current.filter((value) => !same(value, record.id)),
              ...(linked ? [record.id] : []),
            ],
          });
      }
    }
    put(state, a, record);
    return record;
  }
  error("Запрос не найден.", 404);
}

export function localRequest(path, options = {}) {
  const run = async () => {
    const data = await dataset(),
      state = read();
    const result = await handle(data, state, path, options);
    if (options.method && options.method.toUpperCase() !== "GET")
      persist(state);
    return copy(result);
  };
  const result = queue.then(run);
  queue = result.catch(() => {});
  return result;
}

export function resetLocalData() {
  localStorage.removeItem(KEY);
  localStorage.removeItem("qh_token");
}

export async function exportMaterials() {
  const data = await dataset(),
    state = read();
  if (me(state).role !== "ADMIN") error("Нужны права учебного ADMIN.", 403);
  const output = Object.fromEntries(
    Object.entries(data).map(([key, value]) => [
      key,
      Array.isArray(value) ? rows(data, state, key) : value,
    ]),
  );
  const exists = (type, value) =>
    output[type].some((row) => same(row.id, value));
  for (const table of ["content_sections", "content_sources"])
    output[table] = output[table].filter(
      (row) =>
        CONTENT.includes(row.content_type) &&
        exists(row.content_type, row.content_id) &&
        (table !== "content_sources" || exists("sources", row.source_id)),
    );
  for (const [table, links] of [
    [
      "person_events",
      [
        ["person_id", "persons"],
        ["event_id", "events"],
      ],
    ],
    [
      "person_locations",
      [
        ["person_id", "persons"],
        ["location_id", "locations"],
      ],
    ],
    [
      "person_relations",
      [
        ["person_id", "persons"],
        ["related_person_id", "persons"],
      ],
    ],
    [
      "event_locations",
      [
        ["event_id", "events"],
        ["location_id", "locations"],
      ],
    ],
    [
      "route_points",
      [
        ["route_id", "routes"],
        ["location_id", "locations"],
      ],
    ],
    ["quiz_questions", [["quiz_id", "quizzes"]]],
    ["quiz_answers", [["question_id", "quiz_questions"]]],
  ])
    output[table] = output[table].filter((row) =>
      links.every(([column, type]) => exists(type, row[column])),
    );
  return output;
}
