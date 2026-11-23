import { request } from "./api.js";
import { escapeHtml, toast, detailLink, fail, loading } from "./ui.js";
import { refreshAuth } from "./auth.js";
refreshAuth();
let questions = [],
  quizId,
  sequence = 0;
const host = document.querySelector("#quiz"),
  resultHost = document.querySelector("#quizResult"),
  progress = document.querySelector("#quizProgress");
function updateProgress() {
  const answered = questions.filter((q) =>
    document.querySelector(`input[name="q${q.id}"]:checked`),
  ).length;
  progress.hidden = false;
  progress.innerHTML = `<span>Отвечено ${answered} из ${questions.length}</span><progress max="${questions.length}" value="${answered}" aria-label="Прогресс теста"></progress>`;
}
host.addEventListener("change", updateProgress);
function shuffled(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
async function load() {
  const current = ++sequence;
  quizId = document.querySelector("#quizSelect").value;
  loading(host);
  resultHost.innerHTML = "";
  const result = await request(`/quiz?id=${quizId}`);
  if (current !== sequence) return;
  questions = result.map((q) => ({ ...q, answers: shuffled(q.answers) }));
  host.innerHTML =
    questions
      .map(
        (q, i) =>
          `<fieldset class="panel"><legend>${i + 1}. ${escapeHtml(q.question)}</legend>${q.answers.map((a) => `<label class="quiz-option"><input type="radio" name="q${q.id}" value="${a.id}"> ${escapeHtml(a.text)}</label>`).join("")}</fieldset>`,
      )
      .join("") +
    '<button id="submitQuiz" class="btn primary">Проверить ответы</button>';
  document.querySelector("#submitQuiz").onclick = submit;
  updateProgress();
}
async function submit() {
  const button = document.querySelector("#submitQuiz"),
    answers = {};
  for (const q of questions) {
    const checked = document.querySelector(`input[name="q${q.id}"]:checked`);
    if (!checked) {
      toast("Ответьте на все вопросы.");
      return;
    }
    answers[q.id] = checked.value;
  }
  button.disabled = true;
  try {
    const result = await request("/quiz/submit", {
      method: "POST",
      body: JSON.stringify({ quizId, answers }),
    });
    resultHost.innerHTML = `<div class="panel"><span class="badge">Тест завершён</span><h2>${result.score} из ${result.total} · ${result.percent}%</h2><p>${result.saved ? "Результат сохранён в профиле." : "Войдите перед следующим тестом, чтобы сохранить результат."}</p>${result.review.map((r) => `<article class="review ${r.correct ? "correct" : "incorrect"}"><h3>${r.correct ? "✓" : "×"} ${escapeHtml(r.question)}</h3><p>Ваш ответ: ${escapeHtml(r.selectedAnswer)}<br>Правильный ответ: <strong>${escapeHtml(r.correctAnswer)}</strong></p><p>${escapeHtml(r.explanation)}</p>${r.recommendation ? `<a class="text-link" href="${detailLink(r.recommendation.type, r.recommendation.slug)}">Материал для повторения →</a>` : ""}</article>`).join("")}<button id="retryQuiz" class="btn">Пройти ещё раз</button></div>`;
    host.querySelectorAll("input").forEach((i) => (i.disabled = true));
    progress.hidden = true;
    document.querySelector("#retryQuiz").onclick = () =>
      load().catch((e) => fail(host, e));
    resultHost.scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    toast(e.message);
    button.disabled = false;
  }
}
async function init() {
  const quizzes = await request("/quizzes");
  document.querySelector("#quizSelect").innerHTML = quizzes
    .filter((q) => q.question_count > 0)
    .map(
      (q) =>
        `<option value="${q.id}">${escapeHtml(q.title)} · ${q.question_count} вопроса</option>`,
    )
    .join("");
  document.querySelector("#quizSelect").onchange = () =>
    load().catch((e) => fail(host, e));
  await load();
}
init().catch((e) => fail(host, e));
