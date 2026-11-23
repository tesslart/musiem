const model = require("../models/profileModel");
exports.profile = async (req, res) =>
  res.json(await model.profile(req.user.id));
exports.view = async (req, res) => {
  await model.recordView(req.user.id, req.body.itemType, req.body.itemId);
  res.status(204).end();
};
