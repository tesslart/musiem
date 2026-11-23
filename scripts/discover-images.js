const fs = require("node:fs/promises");
const queries = [
  "Mausoleum Khoja Ahmed Yasawi",
  "Tamgaly petroglyphs",
  "Golden man Issyk museum",
  "Berel museum",
  "Botai settlement",
  "Otrar",
  "Taraz mausoleum",
  "Talgar settlement",
  "Ulytau mausoleum",
  "Almaty independence monument",
  "National Museum Kazakhstan",
  "Sauran",
  "Sygnak",
  "Jankent",
  "Shilikty",
  "Besshatyr",
  "Begazy",
  "Akyrtas",
  "Aisha Bibi",
  "Babaji Khatun",
  "Saraychik",
  "Sayram Kazakhstan",
  "Kerey Zhanibek monument",
  "Abylai Khan monument",
  "Abulkhair Khan monument",
  "Kenesary monument",
  "Kasym Khan",
  "Tauke Khan",
  "Tomyris",
  "Attila painting",
  "Kul Tigin inscription",
  "Bilge Khagan monument",
  "Tonyukuk inscription",
  "Al Farabi stamp",
  "Mahmud Kashgari map",
  "Genghis Khan portrait",
  "Jochi mausoleum",
  "Batu Khan",
  "Asan Kaigy monument",
  "Kabanbay monument",
  "Bogenbay monument",
  "Raiymbek monument",
  "Syrym Datuly",
  "Isatay Taymanuly",
  "Makhambet Utemisuly",
  "Chokan Valikhanov",
  "Ibrahim Altynsarin",
  "Abai Qunanbaiuly",
  "Alikhan Bukeikhanov",
  "Akhmet Baitursynov",
  "Mirjaqip Dulatuli",
  "Mustafa Shokay",
  "Dinmukhamed Kunayev",
  "Bauyrzhan Momyshuly",
  "Aliya Moldagulova",
  "Manshuk Mametova",
  "Kanysh Satpayev",
  "Tole bi monument",
  "Kazybek bi monument",
  "Aiteke bi",
  "Kurmangazy monument",
  "Saken Seifullin",
  "Khiuaz Dospanova",
  "Amangeldy Imanov",
  "Jambyl Jabayev",
  "Scythian gold Kazakhstan",
  "Andronovo pottery",
  "Turkic balbal Kazakhstan",
  "Karakhanid coins",
  "Alash Orda",
  "Panfilov memorial Almaty",
  "Kazakhstan famine memorial",
  "ALZHIR memorial",
  "Kazakhstan virgin lands",
  "Zheltoksan monument",
  "Kazakhstan tenge 1993",
  "Flag Kazakhstan Astana",
  "Kazakhstan steppe landscape",
  "Orkhon inscriptions",
  "Qazaq newspaper",
  "Kazakh traditional clothing museum",
  "Berel horse harness",
  "Golden Horde coin",
  "Dede Korkut monument",
  "Kazakh yurt 19th century",
  "Astana Baiterek",
  "Kazakh sultans 19th century",
];
async function main() {
  let output = JSON.parse(
    await fs
      .readFile("output/images/candidates.json", "utf8")
      .catch(() => "{}"),
  );
  for (const q of queries) {
    if (output[q]?.length) continue;
    const u = new URL("https://commons.wikimedia.org/w/api.php");
    u.search = new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrnamespace: 6,
      gsrsearch: q,
      gsrlimit: 5,
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      iiurlwidth: 1000,
    });
    try {
      let response = await fetch(u, {
        headers: {
          "User-Agent":
            "QazaqHistoryMuseum/1.0 (educational open-license media collection)",
        },
      });
      while (response.status === 429) {
        const seconds = Number(response.headers.get("retry-after") || 60);
        console.log("Commons asks to wait", seconds, "seconds");
        await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
        response = await fetch(u, {
          headers: {
            "User-Agent":
              "QazaqHistoryMuseum/1.0 (educational open-license media collection)",
          },
        });
      }
      if (!response.ok) throw Error("HTTP " + response.status);
      const data = await response.json();
      output[q] = Object.values(data.query?.pages || {})
        .sort((a, b) => a.index - b.index)
        .map((p) => ({ title: p.title, ...p.imageinfo?.[0] }));
      console.log(
        q,
        output[q]
          .map(
            (p) =>
              p.title + " [" + p.extmetadata?.LicenseShortName?.value + "]",
          )
          .join(" | "),
      );
    } catch (e) {
      console.log(q, e.message);
    }
    await fs.mkdir("output/images", { recursive: true });
    await fs.writeFile(
      "output/images/candidates.json",
      JSON.stringify(output, null, 2),
    );
    await new Promise((resolve) => setTimeout(resolve, 8000));
  }
}
main();
