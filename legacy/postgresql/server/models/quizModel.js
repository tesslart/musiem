const db = require("../config/database");
const { bad, positiveId } = require("../utils/validation");
async function list() {
  return (
    await db.query(
      "SELECT q.id,q.title,q.slug,q.description,q.era_id,COUNT(qq.id)::integer question_count FROM quizzes q LEFT JOIN quiz_questions qq ON qq.quiz_id=q.id GROUP BY q.id ORDER BY q.id LIMIT 100",
    )
  ).rows;
}
async function getQuiz(id) {
  if (!id) id = (await list())[0]?.id;
  if (!id) throw bad("Нет доступных тестов.");
  return (
    await db.query(
      "SELECT q.id,q.question,q.category,json_agg(json_build_object('id',a.id,'text',a.answer_text) ORDER BY a.id) answers FROM quiz_questions q JOIN quiz_answers a ON a.question_id=q.id WHERE q.quiz_id=$1 GROUP BY q.id ORDER BY q.id",
      [positiveId(id)],
    )
  ).rows;
}
async function grade(userId, quizId, answers) {
  positiveId(quizId);
  if (!answers || typeof answers !== "object" || Array.isArray(answers))
    throw bad("Некорректные ответы.");
  const rows = (
    await db.query(
      "SELECT q.id question_id,q.question,q.explanation,a.id answer_id,a.answer_text,a.is_correct FROM quiz_questions q JOIN quiz_answers a ON a.question_id=q.id WHERE q.quiz_id=$1 ORDER BY q.id,a.id",
      [quizId],
    )
  ).rows;
  const ids = [...new Set(rows.map((r) => String(r.question_id)))];
  if (!ids.length) throw bad("Тест не найден или не содержит вопросов.");
  if (
    Object.keys(answers).length !== ids.length ||
    ids.some((id) => !Object.hasOwn(answers, id))
  )
    throw bad("Ответьте на все вопросы выбранного теста.");
  const review = ids.map((id) => {
    const chosen = positiveId(answers[id]);
    const selected = rows.find(
      (r) => String(r.question_id) === id && Number(r.answer_id) === chosen,
    );
    if (!selected) throw bad("Ответ не принадлежит вопросу.");
    const correct = rows.find(
      (r) => String(r.question_id) === id && r.is_correct,
    );
    if (!correct) throw bad("Тест не готов к прохождению.");
    const [explanation, link] = correct.explanation.split("\n");
    const [type, slug] = (link || "").split(":");
    return {
      questionId: id,
      question: correct.question,
      correct: selected.is_correct,
      selectedAnswer: selected.answer_text,
      correctAnswer: correct.answer_text,
      explanation,
      recommendation: slug ? { type, slug } : null,
    };
  });
  const score = review.filter((r) => r.correct).length,
    total = ids.length,
    percent = Math.round((score / total) * 100);
  if (userId) {
    await db.query(
      "INSERT INTO quiz_results(user_id,quiz_id,score,total_questions,percent) VALUES($1,$2,$3,$4,$5)",
      [userId, quizId, score, total, percent],
    );
    await require("./profileModel").award(userId);
  }
  return { score, total, percent, review, saved: Boolean(userId) };
}
module.exports = { list, getQuiz, grade };
