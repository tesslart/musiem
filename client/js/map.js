import { api } from "./api.js";
import {
  escapeHtml,
  detailLink,
  safeUrl,
  debounce,
  fail,
  image,
  imageCredit,
} from "./ui.js";
import { buildFilters, initialOffset, syncFiltersToUrl } from "./filters.js";
import { refreshAuth } from "./auth.js";
refreshAuth();
let map,
  markers,
  readFilters,
  sequence = 0,
  offset = 0;
const list = document.querySelector("#mapPlaces"),
  form = document.querySelector("#mapFilters");
async function load() {
  const current = ++sequence;
  const query = readFilters();
  syncFiltersToUrl(form, offset, 24);
  query.set("limit", 100);
  query.set("offset", 0);
  const allPlaces = await api.list("locations", query.toString());
  if (current !== sequence) return;
  const places = allPlaces.slice(offset, offset + 24);
  markers?.clearLayers();
  list.innerHTML =
    places
      .map(
        (i) =>
          `<article class="panel">${image(i, "route-image")}${imageCredit(i)}<span class="badge">${escapeHtml(i.category)}</span><h3><a href="${detailLink("locations", i.slug)}">${escapeHtml(i.title)}</a></h3><p>${escapeHtml(i.summary)}</p><p class="meta">${escapeHtml(i.region)}</p><button class="btn" data-place="${i.id}">Показать на карте</button> <a class="text-link" href="${detailLink("locations", i.slug)}">Подробнее →</a></article>`,
      )
      .join("") || '<div class="empty">Места не найдены.</div>';
  const placeMarkers = new Map();
  for (const place of allPlaces)
    if (map && place.latitude !== null && place.longitude !== null) {
      const marker = L.marker(
        [Number(place.latitude), Number(place.longitude)],
        {
          title: place.title,
          icon: L.divIcon({
            className: "museum-marker",
            html: "<span></span>",
            iconSize: [26, 30],
            iconAnchor: [13, 27],
            popupAnchor: [0, -24],
          }),
        },
      )
        .addTo(markers)
        .bindPopup(
          `${image(place, "popup-image")}${imageCredit(place)}<strong>${escapeHtml(place.title)}</strong><p>${escapeHtml(place.summary)}</p><a href="${detailLink("locations", place.slug)}">История и источники →</a>`,
        );
      marker.getElement()?.setAttribute("aria-label", place.title);
      placeMarkers.set(place.id, marker);
      if (new URLSearchParams(location.search).get("place") === place.slug) {
        map.flyTo(marker.getLatLng(), 10, {
          animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
          duration: 0.7,
        });
        marker.openPopup();
      }
    }
  list.querySelectorAll("[data-place]").forEach((b) => {
    b.disabled = !map || !placeMarkers.has(b.dataset.place);
    if (!placeMarkers.has(b.dataset.place))
      b.textContent = "Точные координаты не указаны";
    b.onclick = () => {
      const marker = placeMarkers.get(b.dataset.place);
      map.setView(marker.getLatLng(), 10);
      marker.openPopup();
      document
        .querySelector("#historyMap")
        .scrollIntoView({ behavior: "smooth", block: "center" });
    };
  });
  document.querySelector("#previous").disabled = offset === 0;
  document.querySelector("#next").disabled = offset + 24 >= allPlaces.length;
  document.querySelector("#pageNumber").textContent =
    `Страница ${offset / 24 + 1}`;
}
async function init() {
  readFilters = await buildFilters(form, "locations");
  offset = initialOffset(24);
  form.onsubmit = (e) => e.preventDefault();
  if (window.L) {
    map = L.map("historyMap").setView([48, 67], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    markers = L.layerGroup().addTo(map);
  } else
    document.querySelector("#historyMap").innerHTML =
      '<div class="empty">Подложка карты недоступна. Все места и их описания доступны ниже.</div>';
  form.addEventListener(
    "input",
    debounce(() => {
      offset = 0;
      load().catch((e) => fail(list, e));
    }),
  );
  document.querySelector("#previous").onclick = () => {
    offset -= 24;
    load().catch((e) => fail(list, e));
  };
  document.querySelector("#next").onclick = () => {
    offset += 24;
    load().catch((e) => fail(list, e));
  };
  await load();
}
init().catch((e) => fail(list, e));
