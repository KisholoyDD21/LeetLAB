import { describe, expect, it } from 'vitest';
import { analyzeProblem } from '../src/data/loader';
import type { Dataset } from '../src/types';

const base: Dataset = {
  schemaVersion: 1,
  generatedAt: '2026-12-17T00:00:00.000Z',
  latestSnapshotDate: '2026-12-17',
  sources: [
    { repository: 'https://github.com/example/frequency', kind: 'company-frequency', snapshotDate: '2026-06-01' },
    { repository: 'https://leetcode.com/graphql/', kind: 'problem-metadata', snapshotDate: '2026-12-17' }
  ],
  problems: { 'two-sum': { slug: 'two-sum', difficulty: 'Easy', topicTags: ['Array'], companies: [{ name: 'Google', frequencies: { '3m': 0.7 } }] } }
};

describe('source-specific freshness', () => {
  it('does not let fresh topic metadata make old company data appear fresh', () => {
    const result = analyzeProblem(base, 'two-sum', ['Array']);
    expect(result.isStale).toBe(true);
  });
  it('ignores old metadata when company-frequency data is fresh', () => {
    const dataset = structuredClone(base);
    dataset.sources[0].snapshotDate = '2026-12-01';
    dataset.sources[1].snapshotDate = '2025-01-01';
    const result = analyzeProblem(dataset, 'two-sum', ['Array']);
    expect(result.isStale).toBe(false);
  });
});
