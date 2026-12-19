<div align="center">
  <img src="assets/leetlab-mark.svg" width="112" height="112" alt="LeetLAB logo">
  <h1>LeetLAB</h1>
  <p><strong>Turn LeetCode practice into a smarter interview-prep lab.</strong></p>
  <p>Company frequency insights, a personal practice tracker, and useful signals—right on the problem page.</p>
  <p>
    <a href="#features">Features</a> ·
    <a href="#technology-stack">Tech stack</a> ·
    <a href="#install-from-source">Install</a> ·
    <a href="#privacy">Privacy</a>
  </p>
</div>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.7%2B-3178C6?logo=typescript&logoColor=white">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Browser_extension-Manifest_V3-4285F4?logo=googlechrome&logoColor=white">
  <img alt="esbuild" src="https://img.shields.io/badge/Bundler-esbuild-FFCF00?logo=esbuild&logoColor=222222">
  <img alt="Vitest" src="https://img.shields.io/badge/Tests-Vitest-6E9F18?logo=vitest&logoColor=white">
  <img alt="Node.js 22+" src="https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white">
</p>

LeetLAB is a local-first Chromium Manifest V3 extension for coding-interview preparation. It brings community-sourced company frequency insights and a lightweight practice workflow to `leetcode.com` and `leetcode.cn`—without requiring a LeetCode login, Premium subscription, or hosted backend.

> **Important:** “Interview likelihood” is a prioritization heuristic, not a statistically calibrated probability. Community datasets are incomplete, may be biased, and can become stale.

## Features

- Detects problem slugs on `leetcode.com/problems/*` and `leetcode.cn/problems/*`.
- Observes LeetCode's single-page-app DOM and updates the panel as problems change.
- Mounts a compact, collapsible panel below the question title and remounts it if the host page removes it.
- Displays a heuristic score, priority band, company rows, frequency windows, company search, and sorting.
- Provides a topic-overlap fallback when an exact problem record is missing.
- Tracks problems as **To do**, **Review**, or **Solved**, with local progress export and clearing controls.
- Supports automatic/light/dark panel themes and stores preferences locally.
- Validates bundled and cached datasets; a missing or invalid dataset fails closed.
- Optional raw-GitHub JSON refresh is disabled by default and requires explicit host permission.
- No analytics, remote scripts, account identifiers, code submissions, cookies, or credentials are collected.

## Technology stack

| Area | Technologies | Role |
| --- | --- | --- |
| Extension logic | TypeScript, Chrome/Edge Extension APIs (Manifest V3) | Content scripts, popup, options, storage, alarms, and optional permissions |
| User interface | HTML5, CSS3 | Toolbar dashboard, settings page, and LeetCode insights panel |
| Build | Node.js 22+, npm, esbuild | Dataset tooling, type-safe bundles, static assets, and package-size checks |
| Quality | TypeScript compiler, ESLint, Vitest | Type checking, linting, and unit/regression tests |
| Dataset | Node.js scripts, Git, public CSV sources, LeetCode public problem metadata | Build-time normalization, validation, and local dataset generation |

The extension UI is bundled locally. It does not load remote JavaScript, stylesheets, fonts, or analytics. Internet access is needed only for initial dependency installation, optional dataset generation, or an explicitly enabled dataset refresh.

## Install from source

Requirements: Node.js 22+, npm, and Git.

```bash
npm install
npm run build:dataset
npm run check
```

`build:dataset` fetches public community sources and LeetCode metadata; internet access is required. The generated dataset is bundled locally and is not fetched by the extension at runtime.

1. Open `edge://extensions` in Edge (or `chrome://extensions` in Chrome).
2. Enable **Developer mode**.
3. Select **Load unpacked** and choose the generated `dist/` folder.
4. Open a LeetCode problem page.
5. Use the extension toolbar icon to open settings.

Do not load the repository root; load `dist/`. When updating an existing install, click **Reload** for LeetLAB on the extensions page, then refresh the LeetCode tab.

## Edge installation

LeetLAB loaded in Microsoft Edge's extension manager:

<p align="center">
  <img src="screenshots/edge-extension.png" alt="LeetLAB enabled in Microsoft Edge" width="850">
</p>

## Dataset compiler

```bash
npm run build:dataset
npm run build
```

The compiler shallow-clones configured public GitHub repositories, scans CSV files recursively, infers company names and recency windows from file paths, normalizes problem slugs, and imports numeric frequency values where available. It can enrich problem titles, difficulty, and topic tags using LeetCode's public problemset GraphQL endpoint **at build time**. Set `LEETINTEL_FETCH_TOPICS=0` to skip that optional enrichment.

Default sources:

- [liquidslr/leetcode-company-wise-problems](https://github.com/liquidslr/leetcode-company-wise-problems)
- [snehasishroy/leetcode-companywise-interview-questions](https://github.com/snehasishroy/leetcode-companywise-interview-questions)

Review upstream repository licenses and attribution requirements before redistributing generated data. The MIT license in this repository applies to LeetLAB source code, not upstream datasets.

Configure other public repositories with `LEETINTEL_DATA_REPOS`:

```bash
LEETINTEL_DATA_REPOS='[{"repository":"https://github.com/owner/repo.git","branch":"main","attribution":"owner/repo"}]' npm run build:dataset
```

The compiler supports common CSV column aliases for URL/slug, title, company, difficulty, frequency, and topic tags. Percent-labelled frequency columns are interpreted as percentages (so `1` means 1%); unitless values from 0 through 1 are interpreted as normalized shares. Missing values remain null. CSVs with malformed quoting or duplicate headers are rejected.

Snapshot dates are extracted from update/snapshot markers in repository README files. The newest matching date is selected. If a source has no recognizable date, it is marked unknown and the UI treats the data as potentially stale. Metadata snapshots are explicitly classified as `problem-metadata` and do not make company-frequency data appear fresh.

To use this compiler for a public release, inspect the generated dataset and source attributions. The compiler is not a guarantee that upstream CSVs are accurate or licensed for redistribution.

## Score interpretation

The score is calculated locally from the company-frequency signals and problem difficulty. It is clamped to 0–1 and displayed as a percentage. It must not be interpreted as “a 90% chance an interviewer will ask this problem.” If an exact company record is unavailable, the fallback estimates similarity from locally bundled topic tags and labels the result as an estimate.

## Data freshness

Freshness is based on `company-frequency` source snapshots, not the dataset generation date or the topic metadata fetch date. A missing, older-than-90-day, or unexpectedly future-dated frequency snapshot is flagged as potentially stale.

## Optional dataset refresh

Automatic refresh is disabled by default.

1. Host a schema-version-1 dataset JSON at a direct `https://raw.githubusercontent.com/.../*.json` URL.
2. Open LeetLAB settings from the toolbar icon.
3. Enter the raw JSON URL and enable refresh.
4. Grant the optional `raw.githubusercontent.com` host permission when Chrome asks.
5. Save settings and use **Refresh now** to test.

The service worker rejects redirects, omits credentials, enforces a 5 MB response limit, validates the dataset schema, and only replaces the local cache after successful validation. Runtime refresh is the only optional external request made by the extension.

## Architecture

```text
LeetCode problem page
        │
        ▼
src/content.ts ── SPA MutationObserver / slug + topic extraction
        │
        ├──────────────► src/ui/panel.ts + styles/panel.css
        │
        ▼
src/data/loader.ts ── chrome.storage.local cache / bundled JSON
        │
        ├── exact company-frequency record
        └── topic-overlap fallback

src/background.ts ── MV3 event-driven service worker
        ├── settings and preferences
        ├── startup/install alarm restoration
        └── explicit opt-in raw GitHub refresh

scripts/build-dataset.mjs ── public CSV repositories + optional topic metadata
scripts/build.mjs ── esbuild bundles + copies static assets into dist/
```

## Project structure

```text
manifest.json
options.html
popup.html
assets/
  leetlab-mark.svg
icons/
  icon16.png
  icon32.png
  icon48.png
  icon128.png
src/
  background.ts
  content.ts
  options.ts
  popup.ts
  types.ts
  data/
    likelihood.ts
    loader.ts
    schema.ts
  ui/panel.ts
styles/
  panel.css
  options.css
  popup.css
scripts/
  build.mjs
  build-dataset.mjs
public/data/dataset.json
tests/
  dataset-compiler.test.ts
  fallback.test.ts
  freshness.test.ts
  likelihood.test.ts
  schema.test.ts
```

## Quality checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

`npm run check` runs the configured checks. The build script enforces the content-script gzip budget and an aggregate compressed-size estimate. The aggregate estimate is conservative and is not identical to the final Chrome Web Store ZIP size.

## Privacy

The extension does not inspect code editor contents, submissions, cookies, account identifiers, passwords, or browsing history. Settings and dataset cache stay in `chrome.storage.local`. The default runtime path does not make network requests. Optional refresh contacts only the user-configured raw GitHub JSON URL after permission is granted.

## License

LeetLAB source code is MIT licensed. Community datasets remain subject to their original licenses and terms.

## Toolbar popup

Click the pinned LeetLAB toolbar icon to open the compact dashboard. On a supported LeetCode problem tab it shows the detected problem, heuristic interview signal, company list, source freshness, and 30D/3M/6M/1Y/all-time frequency filters. Use the sort selector to switch between frequency and alphabetical order. The external-link control opens the problem; the gear or Preferences link opens extension settings. On other tabs, the popup prompts you to open LeetCode.

Company identity tiles are generated locally from each company name (brand-coloured monograms for recognized companies, neutral initials otherwise). They are not official trademark logo artwork. This avoids sending company names or browsing activity to third-party logo services and works offline. The popup automatically lists every company present in the active dataset; no static company whitelist is required.

### Visual system

The original LeetLAB mark pairs a precise terminal-style “L” with a rising signal path, rendered in mint and lime over midnight navy. Its editable SVG master is `assets/leetlab-mark.svg`; the extension uses transparent 16, 32, 48, and 128 px PNG exports. The popup uses that palette with compact data typography, tabular percentages, and a system-font stack (`Inter`, SF Pro, Segoe UI). Fonts and scripts are bundled/system-provided; no remote font or script requests are made.
