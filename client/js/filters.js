import { request } from "./api.js";
import { escapeHtml } from "./ui.js";
export async function buildFilters(host, type, { khans = false } = {}) {
  const scope = new URLSearchParams({ type });
  if (khans) scope.set("khans", "true");
  const options = await request(`/options?${scope}`);
  const available = options.available || {};
  const select = (key, label, items) =>
    `<label>${label}<select class="field" name="${key}"><option value="">Все</option>${items.map((i) => `<option value="${escapeHtml(typeof i === "string" ? i : i.id)}">${escapeHtml(typeof i === "string" ? i : i.title)}</option>`).join("")}</select></label>`;
  host.innerHTML = `<label>Поиск<input class="field" name="q" placeholder="Название или ключевое слово"></label>`;
  if (type !== "eras")
    host.insertAdjacentHTML(
      "beforeend",
      select(
        "era",
        "Эпоха",
        options.eras.filter((era) =>
          (available.eras || []).includes(String(era.id)),
        ),
      ),
    );
  if (type === "persons" && !khans)
    host.insertAdjacentHTML(
      "beforeend",
      select("personCategory", "Тип личности", options.personCategories),
    );
  // options.eras is the list of eras itself, not categories of the eras page.
  if (type !== "eras" && options[type])
    host.insertAdjacentHTML(
      "beforeend",
      select("category", "Категория", options[type]),
    );
  if (type === "locations")
    host.insertAdjacentHTML(
      "beforeend",
      select("region", "Регион", options.regions),
    );
  if (["eras", "persons", "events"].includes(type))
    host.insertAdjacentHTML(
      "beforeend",
      select(
        "century",
        "Век",
        (available.centuries || []).map((century) => ({
          id: century,
          title: `${Math.abs(century)} ${century < 0 ? "до н. э." : "век"}`,
        })),
      ) +
        '<label>С года<input class="field" name="from" type="number" placeholder="Например, 1465"></label><label>По год<input class="field" name="to" type="number" placeholder="Например, 1847"></label>',
    );
  host.insertAdjacentHTML(
    "beforeend",
    '<button type="button" class="btn" data-reset-filters>Сбросить</button><p class="meta" data-filter-hint role="status" style="flex-basis:100%" hidden></p>',
  );
  const hint = host.querySelector("[data-filter-hint]");
  // On phones the panel is collapsed so results start on the first screen.
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "btn filters-toggle";
  toggle.setAttribute("aria-controls", host.id);
  toggle.setAttribute("aria-expanded", "false");
  toggle.textContent = "Фильтры";
  const setOpen = (open) => {
    host.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  toggle.onclick = () => setOpen(!host.classList.contains("is-open"));
  host.before(toggle);
  host.querySelector("[data-reset-filters]").onclick = () => {
    host.reset();
    host.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const initial = new URLSearchParams(location.search);
  for (const element of host.elements)
    if (element.name && initial.has(element.name))
      element.value = initial.get(element.name);
  return () => {
    const query = new URLSearchParams(
      [...new FormData(host)].filter(([, v]) => v !== ""),
    );
    const from = query.get("from"),
      to = query.get("to"),
      swapped = from !== null && to !== null && Number(from) > Number(to);
    const active = [...query.keys()].length;
    toggle.textContent = active ? `Фильтры · ${active}` : "Фильтры";
    if (swapped) setOpen(true);
    hint.hidden = !swapped;
    hint.textContent = swapped
      ? `Начальный год больше конечного, показан период ${to}–${from}.`
      : "";
    if (swapped) {
      query.set("from", to);
      query.set("to", from);
    }
    return query;
  };
}
export function initialOffset(size) {
  const page = Number(new URLSearchParams(location.search).get("page"));
  return Number.isInteger(page) && page > 1 ? (page - 1) * size : 0;
}
// Keeps filters in the address so Back, reload and shared links restore them.
export function syncFiltersToUrl(host, offset, size) {
  const url = new URL(location.href);
  for (const element of host.elements)
    if (element.name) url.searchParams.delete(element.name);
  for (const [key, value] of new FormData(host))
    if (value !== "") url.searchParams.set(key, value);
  const page = Math.floor(offset / size) + 1;
  if (page > 1) url.searchParams.set("page", page);
  else url.searchParams.delete("page");
  history.replaceState(null, "", url);
}
