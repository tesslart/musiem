const jwt = require("jsonwebtoken");
const users = require("../models/userModel");
async function authenticate(req) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return false;
  let payload;
  try {
    payload = jwt.verify(header.slice(7), process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return false;
  }
  // Roles are read from the database, so revocations take effect immediately.
  const user = await users.findPublicById(payload.id);
  if (!user) return false;
  req.user = user;
  return true;
}
async function optionalAuth(req, _res, next) {
  try {
    await authenticate(req);
    next();
  } catch (e) {
    next(e);
  }
}
async function requireAuth(req, res, next) {
  try {
    if (!(await authenticate(req)))
      return res
        .status(401)
        .json({ message: "Сессия истекла или требуется вход." });
    next();
  } catch (e) {
    next(e);
  }
}
function requireAdmin(req, res, next) {
  if (req.user?.role !== "ADMIN")
    return res.status(403).json({ message: "Недостаточно прав." });
  next();
}
module.exports = { optionalAuth, requireAuth, requireAdmin };
