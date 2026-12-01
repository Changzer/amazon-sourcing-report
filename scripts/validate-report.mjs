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

if (!Array.isArray(report.markets) || report.markets.length < 2) {
  fail("markets must include US and Brazil");
}

const us = report.markets.find((market) => market.id === "us");
const br = report.markets.find((market) => market.id === "br");
if (!us) fail("missing us market");
if (!br) fail("missing br market");

if (us) checkMarket(us);
if (br) checkMarket(br);

if (br) {
  if (!Array.isArray(br.editions) || br.editions.length !== 0) {
    fail("Brazil has no snapshot yet; editions must stay empty until real picks exist");
  }
  if (typeof br.pendingNote !== "string" || !br.pendingNote.trim()) {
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
    const ok = url.protocol === "https:" && (host === market.domain || host === "www." + market.domain);
    if (!ok) fail(label + " url is not " + market.domain);
    const asin = pick.url.match(/\/dp\/([A-Z0-9]{10})(?:[/?]|$)/);
    if (asin && pick.asin !== asin[1]) fail(label + " asin does not match the url");
    if (!asin && pick.asin) fail(label + " has an asin without a product url");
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
