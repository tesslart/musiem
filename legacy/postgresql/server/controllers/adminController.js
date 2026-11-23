const admin = require("../models/adminModel");
async function stats(_req, res) {
  res.json(await admin.stats());
}
async function list(req, res) {
  res.json(await admin.list(req.params.type, req.query));
}
async function one(req, res) {
  const row = await admin.one(req.params.type, req.params.id);
  if (!row) return res.status(404).json({ message: "Запись не найдена." });
  res.json(row);
}
async function metadata(_req, res) {
  res.json({ fields: admin.fields, required: admin.required });
}
async function create(req, res) {
  res.status(201).json(await admin.create(req.params.type, req.body));
}
async function update(req, res) {
  const row = await admin.update(
    req.params.type,
    Number(req.params.id),
    req.body,
  );
  if (!row) return res.status(404).json({ message: "Запись не найдена." });
  res.json(row);
}
async function remove(req, res) {
  await admin.remove(req.params.type, Number(req.params.id));
  res.status(204).end();
}
async function users(req, res) {
  res.json(await admin.users(req.query));
}
async function role(req, res) {
  if (Number(req.params.id) === Number(req.user.id) && req.body.role === "USER")
    return res
      .status(400)
      .json({ message: "Свою роль можно изменить из другого аккаунта ADMIN." });
  const row = await admin.setUserRole(Number(req.params.id), req.body.role);
  if (!row) return res.status(404).json({ message: "Пользователь не найден." });
  res.json(row);
}
module.exports = {
  stats,
  list,
  one,
  metadata,
  create,
  update,
  remove,
  users,
  role,
};
