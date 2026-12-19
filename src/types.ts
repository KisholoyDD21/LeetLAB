export const RECENCY_WINDOWS = ["30d", "3m", "6m", "1y", "all"] as const;
export type RecencyWindow = (typeof RECENCY_WINDOWS)[number];
export type Difficulty = "Easy" | "Medium" | "Hard" | "Unknown";
export type SortMode = "frequency" | "alphabetical" | "recency";
export type ThemeMode = "auto" | "light" | "dark";

export interface CompanyRecord {
  name: string;
  /** A normalized share in the range 0..1. Null means the source did not publish it. */
  frequencies: Partial<Record<RecencyWindow, number | null>>;
}

export interface ProblemRecord {
  slug: string;
  title?: string;
  difficulty: Difficulty;
  topicTags: string[];
  companies: CompanyRecord[];
}

export interface DatasetSource {
  repository: string;
  kind: "company-frequency" | "problem-metadata";
  snapshotDate: string | null;
  attribution?: string;
}

export interface Dataset {
  schemaVersion: 1;
  generatedAt: string;
  latestSnapshotDate: string | null;
  sources: DatasetSource[];
  problems: Record<string, ProblemRecord>;
}

export interface UserPreferences {
  collapsed: boolean;
  sort: SortMode;
  theme: ThemeMode;
  selectedWindow: RecencyWindow;
}

export interface RefreshSettings {
  enabled: boolean;
  url: string;
}

export interface ExtensionSettings extends UserPreferences, RefreshSettings {}

export interface SimilarCompany {
  name: string;
  score: number;
  matchedProblems: number;
}

export interface ProblemAnalysis {
  slug: string;
  likelihood: number;
  priority: "High" | "Medium" | "Low";
  record?: ProblemRecord;
  companies: CompanyRecord[];
  isFallback: boolean;
  similarCompanies: SimilarCompany[];
  similarProblemCount: number;
  isStale: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  collapsed: false,
  sort: "frequency",
  theme: "auto",
  selectedWindow: "3m"
};

export const DEFAULT_REFRESH_SETTINGS: RefreshSettings = {
  enabled: false,
  url: ""
};

export const DEFAULT_SETTINGS: ExtensionSettings = {
  ...DEFAULT_PREFERENCES,
  ...DEFAULT_REFRESH_SETTINGS
};
