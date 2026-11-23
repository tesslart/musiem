const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
async function main() {
  const manifest = JSON.parse(
    await fs.readFile("data/media/images.json", "utf8"),
  );
  let total = 0;
  for (const [id, asset] of Object.entries(manifest.assets)) {
    for (const key of [
      "image_url",
      "image_alt",
      "image_caption",
      "image_source",
      "image_author",
      "image_license",
      "image_license_url",
    ])
      if (!asset[key]) throw Error(`${id}: missing ${key}`);
    if (
      !asset.image_source.startsWith("https://commons.wikimedia.org/wiki/File:")
    )
      throw Error(`${id}: invalid provenance`);
    for (const suffix of ["", "-480"]) {
      const relative = asset.image_url.replace(".webp", suffix + ".webp");
      const file = path.resolve("client", "." + relative);
      if (!file.startsWith(path.resolve("client/assets/images") + path.sep))
        throw Error("Unsafe image path");
      const bytes = (await fs.stat(file)).size;
      const info = await sharp(file).metadata();
      if (
        info.format !== "webp" ||
        !info.width ||
        !info.height ||
        info.width > 1200 ||
        info.height > 1400 ||
        bytes > 500000
      )
        throw Error(`${id}: invalid image dimensions/weight`);
      total += bytes;
    }
  }
  for (const [type, records] of Object.entries(manifest.records))
    for (const [slug, selection] of Object.entries(records))
      if (!manifest.assets[selection.asset])
        throw Error(`${type}/${slug}: missing image`);
  if (!Object.keys(manifest.records).length)
    console.log(
      "Image files verified; article assignments have not been generated yet.",
    );
  console.log(
    JSON.stringify(
      {
        assets: Object.keys(manifest.assets).length,
        records: Object.fromEntries(
          Object.entries(manifest.records).map(([type, records]) => [
            type,
            Object.keys(records).length,
          ]),
        ),
        webpBytes: total,
      },
      null,
      2,
    ),
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
