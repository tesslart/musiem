import { localRequest } from "./local-store.js";
export function token() {
  return localStorage.getItem("qh_token");
}
export async function request(path, options = {}) {
  const button =
    options.method && options.method !== "GET"
      ? document.activeElement?.closest("button")
      : null;
  const disabled = button?.disabled;
  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  }
  try {
    return await localRequest(path, options);
  } finally {
    if (button) {
      button.disabled = disabled;
      button.removeAttribute("aria-busy");
    }
  }
}
export const api = {
  list: (type, params = "") =>
    request(`/content/${type}${params ? "?" + params : ""}`),
  one: (type, slug) => request(`/content/${type}/${slug}`),
  search: (q) => request(`/search?q=${encodeURIComponent(q)}`),
  timeline: () => request("/timeline"),
  quiz: () => request("/quiz"),
  submitQuiz: (answers) =>
    request("/quiz/submit", {
      method: "POST",
      body: JSON.stringify({ answers }),
    }),
};
