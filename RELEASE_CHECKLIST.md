# Release checklist

- [ ] Run `npm install` from the reviewed `package.json`; commit a reviewed `package-lock.json` once registry access is available, then switch CI to `npm ci`.
- [ ] Run `npm run build:dataset` and inspect the upstream repository, README snapshot dates, CSV layouts, and attribution.
- [ ] Confirm the LeetLAB name and original mark render correctly, and verify 16, 32, 48, and 128 px PNG icons in Edge and Chrome.
- [ ] Review upstream licenses, attribution, and source CSV layout changes.
- [ ] Review generated problem counts, company coverage, null frequencies, and duplicate/conflict behavior.
- [ ] Ensure no company-frequency source snapshot is silently relabelled with the build date.
- [ ] Run `npm run check`; separately review dependency audit output before publishing.
- [ ] Inspect `dist/build-report.json`; ensure 50 KiB content-script and 300 KiB aggregate gzip budgets pass.
- [ ] Load `dist/` in a clean Chrome profile and test LeetCode SPA navigation, dark/light themes, collapse state, search, sorting, recency tabs, refresh permission and cache recovery.
- [ ] Confirm the extension remains functional with an empty, missing, stale, and deliberately corrupt dataset.
- [ ] Test on both `leetcode.com` and `leetcode.cn`.
- [ ] Confirm no runtime network request occurs unless the user explicitly enables dataset refresh.
- [ ] Tag the release and attach the reviewed `dist/` artifact.
