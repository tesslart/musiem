const content = require("../models/contentModel");
exports.daily = async (_req, res) => {
  const counts = await content.stats();
  const day = Math.floor(Date.now() / 86400000);
  const result = {};
  for (const type of ["events", "persons", "exhibits"])
    result[type] = counts[type]
      ? (await content.list(type, { limit: 1, offset: day % counts[type] }))[0]
      : null;
  res.json(result);
};
