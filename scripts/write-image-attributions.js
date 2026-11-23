const fs = require("node:fs/promises");
const sharp = require("sharp");
async function main() {
  const manifest = JSON.parse(
    await fs.readFile("data/media/images.json", "utf8"),
  );
  const assets = Object.values(manifest.assets);
  const dimensions = {};
  for (const asset of assets) {
    const original = await sharp("client" + asset.image_url).metadata();
    const thumbnail = await sharp(
      "client" + asset.image_url.replace(".webp", "-480.webp"),
    ).metadata();
    dimensions[asset.image_url] = {
      width: original.width,
      height: original.height,
      thumbnailWidth: thumbnail.width,
    };
  }
  await fs.writeFile(
    "client/assets/images/dimensions.js",
    "// Actual dimensions; generated from the local WebP files.\nexport const imageDimensions = " +
      JSON.stringify(dimensions, null, 2) +
      ";\n",
  );
  await fs.writeFile(
    "client/assets/images/attributions.json",
    JSON.stringify(assets, null, 2) + "\n",
  );
  const lines = [
    "# Фотоматериалы QAZAQ HISTORY",
    "",
    "Все новые фотографии и исторические изображения получены из Wikimedia Commons. Для каждого файла проверены описание и разрешающая повторное использование лицензия. Сохранены оригинальные ссылки, авторы и условия лицензирования. Производные WebP распространяются на тех же условиях, что исходные файлы.",
    "",
    "Современные памятники, почтовые марки, карты и музейные реконструкции не представлены как достоверные прижизненные портреты. Для материалов без точного изображения используется тематический снимок с оговоркой. Старые иллюстрации из e-history и сгенерированное изображение сохранены в проекте, но не используются в новой коллекции.",
    "",
    "## Покрытие",
    "",
    "| Раздел | Материалов с изображением |",
    "|---|---:|",
    ...Object.entries(manifest.records).map(
      ([type, records]) => `| ${type} | ${Object.keys(records).length} |`,
    ),
    "",
    `Уникальных изображений: ${assets.length}. Для каждого созданы основная версия WebP и миниатюра 480 px. Основные версии ограничены 1200 × 1400 px; метаданные камеры удалены. Загрузка списков отложенная, главный визуал загружается приоритетно. Резервный файл находится локально, поэтому отказ внешнего сервиса не влияет на просмотр.`,
    "",
    "## Авторы и лицензии",
    "",
  ];
  for (const [id, asset] of Object.entries(manifest.assets))
    lines.push(
      `### ${id}`,
      "",
      asset.image_caption,
      "",
      `- Автор: ${asset.image_author}`,
      `- Оригинал: [${asset.commons_file}](${asset.image_source})`,
      `- Лицензия: [${asset.image_license}](${asset.image_license_url})`,
      `- Локальный файл: \`client${asset.image_url}\` (${asset.bytes} байт)`,
      `- Изменения: ${asset.changes}`,
      ...(asset.image_note ? [`- Примечание: ${asset.image_note}`] : []),
      "",
    );
  await fs.writeFile("docs/IMAGE_SOURCES.md", lines.join("\n") + "\n");
  console.log("Attributions published for", assets.length, "images.");
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
