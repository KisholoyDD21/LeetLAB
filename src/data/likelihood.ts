import type { CompanyRecord, Difficulty, ProblemRecord, RecencyWindow } from "../types";

const DIFFICULTY_FACTOR: Record<Difficulty, number> = {
  Easy: 0.45,
  Medium: 0.72,
  Hard: 1,
  Unknown: 0.6
};

function mean(values: Array<number | null | undefined>): number {
  const known = values.filter((value): value is number =>
    typeof value === "number" && Number.isFinite(value)
  );
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : 0;
}

function hasFrequency(company: CompanyRecord, window: RecencyWindow): boolean {
  const value = company.frequencies[window];
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Transparent prioritization heuristic, not a calibrated probability.
 * 40% 30-day frequency, 30% 3-month frequency, 20% recent company spread,
 * and 10% difficulty factor.
 */
export function calculateLikelihood(
  companies: CompanyRecord[],
  difficulty: Difficulty = "Unknown"
): number {
  const last30Days = mean(companies.map((company) => company.frequencies["30d"]));
  const last3Months = mean(companies.map((company) => company.frequencies["3m"]));
  const recentCompanyCount = companies.filter((company) =>
    hasFrequency(company, "30d") || hasFrequency(company, "3m")
  ).length;
  const companySpread = Math.min(recentCompanyCount / 10, 1);
  const score =
    last30Days * 0.4 +
    last3Months * 0.3 +
    companySpread * 0.2 +
    DIFFICULTY_FACTOR[difficulty] * 0.1;
  return Math.max(0, Math.min(1, score));
}

export function priorityForScore(score: number): "High" | "Medium" | "Low" {
  if (score > 0.75) return "High";
  if (score >= 0.45) return "Medium";
  return "Low";
}

export function calculateProblemLikelihood(problem: ProblemRecord): number {
  return calculateLikelihood(problem.companies, problem.difficulty);
}

export function getFrequency(company: CompanyRecord, window: RecencyWindow): number | null {
  const value = company.frequencies[window];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
