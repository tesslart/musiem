import { request, token } from "./api.js";
import { toast } from "./ui.js";
import { resetLocalData } from "./local-store.js";
export async function refreshAuth() {
  const link = document.querySelector("#accountLink");
  if (!link) return;
  if (!token()) {
    link.textContent = "Войти";
    link.href = "/login.html";
    return;
  }
  try {
    const me = await request("/auth/me");
    link.textContent = me.role === "ADMIN" ? "Админка" : me.name;
    link.href = me.role === "ADMIN" ? "/admin.html" : "/profile.html";
  } catch (_) {
    localStorage.removeItem("qh_token");
    link.textContent = "Войти";
    link.href = "/login.html";
  }
}
export function bindLogin() {
  document.querySelectorAll("[data-demo-role]").forEach((button) => {
    button.onclick = async () => {
      try {
        const result = await request("/auth/demo", {
          method: "POST",
          body: JSON.stringify({ role: button.dataset.demoRole }),
        });
        localStorage.setItem("qh_token", result.token);
        location.href =
          result.user.role === "ADMIN" ? "/admin.html" : "/profile.html";
      } catch (error) {
        toast(error.message);
      }
    };
  });
  document.querySelector("#resetSchoolData")?.addEventListener("click", () => {
    if (
      !confirm(
        "Удалить учебные профили, прогресс и изменения материалов только из этого браузера? Исходные файлы останутся без изменений.",
      )
    )
      return;
    resetLocalData();
    location.reload();
  });
  const form = document.querySelector("#loginForm");
  if (!form) return;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    try {
      const result = await request("/auth/login", {
        method: "POST",
        body: JSON.stringify(data),
      });
      localStorage.setItem("qh_token", result.token);
      sessionStorage.setItem("qh_notice", "Вы вошли в музей.");
      location.href =
        result.user.role === "ADMIN" ? "/admin.html" : "/index.html";
    } catch (err) {
      toast(err.message);
    }
  });
  document
    .querySelector("#registerForm")
    ?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.currentTarget));
      try {
        const result = await request("/auth/register", {
          method: "POST",
          body: JSON.stringify(data),
        });
        localStorage.setItem("qh_token", result.token);
        sessionStorage.setItem(
          "qh_notice",
          "Регистрация завершена. Добро пожаловать в музей!",
        );
        location.href = "/index.html";
      } catch (err) {
        toast(err.message);
      }
    });
}
export function logout() {
  localStorage.removeItem("qh_token");
  location.href = "/index.html";
}
