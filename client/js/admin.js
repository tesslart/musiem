import { request } from "./api.js";
import { escapeHtml, safeUrl, toast, debounce, fail, loading } from "./ui.js";
import { refreshAuth } from "./auth.js";
import { closeDialog } from "./motion.js";
import { exportMaterials } from "./local-store.js";
refreshAuth();
const labels = {
  title: "Название",
  name: "Имя",
  slug: "Адрес (slug)",
  summary: "Краткое описание",
  description: "Статья",
  biography: "Биография",
  image_url: "Изображение",
  image_caption: "Подпись изображения",
  image_alt: "Описание изображения (alt)",
  image_source: "Ссылка на оригинал изображения",
  image_note: "Оговорка: реконструкция / тематическая иллюстрация",
  image_author: "Автор изображения",
  image_license: "Лицензия изображения",
  image_license_url: "Ссылка на условия лицензии",
  era_id: "ID эпохи",
  category_id: "ID категории личности",
  start_year: "Начальный год",
  end_year: "Конечный год",
  birth_year: "Год рождения",
  death_year: "Год смерти",
  reign_label: "Период правления",
  reign_start: "Начало правления",
  reign_end: "Конец правления",
  internal_policy: "Внутренняя политика",
  foreign_policy: "Внешняя политика",
  historical_notes: "Спорные факты и оговорки",
  territories: "Территории",
  wars: "Войны",
  event_date: "Точная дата",
  year_label: "Датировка словами",
  category: "Категория",
  region: "Регион",
  latitude: "Широта",
  longitude: "Долгота",
  location: "Место находки",
  author: "Автор",
  year: "Год издания",
  publisher: "Издатель",
  url: "Ссылка",
  source_type: "Тип источника",
  sourceIds: "Источники",
  eventIds: "События",
  locationIds: "Места (для маршрутов — по порядку)",
  personIds: "Личности",
};
let current = "eras",
  khans = false,
  offset = 0,
  editing = null,
  meta,
  options,
  sequence = 0,
  userItems = [];
const form = document.querySelector("#adminForm"),
  list = document.querySelector("#adminList"),
  search = document.querySelector("#adminSearch");
function title(type) {
  return {
    eras: "Эпохи",
    persons: khans ? "Ханы" : "Личности",
    events: "События",
    exhibits: "Экспонаты",
    locations: "Карта",
    sources: "Источники",
    quizzes: "Викторины",
    routes: "Маршруты",
    users: "Пользователи",
  }[type];
}
function relationKeys() {
  return ["eras", "persons", "events", "exhibits", "locations"].includes(
    current,
  )
    ? [
        "sourceIds",
        ...(current === "persons"
          ? ["eventIds", "locationIds", "personIds"]
          : current === "events"
            ? ["personIds", "locationIds"]
            : []),
      ]
    : current === "routes"
      ? ["locationIds"]
      : [];
}
function renderForm(item = {}) {
  editing = item.id || null;
  form.hidden = false;
  if (current === "users") {
    renderUserForm(item);
    return;
  }
  form.innerHTML = `<h2>${editing ? "Редактировать" : "Добавить"}: ${title(current)}</h2>${meta.fields[
    current
  ]
    .map((key) => {
      const required = meta.required[current].includes(key),
        value = item[key] ?? "",
        long = [
          "summary",
          "description",
          "biography",
          "internal_policy",
          "foreign_policy",
          "historical_notes",
          "wars",
          "territories",
        ].includes(key);
      if (["era_id", "category_id"].includes(key)) {
        const rows = key === "era_id" ? options.eras : options.personCategories;
        return `<label>${labels[key]}<select name="${key}" class="field"><option value="">Не указано</option>${rows.map((r) => `<option value="${r.id}" ${String(r.id) === String(value) ? "selected" : ""}>${r.id} · ${escapeHtml(r.title)}</option>`).join("")}</select></label>`;
      }
      return `<label>${labels[key] || key}${required ? " *" : ""}${long ? `<textarea class="field" name="${key}" rows="4" ${required ? "required" : ""}>${escapeHtml(value)}</textarea>` : `<input class="field" name="${key}" value="${escapeHtml(key === "event_date" && value ? String(value).slice(0, 10) : value)}" ${required ? "required" : ""} ${key === "event_date" ? 'type="date"' : /(year|start|end)$/.test(key) || ["latitude", "longitude"].includes(key) ? 'type="number" step="any"' : ""}>`}</label>`;
    })
    .join("")}${relationKeys()
    .map(
      (key) =>
        `<label>${labels[key]} — ID через запятую<input class="field" name="${key}" value="${escapeHtml((item[key] || []).join(","))}" placeholder="Например, 1,2"></label>`,
    )
    .join(
      "",
    )}${current === "quizzes" ? '<section id="questionEditor"><h3>Вопросы</h3><div id="questions"></div><button type="button" id="addQuestion" class="btn">Добавить вопрос</button></section>' : ""}${meta.fields[current].includes("image_url") ? `<label>Загрузить PNG/JPEG/WebP (до 5 МБ)<input type="file" id="imageUpload" accept="image/png,image/jpeg,image/webp"></label><img id="imagePreview" class="admin-preview" src="${safeUrl(item.image_url, "/assets/images/default.svg")}" alt="Предпросмотр">` : ""}<p class="meta">* Обязательные поля. Годы до нашей эры вводите отрицательными.</p><div class="hero-actions"><button class="btn primary">Сохранить</button><button id="cancelEdit" type="button" class="btn">Очистить форму</button></div>`;
  if (khans && !editing)
    form.elements.category_id.value = options.personCategories.find(
      (c) => c.slug === "khans",
    )?.id;
  form.querySelector("#cancelEdit").onclick = () => renderForm();
  if (
    ["eras", "persons", "events", "exhibits", "locations"].includes(current)
  ) {
    const section = document.createElement("section");
    section.innerHTML =
      '<h3>Разделы статьи</h3><div id="articleSections"></div><button type="button" id="addArticleSection" class="btn">Добавить раздел</button>';
    form.querySelector("#cancelEdit").parentElement.before(section);
    for (const s of item.sections || []) addArticleSection(s);
    form.querySelector("#addArticleSection").onclick = () =>
      addArticleSection();
  }
  if (current === "quizzes") {
    for (const q of item.questions || []) addQuestion(q);
    if (!item.questions?.length) addQuestion();
    form.querySelector("#addQuestion").onclick = () => addQuestion();
  }
  const image = form.elements.image_url;
  if (image) {
    image.oninput = () =>
      (document.querySelector("#imagePreview").src = safeUrl(
        image.value,
        "/assets/images/default.svg",
      ));
    document.querySelector("#imageUpload").onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const data = new FormData();
      data.append("image", file);
      try {
        const result = await request("/admin/upload", {
          method: "POST",
          body: data,
        });
        image.value = result.url;
        image.oninput();
      } catch (error) {
        toast(error.message);
      }
    };
  }
  form.onsubmit = save;
}
function addArticleSection(section = { heading: "", body: "" }) {
  const fieldset = document.createElement("fieldset");
  fieldset.className = "panel form";
  fieldset.dataset.articleSection = "true";
  fieldset.innerHTML = `<label>Заголовок<input class="field" data-section-heading required maxlength="200" value="${escapeHtml(section.heading)}"></label><label>Текст<textarea class="field" data-section-body rows="6" required>${escapeHtml(section.body)}</textarea></label><button class="btn" type="button">Удалить раздел</button>`;
  fieldset.querySelector("button").onclick = () => fieldset.remove();
  document.querySelector("#articleSections").append(fieldset);
}
function addQuestion(
  q = {
    question: "",
    explanation: "",
    answers: [
      { text: "", isCorrect: true },
      { text: "", isCorrect: false },
      { text: "", isCorrect: false },
    ],
  },
) {
  const host = document.querySelector("#questions"),
    index = crypto.randomUUID();
  const section = document.createElement("fieldset");
  section.className = "question-editor panel";
  section.innerHTML = `<label>Вопрос<input class="field" data-question value="${escapeHtml(q.question)}" required></label><label>Объяснение<textarea class="field" data-explanation required>${escapeHtml(q.explanation)}</textarea></label><p class="meta">Отметьте один правильный ответ.</p>${q.answers.map((a) => `<label class="answer-editor"><input type="radio" name="correct-${index}" ${a.isCorrect ? "checked" : ""} required><input class="field" data-answer value="${escapeHtml(a.text)}" required></label>`).join("")}<button class="btn" type="button" data-remove-question>Удалить вопрос</button>`;
  section.querySelector("[data-remove-question]").onclick = () =>
    section.remove();
  host.append(section);
}
function renderUserForm(item = {}) {
  form.innerHTML = `<h2>${item.id ? "Редактировать" : "Добавить"} пользователя</h2><label>Имя<input class="field" name="name" value="${escapeHtml(item.name)}" required minlength="2" maxlength="80"></label><label>Email<input class="field" type="email" name="email" value="${escapeHtml(item.email)}" required></label><label>Роль<select class="field" name="role"><option ${item.role === "USER" ? "selected" : ""}>USER</option><option ${item.role === "ADMIN" ? "selected" : ""}>ADMIN</option></select></label><label>${item.id ? "Новый пароль (оставьте пустым, чтобы сохранить)" : "Пароль"}<input class="field" type="password" name="password" minlength="8" ${item.id ? "" : "required"} autocomplete="new-password"></label><div class="hero-actions"><button class="btn primary">Сохранить</button><button id="cancelUserEdit" type="button" class="btn">Очистить</button></div>`;
  document.querySelector("#cancelUserEdit").onclick = () => renderForm();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!data.password) delete data.password;
    try {
      await request(`/admin/users${item.id ? "/" + item.id : ""}`, {
        method: item.id ? "PUT" : "POST",
        body: JSON.stringify(data),
      });
      toast("Пользователь сохранён.");
      renderForm();
      await renderList();
    } catch (error) {
      toast(error.message);
    }
  };
}
async function save(e) {
  e.preventDefault();
  const data = {};
  if (form.querySelector("#articleSections"))
    data.sections = [...form.querySelectorAll("[data-article-section]")].map(
      (s) => ({
        heading: s.querySelector("[data-section-heading]").value,
        body: s.querySelector("[data-section-body]").value,
      }),
    );
  for (const key of meta.fields[current]) {
    const value = form.elements[key].value;
    data[key] =
      value === ""
        ? null
        : /(year|start|end|_id)$/.test(key) ||
            ["latitude", "longitude"].includes(key)
          ? Number(value)
          : value;
  }
  for (const key of relationKeys())
    data[key] = form.elements[key].value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);
  if (current === "quizzes")
    data.questions = [...form.querySelectorAll(".question-editor")].map(
      (q) => ({
        question: q.querySelector("[data-question]").value,
        explanation: q.querySelector("[data-explanation]").value,
        answers: [...q.querySelectorAll(".answer-editor")].map((a) => ({
          text: a.querySelector("[data-answer]").value,
          isCorrect: a.querySelector("[type=radio]").checked,
        })),
      }),
    );
  const button =
    form.querySelector("[type=submit]") ||
    form.querySelector("button:not([type])");
  button.disabled = true;
  try {
    await request(`/admin/${current}${editing ? "/" + editing : ""}`, {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify(data),
    });
    toast("Материал сохранён.");
    renderForm();
    await renderList();
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
}
async function renderList() {
  document.querySelectorAll("[data-admin-type]").forEach((button) => {
    const active =
      button.dataset.adminType === current &&
      (button.dataset.khans === "true") === khans;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  loading(list);
  const version = ++sequence;
  const query = new URLSearchParams({ limit: 12, offset, q: search.value });
  const eraFilter = document.querySelector("#adminEraFilter");
  if (eraFilter?.value && meta.fields[current]?.includes("era_id"))
    query.set("era", eraFilter.value);
  if (khans) query.set("khans", "true");
  try {
    const items = await request(`/admin/${current}?${query}`);
    if (version !== sequence) return;
    list.innerHTML = `<h2>${title(current)}</h2><div class="table-scroll"><table class="admin-table"><thead><tr><th>ID</th><th>Название</th><th>Действия</th></tr></thead><tbody>${items.map((i) => `<tr><td>${i.id}</td><td>${escapeHtml(i.title || i.name)}${current === "users" ? `<br><span class="meta">${escapeHtml(i.email)} · ${i.role}</span>` : ""}</td><td>${current === "users" ? `<button class="btn" data-role="${i.id}" data-value="${i.role === "ADMIN" ? "USER" : "ADMIN"}">Сделать ${i.role === "ADMIN" ? "USER" : "ADMIN"}</button>` : `<button class="btn" data-edit="${i.id}">Изменить</button> <button class="btn danger" data-delete="${i.id}">Удалить</button>`}</td></tr>`).join("")}</tbody></table></div>${!items.length ? "<p>Записи не найдены.</p>" : ""}`;
    document.querySelector("#previous").disabled = offset === 0;
    document.querySelector("#next").disabled = items.length < 12;
    document.querySelector("#pageNumber").textContent =
      `Страница ${offset / 12 + 1}`;
    if (current === "users") {
      userItems = items;
      for (const cell of list.querySelectorAll("tbody tr td:last-child")) {
        const row = cell.parentElement,
          id = row.firstElementChild.textContent;
        cell.insertAdjacentHTML(
          "afterbegin",
          `<button class="btn" data-edit-user="${id}">Изменить</button> <button class="btn danger" data-delete="${id}">Удалить</button> `,
        );
      }
      list.querySelectorAll("[data-edit-user]").forEach(
        (b) =>
          (b.onclick = () => {
            renderForm(
              userItems.find((u) => String(u.id) === b.dataset.editUser),
            );
            form.scrollIntoView({ behavior: "smooth" });
          }),
      );
    }
    list.querySelectorAll("[data-edit]").forEach(
      (b) =>
        (b.onclick = async () => {
          try {
            renderForm(await request(`/admin/${current}/${b.dataset.edit}`));
            form.scrollIntoView({ behavior: "smooth" });
          } catch (e) {
            toast(e.message);
          }
        }),
    );
    list
      .querySelectorAll("[data-delete]")
      .forEach((b) => (b.onclick = () => confirmDelete(b.dataset.delete)));
    list.querySelectorAll("[data-role]").forEach(
      (b) =>
        (b.onclick = async () => {
          try {
            await request(`/admin/users/${b.dataset.role}/role`, {
              method: "PUT",
              body: JSON.stringify({ role: b.dataset.value }),
            });
            await renderList();
          } catch (e) {
            toast(e.message);
          }
        }),
    );
  } catch (e) {
    if (version === sequence) fail(list, e);
  }
}
function confirmDelete(id) {
  const dialog = document.querySelector("#deleteDialog");
  document.querySelector("#deleteText").textContent =
    `Удалить запись №${id}? Связи с материалами также будут удалены.`;
  dialog.showModal();
  document.querySelector("#confirmDelete").onclick = async () => {
    try {
      await request(`/admin/${current}/${id}`, { method: "DELETE" });
      closeDialog(dialog);
      toast("Запись удалена.");
      await renderList();
    } catch (e) {
      toast(e.message);
    }
  };
}
async function init() {
  const me = await request("/auth/me");
  if (me.role !== "ADMIN")
    throw new Error("Для этой страницы нужны права ADMIN.");
  const notice = document.createElement("section");
  notice.className = "panel";
  notice.innerHTML =
    '<p>Учебная админка: изменения сохраняются только в этом браузере. Чтобы перенести материалы в проект, скачайте JSON и замените файл client/data/museum.json.</p><button type="button" class="btn">Скачать JSON материалов</button>';
  notice.querySelector("button").onclick = async () => {
    try {
      const blob = new Blob(
        [JSON.stringify(await exportMaterials(), null, 2) + "\n"],
        { type: "application/json" },
      );
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = "museum.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast(error.message);
    }
  };
  document.querySelector(".admin-layout").before(notice);
  [meta, options] = await Promise.all([
    request("/admin/meta"),
    request("/options"),
  ]);
  const filterLabel = document.createElement("label");
  filterLabel.textContent = "Фильтр по эпохе";
  filterLabel.innerHTML +=
    '<select id="adminEraFilter" class="field"><option value="">Все эпохи</option>' +
    options.eras
      .map((e) => `<option value="${e.id}">${escapeHtml(e.title)}</option>`)
      .join("") +
    "</select>";
  search.parentElement.after(filterLabel);
  document.querySelector("#adminEraFilter").onchange = () => {
    offset = 0;
    renderList();
  };
  const stats = await request("/admin/stats");
  document.querySelector("#adminStats").innerHTML = Object.entries(stats)
    .filter(([, v]) => typeof v === "number")
    .map(
      ([k, v]) =>
        `<div class="stat"><strong>${v}</strong><span>${title(k) || k}</span></div>`,
    )
    .join("");
  document.querySelector("#adminPopular").innerHTML =
    stats.popular
      .map((p) => `<p>${escapeHtml(p.title)} · ${p.views} просмотров</p>`)
      .join("") || "Просмотров пока нет.";
  document.querySelectorAll("[data-admin-type]").forEach(
    (b) =>
      (b.onclick = () => {
        current = b.dataset.adminType;
        khans = b.dataset.khans === "true";
        offset = 0;
        search.value = "";
        renderForm();
        renderList();
      }),
  );
  search.oninput = debounce(() => {
    offset = 0;
    renderList();
  });
  document.querySelector("#previous").onclick = () => {
    offset -= 12;
    renderList();
  };
  document.querySelector("#next").onclick = () => {
    offset += 12;
    renderList();
  };
  renderForm();
  await renderList();
}
init().catch((e) => {
  document.querySelector(".admin-layout").innerHTML =
    `<div class="empty">${escapeHtml(e.message)} <a class="text-link" href="/login.html">Войти</a></div>`;
});
