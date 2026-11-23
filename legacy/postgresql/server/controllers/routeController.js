const model = require("../models/routeModel");
exports.list = async (_req, res) => res.json(await model.list());
exports.one = async (req, res) => {
  const row = await model.one(req.params.slug);
  if (!row) return res.status(404).json({ message: "Маршрут не найден." });
  res.json(row);
};
exports.save = async (req, res) => {
  await model.save(req.user.id, req.params.id);
  res.status(204).end();
};
exports.remove = async (req, res) => {
  await model.remove(req.user.id, req.params.id);
  res.status(204).end();
};
