const model = require("../models/contentModel");
async function list(req, res) {
  res.json(await model.list(req.params.type, req.query));
}
async function one(req, res) {
  const item = await model.getBySlug(req.params.type, req.params.slug);
  if (!item) return res.status(404).json({ message: "Материал не найден." });
  res.json(item);
}
async function search(req, res) {
  const q = String(req.query.q || "").trim();
  res.json(q.length < 2 ? [] : await model.searchAll(q));
}
async function timeline(req, res) {
  res.json(await model.timeline(req.query));
}
async function options(_req, res) {
  res.json(await model.options());
}
async function stats(_req, res) {
  res.json(await model.stats());
}
module.exports = { list, one, search, timeline, options, stats };
