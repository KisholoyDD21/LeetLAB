import { describe, expect, it } from 'vitest';
import { calculateTopicFallback } from '../src/data/loader';
import type { Dataset } from '../src/types';

const dataset: Dataset = {
  schemaVersion: 1,
  generatedAt: '2026-12-16T00:00:00.000Z',
  latestSnapshotDate: '2026-12-10',
  sources: [{ repository: 'https://github.com/example/data', kind: 'company-frequency', snapshotDate: '2026-12-10' }],
  problems: {
    'two-sum': {
      slug: 'two-sum', difficulty: 'Easy', topicTags: ['Array', 'Hash Table'],
      companies: [{ name: 'Google', frequencies: { '30d': 0.8, '3m': 0.7 } }]
    },
    'valid-anagram': {
      slug: 'valid-anagram', difficulty: 'Easy', topicTags: ['Hash Table', 'String'],
      companies: [{ name: 'Amazon', frequencies: { '30d': 0.6, '3m': 0.5 } }]
    },
    'binary-search': {
      slug: 'binary-search', difficulty: 'Easy', topicTags: ['Binary Search'],
      companies: [{ name: 'Apple', frequencies: { all: 0.4 } }]
    }
  }
};

describe('topic fallback', () => {
  it('calculates a similarity-weighted estimate and surfaces similar companies', () => {
    const result = calculateTopicFallback(dataset, ['Hash Table', 'Array']);
    expect(result.similarProblemCount).toBe(2);
    expect(result.likelihood).toBeGreaterThan(0);
    expect(result.companies.map((company) => company.name)).toContain('Google');
  });

  it('returns an empty estimate when no topic tags match', () => {
    expect(calculateTopicFallback(dataset, ['Dynamic Programming'])).toEqual({ likelihood: 0, companies: [], similarProblemCount: 0 });
  });
});
