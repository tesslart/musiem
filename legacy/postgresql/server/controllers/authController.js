const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const users = require("../models/userModel");
function token(user) {
  return jwt.sign(
    { id: user.id, name: user.name, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "2h" },
  );
}
async function register(req, res) {
  const { name, email, password } = req.body;
  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 80 ||
    typeof email !== "string" ||
    email.length > 160 ||
    !/^\S+@\S+\.\S+$/.test(email.trim()) ||
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  )
    return res.status(400).json({
      message:
        "Имя: 2–80 символов, корректный email, пароль: от 8 символов до 72 байт.",
    });
  const normalizedEmail = email.toLowerCase().trim();
  if (await users.findByEmail(normalizedEmail))
    return res.status(409).json({ message: "Email уже зарегистрирован." });
  const user = await users.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: await bcrypt.hash(password, 12),
  });
  res.status(201).json({ user, token: token(user) });
}
async function login(req, res) {
  const { email, password } = req.body;
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    Buffer.byteLength(password) > 72
  )
    return res.status(400).json({ message: "Некорректные данные входа." });
  const user = await users.findByEmail(email.toLowerCase().trim());
  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ message: "Неверный email или пароль." });
  const { password_hash, ...safe } = user;
  res.json({ user: safe, token: token(user) });
}
async function me(req, res) {
  const user = await users.findPublicById(req.user.id);
  res.json(user);
}
module.exports = { register, login, me };
