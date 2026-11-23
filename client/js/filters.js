import { request } from "./api.js";
import { escapeHtml } from "./ui.js";
export async function buildFilters(host, type, { khans = false } = {}) {
  const options = await request("/options");
  const select = (key, label, items) =>
    `<label>${label}<select class="field" name="${key}"><option value="">Все</option>${items.map((i) => `<option value="${escapeHtml(typeof i === "string" ? i : i.id)}">${escapeHtml(typeof i === "string" ? i : i.title)}</option>`).join("")}</select></label>`;
  host.innerHTML = `<label>Поиск<input class="field" name="q" placeholder="Название или ключевое слово"></label>`;
  if (type !== "eras")
    host.insertAdjacentHTML("beforeend", select("era", "Эпоха", options.eras));
  if (type === "persons" && !khans)
    host.insertAdjacentHTML(
      "beforeend",
      select("personCategory", "Тип личности", options.personCategories),
    );
  if (options[type])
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
        Array.from({ length: 26 }, (_, i) => ({
          id: i - 4 || 1,
          title: `${Math.abs(i - 4 || 1)} ${i < 4 ? "до н. э." : "век"}`,
        })).filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i),
      ) +
        '<label>С года<input class="field" name="from" type="number" placeholder="Например, 1465"></label><label>По год<input class="field" name="to" type="number" placeholder="Например, 1847"></label>',
    );
  const initial = new URLSearchParams(location.search);
  for (const element of host.elements)
    if (initial.has(element.name)) element.value = initial.get(element.name);
  return () =>
    new URLSearchParams([...new FormData(host)].filter(([, v]) => v !== ""));
}
