const fav = require("../models/favoriteModel");
async function favorites(req, res) {
  res.json(await fav.list(req.user.id));
}
async function addFavorite(req, res) {
  const { itemType, itemId } = req.body;
  await require("../models/profileModel").checkItem(itemType, itemId);
  res.status(201).json(await fav.add(req.user.id, itemType, Number(itemId)));
}
async function removeFavorite(req, res) {
  await fav.remove(req.user.id, req.params.type, Number(req.params.id));
  res.status(204).end();
}
module.exports = { favorites, addFavorite, removeFavorite };
