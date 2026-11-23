function bad(message = "Некорректные данные.") {
  return Object.assign(new Error(message), {
    status: 400,
    publicMessage: message,
  });
}
function positiveId(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1)
    throw bad("ID должен быть положительным целым числом.");
  return n;
}
function pagination(query = {}) {
  const limit = query.limit === undefined ? 24 : Number(query.limit),
    offset = query.offset === undefined ? 0 : Number(query.offset);
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0
  )
    throw bad("Некорректная пагинация.");
  return { limit, offset };
}
function safeUrl(value, { image = false } = {}) {
  if (value === null || value === "") return null;
  if (typeof value !== "string") throw bad("Некорректная ссылка.");
  if (
    image &&
    /^\/(assets\/images|uploads)\/[a-zA-Z0-9_.\/-]+$/.test(value) &&
    !value.includes("..")
  )
    return value;
  try {
    const url = new URL(value);
    if (["https:", "http:"].includes(url.protocol)) return value;
  } catch {}
  throw bad("Разрешены http/https ссылки и локальные изображения музея.");
}
module.exports = { bad, positiveId, pagination, safeUrl };
