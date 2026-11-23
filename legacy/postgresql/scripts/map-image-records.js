// Editorial assignments: use context images explicitly when no direct portrait exists.
require("dotenv").config();
const fs = require("node:fs/promises");
const db = require("../server/config/database");
const curated = {
  eras: {
    ancient: "tamgaly",
    botai: "botai",
    andronovo: "tamgaly-horses",
    saki: "golden-man",
    usun: "golden-ibex",
    kangly: "otrar",
    huns: "attila",
    turkic: "orhon",
    "western-turkic": "balbal",
    turgesh: "talgar",
    karluk: "talgar",
    oguz: "zhankent",
    kimak: "balbal",
    karakhanid: "aisha-bibi",
    kipchak: "balbal",
    mongol: "otrar-coin",
    juchi: "jochi-mausoleum",
    "golden-horde": "horde-coin",
    "ak-orda": "sygnak",
    moghulistan: "talgar",
    nogai: "saraychik",
    "abulkhair-state": "khanate-coin",
    "kazakh-khanate": "khanate-map",
    eighteenth: "abylai-shapan",
    empire: "kazakh-yurt",
    uprisings: "kenesary-letter",
    alash: "alash-group",
    "kazakh-assr": "soviet-museum",
    "xx-century": "soviet-museum",
    collectivization: "famine-museum",
    famine: "famine-museum",
    repressions: "alzhir",
    wwii: "war-memorial",
    "virgin-lands": "virgin-museum",
    brezhnev: "kunaev",
    zheltoksan: "zheltoksan",
    independence: "independence-monument",
    modern: "astana",
    "turkic-states": "orhon",
    "kazakhstan-20-century": "alash-group",
    "independent-kazakhstan": "republic-square",
  },
  persons: {
    "kerei-khan": "kerei-order",
    "zhanibek-khan": "zhanibek-order",
    burunduk: "khanate-coin",
    kasym: "khanate-map",
    mamash: "genealogy-kasym",
    tahir: "genealogy-adik",
    buidash: "genealogy-adik",
    haknazar: "sauran",
    shygai: "genealogy-shygai",
    tauekel: "sairam",
    esim: "yasawi-dome",
    zhangir: "orbulak",
    tauke: "genealogy-tauke",
    bolat: "yasawi-facade",
    abulkhair: "abulkhair-portrait",
    "abylai-khan": "abylai-monument",
    kenesary: "kenesary-monument",
    tomiris: "tomiris-order",
    attila: "attila",
    "kul-tegin": "kul-tegin",
    bilge: "bilge",
    tonyukuk: "tonyukuk",
    "al-farabi": "farabi",
    kashgari: "kashgari",
    yasawi: "yasawi",
    genghis: "genghis",
    "juchi-person": "jochi-mausoleum",
    batu: "batu",
    barak: "sygnak",
    asan: "asan",
    kabanbai: "kabanbai",
    bogenbai: "bogenbai",
    raiymbek: "raiymbek",
    syrym: "syrym",
    isatai: "isatai",
    makhambet: "makhambet",
    shokan: "shokan",
    altynsarin: "altynsarin",
    abai: "abai",
    bokeikhan: "bokeikhan",
    baitursynov: "baitursynov",
    dulatov: "dulatov",
    shokai: "shokai",
    kunaev: "kunaev",
    momyshuly: "momyshuly",
    aliya: "aliya",
    manshuk: "manshuk",
    satpayev: "satpayev",
    "tole-bi": "tole",
    "kazybek-bi": "kazybek-shapan",
    "aiteke-bi": "aiteke",
    kurmangazy: "kurmangazy",
    "saken-seifullin": "saken",
    "khiuaz-dospanova": "khiuaz",
    "amangeldy-imanov": "amangeldy",
    "zhambyl-zhabayev": "zhambyl",
  },
  locations: {
    turkestan: "yasawi",
    tanbaly: "tamgaly",
    otrar: "otrar",
    taraz: "taraz",
    talgar: "talgar",
    "botai-site": "botai",
    issyk: "golden-man",
    ulytau: "alasha",
    "almaty-square": "republic-square",
    "national-museum": "national-museum",
    "orbulak-site": "orbulak",
    saraychik: "saraychik",
    bukey: "bukey",
    turgay: "turgay",
    sauran: "sauran",
    sygnak: "sygnak",
    zhankent: "zhankent",
    berel: "berel-standard",
    shilikty: "shilikty",
    besshatyr: "besshatyr",
    begazy: "begazy",
    akyrtas: "akyrtas",
    "aisha-bibi": "aisha-bibi",
    "babadzha-khatun": "babadzha",
    koylyk: "koylyk",
    kulan: "kulan",
    kostobe: "kostobe",
    ornek: "ornek",
    sairam: "sairam",
  },
  exhibits: {
    "issyk-golden-man": "golden-man",
    "turkic-stone-sculptures": "balbal",
    "tanbaly-rock-art": "tamgaly-bull",
    "botai-pottery": "botai",
    "issyk-bowl": "issyk-bowl",
    "karakhanid-coins": "karakhanid-coin",
    "alash-documents": "alash-document",
    "saka-weapons": "saka-weapon",
    "saka-armour": "golden-man",
    "traditional-clothing": "clothing",
    "berel-horse-harness": "berel-harness",
    "berel-sphinx": "berel-sphinx",
    "berel-earrings": "berel-earrings",
    "berel-mirror": "berel-mirror",
    "berel-incense": "berel-incense",
    "shilikty-gold": "shilikty",
    "besshatyr-timber": "besshatyr",
    "begazy-mausoleums": "begazy",
    "begazy-pottery": "begazy",
    "zhankent-pottery": "zhankent",
    "akyrtas-blocks": "akyrtas",
    "akyrtas-water": "akyrtas",
    "aisha-terracotta": "aisha-bibi",
    "orhon-inscriptions": "orhon",
    "divan-lugat": "kashgari",
    "qazaq-newspaper": "qazaq-newspaper",
    "independence-law": "independence-monument",
  },
  routes: {
    "silk-road": "yasawi-panorama",
    "ancient-route": "tamgaly-horses",
    "statehood-route": "jochi-mausoleum",
  },
  events: {
    "turkic-552": "orhon",
    "mongol-1219": "otrar-city",
    "formation-kazakh-khanate": "khanate-coin",
    "kasym-strength": "khanate-map",
    "dzungar-wars": "abylai-shapan",
    orbulak: "orbulak",
    aktaban: "yasawi-panorama",
    bulanty: "alasha",
    anrakai: "abylai-monument",
    "citizenship-1731": "abulkhair-portrait",
    "syrym-uprising": "syrym",
    "reforms-1822": "kazakh-yurt",
    "isatai-uprising": "isatai",
    "kenesary-uprising": "kenesary-letter",
    "uprising-1916": "amangeldy",
    february: "alash-group",
    "alash-party": "alash-group",
    "alash-orda": "alash-document",
    sovietization: "soviet-museum",
    "assr-1920": "soviet-museum",
    "collectivization-event": "famine-museum",
    "famine-event": "famine-museum",
    terror: "alzhir",
    war: "war-memorial",
    "virgin-event": "virgin-museum",
    "zheltoksan-event": "zheltoksan",
    sovereignty: "republic-relief",
    "independence-1991": "independence-monument",
    symbols: "flag",
    tenge: "tenge",
    "constitution-1995": "republic-square",
    "capital-1925": "kyzylorda",
    "capital-1929": "almaty-old",
    "ssr-1936": "soviet-museum",
    "academy-1946": "satpayev",
    "polygon-1991": "polygon",
    "yasawi-unesco": "yasawi",
    "tanbaly-unesco": "tamgaly",
    "silk-road-unesco": "talgar",
    "turkic-split-603": "orhon",
    "turgesh-704": "talgar",
    "talas-751": "taraz",
    "karluk-756": "talgar",
    "genghis-1206": "genghis",
    "batu-western-campaign": "batu",
    "sayram-kasym": "sairam",
    "tauekel-campaign-1598": "sairam",
    "kenesary-election-1841": "kenesary-monument",
    "qazaq-1913": "qazaq-newspaper",
    "republic-name-1925": "alash-document",
    "constitution-1993": "republic-relief",
    "un-membership-1992": "flag",
  },
};
async function main() {
  const file = "database/content/images.json";
  const manifest = JSON.parse(await fs.readFile(file, "utf8"));
  const fallback = {
    eras: "tamgaly-horses",
    persons: "yasawi-dome",
    locations: "otrar",
    exhibits: "golden-ibex",
    events: "republic-relief",
    routes: "yasawi-panorama",
  };
  manifest.records = {};
  const substitutions = [];
  for (const type of Object.keys(curated)) {
    const rows = (
      await db.query(
        `SELECT slug,${type === "persons" ? "name" : "title"} AS title${["persons", "events", "exhibits", "locations"].includes(type) ? ",era_id" : ""} FROM ${type}`,
      )
    ).rows;
    manifest.records[type] = {};
    for (const row of rows) {
      const overrides = {
        persons: {
          mamash: "otrar-city",
          tahir: "tribal-stone",
          buidash: "khanate-cauldron",
          shygai: "saraychik",
          zhangir: "chainmail",
          tauke: "khanate-helmet",
          "abylai-khan": "abylai-shapan",
          syrym: "kazakh-yurt",
          isatai: "makhambet-mausoleum",
          asan: "alasha",
          "aiteke-bi": "tole",
          kashgari: "kashgari-mausoleum",
        },
        locations: {
          issyk: "issyk-site",
          koylyk: "talgar",
          kulan: "kulan-context",
          ornek: "kostobe",
          "orbulak-site": "chainmail",
          turgay: "amangeldy",
        },
        exhibits: {
          "saka-armour": "saka-armour",
          "traditional-clothing": "abylai-shapan",
          "berel-sphinx": "berel-griffin",
          "berel-earrings": "berel-pendants",
          "berel-mirror": "berel-standard",
          "berel-incense": "saka-incense",
          "zhankent-pottery": "zhankent-pottery",
          "divan-lugat": "kashgari-map",
          "begazy-mausoleums": "begazy-masonry",
        },
        events: {
          "constitution-1995": "constitution",
          "constitution-1993": "constitution",
          orbulak: "chainmail",
          anrakai: "abylai-shapan",
          "syrym-uprising": "kazakh-yurt",
          "isatai-uprising": "makhambet-mausoleum",
        },
        eras: {
          andronovo: "begazy",
          "western-turkic": "balbal-west",
          kimak: "balbal-kimak",
          kipchak: "balbal-kipchak",
          moghulistan: "talgar",
          eighteenth: "khanate-helmet",
          empire: "imperial-coins",
          uprisings: "kenesary-letter",
          karluk: "turkic-belt",
          turgesh: "turkic-belt-ornaments",
          repressions: "alzhir-memorial",
        },
      };
      let selected = overrides[type]?.[row.slug] || curated[type][row.slug];
      if (type === "events" && row.slug.startsWith("reign-"))
        selected =
          overrides.persons[row.slug.slice(6)] ||
          curated.persons[row.slug.slice(6)];
      let context = false;
      if (!manifest.assets[selected]) {
        substitutions.push(`${type}/${row.slug}: ${selected}`);
        selected = fallback[type];
        context = true;
      }
      if (!manifest.assets[selected])
        throw Error("No fallback asset: " + selected);
      const theme = manifest.assets[selected];
      const note = context
        ? "Тематическая иллюстрация раздела. На фотографии показан другой музейный предмет или памятник; это не изображение описываемого объекта."
        : type === "persons" &&
            ![
              "abulkhair-portrait",
              "shokan",
              "altynsarin",
              "abai",
              "bokeikhan",
              "baitursynov",
              "dulatov",
              "shokai",
              "kunaev",
              "momyshuly",
              "aliya",
              "manshuk",
              "satpayev",
              "saken",
              "khiuaz",
              "zhambyl",
            ].includes(selected)
          ? "Изображение памятника, исторического источника или материала эпохи; не достоверный прижизненный портрет."
          : type === "events"
            ? "Иллюстрация исторического контекста или памяти о событии; не документальная фотография самого события."
            : type === "eras"
              ? "Иллюстрация культурного и исторического контекста эпохи."
              : theme.image_note || "";
      const objectContext =
        type === "exhibits" &&
        [
          "botai",
          "besshatyr",
          "begazy",
          "zhankent",
          "akyrtas",
          "aisha-bibi",
          "independence-monument",
        ].includes(selected)
          ? "Показаны место находки, архитектурный памятник или исторический контекст; это не фотография отдельного предмета из карточки."
          : "";
      const analogues = {
        exhibits: {
          "saka-armour":
            "Реконструкция парадной одежды иллюстрирует образ сакского правителя; это не фотография подлинного металлического доспеха.",
          "berel-sphinx":
            "Другой образец берельского декора: грифоны, а не предмет из этой карточки.",
          "berel-earrings":
            "Другой тип берельского украшения: подвески, не серьги.",
          "berel-mirror":
            "Другой экспонат Береля; зеркало на снимке не показано.",
          "traditional-clothing":
            "Шапан XVIII века как более ранний образец традиционной одежды; не экземпляр XIX–XX веков.",
        },
        locations: {
          koylyk:
            "Тематический снимок средневекового Талгара: это другое городище Жетысу.",
          ornek:
            "Тематический снимок городища Костобе: это другой памятник региона.",
          "orbulak-site":
            "Кольчуга XVII века иллюстрирует военную культуру эпохи; место битвы на снимке не показано.",
          turgay:
            "Памятная марка с Амангельды Имановым иллюстрирует историю Тургайского региона; это не вид самого Тургая.",
        },
        persons: {
          "aiteke-bi":
            "Показан памятный предмет имени Толе-би как иллюстрация института биев; не изображение Айтеке-би.",
        },
      };
      const locationContext =
        type === "locations" &&
        ["golden-man", "berel-standard", "shilikty"].includes(selected)
          ? "Музейный предмет связан с этим археологическим местом; это не фотография территории."
          : "";
      manifest.records[type][row.slug] = {
        asset: selected,
        image_note: [
          theme.image_note,
          note,
          objectContext,
          locationContext,
          analogues[type]?.[row.slug],
        ]
          .filter(Boolean)
          .filter((v, i, a) => a.indexOf(v) === i)
          .join(" "),
      };
    }
  }
  await fs.writeFile(file, JSON.stringify(manifest, null, 2) + "\n");
  console.log(
    "Assignments:",
    Object.fromEntries(
      Object.entries(manifest.records).map(([k, v]) => [
        k,
        Object.keys(v).length,
      ]),
    ),
  );
  console.log("Context substitutes still needed:", substitutions.join("\n"));
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
