# Contributing to LeetLAB

Thanks for helping improve LeetLAB. Keep changes small, reviewable, and privacy-preserving.

## Development setup

1. Install Node.js 20.11 or newer and Git.
2. Run `npm install`.
3. Run `npm run check` before opening a pull request.
4. Use `npm run build:watch` while changing TypeScript entry points.
5. Load `dist/` through `edge://extensions` or `chrome://extensions` → Developer mode → Load unpacked to test in Chromium.

## Contribution guidelines

- Keep the content script framework-free and under 50 KiB gzipped.
- Do not add broad host permissions, analytics, tracking, cookie access, or runtime requests beyond the user-enabled dataset refresh.
- Never scrape or inspect submissions, editor contents, account details, or authenticated data.
- Treat all community frequency values as approximate source observations, not a probability of an interview question.
- Add or update tests for scoring, schema, parsing, and fallback changes.
- Preserve source attribution and review upstream data licenses before redistributing compiled data.
- Do not commit generated `dist/`, `node_modules/`, or `.cache/` directories.

## Pull requests

Include a concise problem statement, implementation summary, test evidence, and screenshots for UI changes. Document any new permission or external data dependency explicitly.
