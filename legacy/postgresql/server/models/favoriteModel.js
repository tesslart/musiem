const db = require("../config/database");
async function list(userId) {
  return (
    await db.query(
      `SELECT id,item_type,item_id,created_at FROM favorites WHERE user_id=$1 ORDER BY created_at DESC`,
      [userId],
    )
  ).rows;
}
async function add(userId, type, id) {
  return (
    (
      await db.query(
        `INSERT INTO favorites(user_id,item_type,item_id) VALUES($1,$2,$3) ON CONFLICT(user_id,item_type,item_id) DO NOTHING RETURNING id,item_type,item_id,created_at`,
        [userId, type, id],
      )
    ).rows[0] || null
  );
}
async function remove(userId, type, id) {
  await db.query(
    `DELETE FROM favorites WHERE user_id=$1 AND item_type=$2 AND item_id=$3`,
    [userId, type, id],
  );
}
module.exports = { list, add, remove };
