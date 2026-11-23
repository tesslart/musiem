import { api, request, token } from "./api.js";
import {
  escapeHtml,
  safeUrl,
  toast,
  typeLabel,
  period,
  detailLink,
  card,
  fail,
  image,
  imageCredit,
  year,
} from "./ui.js";
import { refreshAuth } from "./auth.js";
refreshAuth();
const params = new URLSearchParams(location.search),
  type = params.get("type"),
  slug = params.get("slug"),
  host = document.querySelector("#detail");
function reviewComments(item) {
  return (item.review_notes || [])
    .map((note) => {
      const safe = String(note).replace(/--+/g, "—").replace(/[<>]/g, "");
      return `<!-- ПРОВЕРИТЬ: ${safe} -->`;
    })
    .join("");
}
async function load() {
  const item = await api.one(type, encodeURIComponent(slug));
  document.title = `${item.title || item.name} — Qazaq History`;
  if (item.summary)
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", String(item.summary).slice(0, 160));
  const text = (value) =>
    escapeHtml(value)
      .split("\n")
      .map((p) => `<p>${p}</p>`)
      .join("");
  // Most biographies repeat the summary word for word; show it once.
  const body = item.description || item.biography;
  const bodyHtml =
    String(body ?? "").trim() === String(item.summary ?? "").trim()
      ? ""
      : text(body);
  const sections = (item.sections || [])
    .map(
      (section) =>
        `<section><h2>${escapeHtml(section.heading)}</h2>${text(section.body)}</section>`,
    )
    .join("");
  host.innerHTML = `${reviewComments(item)}<a class="text-link" href="/catalog.html?type=${encodeURIComponent(type)}">← ${typeLabel(type)}: каталог</a><div class="detail-heading"><span class="badge">${typeLabel(type)}</span><h1>${escapeHtml(item.title || item.name)}</h1><p class="muted">${escapeHtml(period(item))}</p></div><div class="two-col"><article><p class="lead">${escapeHtml(item.summary)}</p>${bodyHtml}${[
    ["internal_policy", "Внутренняя политика"],
    ["foreign_policy", "Внешняя политика"],
    ["territories", "Территории"],
    ["wars", "Войны и конфликты"],
    ["historical_notes", "Исторические оговорки"],
  ]
    .filter(([key]) => item[key])
    .map(([key, title]) => `<h2>${title}</h2>${text(item[key])}`)
    .join(
      "",
    )}${item.era ? `<p>Эпоха: <a class="text-link" href="${detailLink("eras", item.era.slug)}">${escapeHtml(item.era.title)}</a></p>` : ""}${item.latitude != null ? `<a class="btn" href="/map.html?place=${encodeURIComponent(item.slug)}">Показать на карте</a>` : ""}<button id="favBtn" class="btn" disabled>☆ В избранное</button><div class="sources"><h2>Источники и литература</h2>${item.sources.length ? `<ol>${item.sources.map((s) => `<li><a class="text-link" target="_blank" rel="noopener noreferrer" href="${safeUrl(s.url)}">${escapeHtml(s.title)}</a><div class="meta">${escapeHtml([s.author, s.publisher, s.year].filter(Boolean).join(" · "))}</div></li>`).join("")}</ol>` : "<p>Источники для этой записи ещё не опубликованы.</p>"}</div></article><aside>${image(item, "detail-cover", true)}${imageCredit(item)}</aside></div>${Object.entries(
    item.related,
  )
    .filter(([, items]) => items.length)
    .map(
      ([target, items]) =>
        `<section class="section"><h2>Связанные материалы: ${typeLabel(target)}</h2><div class="grid">${items.map((i) => card(i, target)).join("")}</div></section>`,
    )
    .join("")}`;
  let saved = false;
  const milestones = [
    ["Начало периода", item.start_year],
    ["Конец периода", item.end_year],
    ["Рождение", item.birth_year],
    ["Смерть", item.death_year],
    ["Начало правления", item.reign_start],
    ["Конец правления", item.reign_end],
  ].filter(([, value]) => value != null);
  if (milestones.length)
    host
      .querySelector(".sources")
      .insertAdjacentHTML(
        "beforebegin",
        `<section class="detail-dates"><h2>Даты материала</h2><ol class="detail-milestones">${milestones.map(([label, value]) => `<li><strong>${escapeHtml(year(value))}</strong><span>${label}</span></li>`).join("")}</ol>${item.reign_label ? `<p class="meta">${escapeHtml(item.reign_label)}</p>` : ""}</section>`,
      );
  if (sections) {
    const article = host.querySelector("article");
    const sourceBlock = article.querySelector(".sources");
    sourceBlock.insertAdjacentHTML("beforebegin", sections);
    if (item.coordinates_note)
      sourceBlock.insertAdjacentHTML(
        "beforebegin",
        `<p>${escapeHtml(item.coordinates_note)}</p>`,
      );
  }
  if (token())
    try {
      const favorites = await request("/favorites");
      saved = favorites.some(
        (f) => f.item_type === type && f.item_id === item.id,
      );
      await request("/views", {
        method: "POST",
        body: JSON.stringify({ itemType: type, itemId: item.id }),
      });
    } catch {}
  const button = document.querySelector("#favBtn"),
    update = () => {
      button.setAttribute("aria-pressed", String(saved));
      button.textContent = saved ? "★ Удалить из избранного" : "☆ В избранное";
    };
  update();
  button.disabled = false;
  button.onclick = async () => {
    if (!token()) {
      toast("Войдите, чтобы сохранять материалы.");
      return;
    }
    try {
      button.disabled = true;
      await request(saved ? `/favorites/${type}/${item.id}` : "/favorites", {
        method: saved ? "DELETE" : "POST",
        ...(saved
          ? {}
          : { body: JSON.stringify({ itemType: type, itemId: item.id }) }),
      });
      saved = !saved;
      toast(
        saved
          ? "Материал добавлен в избранное."
          : "Материал удалён из избранного.",
      );
      update();
    } catch (e) {
      toast(e.message);
    } finally {
      button.disabled = false;
    }
  };
}
load().catch((e) => {
  if ([400, 404].includes(e.status)) {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.append(robots);
  }
  fail(host, e);
});
