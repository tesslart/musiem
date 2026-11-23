const fs = require("node:fs/promises");
const queries = {
  "people-a": "Momyshuly OR Dospanova OR Imanov",
  "people-b": "Kurmangazy OR Syrym OR Taymanuly",
  "people-c": "Aiteke OR Tonyukuk OR Asan Kaigy",
  "places-a": "Saraychik OR Saraishyq OR Sygnak OR Jankent",
  "places-b": "Akyrtas OR Babaji Khatun OR Besshatyr OR Begazy",
  "places-c": "Qayaliq OR Koylyk OR Kostobe OR Ornek OR Kulan archaeological",
  "places-d": "Khan Ordasy OR Turgay city OR Orbulak",
  "modern-events": "Zheltoksan OR ALZHIR OR Semipalatinsk test site",
  coins: "Golden Horde dirham",
  material: "Karakhanid coin OR Issyk bowl OR Qazaq newspaper OR Divan Lugat",
  context: "Kazakhstan steppe OR Kazakhstan flag OR tenge banknotes",
  syrym: "Syrym Datuly",
  isatai: "Isatay Taymanuly",
  asan: "Asan Kaigy",
  aiteke: "Aiteke Bi",
  koylyk: "Qayaliq",
  kulan: "Kulan archaeological site",
  ornek: "Ornek Kazakhstan archaeological",
  turgay: "Turgay Kazakhstan",
  bukey: "Khan Ordasy",
  karakhanid: "Karakhanid coins",
  "kashgari-map": "Mahmud Kashgari map",
  zheltoksan: "Zheltoksan monument",
  astana: "Astana Baiterek",
  flag: "Flag Kazakhstan Astana",
  tenge: "Kazakhstan 1993 banknotes",
};
async function main() {
  await fs.mkdir("output/images", { recursive: true });
  const data = JSON.parse(
    await fs
      .readFile("output/images/candidates.json", "utf8")
      .catch(() => "{}"),
  );
  for (const [key, query] of Object.entries(queries)) {
    if (data[key]?.length) continue;
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    url.search = new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrnamespace: 6,
      gsrsearch: query,
      gsrlimit: 40,
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      iiurlwidth: 1000,
    });
    let response = await fetch(url, {
      headers: {
        "User-Agent":
          "QazaqHistoryMuseum/1.0 (educational open-license media collection)",
      },
    });
    while (response.status === 429) {
      console.log("Waiting per server rate limit");
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          Number(response.headers.get("retry-after") || 60) * 1000,
        ),
      );
      response = await fetch(url);
    }
    if (!response.ok) throw Error("Commons HTTP " + response.status);
    const result = await response.json();
    data[key] = Object.values(result.query?.pages || {})
      .sort((a, b) => a.index - b.index)
      .filter((p) => p.imageinfo?.length)
      .map((p) => ({ title: p.title, ...p.imageinfo[0] }));
    await fs.writeFile(
      "output/images/candidates.json",
      JSON.stringify(data, null, 2),
    );
    console.log(key, data[key].length);
    await new Promise((resolve) => setTimeout(resolve, 8000));
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
