# Amazon sourcing report

Public weekly briefing for Abel Chang's Amazon sourcing team. Teammates open a static page in the browser. There is no sign-in and no app.

The deploy workflow is `.github/workflows/pages.yml`. It runs when `main` changes: it checks `data/report.json`, then publishes the static files.

In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**. After that workflow runs, the site is:

https://changzer.github.io/amazon-sourcing-report/

## What gets published

Three markets share one rule. Publish a product only when it needs no certification and no special China export documents. An ordinary commercial invoice and packing list are enough. When in doubt, leave the item out.

- **Amazon US** (`amazon.com`). The catalog lists Clean picks only. The page can say how many reviewed picks were screened out for paperwork. It does not list Light or Needs-certification products.
- **Amazon Brazil** (`amazon.com.br`). The same Clean rule applies. The Dec 1, 2026 edition uses NCM plus Siscomex administrative treatment (tratamento administrativo), plus the China-export screen. An item passes when every plausible NCM is clean for the actual product. An empty product list is not a snapshot.
- **Mercado Livre** (`mercadolivre.com.br`). The first snapshot is Dec 1, 2026. The Brazil screen uses an 8-digit NCM plus Siscomex administrative treatment (tratamento administrativo). An item passes when every plausible NCM is clean for that product. Listings may have no ASIN and no review count; the page shows the Mercado Livre item id (`mlb`) and the sold count instead.

This is a practical screen, not legal advice. Confirm documents and duties with a freight forwarder or customs broker. Amazon may still ask for its own papers. Keep duty notes that belong to a published Clean pick, such as Section 232 on steel staples or velvet-hanger hooks.

Ranks, prices, ratings, review counts, ASINs, and certification labels come from that week's snapshot. Do not invent them. If a field is missing, omit it.

The **Niche** tab is a separate catalog, not a fourth market. Open it with `?catalog=niche`. Bestsellers stay the default (`?catalog=bestsellers`, or omit `catalog`). `?market=` and `?week=` still select the weekly catalogs and are not used to identify Niche. Niche picks live in `data/niche.json`, with photos in `images/niche/`. A pick is published only when factory-to-retail markup is strictly above 300%. That markup is not landed net margin. The first edition was captured Friday, 4 December 2026, about 10:00–10:20 AM Asia/Shanghai. The Dec 7, 2026 edition replaced it, captured Monday, 7 December 2026, about 9:15–9:30 AM Asia/Shanghai.

## How to add a week

1. Edit `data/report.json`.
2. Under `markets` → `us`, `br`, or `ml-br`, add an edition. Set `date` to `YYYY-MM-DD`. The page treats the newest date as the latest week.
3. Put only Clean picks in `picks`. Set `screening.reviewed`, `screening.published`, and `screening.screenedOut` so published equals the number of picks, and reviewed equals published plus screened out. `screenedOutBreakdown` may count light paperwork and needs-certification picks. Do not add those products to `picks`.
4. Copy new photos into `images/` and set `image.file` to the filename. Do not hotlink Amazon. Leave `image` off when the snapshot has no photo.
5. The Dec 1, 2026 Amazon Brazil edition and the Mercado Livre edition use NCM plus Siscomex administrative treatment. Brazil also keeps the China-export screen. An item passes when every plausible NCM is clean for that product. Add later weeks the same way. Remove `pendingNote` once a market has an edition. An empty product list is not a snapshot. A Mercado Livre pick may set `asin` and `reviews` to null when `mlb` and `sold` are present.
6. Run `node scripts/validate-report.mjs`.
7. Open a pull request. The Pages workflow checks the data, then deploys `main`.

`scripts/validate-report.mjs` also checks the Nov 29 and Nov 30 US editions shipped with the first publish. Update that expected list only when those snapshots themselves change.

## Preview locally

From the repo root:

```bash
python3 -m http.server 8765
```

Open http://127.0.0.1:8765/

## Layout

- `index.html`, `css/report.css`, `js/report.js` — the report
- `data/report.json` — markets, editions, and picks
- `data/niche.json` — Niche picks, FX, and coverage
- `images/` — product photos, including the original download set
- `images/niche/` — official Yiwugo photos for published Niche picks
- `.github/workflows/pages.yml` — validates the data and deploys GitHub Pages

The page only shows photos referenced by a published pick. Other files in `images/` are kept in the repo and are not catalog entries.
