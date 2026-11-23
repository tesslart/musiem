import { api } from "./api.js";
import { card, debounce, loading, fail } from "./ui.js";
import { buildFilters, initialOffset, syncFiltersToUrl } from "./filters.js";
import { refreshAuth } from "./auth.js";
refreshAuth();
const params = new URLSearchParams(location.search),
  khans = document.body.dataset.khans === "true",
  type = khans ? "persons" : params.get("type") || "eras";
document.querySelector("#catalogTitle").textContent = khans
  ? "Ханы Казахского ханства"
  : {
      eras: "Исторические эпохи",
      persons: "Исторические личности",
      events: "Исторические события",
      exhibits: "Музейная коллекция",
      locations: "Исторические места",
    }[type] || "Каталог";
const grid = document.querySelector("#catalogGrid"),
  form = document.querySelector("#catalogFilters");
let offset = 0,
  readFilters,
  version = 0;
async function load() {
  const current = ++version;
  loading(grid);
  try {
    const query = readFilters();
    syncFiltersToUrl(form, offset, 12);
    query.set("limit", 13);
    query.set("offset", offset);
    if (khans) query.set("khans", "true");
    if (type === "persons") query.set("sort", "chronology");
    const found = await api.list(type, query.toString());
    if (current !== version) return;
    const items = found.slice(0, 12);
    grid.removeAttribute("aria-busy");
    grid.innerHTML = items.length
      ? items.map((item) => card(item, type)).join("")
      : '<div class="empty">Материалы не найдены. Попробуйте изменить фильтры.</div>';
    document.querySelector("#previous").disabled = offset === 0;
    document.querySelector("#next").disabled = found.length <= 12;
    document.querySelector("#pageNumber").textContent =
      `Страница ${offset / 12 + 1}`;
  } catch (e) {
    if (current === version) fail(grid, e);
  }
}
async function init() {
  loading(grid);
  readFilters = await buildFilters(form, type, { khans });
  offset = initialOffset(12);
  form.onsubmit = (e) => e.preventDefault();
  const change = debounce(() => {
    offset = 0;
    load();
  });
  form.addEventListener("input", change);
  document.querySelector("#previous").onclick = () => {
    offset = Math.max(0, offset - 12);
    load();
  };
  document.querySelector("#next").onclick = () => {
    offset += 12;
    load();
  };
  await load();
}
init().catch((e) => fail(grid, e));
