const db = require("../config/database");
async function findByEmail(email) {
  return (
    await db.query(
      "SELECT id,name,email,password_hash,role FROM users WHERE email=$1",
      [email],
    )
  ).rows[0];
}
async function findPublicById(id) {
  return (
    await db.query(
      "SELECT id,name,email,role,created_at FROM users WHERE id=$1",
      [id],
    )
  ).rows[0];
}
async function create({ name, email, passwordHash }) {
  return (
    await db.query(
      `INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email,role,created_at`,
      [name, email, passwordHash],
    )
  ).rows[0];
}
module.exports = { findByEmail, findPublicById, create };
