import type { CompanyRecord, Dataset, ProblemAnalysis, ProblemRecord, SimilarCompany } from "../types";
import { DEFAULT_SETTINGS } from "../types";
import { calculateProblemLikelihood, priorityForScore } from "./likelihood";
import { validateDataset } from "./schema";

const DATASET_CACHE_KEY = "leetintel.dataset.v1";
const DATASET_CACHE_VERSION_KEY = "leetintel.dataset.cacheVersion";
const DATASET_SCHEMA_CACHE_VERSION = 1;
const SETTINGS_KEY = "leetintel.settings.v1";
const DATASET_PATH = "data/dataset.json";
const STALE_AFTER_DAYS = 90;

function isStale(dataset: Dataset, now = Date.now()): boolean {
  const frequencySources = dataset.sources.filter((source) => source.kind === "company-frequency");
  if (!frequencySources.length) return true;
  const dates = frequencySources.map((source) => source.snapshotDate);
  if (dates.some((date) => !date)) return true;
  return dates.some((date) => {
    const age = now - new Date(`${date}T00:00:00.000Z`).getTime();
    return age > STALE_AFTER_DAYS * 24 * 60 * 60 * 1000 || age < -24 * 60 * 60 * 1000;
  });
}

export async function loadDataset(): Promise<Dataset | null> {
  try {
    const cached = await chrome.storage.local.get([DATASET_CACHE_KEY, DATASET_CACHE_VERSION_KEY]);
    if (cached[DATASET_CACHE_KEY] && cached[DATASET_CACHE_VERSION_KEY] === DATASET_SCHEMA_CACHE_VERSION) {
      try {
        return validateDataset(cached[DATASET_CACHE_KEY]);
      } catch {
        await chrome.storage.local.remove([DATASET_CACHE_KEY, DATASET_CACHE_VERSION_KEY]);
      }
    }
  } catch {
    // Storage can be unavailable in a restricted context; try the packaged dataset below.
  }
  try {
    const response = await fetch(chrome.runtime.getURL(DATASET_PATH), { cache: "no-store" });
    if (!response.ok) return null;
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > 5 * 1024 * 1024) return null;
    const dataset = validateDataset(JSON.parse(text) as unknown);
    try {
      await chrome.storage.local.set({
        [DATASET_CACHE_KEY]: dataset,
        [DATASET_CACHE_VERSION_KEY]: DATASET_SCHEMA_CACHE_VERSION
      });
    } catch { /* Cache is optional. */ }
    return dataset;
  } catch {
    return null;
  }
}

export async function loadSettings(): Promise<typeof DEFAULT_SETTINGS> {
  try {
    const result = await chrome.storage.local.get(SETTINGS_KEY);
    const stored = result[SETTINGS_KEY];
    if (!stored || typeof stored !== "object") return { ...DEFAULT_SETTINGS };
    return {
      ...DEFAULT_SETTINGS,
      collapsed: typeof stored.collapsed === "boolean" ? stored.collapsed : DEFAULT_SETTINGS.collapsed,
      sort: ["frequency", "alphabetical", "recency"].includes(stored.sort) ? stored.sort : DEFAULT_SETTINGS.sort,
      theme: ["auto", "light", "dark"].includes(stored.theme) ? stored.theme : DEFAULT_SETTINGS.theme,
      selectedWindow: ["30d", "3m", "6m", "1y", "all"].includes(stored.selectedWindow) ? stored.selectedWindow : DEFAULT_SETTINGS.selectedWindow,
      enabled: stored.enabled === true,
      url: typeof stored.url === "string" ? stored.url : ""
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function mergeSimilarCompanies(problems: ProblemRecord[], topicTags: string[]): SimilarCompany[] {
  const requested = new Set(topicTags.map((tag) => tag.toLowerCase()));
  if (!requested.size) return [];
  const scores = new Map<string, { total: number; weight: number; matches: number }>();
  for (const problem of problems) {
    const tags = new Set(problem.topicTags.map((tag) => tag.toLowerCase()));
    const overlap = [...requested].filter((tag) => tags.has(tag)).length;
    if (!overlap) continue;
    const weight = overlap / requested.size;
    for (const company of problem.companies) {
      const known = ["30d", "3m", "6m", "1y", "all"] as const;
      const values = known.map((window) => company.frequencies[window]).filter((value): value is number => typeof value === "number");
      const companySignal = values.length ? Math.max(...values) : 0;
      const previous = scores.get(company.name) ?? { total: 0, weight: 0, matches: 0 };
      previous.total += weight * companySignal;
      previous.weight += weight;
      previous.matches += 1;
      scores.set(company.name, previous);
    }
  }
  return [...scores.entries()]
    .map(([name, value]) => ({ name, score: Math.min(1, value.total / Math.max(value.weight, 1e-9)), matchedProblems: value.matches }))
    .sort((a, b) => b.score - a.score || b.matchedProblems - a.matchedProblems)
    .slice(0, 8);
}

export function calculateTopicFallback(dataset: Dataset, topicTags: string[], difficulty: ProblemRecord["difficulty"] = "Unknown"):
  { likelihood: number; companies: SimilarCompany[]; similarProblemCount: number } {
  const requested = new Set(topicTags.map((tag) => tag.toLowerCase()));
  const candidates = Object.values(dataset.problems).filter((problem) =>
    problem.topicTags.some((tag) => requested.has(tag.toLowerCase()))
  );
  if (!candidates.length) return { likelihood: 0, companies: [], similarProblemCount: 0 };
  const weighted = candidates.map((problem) => {
    const tags = new Set(problem.topicTags.map((tag) => tag.toLowerCase()));
    const overlap = [...requested].filter((tag) => tags.has(tag)).length;
    const similarity = overlap / Math.max(requested.size, 1);
    return { score: calculateProblemLikelihood(problem), similarity };
  });
  const totalWeight = weighted.reduce((sum, item) => sum + item.similarity, 0);
  const average = totalWeight ? weighted.reduce((sum, item) => sum + item.score * item.similarity, 0) / totalWeight : 0;
  const difficultyFactor = difficulty === "Unknown" ? 1 : difficulty === "Hard" ? 1.04 : difficulty === "Easy" ? 0.96 : 1;
  return {
    likelihood: Math.max(0, Math.min(1, average * difficultyFactor)),
    companies: mergeSimilarCompanies(candidates, topicTags),
    similarProblemCount: candidates.length
  };
}

export function analyzeProblem(dataset: Dataset, slug: string, topicTags: string[], difficulty: ProblemRecord["difficulty"] = "Unknown"): ProblemAnalysis {
  const stale = isStale(dataset);
  const record = dataset.problems[slug];
  if (record && record.companies.length) {
    const likelihood = calculateProblemLikelihood(record);
    return {
      slug,
      likelihood,
      priority: priorityForScore(likelihood),
      record,
      companies: record.companies,
      isFallback: false,
      similarCompanies: [],
      similarProblemCount: 0,
      isStale: stale
    };
  }
  const fallback = calculateTopicFallback(dataset, topicTags, difficulty);
  return {
    slug,
    likelihood: fallback.likelihood,
    priority: priorityForScore(fallback.likelihood),
    companies: [],
    isFallback: true,
    similarCompanies: fallback.companies,
    similarProblemCount: fallback.similarProblemCount,
    isStale: stale
  };
}

export function sortCompanies(companies: CompanyRecord[], sort: "frequency" | "alphabetical" | "recency", window: "30d" | "3m" | "6m" | "1y" | "all"): CompanyRecord[] {
  return [...companies].sort((a, b) => {
    if (sort === "alphabetical") return a.name.localeCompare(b.name);
    if (sort === "recency") {
      const order = ["30d", "3m", "6m", "1y", "all"] as const;
      const rank = (item: CompanyRecord) => {
        const index = order.findIndex((key) => typeof item.frequencies[key] === "number");
        return index === -1 ? order.length : index;
      };
      return rank(a) - rank(b) || (b.frequencies[window] ?? -1) - (a.frequencies[window] ?? -1);
    }
    return (b.frequencies[window] ?? -1) - (a.frequencies[window] ?? -1);
  });
}
