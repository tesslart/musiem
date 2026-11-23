const fs = require("node:fs/promises");
const path = require("node:path");
const pages = {
  "kerei-khan": 12623,
  "zhanibek-khan": 12638,
  "abylai-khan": 12614,
  abulkhair: 12613,
  kenesary: 12622,
  kasym: 12640,
  mamash: 12643,
  tahir: 12658,
  esim: 12698,
  tauke: 12646,
  haknazar: 12654,
  burunduk: 12639,
};
async function run() {
  const manifest = [];
  for (const [slug, page] of Object.entries(pages)) {
    const url = `https://e-history.kz/ru/prominent-figures/show/${page}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Article ${page}: ${response.status}`);
    const html = await response.text(),
      match = html.match(
        /src="(\/storage\/tmp\/resize\/prominent_figures\/[^"<>]+\.(?:jpg|png|webp))"/i,
      );
    if (!match) {
      console.log(`No article portrait: ${slug}`);
      continue;
    }
    const imageUrl = new URL(match[1], "https://e-history.kz").href,
      image = await fetch(imageUrl);
    if (!image.ok) throw new Error(`Image ${slug}: ${image.status}`);
    const buffer = Buffer.from(await image.arrayBuffer());
    if (buffer.length > 5 * 1024 * 1024) throw new Error("Image too large");
    const filename = `portrait-${slug}${path.extname(match[1]).toLowerCase()}`;
    await fs.writeFile(
      path.join(__dirname, "../client/assets/images", filename),
      buffer,
    );
    manifest.push({ slug, url, imageUrl, filename });
    console.log(`Saved ${filename}`);
  }
  await fs.writeFile(
    path.join(__dirname, "../data/media/portraits.json"),
    JSON.stringify(manifest, null, 2),
  );
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
