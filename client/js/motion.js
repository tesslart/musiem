const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const selectors =
  ".card,.route-card,.section-head,.page-hero,.museum-stats,.timeline-item,#detail article section,#detail .sources,#profile .panel,.stat";
const observer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries)
      if (entry.isIntersecting) {
        const el = entry.target;
        el.classList.remove("motion-pending");
        el.classList.add("motion-visible");
        observer.unobserve(el);
        if (el.classList.contains("timeline-item")) {
          document
            .querySelector(".timeline-item.is-current")
            ?.classList.remove("is-current");
          el.classList.add("is-current");
        }
        if (el.matches(".museum-stats,.stat")) animateNumbers(el);
      }
  },
  { threshold: 0.08 },
);
function animateNumbers(host) {
  for (const el of host.querySelectorAll('strong[id^="stat"]')) {
    if (el.dataset.counted || !/^\d+$/.test(el.textContent)) continue;
    el.dataset.counted = "true";
    const value = Number(el.textContent);
    if (reduced.matches) continue;
    const start = performance.now();
    function frame(now) {
      const t = reduced.matches ? 1 : Math.min(1, (now - start) / 950);
      el.textContent = Math.round(value * (1 - (1 - t) ** 3));
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
}
function prepare(root) {
  if (!(root instanceof Element) && root !== document) return;
  const emptyRows = [
    ...(root.matches?.(".empty") ? [root] : []),
    ...root.querySelectorAll(".empty"),
  ];
  for (const empty of emptyRows) {
    if (empty.children.length) continue;
    const title = document.createElement("strong");
    title.textContent = empty.textContent;
    const description = document.createElement("p");
    description.textContent =
      empty.getAttribute("role") === "alert"
        ? "Попробуйте обновить страницу или повторить действие."
        : "Попробуйте другое название или измените фильтры.";
    empty.replaceChildren(title, description);
  }
  const rows = [
    ...(root.matches?.(selectors) ? [root] : []),
    ...root.querySelectorAll(selectors),
  ];
  for (const el of rows) {
    if (el.dataset.motionReady) continue;
    el.dataset.motionReady = "true";
    const index = Array.from(el.parentElement.children).indexOf(el);
    el.style.setProperty(
      "--reveal-delay",
      `${Math.min((index % 3) * 70, 140)}ms`,
    );
    if (reduced.matches) {
      animateNumbers(el);
      continue;
    }
    el.classList.add("motion-pending");
    observer.observe(el);
  }
  for (const img of root.querySelectorAll("img[data-museum-image]"))
    if (img.complete && img.naturalWidth) img.classList.add("image-ready");
}
document.addEventListener(
  "load",
  (event) => {
    if (event.target instanceof HTMLImageElement)
      event.target.classList.add("image-ready");
  },
  true,
);
prepare(document);
new MutationObserver((records) => {
  for (const record of records) {
    if (
      record.target instanceof Element &&
      record.target.getAttribute("aria-busy") === "true" &&
      !record.target.querySelector(".skeleton")
    )
      record.target.removeAttribute("aria-busy");
    for (const node of record.addedNodes) prepare(node);
    if (
      record.target instanceof Element &&
      record.target.matches('strong[id^="stat"]')
    ) {
      const stats = record.target.closest(".museum-stats");
      if (stats && !stats.dataset.countObserved) {
        stats.dataset.countObserved = "true";
        observer.observe(stats);
      }
    }
  }
}).observe(document.body, { childList: true, subtree: true });
let scheduled = false;
function scrollFrame() {
  scheduled = false;
  document.body.classList.toggle("header-scrolled", scrollY > 24);
  const hero = document.querySelector(".hero");
  if (hero && !reduced.matches && innerWidth > 768)
    hero.style.setProperty(
      "--hero-offset",
      `${Math.min(scrollY * 0.035, 22)}px`,
    );
  const timeline = document.querySelector(".timeline");
  if (timeline) {
    let closest = null,
      distance = Infinity;
    for (const item of timeline.querySelectorAll(".timeline-item")) {
      const next = Math.abs(
        item.getBoundingClientRect().top - innerHeight * 0.4,
      );
      if (next < distance) {
        closest = item;
        distance = next;
      }
    }
    if (closest && !closest.classList.contains("is-current")) {
      timeline.querySelector(".is-current")?.classList.remove("is-current");
      closest.classList.add("is-current");
    }
    const rect = timeline.getBoundingClientRect();
    timeline.style.setProperty(
      "--timeline-progress",
      String(
        Math.max(
          0.05,
          Math.min(1, (innerHeight * 0.65 - rect.top) / rect.height),
        ),
      ),
    );
  }
}
addEventListener(
  "scroll",
  () => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(scrollFrame);
    }
  },
  { passive: true },
);
scrollFrame();
reduced.addEventListener("change", () => {
  if (reduced.matches) {
    document
      .querySelectorAll(".motion-pending")
      .forEach((el) => el.classList.remove("motion-pending"));
    observer.disconnect();
  }
});
document.addEventListener("click", (event) => {
  const a = event.target.closest("a[href]");
  if (
    !a ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey ||
    a.target ||
    a.download
  )
    return;
  const url = new URL(a.href);
  if (
    url.origin === location.origin &&
    url.pathname !== location.pathname &&
    document.startViewTransition &&
    !reduced.matches
  )
    document.documentElement.classList.add("page-leaving");
});
// Dialog dismissal preserves keyboard semantics and never confirms destructive actions.
document.addEventListener("click", (event) => {
  const dialog = event.target;
  if (dialog instanceof HTMLDialogElement) {
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      closeDialog(dialog);
  }
});
export function closeDialog(dialog) {
  if (reduced.matches) {
    dialog.close();
    return;
  }
  dialog.classList.add("is-closing");
  setTimeout(() => {
    dialog.close();
    dialog.classList.remove("is-closing");
  }, 160);
}
document.addEventListener(
  "cancel",
  (event) => {
    if (event.target instanceof HTMLDialogElement) {
      event.preventDefault();
      closeDialog(event.target);
    }
  },
  true,
);
document.addEventListener(
  "submit",
  (event) => {
    if (event.target.matches('form[method="dialog"]')) {
      event.preventDefault();
      const dialog = event.target.closest("dialog");
      if (dialog) closeDialog(dialog);
    }
  },
  true,
);
