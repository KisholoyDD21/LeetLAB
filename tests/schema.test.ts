import { describe, expect, it } from 'vitest';
import { isValidDataset, validateDataset } from '../src/data/schema';
import type { Dataset } from '../src/types';

const validDataset: Dataset = {
  schemaVersion: 1,
  generatedAt: '2026-12-16T00:00:00.000Z',
  latestSnapshotDate: '2026-12-01',
  sources: [{ repository: 'https://github.com/example/data', kind: 'company-frequency', snapshotDate: '2026-12-01' }],
  problems: {
    'two-sum': {
      slug: 'two-sum', title: 'Two Sum', difficulty: 'Easy', topicTags: ['Array'],
      companies: [{ name: 'Google', frequencies: { '30d': 0.7, '3m': null, all: 0.9 } }]
    }
  }
};

describe('dataset schema', () => {
  it('accepts a valid version-1 dataset', () => {
    expect(validateDataset(validDataset)).toEqual(validDataset);
    expect(isValidDataset(validDataset)).toBe(true);
  });

  it('requires an explicit source kind', () => {
    const invalid = structuredClone(validDataset);
    delete (invalid.sources[0] as Partial<typeof invalid.sources[0]>).kind;
    expect(isValidDataset(invalid)).toBe(false);
  });

  it('rejects invalid frequency values, slugs, and schema versions', () => {
    expect(isValidDataset({ ...validDataset, schemaVersion: 2 })).toBe(false);
    const invalid = structuredClone(validDataset);
    invalid.problems['two-sum'].companies[0].frequencies['30d'] = 1.5;
    expect(() => validateDataset(invalid)).toThrow(/between 0 and 1/);
    expect(isValidDataset({ ...validDataset, problems: { 'Two Sum': validDataset.problems['two-sum'] } })).toBe(false);
  });
});
