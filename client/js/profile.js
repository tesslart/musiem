import { request } from "./api.js";
import { escapeHtml, toast, detailLink, date, fail, loading } from "./ui.js";
import { refreshAuth, logout } from "./auth.js";
refreshAuth();
const host = document.querySelector("#profile");
async function init() {
  loading(host, "profile");
  const [me, p] = await Promise.all([request("/auth/me"), request("/profile")]);
  const labels = {
    eras: "изученных эпох",
    persons: "личностей",
    exhibits: "экспонатов",
    quizzes: "тестов",
    average: "средний балл, %",
    materials: "материалов",
  };
  host.innerHTML = `<div class="panel"><h2>${escapeHtml(me.name)}</h2><p>${escapeHtml(me.email)} · В музее с ${date(me.created_at)}</p><button id="logoutBtn" class="btn">Выйти</button>${me.role === "ADMIN" ? '<a class="btn" href="/admin.html">Админ-панель</a>' : ""}</div><div class="stats">${Object.entries(
    p.stats,
  )
    .map(
      ([key, value]) =>
        `<div class="stat"><strong>${value}</strong><span>${labels[key]}</span></div>`,
    )
    .join(
      "",
    )}</div><section class="section"><h2>Достижения</h2><div class="grid">${p.achievements.length ? p.achievements.map((a) => `<div class="panel"><span class="badge">✦ Получено ${date(a.received_at)}</span><h3>${escapeHtml(a.title)}</h3><p>${escapeHtml(a.description)}</p></div>`).join("") : '<p class="muted">Откройте первый материал, изучите десять материалов или пройдите пять тестов.</p>'}</div></section><section><h2>Избранное</h2><div class="grid">${p.favorites.length ? p.favorites.map((i) => `<div class="panel"><a class="text-link" href="${detailLink(i.type, i.slug)}">${escapeHtml(i.title)}</a><p><button class="btn" data-remove="${i.type}/${i.item_id}">Убрать</button></p></div>`).join("") : '<p class="muted">Сохраняйте интересные материалы с помощью звёздочки.</p>'}</div></section><section class="section"><h2>История изучения</h2>${
    p.history
      .sort((a, b) => new Date(b.viewed_at) - new Date(a.viewed_at))
      .map(
        (i) =>
          `<p><a class="text-link" href="${detailLink(i.type, i.slug)}">${escapeHtml(i.title)}</a> <span class="meta">${date(i.viewed_at)}</span></p>`,
      )
      .join("") || "<p>История пока пуста.</p>"
  }<h2>Результаты тестов</h2>${p.results.map((r) => `<p>${escapeHtml(r.title || "Викторина")} · <strong>${r.percent}%</strong> (${r.score}/${r.total_questions}) · ${date(r.completed_at)}</p>`).join("") || "<p>Пройдите первую викторину.</p>"}<h2>Сохранённые маршруты</h2>${p.routes.map((r) => `<p><a class="text-link" href="/routes.html?slug=${encodeURIComponent(r.slug)}">${escapeHtml(r.title)}</a> <button class="btn" data-route-remove="${r.id}">Убрать</button></p>`).join("") || "<p>Сохраните маршрут в разделе «Маршруты».</p>"}</section>`;
  document.querySelector("#logoutBtn").onclick = logout;
  host.querySelectorAll("[data-remove]").forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          await request(`/favorites/${b.dataset.remove}`, { method: "DELETE" });
          await init();
        } catch (e) {
          toast(e.message);
        }
      }),
  );
  host.querySelectorAll("[data-route-remove]").forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          await request(`/routes/${b.dataset.routeRemove}/save`, {
            method: "DELETE",
          });
          await init();
        } catch (e) {
          toast(e.message);
        }
      }),
  );
}
init().catch((e) => {
  if (e.status === 401) location.href = "/login.html";
  else fail(host, e);
});
