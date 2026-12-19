import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT, '.cache', 'dataset-sources');
const OUTPUT_FILE = path.join(ROOT, 'public', 'data', 'dataset.json');
const DEFAULT_REPOSITORIES = [
  { repository: 'https://github.com/liquidslr/leetcode-company-wise-problems.git', branch: 'main', attribution: 'liquidslr/leetcode-company-wise-problems' },
  { repository: 'https://github.com/snehasishroy/leetcode-companywise-interview-questions.git', branch: 'master', attribution: 'snehasishroy/leetcode-companywise-interview-questions' }
];
const WINDOW_ORDER = ['30d', '3m', '6m', '1y', 'all'];

export function normalizeSlug(value) {
  if (typeof value !== 'string') return '';
  const urlMatch = value.match(/leetcode\.(?:com|cn)\/problems\/([^/?#]+)/i);
  const source = (urlMatch?.[1] ?? value)
    .trim()
    .replace(/^\d+[.\s]+/, '')
    .replace(/^(?:https?:\/\/)?(?:www\.)?leetcode\.(?:com|cn)\/problems\//i, '')
    .replace(/\s*[-–—:]\s*leetcode.*$/i, '');
  return source
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');
}

export function parseCsv(input) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const text = String(input).replace(/^\uFEFF/, '');
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field.replace(/\r$/, ''));
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ''));
    if (row.some((cell) => cell.trim())) rows.push(row);
  }
  if (quoted) throw new Error('CSV contains an unterminated quoted field.');
  if (!rows.length) return [];
  const headers = rows.shift().map((header) => header.trim());
  if (headers.some((header) => !header)) throw new Error('CSV contains an empty header.');
  if (new Set(headers.map((header) => header.toLowerCase())).size !== headers.length) throw new Error('CSV contains duplicate headers.');
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, (values[index] ?? '').trim()])));
}

export function parseFrequency(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const text = String(raw).trim().replace(/,/g, '');
  const percent = text.endsWith('%');
  const numeric = Number.parseFloat(text.replace(/%$/, ''));
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  const normalized = percent || numeric > 1 ? numeric / 100 : numeric;
  return Math.max(0, Math.min(1, normalized));
}

export function normalizeDifficulty(value) {
  const text = String(value ?? '').trim().toLowerCase();
  if (text === 'easy') return 'Easy';
  if (text === 'medium' || text === 'moderate') return 'Medium';
  if (text === 'hard') return 'Hard';
  return 'Unknown';
}

export function inferWindow(filePath) {
  const text = String(filePath).toLowerCase().replace(/[_-]+/g, ' ');
  // Do not coerce windows that are not represented by the dataset schema.
  if (/60\s*(?:day|days|d)|more than\s*6\s*(?:month|months|mo)/.test(text)) return null;
  if (/\b30d\b|30\s*(?:day|days|d)|last 30/.test(text)) return '30d';
  if (/\b3m\b|3\s*(?:month|months|mo)|90\s*(?:day|days|d)|last 3/.test(text)) return '3m';
  if (/\b6m\b|6\s*(?:month|months|mo)|180\s*(?:day|days|d)|last 6/.test(text)) return '6m';
  if (/\b1y\b|1\s*(?:year|years|yr)|12\s*(?:month|months|mo)|365\s*(?:day|days|d)|last 1 year/.test(text)) return '1y';
  if (/all(?: time)?|overall|company wise|companywise/.test(text)) return 'all';
  return 'all';
}

function headerValue(row, candidates) {
  const indexed = new Map(Object.entries(row).map(([key, value]) => [key.toLowerCase().replace(/[^a-z0-9]/g, ''), value]));
  for (const candidate of candidates) {
    const value = indexed.get(candidate.toLowerCase().replace(/[^a-z0-9]/g, ''));
    if (value !== undefined && value !== '') return value;
  }
  return '';
}

function inferCompany(filePath, repoRoot) {
  const relative = path.relative(repoRoot, filePath).split(path.sep).filter(Boolean);
  const windowWords = /^(?:last )?(?:30 days|3 months|6 months|1 year|all|all time|30d|3m|6m|1y)$/i;
  const parts = relative.slice(0, -1).filter((part) => !/^(companies|company|data|csv|questions?|company wise|companywise)$/i.test(part) && !windowWords.test(part));
  let candidate = parts.at(-1);
  if (!candidate) candidate = path.basename(filePath, path.extname(filePath)).replace(/[_-]?(?:last[-_ ]?)?(?:30[-_ ]?days|3[-_ ]?months|6[-_ ]?months|1[-_ ]?year|all(?:[-_ ]time)?)$/i, '');
  candidate = candidate.replace(/[_-]+/g, ' ').trim();
  return candidate && candidate.length <= 160 ? candidate : '';
}

export function extractSnapshotDate(readmeText) {
  // Read every date attached to an update/snapshot marker; README history often
  // lists old dates before the current snapshot.
  const text = String(readmeText);
  const marker = /(?:snapshot|updated(?:\s+as\s+of)?|as of)[^\n\r]{0,100}?((?:\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+,?\s+\d{4})|(?:\d{4}-\d{2}-\d{2})|(?:\d{1,2}[/-]\d{1,2}[/-]\d{4}))/gi;
  const dates = [];
  for (const match of text.matchAll(marker)) {
    const cleaned = match[1].replace(/(\d+)(st|nd|rd|th)/i, '$1').replace(/,/g, ' ');
    if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
      const parsed = new Date(`${cleaned}T00:00:00.000Z`);
      if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === cleaned) dates.push(cleaned);
      continue;
    }
    const parsed = new Date(cleaned);
    if (Number.isFinite(parsed.getTime())) {
      const localDate = new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
      dates.push(localDate.toISOString().slice(0, 10));
    }
  }
  return dates.sort().at(-1) ?? null;
}

function readCsvRecords(csvPath, repoRoot) {
  const rows = parseCsv(readFileSync(csvPath, 'utf8'));
  if (!rows.length) return [];
  const fallbackCompany = inferCompany(csvPath, repoRoot);
  const pathWindow = inferWindow(path.relative(repoRoot, csvPath));
  return rows.flatMap((row) => {
    const company = headerValue(row, ['company', 'companyName', 'companyTag']) || fallbackCompany;
    const window = inferWindow(headerValue(row, ['recency', 'timeWindow', 'window']) || pathWindow);
    const explicitSlug = headerValue(row, ['titleSlug', 'slug', 'problemSlug']);
    const problemUrl = headerValue(row, ['problemUrl', 'url', 'problemLink']);
    const title = headerValue(row, ['title', 'problemName', 'questionName', 'question', 'problem', 'name']);
    const slug = normalizeSlug(explicitSlug) || normalizeSlug(problemUrl) || normalizeSlug(title);
    if (!slug || !company || slug === 'problem' || slug === 'title') return [];
    const frequencyHeader = Object.keys(row).find((key) => /frequency/i.test(key));
    const frequencyRaw = frequencyHeader ? row[frequencyHeader] : '';
    const frequency = frequencyRaw === '' ? null : (/[%]|percent/i.test(frequencyHeader ?? '')
      ? (() => { const n = Number.parseFloat(String(frequencyRaw).replace(/,/g, '').replace(/%/g, '').trim()); return Number.isFinite(n) && n >= 0 ? Math.min(1, n / 100) : null; })()
      : parseFrequency(frequencyRaw));
    const difficulty = normalizeDifficulty(headerValue(row, ['difficulty', 'level']));
    const tags = headerValue(row, ['topicTags', 'topics', 'tags', 'topic']).split(/[|;/,]/).map((tag) => tag.trim()).filter(Boolean);
    return [{ slug, title: title || undefined, company, window, frequency, difficulty, topicTags: tags }];
  });
}

export function compileRecords(records, sources, generatedAt = new Date().toISOString()) {
  const problems = {};
  const aggregate = new Map();
  for (const record of records) {
    if (!record.slug || !record.company || !WINDOW_ORDER.includes(record.window)) continue;
    const problem = problems[record.slug] ??= {
      slug: record.slug,
      ...(record.title ? { title: record.title } : {}),
      difficulty: 'Unknown',
      topicTags: [],
      companies: []
    };
    if (record.title && !problem.title) problem.title = record.title;
    if (problem.difficulty === 'Unknown' && record.difficulty !== 'Unknown') problem.difficulty = record.difficulty;
    for (const tag of record.topicTags ?? []) {
      if (!problem.topicTags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) problem.topicTags.push(tag);
    }
    const key = `${record.slug}\u0000${record.company.toLowerCase()}\u0000${record.window}`;
    const values = aggregate.get(key) ?? { name: record.company, slug: record.slug, window: record.window, frequencies: [] };
    if (typeof record.frequency === 'number') values.frequencies.push(record.frequency);
    aggregate.set(key, values);
  }
  const companyMap = new Map();
  for (const value of aggregate.values()) {
    const key = `${value.slug}\u0000${value.name.toLowerCase()}`;
    const company = companyMap.get(key) ?? { slug: value.slug, name: value.name, frequencies: {} };
    company.frequencies[value.window] = value.frequencies.length
      ? value.frequencies.reduce((sum, frequency) => sum + frequency, 0) / value.frequencies.length
      : null;
    companyMap.set(key, company);
  }
  for (const value of companyMap.values()) {
    problems[value.slug].companies.push({ name: value.name, frequencies: value.frequencies });
  }
  for (const problem of Object.values(problems)) {
    problem.companies.sort((a, b) => a.name.localeCompare(b.name));
    problem.topicTags.sort((a, b) => a.localeCompare(b));
  }
  const knownDates = sources.map((source) => source.snapshotDate).filter(Boolean).sort();
  return {
    schemaVersion: 1,
    generatedAt,
    latestSnapshotDate: knownDates.at(-1) ?? null,
    sources: sources.map((source) => ({ kind: source.kind ?? 'company-frequency', ...source })),
    problems
  };
}

function collectCsvFiles(directory) {
  if (!existsSync(directory)) return [];
  const output = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) output.push(...collectCsvFiles(fullPath));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.csv')) output.push(fullPath);
  }
  return output;
}

async function cloneRepository(config, index) {
  const folder = path.join(CACHE_DIR, `source-${index}`);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(path.dirname(folder), { recursive: true });
  await execFileAsync('git', ['clone', '--depth', '1', '--single-branch', '--branch', config.branch, config.repository, folder], { maxBuffer: 32 * 1024 * 1024 });
  return folder;
}

function readRepositorySnapshotDate(folder) {
  for (const name of ['README.md', 'readme.md', 'README.MD']) {
    const file = path.join(folder, name);
    if (existsSync(file)) return extractSnapshotDate(readFileSync(file, 'utf8'));
  }
  return null;
}

export async function fetchLeetCodeTopicMetadata() {
  const endpoint = 'https://leetcode.com/graphql/';
  const query = `query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
    problemsetQuestionList: questionList(categorySlug: $categorySlug, limit: $limit, skip: $skip, filters: $filters) {
      total: totalNum
      questions: data { title titleSlug difficulty topicTags { name slug } }
    }
  }`;
  const metadata = new Map();
  const pageSize = 1000;
  let skip = 0;
  let total = Number.POSITIVE_INFINITY;
  while (skip < total) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Referer: 'https://leetcode.com/problemset/all/' },
      body: JSON.stringify({
        query,
        variables: { categorySlug: '', skip, limit: pageSize, filters: {} },
        operationName: 'problemsetQuestionList'
      }),
      signal: AbortSignal.timeout(20_000)
    });
    if (!response.ok) throw new Error(`LeetCode metadata returned HTTP ${response.status}`);
    const payload = await response.json();
    const result = payload?.data?.problemsetQuestionList;
    if (!result || !Array.isArray(result.questions)) throw new Error('LeetCode returned an unexpected problemset metadata response.');
    total = Number(result.total) || result.questions.length;
    for (const question of result.questions) {
      const slug = normalizeSlug(question.titleSlug);
      if (!slug) continue;
      metadata.set(slug, {
        title: typeof question.title === 'string' ? question.title : undefined,
        difficulty: normalizeDifficulty(question.difficulty),
        topicTags: Array.isArray(question.topicTags) ? question.topicTags.map((tag) => tag?.name ?? tag?.slug).filter((tag) => typeof tag === 'string' && tag.length <= 100) : []
      });
    }
    if (!result.questions.length) break;
    skip += result.questions.length;
    if (skip < total) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return metadata;
}

function parseRepositoryConfiguration() {
  if (!process.env.LEETINTEL_DATA_REPOS) return DEFAULT_REPOSITORIES;
  const config = JSON.parse(process.env.LEETINTEL_DATA_REPOS);
  if (!Array.isArray(config) || config.length === 0 || config.length > 10) throw new Error('LEETINTEL_DATA_REPOS must be a JSON array with 1–10 repository objects.');
  return config.map((item) => {
    if (!item || typeof item.repository !== 'string' || typeof item.branch !== 'string') throw new Error('Each repository config needs repository and branch strings.');
    const url = new URL(item.repository);
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.search || url.hash || url.pathname.split('/').filter(Boolean).length < 2) {
      throw new Error('Dataset sources must be public HTTPS GitHub repository URLs without credentials or query strings.');
    }
    if (!/^[A-Za-z0-9._/-]{1,160}$/.test(item.branch) || item.branch.startsWith('-')) throw new Error('Repository branch contains unsupported characters.');
    if (item.attribution !== undefined && (typeof item.attribution !== 'string' || item.attribution.length > 1000)) throw new Error('Repository attribution must be a string up to 1,000 characters.');
    return { repository: item.repository, branch: item.branch, attribution: item.attribution ?? item.repository };
  });
}

async function main() {
  const repositories = parseRepositoryConfiguration();
  const records = [];
  const sources = [];
  for (let index = 0; index < repositories.length; index += 1) {
    const config = repositories[index];
    const folder = await cloneRepository(config, index);
    const snapshotDate = readRepositorySnapshotDate(folder);
    const csvFiles = collectCsvFiles(folder).filter((file) => !file.includes(`${path.sep}.git${path.sep}`));
    let parsedCount = 0;
    for (const csvPath of csvFiles) {
      const rows = readCsvRecords(csvPath, folder);
      records.push(...rows);
      parsedCount += rows.length;
    }
    sources.push({ repository: config.repository.replace(/\.git$/, ''), kind: 'company-frequency', snapshotDate, attribution: config.attribution });
    console.log(`${config.repository}: parsed ${parsedCount.toLocaleString()} CSV rows from ${csvFiles.length} files (snapshot: ${snapshotDate ?? 'unknown'}).`);
  }
  if (process.env.LEETINTEL_FETCH_TOPICS !== '0') {
    try {
      const topicMetadata = await fetchLeetCodeTopicMetadata();
      for (const record of records) {
        const metadata = topicMetadata.get(record.slug);
        if (!metadata) continue;
        if (!record.title) record.title = metadata.title;
        if (record.difficulty === 'Unknown') record.difficulty = metadata.difficulty;
        if (!record.topicTags?.length) record.topicTags = metadata.topicTags;
      }
      const snapshotDate = new Date().toISOString().slice(0, 10);
      sources.push({ repository: 'https://leetcode.com/graphql/ (public problem metadata)', kind: 'problem-metadata', snapshotDate, attribution: 'LeetCode public problem metadata retrieved at dataset build time' });
      console.log(`Enriched ${topicMetadata.size.toLocaleString()} LeetCode problems with public topic metadata.`);
    } catch (error) {
      console.warn(`Topic metadata enrichment skipped: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const dataset = compileRecords(records, sources);
  const problemCount = Object.keys(dataset.problems).length;
  if (!problemCount) throw new Error('No LeetCode problem records were parsed. The existing dataset was left unchanged. Check upstream CSV layouts.');
  mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  const temporary = `${OUTPUT_FILE}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(dataset)}\n`, 'utf8');
  // Atomic rename prevents a failed generation from corrupting the checked-in dataset.
  const { renameSync } = await import('node:fs');
  renameSync(temporary, OUTPUT_FILE);
  console.log(`Wrote ${problemCount.toLocaleString()} problems to ${path.relative(ROOT, OUTPUT_FILE)}.`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(`Dataset build failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
