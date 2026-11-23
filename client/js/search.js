import { api } from "./api.js";
import { debounce, escapeHtml, typeLabel, detailLink, loading } from "./ui.js";
import { closeDialog } from "./motion.js";
export function setupSearch() {
  if (document.querySelector("#searchDialog")) return;
  const existing = document.querySelector("#globalSearch");
  const dialog = document.createElement("dialog");
  dialog.id = "searchDialog";
  dialog.className = "search-dialog";
  dialog.setAttribute("aria-labelledby", "searchDialogTitle");
  dialog.innerHTML =
    '<div class="search-dialog-head"><h2 id="searchDialogTitle">Поиск по музею</h2><button class="btn" type="button" data-close-search aria-label="Закрыть поиск">×</button></div><label class="sr-only" for="globalSearch">Поиск по музею</label><input id="globalSearch" class="field" placeholder="Хан, эпоха, событие или место…" autocomplete="off"><div id="searchResults" class="search-results" aria-live="polite"></div><p class="search-hint">↑ ↓ — выбрать · Enter — открыть · Esc — закрыть · Ctrl / ⌘ K — поиск</p>';
  if (existing) {
    const host = existing.closest(".searchbox");
    if (host) {
      host.replaceChildren();
      const launch = document.createElement("button");
      launch.type = "button";
      launch.className = "field search-launcher";
      launch.textContent = "Найти в музее…  ⌕";
      launch.onclick = () => open();
      host.append(launch);
    }
  }
  document.body.append(dialog);
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "btn";
  trigger.textContent = "⌕";
  trigger.setAttribute("aria-label", "Поиск по музею");
  document.querySelector(".nav-actions")?.prepend(trigger);
  const input = dialog.querySelector("#globalSearch");
  function open() {
    if (!dialog.open) dialog.showModal();
    input.focus();
  }
  trigger.onclick = open;
  dialog.querySelector("[data-close-search]").onclick = () =>
    closeDialog(dialog);
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      open();
    }
  });
  bindSearch();
}
export function bindSearch() {
  const input = document.querySelector("#globalSearch"),
    box = document.querySelector("#searchResults");
  if (!input || !box || input.dataset.bound) return;
  input.dataset.bound = "true";
  let sequence = 0;
  input.addEventListener("input", () => {
    sequence++;
    if (input.value.trim().length >= 2) {
      box.classList.add("active");
      loading(box, "search");
    } else {
      box.innerHTML = "";
      box.classList.remove("active");
    }
  });
  input.addEventListener(
    "input",
    debounce(async () => {
      const q = input.value.trim(),
        current = sequence;
      if (q.length < 2) return;
      try {
        const items = await api.search(q);
        if (current !== sequence) return;
        const types = [...new Set(items.map((i) => i.type))];
        box.innerHTML = items.length
          ? types
              .map(
                (type) =>
                  `<h3 class="search-group">${typeLabel(type)}</h3>${items
                    .filter((i) => i.type === type)
                    .map(
                      (i) =>
                        `<a class="search-item" href="${detailLink(type, i.slug)}"><strong>${escapeHtml(i.title)}</strong><div class="meta">${escapeHtml(i.summary.slice(0, 100))}</div></a>`,
                    )
                    .join("")}`,
              )
              .join("")
          : '<div class="empty"><strong>Ничего не найдено</strong><p>Попробуйте другое имя, место или эпоху.</p></div>';
        box.removeAttribute("aria-busy");
      } catch (e) {
        if (current === sequence) {
          box.textContent = e.message;
          box.removeAttribute("aria-busy");
        }
      }
    }, 250),
  );
  document.querySelector("#searchDialog")?.addEventListener("keydown", (e) => {
    const links = [...box.querySelectorAll("a")];
    const index = links.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next =
        e.key === "ArrowDown"
          ? Math.min(index + 1, links.length - 1)
          : Math.max(index - 1, 0);
      links[next]?.focus();
    }
    if (e.key === "Home" && index >= 0) {
      e.preventDefault();
      links[0]?.focus();
    }
  });
}
