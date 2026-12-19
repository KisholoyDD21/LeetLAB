import { describe, expect, it } from 'vitest';
import { compileRecords, extractSnapshotDate, inferWindow, normalizeSlug, parseCsv, parseFrequency } from '../scripts/build-dataset.mjs';

describe('dataset compiler utilities', () => {
  it('normalizes slugs from titles and LeetCode URLs', () => {
    expect(normalizeSlug('Two Sum')).toBe('two-sum');
    expect(normalizeSlug('1. Two Sum')).toBe('two-sum');
    expect(normalizeSlug('1-bit-and-2-bit-characters')).toBe('1-bit-and-2-bit-characters');
    expect(normalizeSlug('https://leetcode.com/problems/group-anagrams/')).toBe('group-anagrams');
  });

  it('parses quoted CSV cells and percentage values', () => {
    expect(parseCsv('Title,Company\n"Two Sum, II",Google\n')).toEqual([{ Title: 'Two Sum, II', Company: 'Google' }]);
    expect(parseFrequency('87%')).toBeCloseTo(0.87);
    expect(parseFrequency('0.32')).toBeCloseTo(0.32);
    expect(parseFrequency('')).toBeNull();
    expect(parseFrequency('1')).toBe(1);
  });

  it('rejects malformed CSV quoting and duplicate headers', () => {
    expect(() => parseCsv('Title,Company\n\"Two Sum,Google\n')).toThrow(/unterminated/);
    expect(() => parseCsv('Title,title\nTwo Sum,Two Sum\n')).toThrow(/duplicate headers/);
  });

  it('maps source path labels to the supported recency windows', () => {
    expect(inferWindow('Google/Last 30 Days.csv')).toBe('30d');
    expect(inferWindow('Last 3 Months/Amazon.csv')).toBe('3m');
    expect(inferWindow('company/All.csv')).toBe('all');
    expect(inferWindow('company/Last 60 Days.csv')).toBeNull();
    expect(inferWindow('company/More than 6 Months.csv')).toBeNull();
  });

  it('extracts source snapshot dates and compiles normalized problem records', () => {
    expect(extractSnapshotDate('Snapshot as of 12th July 2026')).toBe('2026-07-12');
    expect(extractSnapshotDate('Updated 1 June 2025\n\nUpdated 20 October 2025')).toBe('2025-10-20');
    expect(extractSnapshotDate('No dated snapshot information')).toBeNull();
    const dataset = compileRecords([{
      slug: 'two-sum', title: 'Two Sum', company: 'Google', window: '30d', frequency: 0.87,
      difficulty: 'Easy', topicTags: ['Array']
    }], [{ repository: 'https://github.com/example/source', kind: 'company-frequency', snapshotDate: '2026-07-12' }], '2026-12-16T00:00:00.000Z');
    expect(dataset.problems['two-sum'].companies[0].frequencies['30d']).toBeCloseTo(0.87);
  });
});
