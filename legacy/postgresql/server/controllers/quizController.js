const quiz = require("../models/quizModel");
async function getQuiz(req, res) {
  res.json(await quiz.getQuiz(req.query.id));
}
async function list(_req, res) {
  res.json(await quiz.list());
}
async function submit(req, res) {
  res.json(
    await quiz.grade(req.user?.id || null, req.body.quizId, req.body.answers),
  );
}
module.exports = { getQuiz, submit, list };
