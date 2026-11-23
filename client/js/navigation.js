import { fallbackImage, imageCredit, imageFallback } from "./ui.js";
import { closeDialog } from "./motion.js";
const nav = document.querySelector(".nav-links");
if (document.querySelector(".hero")) document.body.classList.add("page-home");
// Capture errors from dynamically inserted cards as well as static images.
document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || img.src.endsWith(imageFallback))
      return;
    if (img.className.includes("leaflet-")) return;
    img.dataset.fallbackApplied = "true";
    img.removeAttribute("srcset");
    img.src = imageFallback;
    img.alt = fallbackImage.image_alt;
    const credit = img
      .closest(".card, .timeline-item, .panel, aside")
      ?.querySelector(".image-credit");
    if (credit) credit.outerHTML = imageCredit(fallbackImage);
  },
  true,
);
const button = document.querySelector("#menuToggle");
const footer = document.querySelector(".footer-inner");
if (footer) {
  const credits = document.createElement("a");
  credits.href = "/images.html";
  credits.textContent = "Источники изображений";
  footer.append(credits);
}
const overlay = document.createElement("div");
overlay.className = "menu-overlay";
overlay.hidden = true;
document.body.append(overlay);
const closeButton = document.createElement("button");
closeButton.type = "button";
closeButton.className = "btn menu-close";
closeButton.setAttribute("aria-label", "Закрыть меню");
closeButton.textContent = "×";
nav?.prepend(closeButton);
nav
  ?.querySelectorAll("a")
  .forEach((a, i) => a.style.setProperty("--menu-order", i));
const mobileViewport = window.matchMedia("(max-width: 1200px)");
function closeMenu() {
  nav?.classList.remove("open");
  overlay.hidden = true;
  document.body.classList.remove("menu-open");
  button?.setAttribute("aria-expanded", "false");
}
mobileViewport.addEventListener("change", closeMenu);
overlay.onclick = closeMenu;
closeButton.onclick = () => {
  closeMenu();
  button?.focus();
};
button?.addEventListener("click", () => {
  if (!mobileViewport.matches) return;
  const open = button.getAttribute("aria-expanded") !== "true";
  button.setAttribute("aria-expanded", String(open));
  nav.classList.toggle("open", open);
  overlay.hidden = !open;
  document.body.classList.toggle("menu-open", open);
  if (open) closeButton.focus();
});
nav?.addEventListener("click", (e) => {
  if (e.target.closest("a")) closeMenu();
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".site-header")) closeMenu();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Tab" && button?.getAttribute("aria-expanded") === "true") {
    const items = [...nav.querySelectorAll("button,a")],
      first = items[0],
      last = items.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
  if (e.key === "Escape") {
    if (button?.getAttribute("aria-expanded") === "true") {
      closeMenu();
      button.focus();
    }
  }
});
for (const link of nav?.querySelectorAll("a") || []) {
  const url = new URL(link.href);
  if (
    url.pathname === location.pathname &&
    (!url.search || url.search === location.search)
  )
    link.setAttribute("aria-current", "page");
}

const { setupSearch } = await import("./search.js");
setupSearch();
const notification = sessionStorage.getItem("qh_notice");
if (notification) {
  sessionStorage.removeItem("qh_notice");
  const { toast } = await import("./ui.js");
  toast(notification);
}
