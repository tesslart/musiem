import { request } from "./api.js";
import {
  escapeHtml,
  detailLink,
  safeUrl,
  debounce,
  fail,
  loading,
  image,
  imageCredit,
} from "./ui.js";
import { buildFilters, initialOffset, syncFiltersToUrl } from "./filters.js";
import { refreshAuth } from "./auth.js";
refreshAuth();
const host = document.querySelector("#timeline"),
  form = document.querySelector("#timelineFilters");
let offset = 0,
  readFilters,
  sequence = 0;
async function load() {
  const current = ++sequence;
  loading(host, "timeline");
  try {
    const query = readFilters();
    syncFiltersToUrl(form, offset, 12);
    query.set("limit", 13);
    query.set("offset", offset);
    const found = await request(`/timeline?${query}`);
    if (current !== sequence) return;
    const items = found.slice(0, 12);
    host.removeAttribute("aria-busy");
    host.innerHTML =
      items
        .map(
          (i) =>
            `<article class="timeline-item">${image(i)}<div><span class="badge">${escapeHtml(i.year_label)}</span><p class="meta">${escapeHtml(i.era_title)} · ${escapeHtml(i.category)}</p><h2><a href="${detailLink("events", i.slug)}">${escapeHtml(i.title)}</a></h2><p>${escapeHtml(i.summary)}</p>${imageCredit(i)}<p>${i.persons.map((p) => `<a class="text-link" href="${detailLink("persons", p.slug)}">${escapeHtml(p.name)}</a>`).join(" · ")}</p><a class="text-link" href="${detailLink("events", i.slug)}">Открыть событие →</a></div></article>`,
        )
        .join("") || '<div class="empty">События не найдены.</div>';
    document.querySelector("#previous").disabled = offset === 0;
    document.querySelector("#next").disabled = found.length <= 12;
    document.querySelector("#pageNumber").textContent =
      `Страница ${offset / 12 + 1}`;
  } catch (e) {
    if (current === sequence) fail(host, e);
  }
}
async function init() {
  loading(host, "timeline");
  readFilters = await buildFilters(form, "events");
  offset = initialOffset(12);
  form.onsubmit = (e) => e.preventDefault();
  form.addEventListener(
    "input",
    debounce(() => {
      offset = 0;
      load();
    }),
  );
  document.querySelector("#previous").onclick = () => {
    offset -= 12;
    load();
  };
  document.querySelector("#next").onclick = () => {
    offset += 12;
    load();
  };
  await load();
}
init().catch((e) => fail(host, e));
