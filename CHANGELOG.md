# Changelog

## 1.3.0 — 2026-12-16

### Changed
- Rebranded the extension as LeetLAB and replaced the placeholder letter icon with an original terminal-and-signal mark.
- Kept existing `leetintel.*` storage keys and `LEETINTEL_*` build variables to preserve user data and build scripts.

### Added
- Practice dashboard in extension options with To do, Review, and Solved counts.
- Local export of tracked problem progress as JSON and one-click local clearing.
- Updated company data source list with the 27 August 2026 Kdmeenaa fork as an additional snapshot candidate.
- Regression tests for README snapshot-date selection and practice-summary aggregation.

### Fixed
- Snapshot extraction now evaluates all documented update dates and chooses the newest valid date; ambiguous numeric dates are rejected.
- Topic-based similar-company signals now prefer the most recent available window instead of taking the maximum across all time windows.
- Non-equivalent 60-day and 6-to-12-month buckets are excluded instead of being mislabelled as 3-month or 1-year data.
- Build policy now permits a URL example in a text placeholder while still rejecting remote script and stylesheet loading.

### Build and verification
- Removed the unused direct Vite dependency; esbuild remains the production bundler and Vitest supplies its own Vite runtime.
- Full npm install and extension bundling remain dependent on a working npm registry connection.

## 1.2.0 — 2026-12-16

### Added
- Local per-problem practice tracking (`To do`, `Review again`, `Solved`).
- Transparent breakdown of the four weighted interview-likelihood heuristic components.
- Build-time runtime-schema validation of the bundled dataset.
- Permission and message-sender allowlists in the Manifest V3 service worker.
- Strictly bounded GraphQL response streaming and 100 MB combined CSV ingestion limit.
- Regression coverage for percentage-column semantics and invalid URL fallback.

### Fixed
- Preference changes no longer reset the daily dataset refresh alarm.
- SPA observer no longer schedules a scan for every mutation before a problem page has mounted.
- Company-frequency snapshot freshness is independent of problem-metadata freshness.
- A malformed URL cell no longer blocks a valid problem title from being used as a slug fallback.
- Integer values in explicitly percent-labelled CSV columns are interpreted as percentages (`1` → `0.01`).
- CSV aggregation no longer uses a large spread call that can overflow the JavaScript argument stack.
- Compiler directory traversal is iterative, and problem maps use null-prototype objects while aggregating untrusted slugs.

### Build and dependency maintenance
- Updated to esbuild 0.28.2, ESLint 10.17.0, TypeScript 6.0.3, typescript-eslint 8.76.0, Vitest 5.1.2, Vite 8.4.4, @types/chrome 0.3.10, and @types/node 22.20.8.
- The minimum build runtime is Node.js 22.13.0.
- CI now runs a high-severity npm audit gate and uploads the built extension artifact.

### Limitations
- No generated company dataset is committed in this release until the upstream repositories have been fetched, parsed, attributed, and reviewed. The starter JSON remains empty by design.
- A successful npm dependency install and full CI run are still required before publishing a store release.


## 1.0.1 — Reliability patch

- Fix source snapshot extraction to select the newest date mentioned in update history.
- Classify company-frequency and problem-metadata sources separately; metadata refresh dates no longer mask stale frequency data.
- Fix panel remounting after LeetCode detaches the injected root.
- Restore the optional refresh alarm after browser startup.
- Open the extension options page from the toolbar action.
- Tie cached dataset compatibility to the schema version rather than the extension release version.
- Reject unterminated CSV quotes and duplicate CSV headers.
- Prefer explicit problem slug/URL columns while retaining a title fallback.
- Clarify documentation to distinguish shipped features from roadmap ideas.

## 1.0.2 — Professional toolbar popup

- Added a dedicated Chrome toolbar popup with current-problem detection, interview-signal card, company breakdown, recency filters, sorting, source freshness and direct problem navigation.
- Added locally generated brand-coloured company monogram tiles that cover every company in the dataset without external logo requests. These are documented as monograms, not official logo artwork.
- Added bundled LeetIntel toolbar icons and included popup assets in the production build.
- Added a content-script message endpoint so the popup can query the active LeetCode problem without adding broad host permissions.
