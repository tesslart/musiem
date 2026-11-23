const bcrypt = require("bcryptjs");
const db = require("../config/database");
const { bad, positiveId } = require("../utils/validation");
function validate(body, create = false) {
  const data = {};
  for (const key of ["name", "email", "role", "password"])
    if (body[key] !== undefined) data[key] = body[key];
  if (create && (!data.name || !data.email || !data.password))
    throw bad("Заполните имя, email и пароль.");
  if (
    data.name !== undefined &&
    (typeof data.name !== "string" ||
      data.name.trim().length < 2 ||
      data.name.length > 80)
  )
    throw bad("Имя: 2–80 символов.");
  if (
    data.email !== undefined &&
    (typeof data.email !== "string" ||
      data.email.length > 160 ||
      !/^\S+@\S+\.\S+$/.test(data.email.trim()))
  )
    throw bad("Некорректный email.");
  if (data.role !== undefined && !["USER", "ADMIN"].includes(data.role))
    throw bad("Некорректная роль.");
  if (
    data.password !== undefined &&
    (typeof data.password !== "string" ||
      data.password.length < 8 ||
      Buffer.byteLength(data.password) > 72)
  )
    throw bad("Пароль: от 8 символов до 72 байт.");
  if (data.name) data.name = data.name.trim();
  if (data.email) data.email = data.email.trim().toLowerCase();
  return data;
}
exports.create = async (req, res) => {
  const data = validate(req.body, true);
  res
    .status(201)
    .json(
      (
        await db.query(
          "INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,name,email,role,created_at",
          [
            data.name,
            data.email,
            await bcrypt.hash(data.password, 12),
            data.role || "USER",
          ],
        )
      ).rows[0],
    );
};
exports.update = async (req, res) => {
  const id = positiveId(req.params.id),
    data = validate(req.body);
  if (id === Number(req.user.id) && data.role === "USER")
    throw bad("Свою роль можно изменить из другого аккаунта ADMIN.");
  const columns = [],
    values = [];
  for (const [key, value] of Object.entries(data)) {
    columns.push(key === "password" ? "password_hash" : key);
    values.push(key === "password" ? await bcrypt.hash(value, 12) : value);
  }
  if (!columns.length) throw bad("Нет данных для сохранения.");
  values.push(id);
  const row = (
    await db.query(
      `UPDATE users SET ${columns.map((c, i) => `${c}=$${i + 1}`).join(",")} WHERE id=$${values.length} RETURNING id,name,email,role,created_at`,
      values,
    )
  ).rows[0];
  if (!row) return res.status(404).json({ message: "Пользователь не найден." });
  res.json(row);
};
exports.remove = async (req, res) => {
  const id = positiveId(req.params.id);
  if (id === Number(req.user.id))
    throw bad("Нельзя удалить текущий аккаунт ADMIN.");
  const removed = await db.query("DELETE FROM users WHERE id=$1 RETURNING id", [
    id,
  ]);
  if (!removed.rowCount)
    return res.status(404).json({ message: "Пользователь не найден." });
  res.status(204).end();
};
