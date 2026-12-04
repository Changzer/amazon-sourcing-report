import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const report = JSON.parse(readFileSync(join(root, "data", "report.json"), "utf8"));
const errors = [];

function fail(message) {
  errors.push(message);
}

const shipped = {
  "2026-11-30": {
    reviewed: 25,
    published: 10,
    screenedOut: 15,
    light: 11,
    needsCertification: 4,
    names: [
      "Ailun 3-pack tempered glass for iPhone 18 Pro / 17 Pro",
      "Amazon Basics dog poop bags, 300 count",
      "FEED GARDEN 6-inch landscape staples, 50-pack",
      "Burgundy velvet ribbon, 1 in x 10 yards",
      "SINGARO silicone car cup-holder coasters",
      "2-pack universal car-seat headrest hooks",
      "iBayam 8.5-inch all-purpose scissors",
      "Amazon Basics slim velvet hangers, 30-pack",
      "Amazon Basics car emergency escape tool",
      "KitchenAid ribbed silicone oven mitts, 2-pack",
    ],
  },
  "2026-11-29": {
    reviewed: 25,
    published: 3,
    screenedOut: 22,
    light: 9,
    needsCertification: 13,
    names: [
      "Ailun 3-pack tempered glass for iPhone 18 Pro / 17 Pro",
      "Amazon Basics dog poop bags, 300 count",
      "FEED GARDEN 6-inch landscape staples, 25-pack",
    ],
  },
};

if (!Array.isArray(report.markets) || report.markets.length < 3) {
  fail("markets must include US, Brazil, and Mercado Livre");
}

const us = report.markets.find((market) => market.id === "us");
const br = report.markets.find((market) => market.id === "br");
const ml = report.markets.find((market) => market.id === "ml-br");
if (!us) fail("missing us market");
if (!br) fail("missing br market");
if (!ml) fail("missing ml-br market");

if (us) checkMarket(us);
if (br) checkMarket(br);
if (ml) checkMarket(ml);
if (ml && ml.label !== "Mercado Livre") fail("ml-br label must be Mercado Livre");
if (ml && (!Array.isArray(ml.editions) || ml.editions.length === 0)) fail("ml-br needs an edition");
if (ml && (typeof ml.screeningMethod !== "string" || !ml.screeningMethod.trim())) {
  fail("ml-br needs a screeningMethod");
}

if (br) {
  if (!Array.isArray(br.editions)) {
    fail("Brazil editions must be an array");
  } else if (br.editions.length === 0 && (typeof br.pendingNote !== "string" || !br.pendingNote.trim())) {
    fail("Brazil needs a pendingNote while it has no edition");
  }
  for (const agency of ["Inmetro", "ANVISA", "ANATEL", "MAPA"]) {
    if (!Array.isArray(br.agencies) || !br.agencies.includes(agency)) {
      fail("Brazil agencies missing " + agency);
    }
  }
}

if (us) {
  for (const date of Object.keys(shipped)) {
    if (!us.editions.some((edition) => edition.date === date)) fail("missing US edition " + date);
  }
}

checkNiche();

if (errors.length) {
  for (const error of errors) console.error(error);
  process.exit(1);
}

console.log("Report OK");
for (const market of report.markets) {
  if (!market.editions.length) {
    console.log(`${market.id}: no edition (${market.pendingNote})`);
    continue;
  }
  for (const edition of market.editions) {
    console.log(
      `${market.id} ${edition.date}: ${edition.picks.length} published, ${edition.screening.screenedOut} screened out`,
    );
  }
}
if (errors.length === 0) {
  const niche = JSON.parse(readFileSync(join(root, "data", "niche.json"), "utf8"));
  console.log(`niche: ${niche.published.length} published`);
}

function checkMarket(market) {
  if (typeof market.domain !== "string" || !market.domain) fail(market.id + " missing domain");
  if (!Array.isArray(market.editions)) {
    fail(market.id + " editions must be an array");
    return;
  }
  if (market.editions.length === 0) return;
  if (market.pendingNote) fail(market.id + " still has pendingNote after an edition was added");
  const seen = new Set();
  for (const edition of market.editions) {
    const where = market.id + " " + edition.date;
    if (!edition.date || seen.has(edition.date)) fail(where + " needs a unique date");
    seen.add(edition.date);
    if (!Array.isArray(edition.picks) || edition.picks.length === 0) {
      fail(where + " must not be an empty catalog");
      continue;
    }
    const screening = edition.screening || {};
    if (screening.published !== edition.picks.length) {
      fail(where + " published count does not match picks");
    }
    if (screening.reviewed !== screening.published + screening.screenedOut) {
      fail(where + " reviewed must equal published + screenedOut");
    }
    const breakdown = screening.screenedOutBreakdown;
    if (breakdown) {
      if (breakdown.light + breakdown.needsCertification !== screening.screenedOut) {
        fail(where + " screened-out breakdown does not add up");
      }
    }
    const expected = shipped[edition.date];
    if (expected) {
      if (screening.reviewed !== expected.reviewed || screening.screenedOut !== expected.screenedOut) {
        fail(where + " screening totals do not match the shipped snapshot");
      }
      if (
        !breakdown ||
        breakdown.light !== expected.light ||
        breakdown.needsCertification !== expected.needsCertification
      ) {
        fail(where + " screening breakdown does not match the shipped snapshot");
      }
      const names = edition.picks.map((pick) => pick.name);
      if (names.join("\n") !== expected.names.join("\n")) {
        fail(where + " pick list does not match the shipped Clean picks");
      }
    }
    for (const pick of edition.picks) checkPick(market, where, pick);
  }
}

function checkPick(market, where, pick) {
  const label = where + " / " + (pick.name || "(unnamed)");
  if (pick.certification !== "Clean") fail(label + " is not Clean");
  for (const key of ["name", "category", "why"]) {
    if (typeof pick[key] !== "string" || !pick[key].trim()) fail(label + " missing " + key);
  }
  if (pick.url != null) {
    let url;
    try {
      url = new URL(pick.url);
    } catch {
      fail(label + " has an unreadable url");
      return;
    }
    const host = url.hostname;
    const ok = url.protocol === "https:" && (host === market.domain || host === "www." + market.domain || host === "produto." + market.domain);
    if (!ok) fail(label + " url is not " + market.domain);
    const asin = pick.url.match(/\/dp\/([A-Z0-9]{10})(?:[/?]|$)/);
    if (asin && pick.asin !== asin[1]) fail(label + " asin does not match the url");
    if (!asin && pick.asin) fail(label + " has an asin without a product url");
  }
  if (pick.asin === null) {
    if (typeof pick.mlb !== "string" || !/^MLB\d+$/.test(pick.mlb)) {
      fail(label + " needs an MLB item id when asin is null");
    }
  } else if (pick.mlb != null && (typeof pick.mlb !== "string" || !/^MLB\d+$/.test(pick.mlb))) {
    fail(label + " mlb is not an MLB item id");
  }
  if (pick.reviews === null) {
    if (typeof pick.sold !== "string" || !pick.sold.trim()) {
      fail(label + " needs a sold count when reviews is null");
    }
  } else if (pick.sold != null && typeof pick.sold !== "string") {
    fail(label + " sold must be text");
  }
  if (pick.ncm != null && !/^\d{4}\.\d{2}\.\d{2}$/.test(pick.ncm)) fail(label + " ncm is not 0000.00.00");
  if (pick.ncmSource != null && pick.ncmSource !== "inferred" && pick.ncmSource !== "listing") {
    fail(label + " ncmSource must be inferred or listing");
  }
  if (pick.adminTreatment != null && (typeof pick.adminTreatment !== "string" || !pick.adminTreatment.trim())) {
    fail(label + " adminTreatment must be text");
  }
  if (pick.originalTitle != null && (typeof pick.originalTitle !== "string" || !pick.originalTitle.trim())) {
    fail(label + " originalTitle must be text");
  }
  if (pick.duty && !String(pick.why).includes("Section 232")) {
    fail(label + " duty flag is not supported by why");
  }
  if (String(pick.why).includes("Section 232") && pick.duty !== "Section 232") {
    fail(label + " Section 232 note is missing the duty flag");
  }
  if (pick.image) {
    const file = pick.image.file;
    if (typeof file !== "string" || /^https?:/i.test(file) || !/^[A-Za-z0-9._-]+$/.test(file)) {
      fail(label + " image must be a local file name");
    } else if (!existsSync(join(root, "images", file))) {
      fail(label + " image file is missing: " + file);
    }
    if (!pick.image.alt) fail(label + " image needs alt text");
  }
}

function checkNiche() {
  let niche;
  try {
    niche = JSON.parse(readFileSync(join(root, "data", "niche.json"), "utf8"));
  } catch {
    fail("data/niche.json is missing or unreadable");
    return;
  }
  if (!Array.isArray(niche.published) || niche.published.length !== 7) fail("niche must publish 7 picks");
  const coverage = niche.coverage || {};
  if (coverage.candidates_pursued !== 14) fail("niche coverage leads must be 14");
  if (coverage.published !== 7) fail("niche coverage published must be 7");
  if (coverage.failed_margin !== 1) fail("niche coverage failed margin must be 1");
  if (coverage.failed_clean_screen !== 0) fail("niche coverage failed clean screen must be 0");
  if (coverage.incomplete_price_or_match !== 6) fail("niche coverage incomplete must be 6");
  if (!niche.fx || niche.fx.CNY_USD !== 0.149848) fail("niche FX must be 1 CNY = 0.149848 USD");
  if (typeof niche.fx.USD_CNY !== "number") fail("niche FX must keep USD per CNY");
  if (coverage.not_from_bestseller_lists !== true) fail("niche must say it is not from bestseller lists");
  const publishedImages = new Set();
  for (const pick of niche.published || []) {
    const label = "niche / " + (pick.name || pick.id || "(unnamed)");
    if (typeof pick.name !== "string" || !pick.name.trim()) fail(label + " missing name");
    if (!(Number(pick.markup_pct) > 300)) fail(label + " markup must be strictly above 300%");
    if (typeof pick.retail_price_as_shown !== "string" || !pick.retail_price_as_shown.includes("USD")) {
      fail(label + " must keep the USD retail price");
    }
    if (typeof pick.factory_price_as_shown !== "string" || !pick.factory_price_as_shown.includes("CNY")) {
      fail(label + " must keep the CNY factory price");
    }
    for (const key of ["retail_url", "factory_url"]) {
      try {
        const url = new URL(pick[key]);
        if (url.protocol !== "https:") fail(label + " " + key + " must be https");
      } catch {
        fail(label + " " + key + " is unreadable");
      }
    }
    if (pick.ncm_source !== "inferred") fail(label + " ncm_source must be inferred");
    if (typeof pick.ncm !== "string" || !pick.ncm.trim()) fail(label + " missing ncm");
    if (typeof pick.siscomex !== "string" || !pick.siscomex.trim()) fail(label + " missing siscomex");
    const image = String(pick.image || "");
    if (!/^images\/niche\/ywg-\d+\.jpg$/.test(image)) fail(label + " image must be images/niche/ywg-*.jpg");
    else if (!existsSync(join(root, image))) fail(label + " image file is missing");
    else publishedImages.add(image.split("/").pop());
  }
  const expectedImages = [
    "ywg-965167061.jpg",
    "ywg-947146265.jpg",
    "ywg-977269870.jpg",
    "ywg-970457457.jpg",
    "ywg-983281922.jpg",
    "ywg-948056866.jpg",
    "ywg-958394605.jpg",
  ];
  for (const file of expectedImages) {
    if (!publishedImages.has(file)) fail("niche published photos missing " + file);
  }
  const margin = (niche.rejected || []).find((item) => item.reason === "failed_margin");
  if (!margin || !String(margin.markup_pct_range || "").includes("26") || !String(margin.markup_pct_range).includes("59")) {
    fail("niche must record the stainless tablecloth clips at 26–59%");
  }
}
