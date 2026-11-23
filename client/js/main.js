import { api, request } from "./api.js";
import {
  card,
  escapeHtml,
  detailLink,
  fail,
  image,
  imageCredit,
  loading,
} from "./ui.js";
import { refreshAuth } from "./auth.js";
refreshAuth();
async function home() {
  for (const id of [
    "featured",
    "homeKhans",
    "homePersons",
    "daily",
    "homeRoutes",
  ]) {
    const host = document.getElementById(id);
    if (host) loading(host);
  }
  const [stats, eras, khans, persons, daily, routes, popular] =
    await Promise.all([
      request("/stats"),
      api.list("eras", "limit=6"),
      api.list("persons", "khans=true&limit=3"),
      api.list("persons", "limit=3&excludeKhans=true"),
      request("/daily"),
      request("/routes"),
      request("/popular"),
    ]);
  for (const [id, key] of [
    ["statEras", "eras"],
    ["statPersons", "persons"],
    ["statEvents", "events"],
    ["statExhibits", "exhibits"],
  ])
    document.getElementById(id).textContent = stats[key];
  document.querySelector("#featured").innerHTML = eras
    .map((i) => card(i, "eras"))
    .join("");
  document.querySelector("#homeKhans").innerHTML = khans
    .map((i) => card(i, "persons"))
    .join("");
  document.querySelector("#homePersons").innerHTML = persons
    .map((i) => card(i, "persons"))
    .join("");
  // Daily discovery is a rotating editorial selection, not a claim of anniversary.
  document.querySelector("#daily").innerHTML = Object.entries(daily)
    .filter(([, item]) => item)
    .map(([type, item]) => card(item, type))
    .join("");
  document.querySelector("#homeRoutes").innerHTML = routes
    .map(
      (r) =>
        `<article class="panel route-card">${image(r, "route-image")}<span class="badge">${r.point_count} точки</span><h3><a href="/routes.html?slug=${encodeURIComponent(r.slug)}">${escapeHtml(r.title)}</a></h3><p>${escapeHtml(r.summary)}</p>${imageCredit(r)}<a class="text-link" href="/routes.html?slug=${encodeURIComponent(r.slug)}">Открыть маршрут →</a></article>`,
    )
    .join("");
  document.querySelector("#popular").innerHTML = popular.length
    ? popular
        .map(
          (i) =>
            `<a class="panel" href="${detailLink(i.type, i.slug)}"><strong>${escapeHtml(i.title)}</strong><div class="meta">${i.views} просмотров</div></a>`,
        )
        .join("")
    : '<p class="muted">Открывайте материалы — здесь появятся самые изучаемые страницы музея.</p>';
}
home().catch((e) => fail(document.querySelector("#featured"), e));
