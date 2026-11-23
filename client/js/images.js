import { image, imageCredit, fail } from "./ui.js";
const host = document.querySelector("#imageSources");
document.title = "Источники изображений — Qazaq History";
document.querySelector("#imageSourcesTitle").textContent =
  "Источники изображений";
document.querySelector("#imageSourcesIntro").textContent =
  "Фотографии, музейные реконструкции и исторические документы из Wikimedia Commons. Сохранены авторство и исходные лицензии. Файлы уменьшены и преобразованы в WebP; содержание не изменено.";
async function load() {
  const response = await fetch("/assets/images/attributions.json");
  if (!response.ok) throw Error("Не удалось загрузить источники изображений.");
  const assets = await response.json();
  host.innerHTML = assets
    .map(
      (asset) =>
        `<article class="card">${image(asset)}<div class="card-body">${imageCredit(asset)}</div></article>`,
    )
    .join("");
}
load().catch((error) => fail(host, error));
