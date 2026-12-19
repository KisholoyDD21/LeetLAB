# LeetLAB product roadmap

This roadmap prioritizes features that improve usefulness without turning LeetLAB into a telemetry-heavy service or implying that historical community frequency is a guaranteed interview forecast.

## P0 — Reliability and data trust

- **Evidence confidence label:** surface freshness, source coverage, and missing-value rate independently from the likelihood heuristic so a high score cannot look authoritative when its data is weak.

- **Per-company provenance:** show the source repository, snapshot date, commit SHA, and frequency window behind each company row.
- **Coverage indicators:** distinguish “no record”, “record with no frequency value”, and “frequency value available”. Avoid displaying an unknown value as 0%.
- **Dataset quality report:** report duplicate counts, rows skipped, slug normalization collisions, missing frequency columns, and per-company coverage during dataset compilation.
- **Source conflict audit:** export a JSON/CSV report when two upstream sources disagree, showing the selected value and discarded alternatives.
- **Reproducible dataset releases:** publish compiler output with pinned source commit SHAs and a generated checksum.

## P1 — Study workflow

- **Target-company mode:** select a short list of employers and filter the company list and practice queue to those employers.
- **Scheduled review queue:** add due dates and spaced-repetition intervals to the existing local `To do`, `Review again`, and `Solved` statuses.
- **Study goals:** weekly question targets, streaks, and progress summaries stored locally. No account or cloud sync required.
- **Company preparation packs:** create a study set from a chosen employer and recency window; export/import it as JSON or CSV.
- **Difficulty and topic filters:** filter problem lists by Easy/Medium/Hard and LeetCode topic tags.
- **Keyboard-first controls:** shortcuts for marking a problem solved or adding it to the review queue, with an accessible shortcut settings page.

## P2 — Better insights

- **Trend comparisons:** show whether company frequency is rising, stable, or falling across 30d, 3m, 6m, and 1y snapshots, but only when the underlying snapshots are genuinely comparable.
- **Evidence quality score:** separate data completeness/freshness from interview-likelihood heuristic. A high score with poor coverage should be clearly qualified.
- **Topic similarity explanation:** show matched topic tags and a small list of the closest local problems behind fallback estimates.
- **Problem-to-problem similarity:** compare problems by topic overlap, difficulty, and company distribution to help identify reusable patterns.
- **Custom weights:** allow advanced users to adjust the heuristic weights, while keeping the default model and score explanation visible.

## P3 — Ecosystem and integrations

- **Firefox support:** port the MV3-compatible core to Firefox's extension APIs after checking storage, alarm, and background execution differences.
- **Import from other trackers:** support user-selected exports from common LeetCode trackers without collecting credentials or submission contents.
- **Optional self-hosted dataset endpoint:** keep it opt-in, same-origin or allowlisted, schema-validated, signed, and fully disableable.
- **Community data contribution workflow:** provide a local preflight validator that checks user-provided company CSVs before they are submitted upstream.

## Product and research principles

1. Keep all personal study history local by default.
2. Never call a community frequency percentage a probability of being asked.
3. Display source dates and coverage next to insights; unknown data is not zero.
4. Do not add a backend unless a specific feature genuinely requires it.
5. Do not collect editor contents, solutions, submissions, account credentials, or browsing history.
6. Validate any future scoring change against a documented dataset and a measurable objective before changing the default weights.

## Suggested next implementation sequence

1. **P0 next:** add source provenance per company row and a dataset-build report (rows parsed, rejected, duplicates, slug collisions, null frequency values, and data source conflicts).
2. **P1 next:** build a searchable Review Queue page using the existing local practice records; add import/export before any cloud sync is considered.
3. **P2 next:** add target-company filters and topic/difficulty filters. Keep them local and make the selected filters visible in the panel.
4. **P2 research:** calibrate score weights against a dated historical dataset before claiming predictive accuracy. Until a labelled outcome dataset exists, keep the feature named a study-priority heuristic.

A local practice tracker and progress dashboard are not implemented in the current 1.0.1 source. They remain future work.
