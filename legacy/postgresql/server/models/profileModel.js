const db = require("../config/database");
const { fields, publicTypes } = require("./contentTypes");
const { bad, positiveId } = require("../utils/validation");
async function checkItem(type, id) {
  if (!publicTypes.includes(type)) throw bad("Неизвестный материал.");
  positiveId(id);
  if (!(await db.query(`SELECT id FROM ${type} WHERE id=$1`, [id])).rowCount)
    throw Object.assign(bad("Материал не найден."), { status: 404 });
}
async function award(userId) {
  const views = Number(
    (
      await db.query(
        "SELECT COUNT(DISTINCT (item_type,item_id)) count FROM views WHERE user_id=$1",
        [userId],
      )
    ).rows[0].count,
  );
  const quizzes = Number(
    (
      await db.query(
        "SELECT COUNT(*) count FROM quiz_results WHERE user_id=$1",
        [userId],
      )
    ).rows[0].count,
  );
  const codes = [];
  if (views >= 1) codes.push("first_view");
  if (views >= 10) codes.push("ten_views");
  if (quizzes >= 5) codes.push("five_quizzes");
  await db.query(
    "INSERT INTO user_achievements(user_id,achievement_id) SELECT $1,id FROM achievements WHERE code=ANY($2::text[]) ON CONFLICT DO NOTHING",
    [userId, codes],
  );
}
async function recordView(userId, type, id) {
  await checkItem(type, id);
  await db.query(
    "INSERT INTO views(user_id,item_type,item_id) SELECT $1::bigint,$2::varchar,$3::bigint WHERE NOT EXISTS(SELECT 1 FROM views WHERE user_id=$1::bigint AND item_type=$2::varchar AND item_id=$3::bigint AND viewed_at>NOW()-INTERVAL '5 minutes')",
    [userId, type, id],
  );
  await award(userId);
}
async function resolveItems(rows) {
  const output = [];
  for (const type of publicTypes) {
    const group = rows.filter((r) => r.item_type === type);
    if (!group.length) continue;
    const title = type === "persons" ? "name" : "title";
    const items = (
      await db.query(
        `SELECT id,${title} title,slug,image_url FROM ${type} WHERE id=ANY($1::bigint[])`,
        [group.map((r) => r.item_id)],
      )
    ).rows;
    for (const row of group) {
      const item = items.find((i) => i.id === row.item_id);
      if (item) output.push({ ...row, ...item, type });
    }
  }
  return output;
}
async function profile(userId) {
  const stats = (
    await db.query(
      "SELECT COUNT(DISTINCT (item_type,item_id))::integer materials,COUNT(DISTINCT item_id) FILTER(WHERE item_type='eras')::integer eras,COUNT(DISTINCT item_id) FILTER(WHERE item_type='persons')::integer persons,COUNT(DISTINCT item_id) FILTER(WHERE item_type='exhibits')::integer exhibits FROM views WHERE user_id=$1",
      [userId],
    )
  ).rows[0];
  const quizStats = (
    await db.query(
      "SELECT COUNT(*)::integer quizzes,COALESCE(ROUND(AVG(percent)),0)::integer average FROM quiz_results WHERE user_id=$1",
      [userId],
    )
  ).rows[0];
  return {
    stats: { ...stats, ...quizStats },
    favorites: await resolveItems(
      (
        await db.query(
          "SELECT item_type,item_id,created_at FROM favorites WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100",
          [userId],
        )
      ).rows,
    ),
    history: await resolveItems(
      (
        await db.query(
          "SELECT item_type,item_id,MAX(viewed_at) viewed_at FROM views WHERE user_id=$1 GROUP BY item_type,item_id ORDER BY MAX(viewed_at) DESC LIMIT 30",
          [userId],
        )
      ).rows,
    ),
    results: (
      await db.query(
        "SELECT r.id,r.score,r.total_questions,r.percent,r.completed_at,q.title FROM quiz_results r LEFT JOIN quizzes q ON q.id=r.quiz_id WHERE r.user_id=$1 ORDER BY r.completed_at DESC LIMIT 30",
        [userId],
      )
    ).rows,
    achievements: (
      await db.query(
        "SELECT a.title,a.description,ua.received_at FROM user_achievements ua JOIN achievements a ON a.id=ua.achievement_id WHERE ua.user_id=$1 ORDER BY ua.received_at",
        [userId],
      )
    ).rows,
    routes: (
      await db.query(
        "SELECT r.id,r.title,r.slug FROM user_routes ur JOIN routes r ON r.id=ur.route_id WHERE ur.user_id=$1",
        [userId],
      )
    ).rows,
  };
}
module.exports = { checkItem, recordView, profile, award };
