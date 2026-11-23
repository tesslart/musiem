const db = require("../config/database");
const { positiveId } = require("../utils/validation");
async function list() {
  return (
    await db.query(
      "SELECT r.id,r.title,r.slug,r.summary,r.description,r.image_url,r.image_alt,r.image_caption,r.image_note,r.image_source,r.image_author,r.image_license,r.image_license_url,COUNT(p.location_id)::integer point_count FROM routes r LEFT JOIN route_points p ON p.route_id=r.id GROUP BY r.id ORDER BY r.id LIMIT 100",
    )
  ).rows;
}
async function one(slug) {
  const route = (
    await db.query(
      "SELECT id,title,slug,summary,description,image_url,image_alt,image_caption,image_note,image_source,image_author,image_license,image_license_url FROM routes WHERE slug=$1",
      [slug],
    )
  ).rows[0];
  if (!route) return null;
  route.points = (
    await db.query(
      "SELECT l.id,l.title,l.slug,l.summary,l.latitude,l.longitude,l.image_url,l.image_alt,l.image_caption,l.image_note,l.image_source,l.image_author,l.image_license,l.image_license_url,p.position FROM route_points p JOIN locations l ON l.id=p.location_id WHERE p.route_id=$1 ORDER BY p.position",
      [route.id],
    )
  ).rows;
  return route;
}
async function save(userId, id) {
  positiveId(id);
  await db.query(
    "INSERT INTO user_routes(user_id,route_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
    [userId, id],
  );
}
async function remove(userId, id) {
  positiveId(id);
  await db.query("DELETE FROM user_routes WHERE user_id=$1 AND route_id=$2", [
    userId,
    id,
  ]);
}
module.exports = { list, one, save, remove };
