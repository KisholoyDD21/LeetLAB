export interface SourceConfig {
  repository: string;
  branch: string;
  attribution?: string;
}

export interface CompilerRecord {
  slug: string;
  title?: string;
  company: string;
  window: '30d' | '3m' | '6m' | '1y' | 'all';
  frequency: number | null;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Unknown';
  topicTags: string[];
}

export function normalizeSlug(value: string): string;
export function parseCsv(input: string): Array<Record<string, string>>;
export function parseFrequency(raw: string | number | null | undefined): number | null;
export function normalizeDifficulty(value: string): CompilerRecord['difficulty'];
export function inferWindow(filePath: string): CompilerRecord['window'] | null;
export function extractSnapshotDate(readmeText: string): string | null;
export function compileRecords(records: CompilerRecord[], sources: Array<{ repository: string; kind?: 'company-frequency' | 'problem-metadata'; snapshotDate: string | null; attribution?: string }>, generatedAt?: string): {
  schemaVersion: 1;
  generatedAt: string;
  latestSnapshotDate: string | null;
  sources: Array<{ repository: string; kind: 'company-frequency' | 'problem-metadata'; snapshotDate: string | null; attribution?: string }>;
  problems: Record<string, {
    slug: string;
    title?: string;
    difficulty: CompilerRecord['difficulty'];
    topicTags: string[];
    companies: Array<{ name: string; frequencies: Partial<Record<CompilerRecord['window'], number | null>> }>;
  }>;
};

export function fetchLeetCodeTopicMetadata(): Promise<Map<string, { title?: string; difficulty: CompilerRecord['difficulty']; topicTags: string[] }>>;
