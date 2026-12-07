(function () {
  const controls = document.querySelector("#controls");
  const reportRoot = document.querySelector("#report");

  let report = null;
  let niche = null;
  let catalog = "bestsellers";
  let marketId = "us";
  let week = "";
  let optionsMarket = null;

  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = String(value);
      else node.setAttribute(key, String(value));
    }
    for (const child of children) {
      if (child == null || child === false) continue;
      node.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function siteBase() {
    const url = new URL(window.location.href);
    if (!url.pathname.endsWith("/")) {
      if (/\.html?$/i.test(url.pathname)) url.pathname = url.pathname.replace(/[^/]+$/, "");
      else url.pathname += "/";
    }
    url.search = "";
    url.hash = "";
    return url.href;
  }

  function asset(path) {
    return new URL(path, siteBase()).href;
  }

  function currentMarket() {
    return report.markets.find((market) => market.id === marketId) || report.markets[0];
  }

  function sortedEditions(market) {
    return [...(market.editions || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  function resolveEdition(market) {
    const editions = sortedEditions(market);
    if (!editions.length) return null;
    return editions.find((edition) => edition.date === week) || editions[0];
  }

  function isLatest(market, edition) {
    return sortedEditions(market)[0]?.date === edition?.date;
  }

  function readFromUrl() {
    const params = new URLSearchParams(window.location.search);
    catalog = params.get("catalog") === "niche" ? "niche" : "bestsellers";
    const requested = params.get("market");
    marketId = report.markets.some((market) => market.id === requested) ? requested : report.markets[0].id;
    week = params.get("week") || "";
  }

  function syncUrl() {
    const url = new URL(window.location.href);
    if (catalog === "niche") url.searchParams.set("catalog", "niche");
    else url.searchParams.delete("catalog");
    url.searchParams.set("market", marketId);
    if (week) url.searchParams.set("week", week);
    else url.searchParams.delete("week");
    const next = url.pathname + url.search + url.hash;
    const current = window.location.pathname + window.location.search + window.location.hash;
    if (next !== current) history.pushState(null, "", next);
  }

  function renderActive() {
    if (catalog === "niche") renderNiche();
    else renderReport();
  }

  function syncTitle(market, edition) {
    if (!edition) {
      document.title = market.label + " · Amazon sourcing report";
      return;
    }
    document.title = market.label + " · " + edition.label + " · Amazon sourcing report";
  }

  function safeImageFile(file) {
    return typeof file === "string" && /^[A-Za-z0-9._-]+$/.test(file);
  }

  function amazonUrl(raw, market) {
    let url;
    try {
      url = new URL(raw);
    } catch {
      return null;
    }
    const host = url.hostname;
    const domain = market.domain;
    const okHost = host === domain || host === "www." + domain || host === "produto." + domain;
    if (url.protocol !== "https:" || !okHost) return null;
    return url;
  }

  function buildChrome() {
    const catalogField = h("fieldset", { id: "catalog-field" }, h("legend", { text: "Catalog" }));
    const catalogToggle = h("div", { class: "market-toggle catalog-toggle", role: "group" });
    for (const item of [
      ["bestsellers", "Bestsellers"],
      ["niche", "Niche"],
    ]) {
      const button = h("button", { type: "button", "data-catalog": item[0], "aria-pressed": "false", text: item[1] });
      button.addEventListener("click", () => {
        catalog = item[0];
        syncUrl();
        syncChrome();
        renderActive();
      });
      catalogToggle.append(button);
    }
    catalogField.append(catalogToggle);

    const marketField = h("fieldset", { id: "market-field" }, h("legend", { text: "Market" }));
    const toggle = h("div", { class: "market-toggle", role: "group" });
    for (const market of report.markets) {
      const button = h("button", { type: "button", "data-market": market.id, "aria-pressed": "false" });
      button.append(
        h("span", { class: "market-label", text: market.label }),
        h("span", { class: "market-domain", text: market.domain }),
      );
      button.addEventListener("click", () => {
        marketId = market.id;
        catalog = "bestsellers";
        syncUrl();
        syncChrome();
        renderActive();
      });
      toggle.append(button);
    }
    marketField.append(toggle);

    const weekField = h("fieldset", { id: "week-field" }, h("legend", { text: "Week" }));
    const select = h("select", { id: "week" });
    select.addEventListener("change", () => {
      const newest = sortedEditions(currentMarket())[0];
      week = select.value === newest?.date ? "" : select.value;
      catalog = "bestsellers";
      syncUrl();
      syncChrome();
      renderActive();
    });
    const latestButton = h("button", {
      type: "button",
      id: "latest",
      class: "latest-btn",
      text: "Latest week",
    });
    latestButton.addEventListener("click", () => {
      week = "";
      catalog = "bestsellers";
      syncUrl();
      syncChrome();
      renderActive();
    });
    weekField.append(
      h("div", { class: "week-controls" }, select, latestButton),
      h("p", { id: "week-status", class: "week-status" }),
    );
    controls.replaceChildren(catalogField, marketField, weekField);
  }

  function syncChrome() {
    for (const button of controls.querySelectorAll("[data-catalog]")) {
      button.setAttribute("aria-pressed", button.dataset.catalog === catalog ? "true" : "false");
    }
    const marketField = document.querySelector("#market-field");
    const weekField = document.querySelector("#week-field");
    if (catalog === "niche") {
      if (marketField) marketField.hidden = true;
      if (weekField) weekField.hidden = true;
      document.title = "Niche · Amazon sourcing report";
      return;
    }
    if (marketField) marketField.hidden = false;
    const market = currentMarket();
    for (const button of controls.querySelectorAll("[data-market]")) {
      button.setAttribute("aria-pressed", button.dataset.market === market.id ? "true" : "false");
    }
    const select = document.querySelector("#week");
    const latestButton = document.querySelector("#latest");
    const status = document.querySelector("#week-status");
    if (!market.editions || !market.editions.length) {
      weekField.hidden = true;
      return;
    }
    weekField.hidden = false;
    if (optionsMarket !== market.id) {
      select.replaceChildren();
      sortedEditions(market).forEach((edition, index) => {
        const option = document.createElement("option");
        option.value = edition.date;
        option.textContent = index === 0 ? edition.label + " (latest)" : edition.label;
        select.append(option);
      });
      optionsMarket = market.id;
    }
    const edition = resolveEdition(market);
    select.value = edition.date;
    const latest = isLatest(market, edition);
    latestButton.setAttribute("aria-pressed", latest ? "true" : "false");
    status.textContent = latest ? "Showing the latest week." : "Showing an earlier week.";
  }

  function screeningCopy(screening) {
    const base =
      "Of the " +
      screening.reviewed +
      " picks reviewed for this edition, " +
      screening.screenedOut +
      " were screened out for paperwork and are not listed";
    const breakdown = screening.screenedOutBreakdown;
    if (!breakdown) return base + ".";
    return (
      base +
      ": " +
      breakdown.light +
      " for light extra documents, " +
      breakdown.needsCertification +
      " because they need certification."
    );
  }

  function screeningBar(edition) {
    const screening = edition.screening;
    const label =
      screening.published +
      " published, " +
      screening.screenedOut +
      " screened out, of " +
      screening.reviewed +
      " reviewed";
    const bar = h("div", { class: "mix", role: "img", "aria-label": label });
    const published = h("span", { class: "mix-pub" });
    published.style.flexGrow = String(screening.published);
    published.style.flexBasis = "0";
    const screened = h("span", { class: "mix-out" });
    screened.style.flexGrow = String(screening.screenedOut);
    screened.style.flexBasis = "0";
    if (screening.published) bar.append(published);
    if (screening.screenedOut) bar.append(screened);
    const legend = h(
      "ul",
      { class: "legend" },
      h("li", {}, h("i", { class: "swatch pub", "aria-hidden": "true" }), "Published " + screening.published),
      h("li", {}, h("i", { class: "swatch out", "aria-hidden": "true" }), "Screened out " + screening.screenedOut),
    );
    return h("div", {}, bar, legend);
  }

  function categoryChart(picks) {
    const counts = new Map();
    for (const pick of picks) {
      const label = (report.categoryShort && report.categoryShort[pick.category]) || pick.category;
      const row = counts.get(label) || { label, full: pick.category, n: 0 };
      row.n += 1;
      counts.set(label, row);
    }
    const rows = [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
    const max = rows.reduce((highest, row) => Math.max(highest, row.n), 1);
    const chart = h("div", {
      class: "cats",
      role: "img",
      "aria-label": rows.map((row) => row.full + ": " + row.n).join(", ") || "No published picks",
    });
    for (const row of rows) {
      const fill = h("span", { class: "cat-fill" });
      fill.style.width = (row.n / max) * 100 + "%";
      chart.append(
        h(
          "div",
          { class: "cat" },
          h("span", { class: "cat-name", title: row.full, text: row.label }),
          h("span", { class: "cat-track" }, fill),
          h("span", { class: "cat-n", text: String(row.n) }),
        ),
      );
    }
    return chart;
  }

  function figure(pick) {
    if (!pick.image || !safeImageFile(pick.image.file)) {
      return h("figure", { class: "photo" }, h("div", { class: "photo-missing", text: "No photo in this snapshot" }));
    }
    const image = h("img", {
      src: asset("images/" + pick.image.file),
      alt: pick.image.alt || "",
      width: pick.image.width || "",
      height: pick.image.height || "",
    });
    return h("figure", { class: "photo" }, image);
  }

  function metrics(pick) {
    const parts = [];
    if (pick.price) parts.push(pick.price);
    if (pick.rating && pick.reviews) parts.push(pick.rating + " · " + pick.reviews + " reviews");
    else if (pick.rating && pick.sold) parts.push(pick.rating + " · " + pick.sold);
    else if (pick.sold) parts.push(pick.sold);
    else if (pick.rating) parts.push(pick.rating);
    else if (pick.reviews) parts.push(pick.reviews + " reviews");
    if (pick.asin) parts.push("ASIN " + pick.asin);
    else if (pick.mlb) parts.push(pick.mlb);
    return parts.join(" · ");
  }

  function listingLabel(url, market) {
    const search = url.pathname === "/s" || url.pathname.startsWith("/s/");
    if (search) return "Amazon search";
    if (market.id === "ml-br" || (market.domain && market.domain.indexOf("mercadolivre") !== -1)) {
      return "Mercado Livre listing";
    }
    if (market.domain && market.domain.indexOf("amazon") !== -1) return "Amazon listing";
    return "Listing";
  }

  function copyButton(text) {
    const button = h("button", { type: "button", class: "copy", text: "Copy" });
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = "Copied";
      } catch {
        button.textContent = "Select the term";
      }
      window.setTimeout(() => {
        button.textContent = "Copy";
      }, 1600);
    });
    return button;
  }

  function listingLink(pick, market) {
    if (!pick.url) return null;
    const url = amazonUrl(pick.url, market);
    if (!url) return null;
    return h(
      "p",
      { class: "listing" },
      h("a", {
        href: url.href,
        target: "_blank",
        rel: "noopener noreferrer",
        text: listingLabel(url, market),
      }),
    );
  }

  function anchorId(edition, pick) {
    return "pick-" + edition.date + "-" + pick.id;
  }

  function renderPick(market, edition, pick) {
    const body = h("div", { class: "pick-body" });
    const kicker = [pick.rank, pick.category].filter(Boolean).join(" · ");
    if (kicker) body.append(h("p", { class: "kicker", text: kicker }));
    body.append(h("h3", { text: pick.name }));
    const line = metrics(pick);
    if (line) body.append(h("p", { class: "metrics", text: line }));
    if (pick.duty) body.append(h("p", { class: "tags" }, h("span", { class: "tag", text: pick.duty })));
    if (pick.originalTitle) {
      body.append(
        h("p", { class: "note" }, h("span", { class: "field-label", text: "Listing title" }), pick.originalTitle),
      );
    }
    if (pick.ncm) {
      const source = pick.ncmSource ? " · " + pick.ncmSource : "";
      body.append(h("p", { class: "note" }, h("span", { class: "field-label", text: "NCM" }), pick.ncm + source));
    }
    if (pick.adminTreatment) {
      body.append(
        h("p", { class: "note" }, h("span", { class: "field-label", text: "Admin treatment" }), pick.adminTreatment),
      );
    }
    if (pick.why) {
      body.append(h("p", { class: "why" }, h("span", { class: "field-label", text: "Why it clears" }), pick.why));
    }
    if (pick.note) {
      body.append(h("p", { class: "note" }, h("span", { class: "field-label", text: "Sourcing note" }), pick.note));
    }
    if (pick.search) {
      body.append(
        h(
          "p",
          { class: "search-line" },
          h("span", { class: "field-label", text: "1688 / Yiwu search" }),
          h("span", { class: "search-term", text: pick.search }),
          copyButton(pick.search),
        ),
      );
    }
    const link = listingLink(pick, market);
    if (link) body.append(link);
    return h("article", { class: "pick", id: anchorId(edition, pick) }, figure(pick), body);
  }

  function groupLabel(pick) {
    const id = pick.id || "";
    const name = String(pick.name || "").toLowerCase();
    if (id.startsWith("screen-hydrogel") || name.includes("hydrogel")) return "Hydrogel screen films";
    if (
      id.startsWith("screen-glass") ||
      id === "jetech-glass" ||
      name.includes("tempered glass") ||
      name.includes("privacy glass") ||
      name.includes("screen protector")
    ) {
      return "Tempered glass screen protectors";
    }
    if (id.startsWith("phone-case-magsafe") || name.includes("magsafe")) return "MagSafe cases";
    if (id.startsWith("phone-case-film") || name.includes("screen film")) return "Case and film kits";
    if (id.startsWith("waterproof-pouch")) return "Waterproof phone pouches";
    if (id.startsWith("phone-case") || id === "iphone17-case") return "Phone cases";
    if (id.startsWith("vacuum-bags") || name.includes("vácuo") || name.includes("vacuo")) return "Vacuum storage bags";
    const wallHook = name.includes("gancho de parede") || name.includes("ventosa") || name.includes("cabideiro");
    if (
      (id.startsWith("velvet-hangers") || id.startsWith("wood-hangers") || id.startsWith("plastic-hangers")) &&
      !wallHook &&
      (name.includes("cabide") || id.startsWith("velvet-hangers") || id.startsWith("wood-hangers"))
    ) {
      return "Clothing hangers";
    }
    if (id.startsWith("adhesive-hooks") || name.includes("gancho adesivo") || name.includes("ganchos adesiv")) {
      return "Adhesive hooks";
    }
    if (
      id.startsWith("sprayers") ||
      id === "tramontina-sprayer" ||
      name.includes("pulverizador") ||
      name.includes("borrifador")
    ) {
      return "Manual sprayers";
    }
    if (
      id.startsWith("packing-tape") ||
      id === "double-tape" ||
      name.includes("empacotamento") ||
      name.includes("double-sided")
    ) {
      return "Packing and double-sided tape";
    }
    if (id.startsWith("artist-brushes") || name.includes("pincel")) return "Artist brushes";
    if (
      id === "chamex-paper" ||
      id.startsWith("copy-paper") ||
      id.startsWith("drawing-paper") ||
      id === "canson-pad" ||
      name.includes("papel a4") ||
      (name.includes("bloco") && name.includes("papel"))
    ) {
      return "Copy paper and drawing pads";
    }
    if (
      id.startsWith("door-hooks") ||
      id.startsWith("broom-holders") ||
      id.startsWith("key-holders") ||
      id.startsWith("shaver-holder") ||
      name.includes("cabideiro") ||
      name.includes("gancho de parede") ||
      name.includes("ventosa") ||
      name.includes("gancho de rede") ||
      name.includes("porta chaves") ||
      name.includes("porta vassoura") ||
      name.includes("suporte de vassoura") ||
      name.includes("suporte vassoura") ||
      name.includes("porta esponja")
    ) {
      return "Hooks and holders";
    }
    if (id.startsWith("drawer-organizers")) return "Drawer organizers";
    if (id.startsWith("laundry-bags")) return "Laundry bags";
    if (id.startsWith("resistance-bands")) return "Resistance bands";
    if (id.startsWith("ankle-weights")) return "Ankle weights";
    if (id.startsWith("sports-balls")) return "Sports balls";
    if (id.startsWith("yoga-mats")) return "Yoga mats";
    if (id.startsWith("tool-kits")) return "Hand tool kits";
    if (
      id.startsWith("kitchen-knives") ||
      id.startsWith("cookware") ||
      id.startsWith("flatware") ||
      id.startsWith("food-containers") ||
      id.startsWith("steel-bowls")
    ) {
      return "Kitchenware";
    }
    if (id.startsWith("hose-holder")) return "Hose holders";
    if (id.startsWith("correction-tape") || id.startsWith("tape-glue")) return "Correction tape and tape glue";
    if (id === "pack-lixo" || id.startsWith("trash-bags")) return "Trash bags";
    if (id === "pentel-energel" || id.startsWith("ballpoint-pen")) return "Gel and ballpoint pens";
    if (id.startsWith("swim-cap") || id.startsWith("swim-goggles") || id.startsWith("earplugs")) return "Swim gear";
    if (id === "scotch-brite" || id.startsWith("cleaning-cloths") || (id.startsWith("sponges") && !name.includes("porta esponja")) || id.startsWith("squeegee")) {
      return "Sponges, cloths, and squeegees";
    }
    if (id === "sticky-notes" || id.startsWith("notebooks") || id.startsWith("pp-folder")) {
      return "Notebooks, folders, and sticky notes";
    }
    if (id === "souza-canvas" || id.startsWith("oil-pastels")) return "Canvas and oil pastels";
    return null;
  }

  function catalogRows(picks) {
    const rows = [];
    const index = new Map();
    for (const pick of picks) {
      const label = groupLabel(pick);
      if (!label) {
        rows.push({ label: null, picks: [pick] });
        continue;
      }
      let row = index.get(label);
      if (!row) {
        row = { label, picks: [] };
        index.set(label, row);
        rows.push(row);
      }
      row.picks.push(pick);
    }
    return rows;
  }

  function variantThumb(pick) {
    if (!pick.image || !safeImageFile(pick.image.file)) {
      return h("div", { class: "variant-missing", text: "No photo" });
    }
    return h("img", {
      src: asset("images/" + pick.image.file),
      alt: pick.image.alt || "",
      width: "72",
      height: "72",
    });
  }

  function renderVariant(market, edition, pick, showNcm, showTreatment) {
    const body = h("div", { class: "variant-body" });
    body.append(h("h4", { text: pick.name }));
    const line = metrics(pick);
    if (line) body.append(h("p", { class: "metrics", text: line }));
    if (pick.originalTitle) {
      body.append(h("p", { class: "note" }, h("span", { class: "field-label", text: "Listing title" }), pick.originalTitle));
    }
    if (showNcm && pick.ncm) {
      const source = pick.ncmSource ? " · " + pick.ncmSource : "";
      body.append(h("p", { class: "note" }, h("span", { class: "field-label", text: "NCM" }), pick.ncm + source));
    }
    if (showTreatment && pick.adminTreatment) {
      body.append(
        h("p", { class: "note" }, h("span", { class: "field-label", text: "Admin treatment" }), pick.adminTreatment),
      );
    }
    if (pick.why) body.append(h("p", { class: "why" }, h("span", { class: "field-label", text: "Why it clears" }), pick.why));
    const link = listingLink(pick, market);
    if (link) body.append(link);
    return h("li", { id: anchorId(edition, pick) }, variantThumb(pick), body);
  }

  function renderGroup(market, edition, label, picks) {
    const body = h("div", { class: "pick-body" });
    body.append(h("p", { class: "kicker", text: picks.length + " listings" }));
    body.append(h("h3", { text: label }));
    const ncms = [...new Set(picks.map((pick) => pick.ncm).filter(Boolean))];
    const treatments = [...new Set(picks.map((pick) => pick.adminTreatment).filter(Boolean))];
    if (ncms.length === 1) {
      const source = picks.find((pick) => pick.ncmSource)?.ncmSource;
      body.append(
        h("p", { class: "note" }, h("span", { class: "field-label", text: "NCM" }), ncms[0] + (source ? " · " + source : "")),
      );
    }
    if (treatments.length === 1) {
      body.append(h("p", { class: "note" }, h("span", { class: "field-label", text: "Admin treatment" }), treatments[0]));
    }
    const list = h("ul", { class: "variant-list" });
    for (const pick of picks) list.append(renderVariant(market, edition, pick, ncms.length !== 1, treatments.length !== 1));
    body.append(list);
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return h("article", { class: "pick pick-group", id: "group-" + edition.date + "-" + slug }, body);
  }

  function cell(text, className) {
    return h("td", className ? { class: className } : {}, text || "");
  }

  function editionUsesSold(edition) {
    return edition.picks.some((pick) => pick.sold && (pick.reviews == null || pick.reviews === ""));
  }

  function editionUsesNcm(edition) {
    return edition.picks.some((pick) => pick.ncm);
  }

  function renderTable(market, edition) {
    const sold = editionUsesSold(edition);
    const ncm = editionUsesNcm(edition);
    const head = h("tr");
    const columns = [
      ["Product", ""],
      ["Category", ""],
      ["Price", "num"],
      ["Rank", "num"],
      ["Rating", "num"],
      [sold ? "Sold" : "Reviews", "num"],
      ["1688 / Yiwu", ""],
      ["Extra duty note", ""],
    ];
    if (ncm) columns.push(["NCM", ""], ["NCM source", ""], ["Admin treatment", ""]);
    columns.push(["Link", ""]);
    for (const [label, className] of columns) {
      head.append(h("th", { scope: "col", class: className || null, text: label }));
    }
    const body = h("tbody");
    for (const pick of edition.picks) {
      const url = pick.url ? amazonUrl(pick.url, market) : null;
      const linkCell = h("td");
      if (url) {
        linkCell.append(
          h("a", {
            href: url.href,
            target: "_blank",
            rel: "noopener noreferrer",
            text: listingLabel(url, market),
          }),
        );
      }
      const nameCell = h("td");
      nameCell.append(h("a", { href: "#" + anchorId(edition, pick), text: pick.name }));
      const cells = [
        nameCell,
        cell(pick.category),
        cell(pick.price, "num"),
        cell(pick.rank, "num"),
        cell(pick.rating, "num"),
        cell(sold ? pick.sold : pick.reviews, "num"),
        cell(pick.search),
        cell(pick.duty),
      ];
      if (ncm) cells.push(cell(pick.ncm), cell(pick.ncmSource), cell(pick.adminTreatment));
      cells.push(linkCell);
      body.append(h("tr", {}, ...cells));
    }
    const table = h("table", { class: ncm ? "table-ncm" : null }, h("thead", {}, head), body);
    const caption = ncm
      ? "NCM source is inferred when the listing did not print a code. Admin treatment is the Siscomex note recorded for that code. Extra duty note is only what this snapshot called out on top of that."
      : "Section 301 applies to nearly all of these Chinese-origin goods and is not repeated on each row. Extra duty note is only what this snapshot called out on top of that.";
    return h(
      "section",
      { class: "block", id: "table" },
      h("h2", { text: "Comparison table" }),
      h("div", { class: "table-wrap" }, table),
      h("p", { class: "caption", text: caption }),
    );
  }

  function renderPending(market) {
    const agencies = Array.isArray(market.agencies) && market.agencies.length ? market.agencies.join(", ") : "";
    return h(
      "section",
      { class: "pending" },
      h("h2", { text: market.label }),
      h("p", { class: "pending-note", text: market.pendingNote || "" }),
      agencies
        ? h(
            "p",
            { class: "pending-sub", text: "Brazil's import screen is stricter (" + agencies + ", and similar). When in doubt, leave the item out." },
          )
        : null,
    );
  }

  function screenNote(market) {
    if (!market.screeningMethod) return "";
    const method = "Screen: " + market.screeningMethod.replace(/\.+\s*$/, "") + ". ";
    if (market.id === "ml-br") {
      return method + "Amazon Brazil uses the same NCM and Siscomex rule, plus the China-export screen.";
    }
    return method;
  }

  function renderReport() {
    const market = currentMarket();
    const edition = resolveEdition(market);
    syncTitle(market, edition);
    if (!edition) {
      reportRoot.replaceChildren(renderPending(market));
      return;
    }
    const latest = isLatest(market, edition);
    const bits = [];
    if (edition.captured) bits.push("Captured " + edition.captured + ".");
    if (market.currency) bits.push("Prices in " + market.currency + ".");
    bits.push("Rank is the category Best Sellers position, not an overall sales rank.");
    const method = screenNote(market);
    const parts = [
      h(
        "header",
        { class: "edition-head" },
        h("p", { class: "week-flag", text: latest ? "Latest week" : "Earlier snapshot" }),
        h("h2", { class: "edition-title", text: edition.label }),
        h("p", { class: "captured", text: bits.join(" ") }),
        method ? h("p", { class: "captured", text: method }) : null,
      ),
      h(
        "section",
        { class: "stats", "aria-label": "Screening counts" },
        h("div", { class: "stat" }, h("b", { text: String(edition.screening.reviewed) }), h("span", { text: "Picks reviewed" })),
        h("div", { class: "stat" }, h("b", { text: String(edition.screening.published) }), h("span", { text: "Published" })),
        h("div", { class: "stat out" }, h("b", { text: String(edition.screening.screenedOut) }), h("span", { text: "Screened out" })),
      ),
      h(
        "div",
        { class: "split" },
        h(
          "section",
          { class: "panel" },
          h("h3", { text: "Paperwork screen" }),
          screeningBar(edition),
          h("p", { class: "caption", text: screeningCopy(edition.screening) + " Published picks are Clean only." }),
        ),
        h(
          "section",
          { class: "panel" },
          h("h3", { text: "Category mix" }),
          categoryChart(edition.picks),
          h("p", { class: "caption", text: "Counts are published Clean picks in this edition, not the whole Best Sellers list." }),
        ),
      ),
    ];
    if (edition.highlights && edition.highlights.length) {
      const list = h("ul", { class: "highlights" });
      for (const item of edition.highlights) list.append(h("li", { text: item }));
      parts.push(h("section", { class: "block" }, h("h2", { text: "This edition" }), list));
    }
    const rows = catalogRows(edition.picks);
    const grouped = rows.some((row) => row.picks.length > 1);
    const catalog = h(
      "section",
      { class: "block", id: "catalog" },
      h("h2", { text: "Published catalog" }),
      h("p", {
        text: latest
          ? "Live catalog. Every item below is a Clean pick from the latest week: no certificate, and no special China export document."
          : "Clean picks from this earlier snapshot. The live catalog is the latest week.",
      }),
      grouped
        ? h("p", {
            class: "caption",
            text: "Near-duplicate listings are grouped here so the catalog stays readable. Each line is still its own published pick. The comparison table lists every listing.",
          })
        : null,
    );
    for (const row of rows) {
      catalog.append(
        row.picks.length > 1 ? renderGroup(market, edition, row.label, row.picks) : renderPick(market, edition, row.picks[0]),
      );
    }
    parts.push(catalog, renderTable(market, edition));
    if (market.coverage && market.coverage.length) {
      const list = h("ul", { class: "coverage" });
      for (const item of market.coverage) list.append(h("li", { text: item }));
      parts.push(h("details", { class: "block" }, h("summary", { text: "Coverage notes" }), list));
    }
    if (market.sourceLists && market.sourceLists.length) {
      const list = h("ul", { class: "lists" });
      for (const item of market.sourceLists) {
        const url = amazonUrl(item.href, market);
        const li = h("li");
        if (url) {
          li.append(h("a", { href: url.href, target: "_blank", rel: "noopener noreferrer", text: item.title }));
        } else {
          li.textContent = item.title;
        }
        list.append(li);
      }
      parts.push(h("details", { class: "block" }, h("summary", { text: "Best Sellers lists checked" }), list));
    }
    reportRoot.replaceChildren(...parts);
  }

  function httpsUrl(raw) {
    let url;
    try {
      url = new URL(raw);
    } catch {
      return null;
    }
    if (url.protocol !== "https:") return null;
    return url;
  }

  function externalLink(href, text) {
    const url = httpsUrl(href);
    if (!url) return h("span", { text: text || href || "" });
    return h("a", { href: url.href, target: "_blank", rel: "noopener noreferrer", text: text || url.href });
  }

  function formatMarkup(value) {
    const rounded = Math.round(Number(value));
    if (!Number.isFinite(rounded)) return "";
    return rounded.toLocaleString("en-US") + "%";
  }

  function nichePhoto(pick) {
    const name = String(pick.image || "").split("/").pop();
    if (!/^ywg-\d+\.jpg$/.test(name)) {
      return h("figure", { class: "photo" }, h("div", { class: "photo-missing", text: "No photo in this snapshot" }));
    }
    return h("figure", { class: "photo" }, h("img", { src: asset("images/niche/" + name), alt: pick.name || "" }));
  }

  function renderNichePick(pick) {
    const body = h("div", { class: "pick-body" });
    body.append(h("p", { class: "kicker", text: pick.market || "Amazon US" }));
    body.append(h("h3", { text: pick.name }));
    const bits = [];
    if (pick.retail_price_as_shown) bits.push(pick.retail_price_as_shown);
    if (pick.factory_price_as_shown) bits.push(pick.factory_price_as_shown);
    if (pick.markup_pct != null) bits.push(formatMarkup(pick.markup_pct) + " markup");
    if (bits.length) body.append(h("p", { class: "metrics", text: bits.join(" · ") }));
    if (pick.why_niche) {
      body.append(h("p", { class: "why" }, h("span", { class: "field-label", text: "Why it is niche" }), pick.why_niche));
    }
    if (pick.factory_unit_note) {
      body.append(h("p", { class: "note" }, h("span", { class: "field-label", text: "Pack and price" }), pick.factory_unit_note));
    }
    if (pick.pack_moq) {
      body.append(h("p", { class: "note" }, h("span", { class: "field-label", text: "MOQ" }), pick.pack_moq));
    }
    if (pick.ncm) {
      const source = pick.ncm_source ? " · " + pick.ncm_source : "";
      body.append(h("p", { class: "note" }, h("span", { class: "field-label", text: "NCM" }), pick.ncm + source));
    }
    if (pick.siscomex) {
      body.append(h("p", { class: "note" }, h("span", { class: "field-label", text: "Siscomex" }), pick.siscomex));
    }
    if (pick.why_clean) {
      body.append(h("p", { class: "why" }, h("span", { class: "field-label", text: "Why it clears" }), pick.why_clean));
    }
    const links = h("p", { class: "listing" });
    if (pick.retail_url) links.append(externalLink(pick.retail_url, "Amazon listing " + (pick.listing_id || "")));
    if (pick.factory_url) {
      if (links.childNodes.length) links.append(document.createTextNode(" · "));
      links.append(externalLink(pick.factory_url, "Factory page"));
    }
    if (links.childNodes.length) body.append(links);
    return h("article", { class: "pick", id: pick.id }, nichePhoto(pick), body);
  }

  function nicheCell(text, className) {
    return h("td", className ? { class: className } : {}, text || "");
  }

  function renderNiche() {
    if (!niche || !Array.isArray(niche.published)) {
      reportRoot.replaceChildren(
        h("p", { class: "error", text: "The Niche list could not be loaded. Open this site over HTTP so data/niche.json can be read." }),
      );
      return;
    }
    const fx = niche.fx || {};
    const coverage = niche.coverage || {};
    const method = h(
      "header",
      { class: "edition-head" },
      h("p", { class: "week-flag", text: "Niche" }),
      h("h2", { class: "edition-title", text: niche.title || "Niche" }),
      h("p", {
        class: "captured",
        text:
          "Captured " +
          (niche.captured || coverage.capture_window || "this edition") +
          ". These picks are not from Best Sellers, Movers & Shakers, or Mais vendidos.",
      }),
      h("p", {
        class: "captured",
        text: "Markup = (marketplace retail − factory unit price) / factory unit price. A pick is published only when that markup is strictly above 300%. This is factory-to-retail markup, not landed net margin. No freight, duty, or marketplace fees were estimated.",
      }),
      h("p", { class: "captured" },
        "FX: 1 CNY = " +
          fx.CNY_USD +
          " USD, and 1 USD = " +
          fx.USD_CNY +
          " CNY, from ExchangeRate-API" +
          (fx.time_last_update_asia_shanghai ? " at " + fx.time_last_update_asia_shanghai : "") +
          ". ",
        externalLink(fx.source && fx.source.split(" ")[0], "ExchangeRate-API"),
        ". Original CNY factory prices and USD retail prices are both shown.",
      ),
      h("p", {
        class: "captured",
        text:
          "The clean-import screen is the same as the weekly catalogs. " +
          (typeof coverage.brazil_comparables === "string" && coverage.brazil_comparables.trim()
            ? "Brazil retail comparables: " + coverage.brazil_comparables
            : "Brazil retail comparables were not published in this edition. Inferred NCMs and Siscomex notes are still shown so a Brazil import read is possible."),
      }),
    );
    const catalog = h(
      "section",
      { class: "block", id: "catalog" },
      h("h2", { text: "Published picks" }),
      h("p", {
        text:
          niche.published.length +
          " factory-to-retail picks. Headline markup on the published regular prices runs from " +
          formatMarkup(coverage.markup_range_published_pct && coverage.markup_range_published_pct[0]) +
          " to " +
          formatMarkup(coverage.markup_range_published_pct && coverage.markup_range_published_pct[1]) +
          ".",
      }),
    );
    for (const pick of niche.published) catalog.append(renderNichePick(pick));

    const priceHead = h("tr");
    for (const label of ["Product", "Retail", "Factory price", "Unit used", "Markup", "IDs"]) {
      priceHead.append(h("th", { scope: "col", text: label }));
    }
    const priceBody = h("tbody");
    for (const pick of niche.published) {
      const ids = h("td");
      if (pick.listing_id) ids.append(externalLink(pick.retail_url, pick.listing_id));
      if (pick.factory_url) {
        ids.append(document.createTextNode(pick.listing_id ? " · " : ""));
        ids.append(externalLink(pick.factory_url, "Factory"));
      }
      priceBody.append(
        h(
          "tr",
          {},
          nicheCell(pick.name),
          nicheCell(pick.retail_price_as_shown),
          nicheCell(pick.factory_price_as_shown),
          nicheCell(
            (pick.factory_unit_used_cny != null ? "CNY " + pick.factory_unit_used_cny : "") +
              (pick.factory_usd != null ? " · USD " + pick.factory_usd : ""),
          ),
          nicheCell(formatMarkup(pick.markup_pct), "num"),
          ids,
        ),
      );
    }
    const screenHead = h("tr");
    for (const label of ["Product", "Factory", "NCM", "NCM source", "Siscomex", "Why it clears"]) {
      screenHead.append(h("th", { scope: "col", text: label }));
    }
    const screenBody = h("tbody");
    for (const pick of niche.published) {
      screenBody.append(
        h(
          "tr",
          {},
          nicheCell(pick.name),
          nicheCell(pick.factory_source),
          nicheCell(pick.ncm),
          nicheCell(pick.ncm_source),
          nicheCell(pick.siscomex),
          nicheCell(pick.why_clean),
        ),
      );
    }
    const failed = (niche.rejected || []).filter((item) => item.reason === "failed_margin");
    const incomplete = (niche.rejected || []).filter((item) => item.reason !== "failed_margin");
    const rejectList = h("ul", { class: "coverage" });
    for (const item of failed.concat(incomplete)) {
      const bits = [item.name];
      if (item.markup_pct_range) bits.push(item.markup_pct_range);
      if (item.notes) bits.push(item.notes);
      rejectList.append(h("li", { text: bits.join(" — ") }));
    }
    const marginDetail = failed
      .map((item) => item.name + (item.markup_pct_range ? ", " + item.markup_pct_range : ""))
      .join("; ");
    const coverageNote =
      coverage.candidates_pursued +
      " leads, " +
      coverage.published +
      " published, " +
      coverage.failed_margin +
      " failed margin" +
      (marginDetail ? " (" + marginDetail + ")" : "") +
      ", " +
      coverage.failed_clean_screen +
      " failed the clean screen, " +
      coverage.incomplete_price_or_match +
      " incomplete.";
    reportRoot.replaceChildren(
      method,
      catalog,
      h(
        "section",
        { class: "block", id: "table" },
        h("h2", { text: "Prices" }),
        h("div", { class: "table-wrap" }, h("table", { class: "table-ncm" }, h("thead", {}, priceHead), priceBody)),
        h("p", {
          class: "caption",
          text: "Retail stays in the USD amount shown on Amazon. Factory prices stay in CNY. USD next to the unit used is only the FX conversion of that CNY unit.",
        }),
      ),
      h(
        "section",
        { class: "block" },
        h("h2", { text: "Sourcing and screen" }),
        h("div", { class: "table-wrap" }, h("table", { class: "table-ncm" }, h("thead", {}, screenHead), screenBody)),
      ),
      h(
        "section",
        { class: "block" },
        h("h2", { text: "Coverage" }),
        h("p", { text: coverageNote }),
        coverage.note_on_count ? h("p", { text: coverage.note_on_count }) : null,
        rejectList,
      ),
    );
  }

  fetch(asset("data/report.json"), { cache: "no-cache" })
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    })
    .then((data) => {
      if (!data || !Array.isArray(data.markets) || !data.markets.length) {
        throw new Error("Report has no markets");
      }
      report = data;
      return fetch(asset("data/niche.json"), { cache: "no-cache" })
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null)
        .then((nicheData) => {
          niche = nicheData;
          readFromUrl();
          buildChrome();
          syncChrome();
          renderActive();
          const slot = document.querySelector("#next-update");
          if (slot && data.nextUpdate) slot.textContent = data.nextUpdate;
        });
    })
    .catch(() => {
      reportRoot.replaceChildren(
        h("p", {
          class: "error",
          text: "The report data could not be loaded. Open this site over HTTP so data/report.json can be read.",
        }),
      );
    });

  window.addEventListener("popstate", () => {
    if (!report) return;
    readFromUrl();
    syncChrome();
    renderActive();
  });
})();
