// Every selection must have verified Commons attribution and a permitted license.
const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
const strip = (value) =>
  String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, (_, hex, decimal) =>
      String.fromCodePoint(parseInt(hex || decimal, hex ? 16 : 10)),
    )
    .trim();
async function download(url) {
  let response = await fetch(url, {
    headers: {
      "User-Agent":
        "QazaqHistoryMuseum/1.0 (educational open-license media collection)",
    },
  });
  while (response.status === 429) {
    const delay = Math.max(
      60,
      Number(response.headers.get("retry-after") || 60),
    );
    console.log(`Commons download paused for ${delay}s`);
    await new Promise((resolve) => setTimeout(resolve, delay * 1000));
    response = await fetch(url);
  }
  if (
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("image/")
  )
    throw Error(`Invalid image response: ${response.status} ${url}`);
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > 25 * 1024 * 1024)
      throw Error("Image exceeds 25MB download limit");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function main() {
  const earliest = Date.parse(process.env.COMMONS_NOT_BEFORE || "1970-01-01");
  await new Promise((resolve) =>
    setTimeout(resolve, Math.max(0, earliest - Date.now())),
  );
  const selections = JSON.parse(
    await fs.readFile("data/media/image-selections.json", "utf8"),
  );
  const candidates = JSON.parse(
    await fs
      .readFile("output/images/candidates.json", "utf8")
      .catch(() => "{}"),
  );
  let manifest = { assets: {}, records: {} };
  try {
    manifest = JSON.parse(await fs.readFile("data/media/images.json", "utf8"));
  } catch {}
  for (const [id, selection] of Object.entries(selections)) {
    const existing = manifest.assets[id];
    if (existing) {
      try {
        await fs.access("client" + existing.image_url);
        await fs.access(
          "client" + existing.image_url.replace(".webp", "-480.webp"),
        );
        continue;
      } catch {}
    }
    const candidate =
      (selection.file
        ? (candidates[selection.query] || []).find(
            (c) => c.title === selection.file,
          )
        : candidates[selection.query]?.[selection.index]) ||
      (existing && {
        url: existing.original_url,
        descriptionurl: existing.image_source,
        title: existing.commons_file,
        extmetadata: {
          LicenseShortName: { value: existing.image_license },
          LicenseUrl: { value: existing.image_license_url },
          Artist: { value: existing.image_author },
        },
      });
    if (!candidate) throw Error("Missing verified Commons image: " + id);
    const meta = candidate.extmetadata || {};
    const license = strip(meta.LicenseShortName?.value);
    if (!/^(CC BY(?:-SA)? [\d.]+(?: [a-z]+)?|CC0|Public domain)$/.test(license))
      throw Error("Unsupported reuse license: " + license);
    if (
      /disputed copyright|copyright violations|deletion requests/i.test(
        strip(meta.Categories?.value),
      )
    )
      throw Error("Rights warning: " + id);
    const folder = selection.folder;
    if (
      ![
        "khans",
        "persons",
        "eras",
        "events",
        "exhibits",
        "locations",
        "hero",
        "routes",
      ].includes(folder) ||
      !/^[a-z0-9-]+$/.test(id)
    )
      throw Error("Invalid local image path");
    const target = path.join("client/assets/images", folder, id + ".webp");
    const buffer = await download(candidate.thumburl || candidate.url);
    await sharp(buffer)
      .rotate()
      .resize({
        width: 1200,
        height: 1400,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 78, effort: 5 })
      .toFile(target);
    await sharp(buffer)
      .rotate()
      .resize({
        width: 480,
        height: 640,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 74, effort: 5 })
      .toFile(target.replace(".webp", "-480.webp"));
    const info = await sharp(target).metadata();
    const author = strip(meta.Artist?.value)
      .replace(/\s+/g, " ")
      .split(
        /Alternative names|Description painter|Description Russian|Date of birth|Authority file|creator QS:/,
      )[0]
      .trim();
    manifest.assets[id] = {
      image_url: "/" + target.replaceAll("\\", "/").replace(/^client\//, ""),
      image_alt: selection.caption,
      image_caption: selection.caption,
      image_note: selection.note || "",
      image_source: candidate.descriptionurl,
      image_author: author || "Автор указан на странице оригинала",
      image_license: license,
      image_license_url:
        meta.LicenseUrl?.value ||
        "https://creativecommons.org/publicdomain/mark/1.0/",
      original_url: candidate.url,
      commons_file: candidate.title,
      width: info.width,
      height: info.height,
      bytes: (await fs.stat(target)).size,
      changes:
        "Уменьшение размера и конвертация в WebP; содержание изображения не изменено.",
    };
    await fs.writeFile(
      "data/media/images.json.tmp",
      JSON.stringify(manifest, null, 2) + "\n",
    );
    await fs.rename("data/media/images.json.tmp", "data/media/images.json");
    console.log(id, manifest.assets[id].bytes, license);
    await new Promise((resolve) => setTimeout(resolve, 8000));
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
