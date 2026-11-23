// Batch media discovery avoids a separate search request for each article.
const fs = require("node:fs/promises");
const titles = [
  "Abai Qunanbaiuly",
  "Chokan Valikhanov",
  "Ibrahim Altynsarin",
  "Alikhan Bukeikhanov",
  "Akhmet Baitursynov",
  "Mirjaqip Dulatuli",
  "Mustafa Shokay",
  "Dinmukhamed Kunayev",
  "Bauyrzhan Momyshuly",
  "Aliya Moldagulova",
  "Manshuk Mametova",
  "Kanysh Satpayev",
  "Saken Seifullin",
  "Khiuaz Dospanova",
  "Amangeldy Imanov",
  "Jambyl Jabayev",
  "Kurmangazy",
  "Makhambet Utemisuly",
  "Isatay Taymanuly",
  "Syrym Datuly",
  "Kabanbay Batyr",
  "Bogenbay Batyr",
  "Raiymbek Batyr",
  "Tole Bi",
  "Kazybek Bi",
  "Aiteke Bi",
  "Al-Farabi",
  "Mahmud al-Kashgari",
  "Khoja Ahmed Yasawi",
  "Tomyris",
  "Attila",
  "Kul Tigin",
  "Bilge Qaghan",
  "Tonyukuk",
  "Genghis Khan",
  "Jochi",
  "Batu Khan",
  "Barak Khan",
  "Asan Qayghy",
  "Abylai Khan",
  "Abul Khair Khan",
  "Kenesary Qasymuly",
  "Kasym Khan",
  "Tauke Khan",
  "Kerey Khan",
  "Janibek Khan",
  "Sawran",
  "Aisha Bibi",
  "Babaji Khatun",
  "Akyrtas",
  "Jankent",
  "Saraishyq",
  "Besshatyr",
  "Berel kurgan",
  "Shilikty",
  "Begazy-Dandybai culture",
  "National Museum of the Republic of Kazakhstan",
  "Turgay",
  "Sayram (city)",
  "Botai culture",
  "Issyk kurgan",
];
const categories = [
  "National Museum of the Republic of Kazakhstan",
  "Sauran",
  "Mausoleums in Kazakhstan",
  "Golden Horde coins",
  "Orkhon inscriptions",
  "Alash Orda",
  "Kazakh Khans",
  "Abylai Khan",
  "Abulkhair Khan",
  "Kenesary Qasymuly",
];
let candidates;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function api(host, params) {
  await pause(8000);
  const url = new URL(`https://${host}/w/api.php`);
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    ...params,
  });
  for (;;) {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "QazaqHistoryMuseum/1.0 (educational open-license media collection)",
      },
    });
    if (response.status === 429) {
      const delay = Number(response.headers.get("retry-after") || 60);
      console.log("Server retry interval:", delay);
      await pause(delay * 1000);
      continue;
    }
    if (!response.ok) throw Error("Commons HTTP " + response.status);
    return response.json();
  }
}
async function save(key, data) {
  candidates[key] = Object.values(data.query?.pages || {})
    .filter((p) => p.imageinfo?.length)
    .map((p) => ({ title: p.title, ...p.imageinfo[0] }));
  await fs.writeFile(
    "output/images/candidates.json",
    JSON.stringify(candidates, null, 2),
  );
  console.log(key, candidates[key].length);
}
async function main() {
  const earliest = Date.parse(process.env.COMMONS_NOT_BEFORE || "1970-01-01");
  await pause(Math.max(0, earliest - Date.now()));
  await fs.mkdir("output/images", { recursive: true });
  candidates = JSON.parse(
    await fs
      .readFile("output/images/candidates.json", "utf8")
      .catch(() => "{}"),
  );
  const files = [];
  const articles = {};
  for (let offset = 0; offset < titles.length; offset += 45) {
    const key = "encyclopedia-" + offset;
    if (candidates[key]?.length) continue;
    const data = await api("en.wikipedia.org", {
      titles: titles.slice(offset, offset + 45).join("|"),
      redirects: 1,
      prop: "pageimages",
      piprop: "name",
      pilicense: "free",
    });
    for (const page of Object.values(data.query?.pages || {}))
      if (page.pageimage) {
        files.push("File:" + page.pageimage);
        articles[page.title] = "File:" + page.pageimage;
      }
  }
  await fs.writeFile(
    "output/images/article-images.json",
    JSON.stringify(articles, null, 2),
  );
  for (let offset = 0; offset < files.length; offset += 45)
    await save(
      "encyclopedia-" + offset,
      await api("commons.wikimedia.org", {
        titles: files.slice(offset, offset + 45).join("|"),
        prop: "imageinfo",
        iiprop: "url|extmetadata",
        iiurlwidth: 1000,
      }),
    );
  const specific = [
    "Астана, нацмузей, орден Керей хана.jpg",
    "Астана, нацмузей, орден Жанибек хана.jpg",
    "Астана, нацмузей, орден царицы Томирис.jpg",
    "Абылай ханның шапаны. XVIII ғ. Орталық Қазақстан.jpg",
    "Қазыбек бидің шапаны XVIII ғ. Орталық Қазақстан.jpg",
    "Абылай хан тақы.jpg",
    "Letter of Kenesary-sultan.png",
    "Kenesary monument, Astana.jpg",
    "Abulkhair Khan.jpg",
    "Генеалогическое древо до потомков касыма.png",
    "Генеалогическое древо до потомков адика.png",
    "Генеалогическое древо до сыновей Шигая.png",
    "Генеалогическое древо до тауке.png",
    "Генеалогическое древо Урусидов01.png",
    "Казахское ханство.png",
    "Map of the Kazakh Khanate in the early 1520s.png",
    "KZ-2015-500tenge-Khanate-b.png",
    "Alikhan Bukeikhanov in 1918.jpg",
    "Alash intelligentsia, Semipalatinsk, 1918.jpg",
    "Alash Orda document 1918.jpg",
  ];
  if (!candidates.specific?.length)
    await save(
      "specific",
      await api("commons.wikimedia.org", {
        titles: specific.map((file) => "File:" + file).join("|"),
        prop: "imageinfo",
        iiprop: "url|extmetadata",
        iiurlwidth: 1000,
      }),
    );
  for (const category of categories) {
    if (candidates["category:" + category]?.length) continue;
    let continuation;
    let pages = {};
    do {
      const data = await api("commons.wikimedia.org", {
        generator: "categorymembers",
        gcmtitle: "Category:" + category,
        gcmtype: "file",
        gcmlimit: 50,
        prop: "imageinfo",
        iiprop: "url|extmetadata",
        iiurlwidth: 1000,
        ...(continuation ? { gcmcontinue: continuation } : {}),
      });
      Object.assign(pages, data.query?.pages || {});
      continuation = data.continue?.gcmcontinue;
    } while (
      continuation &&
      category === "National Museum of the Republic of Kazakhstan"
    );
    await save("category:" + category, { query: { pages } });
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
