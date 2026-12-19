import { describe, expect, it } from 'vitest';
import { calculateLikelihood, priorityForScore } from '../src/data/likelihood';
import type { CompanyRecord } from '../src/types';

const companies: CompanyRecord[] = [
  { name: 'Google', frequencies: { '30d': 0.8, '3m': 0.7 } },
  { name: 'Amazon', frequencies: { '30d': 0.6, '3m': 0.5 } }
];

describe('calculateLikelihood', () => {
  it('applies the documented weighted formula and clamps the result', () => {
    const score = calculateLikelihood(companies, 'Medium');
    const expected = ((0.8 + 0.6) / 2) * 0.4 + ((0.7 + 0.5) / 2) * 0.3 + (2 / 10) * 0.2 + 0.72 * 0.1;
    expect(score).toBeCloseTo(expected, 8);
    expect(calculateLikelihood([], 'Hard')).toBeCloseTo(0.1);
  });

  it('ignores null frequency values and returns a bounded score', () => {
    expect(calculateLikelihood([
      { name: 'A', frequencies: { '30d': null, '3m': 0.4 } },
      { name: 'B', frequencies: { '30d': 0.2, '3m': null } }
    ], 'Unknown')).toBeGreaterThanOrEqual(0);
    expect(calculateLikelihood(Array.from({ length: 20 }, (_, index) => ({
      name: `Company ${index}`,
      frequencies: { '30d': 1, '3m': 1 }
    })), 'Hard')).toBeLessThanOrEqual(1);
  });
});

describe('priorityForScore', () => {
  it('maps score thresholds to priority labels', () => {
    expect(priorityForScore(0.76)).toBe('High');
    expect(priorityForScore(0.45)).toBe('Medium');
    expect(priorityForScore(0.44)).toBe('Low');
  });
});
