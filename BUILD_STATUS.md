# Build status — LeetLAB 1.0.2

## Added in 1.0.2
- Professional Chrome toolbar popup (`popup.html`, `styles/popup.css`, `src/popup.ts`).
- Active-tab problem snapshot messaging from the LeetCode content script.
- Current problem header, heuristic score, freshness state, company breakdown, recency tabs, sorting and problem navigation.
- Local company monogram tiles with brand-coloured treatments for recognized names and neutral initials for all other dataset companies.
- Bundled toolbar PNG icons and updated MV3 action configuration.
- Rebranded the extension as LeetLAB with an original SVG master and 16, 32, 48, and 128 px PNG icons.
- Scoped LeetCode access to the bundled dataset and positioned the insights panel below the problem title.
- README, changelog and package version updated to 1.0.2.

## Checks performed in this environment
- `npm run check`: passed, including typecheck, lint, all 15 tests, and production build.
- Generated dataset: 3,491 problems, 19,495 company records, and 4,147 enriched LeetCode metadata entries.
- Two Sum dataset coverage: 138 company records.
- Build report after rebrand: content script 6,453 bytes gzip; aggregate package estimate 278,160 bytes gzip, within the 300 KiB budget.
- Final Edge visual verification remains pending; reload the unpacked extension and refresh the LeetCode tab.

## Logo note
Company tiles are locally generated monograms, not official company logo artwork. This keeps the extension offline-first and avoids third-party image requests. The popup dynamically renders all companies in the dataset; it does not depend on a fixed company list.

## Release gate
Run `npm ci` (or `npm install`) followed by `npm run check` in an environment with npm registry access, then load `dist/` in Edge or Chrome and test both LeetCode domains and SPA navigation.
