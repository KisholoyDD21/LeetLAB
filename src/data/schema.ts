import { RECENCY_WINDOWS, type CompanyRecord, type Dataset, type Difficulty, type ProblemRecord, type RecencyWindow } from "../types";

const VALID_DIFFICULTIES = new Set<Difficulty>(["Easy", "Medium", "Hard", "Unknown"]);
const MAX_PROBLEMS = 100_000;
const MAX_COMPANIES_PER_PROBLEM = 2_000;
const MAX_TAGS_PER_PROBLEM = 100;
const MAX_NAME_LENGTH = 160;

export class DatasetValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatasetValidationError";
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function rejectUnexpectedKeys(value: Record<string, unknown>, allowed: string[], context: string): void {
  const unexpected = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unexpected.length) throw new DatasetValidationError(`${context} contains unsupported field(s): ${unexpected.join(", ")}`);
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateCompany(value: unknown, context: string): CompanyRecord {
  if (!isObject(value)) throw new DatasetValidationError(`${context} must be an object`);
  rejectUnexpectedKeys(value, ["name", "frequencies"], context);
  if (typeof value.name !== "string" || !value.name.trim() || value.name.length > MAX_NAME_LENGTH) {
    throw new DatasetValidationError(`${context}.name is invalid`);
  }
  if (!isObject(value.frequencies)) throw new DatasetValidationError(`${context}.frequencies must be an object`);
  if (Object.keys(value.frequencies).some((key) => !RECENCY_WINDOWS.includes(key as RecencyWindow))) {
    throw new DatasetValidationError(`${context}.frequencies contains an unsupported recency key`);
  }
  const frequencies: CompanyRecord["frequencies"] = {};
  for (const window of RECENCY_WINDOWS) {
    const frequency = value.frequencies[window];
    if (frequency === undefined) continue;
    if (frequency !== null && (typeof frequency !== "number" || !Number.isFinite(frequency) || frequency < 0 || frequency > 1)) {
      throw new DatasetValidationError(`${context}.frequencies.${window} must be null or a number between 0 and 1`);
    }
    frequencies[window] = frequency as number | null;
  }
  return { name: value.name.trim(), frequencies };
}

function validateProblem(slug: string, value: unknown): ProblemRecord {
  if (!isObject(value)) throw new DatasetValidationError(`Problem ${slug} must be an object`);
  rejectUnexpectedKeys(value, ["slug", "title", "difficulty", "topicTags", "companies"], `Problem ${slug}`);
  if (slug.length > 120) throw new DatasetValidationError(`Problem slug is too long: ${slug}`);
  if (value.slug !== slug) throw new DatasetValidationError(`Problem key and slug mismatch for ${slug}`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new DatasetValidationError(`Invalid problem slug: ${slug}`);
  if (!VALID_DIFFICULTIES.has(value.difficulty as Difficulty)) throw new DatasetValidationError(`Invalid difficulty for ${slug}`);
  if (!Array.isArray(value.topicTags) || value.topicTags.length > MAX_TAGS_PER_PROBLEM || value.topicTags.some((tag) => typeof tag !== "string" || tag.length > 100)) {
    throw new DatasetValidationError(`Invalid topicTags for ${slug}`);
  }
  if (!Array.isArray(value.companies) || value.companies.length > MAX_COMPANIES_PER_PROBLEM) {
    throw new DatasetValidationError(`Invalid companies for ${slug}`);
  }
  const companies = value.companies.map((company, index) => validateCompany(company, `${slug}.companies[${index}]`));
  const normalizedNames = companies.map((company) => company.name.toLowerCase());
  if (new Set(normalizedNames).size !== normalizedNames.length) throw new DatasetValidationError(`Duplicate company in ${slug}`);
  if (value.title !== undefined && (typeof value.title !== "string" || value.title.length > 240)) {
    throw new DatasetValidationError(`Invalid title for ${slug}`);
  }
  return {
    slug,
    title: value.title as string | undefined,
    difficulty: value.difficulty as Difficulty,
    topicTags: value.topicTags.map((tag) => (tag as string).trim()).filter(Boolean),
    companies
  };
}

export function validateDataset(value: unknown): Dataset {
  if (!isObject(value)) throw new DatasetValidationError("Dataset must be an object");
  rejectUnexpectedKeys(value, ["schemaVersion", "generatedAt", "latestSnapshotDate", "sources", "problems"], "Dataset");
  if (value.schemaVersion !== 1) throw new DatasetValidationError("Unsupported dataset schemaVersion");
  if (typeof value.generatedAt !== "string" || !Number.isFinite(Date.parse(value.generatedAt))) {
    throw new DatasetValidationError("generatedAt must be a valid date-time string");
  }
  if (value.latestSnapshotDate !== null && !isIsoDate(value.latestSnapshotDate)) {
    throw new DatasetValidationError("latestSnapshotDate must be an ISO date or null");
  }
  if (!Array.isArray(value.sources) || value.sources.length > 100) throw new DatasetValidationError("sources must be an array");
  const sources = value.sources.map((source, index) => {
    if (!isObject(source) || typeof source.repository !== "string" || !source.repository.trim() || source.repository.length > 500) {
      throw new DatasetValidationError(`sources[${index}] is invalid`);
    }
    rejectUnexpectedKeys(source, ["repository", "kind", "snapshotDate", "attribution"], `sources[${index}]`);
    if (source.kind !== "company-frequency" && source.kind !== "problem-metadata") {
      throw new DatasetValidationError(`sources[${index}].kind is invalid`);
    }
    if (source.snapshotDate !== null && !isIsoDate(source.snapshotDate)) {
      throw new DatasetValidationError(`sources[${index}].snapshotDate is invalid`);
    }
    if (source.attribution !== undefined && (typeof source.attribution !== "string" || source.attribution.length > 1_000)) {
      throw new DatasetValidationError(`sources[${index}].attribution is invalid`);
    }
    return {
      repository: source.repository,
      kind: source.kind as Dataset["sources"][number]["kind"],
      snapshotDate: source.snapshotDate as string | null,
      attribution: source.attribution as string | undefined
    };
  });
  if (!isObject(value.problems)) throw new DatasetValidationError("problems must be an object");
  const entries = Object.entries(value.problems);
  if (entries.length > MAX_PROBLEMS) throw new DatasetValidationError("Dataset contains too many problems");
  const problems: Record<string, ProblemRecord> = {};
  for (const [slug, problem] of entries) problems[slug] = validateProblem(slug, problem);
  return {
    schemaVersion: 1,
    generatedAt: value.generatedAt,
    latestSnapshotDate: value.latestSnapshotDate as string | null,
    sources,
    problems
  };
}

export function isValidDataset(value: unknown): value is Dataset {
  try {
    validateDataset(value);
    return true;
  } catch {
    return false;
  }
}
