import { build, context } from 'esbuild';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CONTENT_GZIP_LIMIT = 50 * 1024;
const PACKAGE_GZIP_LIMIT = 300 * 1024;
const WATCH = process.argv.includes('--watch');

function gzipSize(file) {
  return gzipSync(readFileSync(file), { level: 9 }).byteLength;
}

function validatePackagedDataset(datasetPath) {
  const raw = readFileSync(datasetPath, 'utf8');
  if (Buffer.byteLength(raw, 'utf8') > 5 * 1024 * 1024) throw new Error('Bundled dataset exceeds the 5 MB runtime limit.');
  const dataset = JSON.parse(raw);
  if (!dataset || typeof dataset !== 'object' || Array.isArray(dataset) || dataset.schemaVersion !== 1 ||
      typeof dataset.generatedAt !== 'string' || !Number.isFinite(Date.parse(dataset.generatedAt)) ||
      !Array.isArray(dataset.sources) || !dataset.problems || typeof dataset.problems !== 'object' || Array.isArray(dataset.problems)) {
    throw new Error('Bundled dataset does not satisfy the required schema-version-1 envelope.');
  }
  for (const [slug, problem] of Object.entries(dataset.problems)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !problem || problem.slug !== slug ||
        !Array.isArray(problem.companies) || !Array.isArray(problem.topicTags)) {
      throw new Error(`Bundled dataset contains an invalid problem record: ${slug}`);
    }
    for (const company of problem.companies) {
      if (!company || typeof company.name !== 'string' || !company.frequencies || typeof company.frequencies !== 'object') {
        throw new Error(`Bundled dataset contains an invalid company record for ${slug}.`);
      }
      for (const value of Object.values(company.frequencies)) {
        if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1)) {
          throw new Error(`Bundled dataset contains an invalid frequency for ${slug}.`);
        }
      }
    }
  }
  for (const source of dataset.sources) {
    if (!source || typeof source.repository !== 'string' ||
        !['company-frequency', 'problem-metadata'].includes(source.kind) ||
        (source.snapshotDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(source.snapshotDate))) {
      throw new Error('Bundled dataset contains an invalid source record.');
    }
  }
}

function copyStaticAssets() {
  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  copyFileSync(path.join(ROOT, 'manifest.json'), path.join(DIST, 'manifest.json'));
  copyFileSync(path.join(ROOT, 'options.html'), path.join(DIST, 'options.html'));
  copyFileSync(path.join(ROOT, 'popup.html'), path.join(DIST, 'popup.html'));
  cpSync(path.join(ROOT, 'icons'), path.join(DIST, 'icons'), { recursive: true });
  cpSync(path.join(ROOT, 'styles'), path.join(DIST, 'styles'), { recursive: true });
  mkdirSync(path.join(DIST, 'data'), { recursive: true });
  const dataset = path.join(ROOT, 'public/data/dataset.json');
  if (!existsSync(dataset)) throw new Error('public/data/dataset.json is missing.');
  validatePackagedDataset(dataset);
  copyFileSync(dataset, path.join(DIST, 'data/dataset.json'));
}

function verifyAndReport() {
  const contentFile = path.join(DIST, 'content.js');
  const contentSize = gzipSize(contentFile);
  if (contentSize > CONTENT_GZIP_LIMIT) throw new Error(`Content script gzip size ${contentSize} B exceeds 50 KiB.`);
  const packageFiles = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory)) {
      const full = path.join(directory, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (path.basename(full) !== 'build-report.json') packageFiles.push(full);
    }
  };
  walk(DIST);
  const packageSize = packageFiles.reduce((sum, file) => sum + gzipSize(file), 0);
  if (packageSize > PACKAGE_GZIP_LIMIT) throw new Error(`Approximate package gzip size ${packageSize} B exceeds 300 KiB.`);
  const report = {
    files: packageFiles.length,
    contentScriptGzipBytes: contentSize,
    packageGzipEstimateBytes: packageSize,
    packageGzipLimitBytes: PACKAGE_GZIP_LIMIT
  };
  writeFileSync(path.join(DIST, 'build-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Built dist/ — content ${contentSize} B gzip; package estimate ${packageSize} B gzip.`);
}

const common = {
  bundle: true,
  minify: true,
  legalComments: 'none',
  target: 'chrome111',
  platform: 'browser',
  sourcemap: false,
  treeShaking: true
};
const entries = [
  { entry: 'src/background.ts', outfile: 'background.js', format: 'esm' },
  { entry: 'src/content.ts', outfile: 'content.js', format: 'iife' },
  { entry: 'src/options.ts', outfile: 'options.js', format: 'iife' },
  { entry: 'src/popup.ts', outfile: 'popup.js', format: 'iife' }
];

async function main() {
  copyStaticAssets();
  if (!WATCH) {
    await Promise.all(entries.map(({ entry, outfile, format }) => build({
      ...common, entryPoints: [path.join(ROOT, entry)], outfile: path.join(DIST, outfile), format
    })));
    verifyAndReport();
    return;
  }
  const contexts = await Promise.all(entries.map(({ entry, outfile, format }) => context({
    ...common, entryPoints: [path.join(ROOT, entry)], outfile: path.join(DIST, outfile), format
  })));
  await Promise.all(contexts.map((item) => item.rebuild()));
  verifyAndReport();
  await Promise.all(contexts.map((item) => item.watch()));
  console.log('Watching TypeScript entry points. Press Ctrl+C to stop.');
}

main().catch((error) => {
  console.error(`Build failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
