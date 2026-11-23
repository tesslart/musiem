import { imageDimensions } from "../assets/images/dimensions.js";
export function toast(text) {
  const el = document.querySelector("#toast");
  if (!el) return;
  clearTimeout(el.dismissTimer);
  el.replaceChildren();
  const message = document.createElement("span");
  message.textContent = text;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "toast-close";
  close.textContent = "×";
  close.setAttribute("aria-label", "Закрыть уведомление");
  close.onclick = () => el.classList.remove("show");
  el.append(message, close);
  el.classList.add("show");
  el.dismissTimer = setTimeout(() => el.classList.remove("show"), 4500);
}
export function escapeHtml(value = "") {
  return String(value ?? "").replace(
    /[&<>'"]/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#039;",
        '"': "&quot;",
      })[c],
  );
}
export function safeUrl(value, fallback = "#") {
  if (typeof value !== "string") return fallback;
  if (
    value.length < 1000000 &&
    /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(value)
  )
    return value;
  if (/^\/(?!\/)[a-zA-Z0-9_./?=&%-]+$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol)) return escapeHtml(url.href);
  } catch {}
  return fallback;
}
export function detailLink(type, slug) {
  return `/detail.html?type=${encodeURIComponent(type)}&slug=${encodeURIComponent(slug)}`;
}
export function typeLabel(t) {
  return (
    {
      eras: "Эпоха",
      persons: "Личность",
      events: "Событие",
      exhibits: "Экспонат",
      locations: "Место",
      routes: "Маршрут",
    }[t] || t
  );
}
export function year(value) {
  return value < 0 ? `${Math.abs(value)} до н. э.` : String(value);
}
export function period(item) {
  return (
    item.reign_label ||
    item.year_label ||
    [item.start_year, item.end_year]
      .filter((v) => v != null)
      .map(year)
      .join(" — ") ||
    [item.birth_year, item.death_year]
      .filter((v) => v != null)
      .map(year)
      .join(" — ")
  );
}
export function card(item, type) {
  return `<article class="card"><a href="${detailLink(type, item.slug)}" tabindex="-1">${image(item)}</a><div class="card-body"><span class="badge">${escapeHtml(item.category || typeLabel(type))}</span><h3><a href="${detailLink(type, item.slug)}">${escapeHtml(item.title || item.name)}</a></h3><div class="meta">${escapeHtml(period(item))}</div><p>${escapeHtml(item.summary || "")}</p>${imageCredit(item)}<a class="text-link" href="${detailLink(type, item.slug)}">Исследовать →</a></div></article>`;
}
export const imageFallback = "/assets/images/hero/museum-fallback.webp";
export const fallbackImage = {
  image_alt:
    "Музейная реконструкция «Золотого человека» (резервное изображение)",
  image_caption:
    "Резервное изображение: музейная реконструкция «Золотого человека».",
  image_note: "Реконструкция костюма по материалам Иссыкского кургана.",
  image_source:
    "https://commons.wikimedia.org/wiki/File:Golden_Man,_Almaty_Central_State_Museum_of_Kazakhstan.jpg",
  image_author: "Nurken",
  image_license: "CC BY-SA 4.0",
  image_license_url: "https://creativecommons.org/licenses/by-sa/4.0/",
};
export function image(item, className = "", eager = false) {
  const url = safeUrl(item.image_url, imageFallback);
  if (
    /\/images\/(persons|khans)\//.test(url) ||
    /(coin|map|letter|portrait|genealogy|stamp|inscription|newspaper)/.test(url)
  )
    className += " image-contain";
  const dimensions = imageDimensions[url];
  const responsive =
    dimensions && dimensions.thumbnailWidth < dimensions.width
      ? ` srcset="${url.replace(".webp", "-480.webp")} ${dimensions.thumbnailWidth}w, ${url} ${dimensions.width}w" sizes="${className.includes("detail-cover") ? "(max-width:768px) 100vw, 600px" : "(max-width:768px) 100vw, 420px"}"`
      : "";
  const size = dimensions
    ? ` width="${dimensions.width}" height="${dimensions.height}"`
    : "";
  return `<img data-museum-image class="${escapeHtml(className)}" loading="${eager ? "eager" : "lazy"}" decoding="async" src="${url}"${size}${responsive} alt="${escapeHtml(item.image_alt || item.image_caption || `Иллюстрация: ${item.title || item.name || "история Казахстана"}`)}">`;
}
export function imageCredit(item) {
  if (!item.image_url || safeUrl(item.image_url, "") === "")
    item = fallbackImage;
  if (!item.image_caption && !item.image_note && !item.image_source) return "";
  return `<p class="image-credit meta">${escapeHtml(item.image_caption || "")}${item.image_note ? `<br>${escapeHtml(item.image_note)}` : ""}${item.image_source ? `<br><a href="${safeUrl(item.image_source)}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a> · ${escapeHtml(item.image_author || "")} · <a href="${safeUrl(item.image_license_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.image_license || "")}</a> · уменьшено, WebP` : ""}</p>`;
}
export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}
export function loading(host, kind = "cards") {
  host.innerHTML =
    `<div class="skeleton skeleton-${kind}" aria-label="Загрузка"><div class="skeleton-media"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div></div>`.repeat(
      kind === "search" ? 2 : 3,
    );
  host.setAttribute("aria-busy", "true");
}
export function fail(host, error) {
  host.removeAttribute("aria-busy");
  host.innerHTML = `<div class="empty" role="alert">${escapeHtml(error.message)}</div>`;
}
export function date(value) {
  return new Date(value).toLocaleDateString("ru-RU");
}
