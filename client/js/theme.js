const saved = localStorage.getItem("qh_theme") || "dark";
document.documentElement.dataset.theme = saved;
document.querySelector("#themeToggle")?.addEventListener("click", () => {
  const next =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("qh_theme", next);
});
