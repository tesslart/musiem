import { request, token } from "./api.js";
import {
  escapeHtml,
  detailLink,
  toast,
  fail,
  image,
  imageCredit,
} from "./ui.js";
import { refreshAuth } from "./auth.js";
refreshAuth();
const host = document.querySelector("#routes");
async function init() {
  const slug = new URLSearchParams(location.search).get("slug");
  if (!slug) {
    const rows = await request("/routes");
    host.innerHTML = rows
      .map(
        (r) =>
          `<article class="panel route-card">${image(r, "route-image")}<span class="badge">${r.point_count} точки</span><h2><a href="/routes.html?slug=${encodeURIComponent(r.slug)}">${escapeHtml(r.title)}</a></h2><p>${escapeHtml(r.summary)}</p>${imageCredit(r)}<a class="text-link" href="/routes.html?slug=${encodeURIComponent(r.slug)}">Начать путешествие →</a></article>`,
      )
      .join("");
    return;
  }
  const route = await request(`/routes/${encodeURIComponent(slug)}`);
  host.classList.remove("grid");
  host.innerHTML = `<a class="text-link" href="/routes.html">← Все маршруты</a><h2>${escapeHtml(route.title)}</h2>${image(route, "detail-cover", true)}${imageCredit(route)}<p>${escapeHtml(route.description)}</p><button id="saveRoute" class="btn primary">Сохранить маршрут</button><ol class="route-points">${route.points.map((p) => `<li class="panel">${image(p, "route-image")}${imageCredit(p)}<h3>${escapeHtml(p.title)}</h3><p>${escapeHtml(p.summary)}</p><a class="text-link" href="${detailLink("locations", p.slug)}">Открыть материал →</a>${p.latitude != null && p.longitude != null ? ` <a class="btn" href="/map.html?place=${encodeURIComponent(p.slug)}">На карте</a>` : ""}</li>`).join("")}</ol>`;
  document.querySelector("#saveRoute").onclick = async () => {
    if (!token()) {
      toast("Войдите для сохранения маршрута.");
      return;
    }
    try {
      await request(`/routes/${route.id}/save`, { method: "POST" });
      toast("Маршрут сохранён в профиле.");
    } catch (e) {
      toast(e.message);
    }
  };
}
init().catch((e) => fail(host, e));
