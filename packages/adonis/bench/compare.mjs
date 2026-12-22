/**
 * Interleaved baseline-vs-branch comparison for bench/media.mjs.
 *
 *   BENCH_BASE=/path/to/adonis-media-worktrees/perf-baseline \
 *     flock /tmp/perfaudit-bench.lock -c 'node packages/adonis/bench/compare.mjs 5'
 *
 * Each round alternates which side runs first, so neither side always sees a warmer database.
 * Prints a markdown table with median (min–max) and the delta of the medians.
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rounds = Number(process.argv[2] ?? 5);
const baseRoot = process.env.BENCH_BASE;
if (!baseRoot) throw new Error('BENCH_BASE must point at a built baseline checkout root');
const cpus = process.env.BENCH_CPUS ?? '0-3';
const script = fileURLToPath(new URL('media.mjs', import.meta.url));
const branchRoot = join(import.meta.dirname, '../../..');

const METRICS = [
  ['store.sql', 'store: SQL statements / 400 queries', 'int'],
  ['store.ms', 'store: 400 queries wall (ms)', 'ms'],
  ['store.cpuMs', 'store: 400 queries CPU (ms)', 'ms'],
  ['upload.initiateSql', 'upload: SQL / initiate', 'int'],
  ['upload.confirmSql', 'upload: SQL / confirmPart', 'int'],
  ['upload.statusSql', 'upload: SQL / status', 'int'],
  ['upload.completeSql', 'upload: SQL / complete', 'int'],
  ['upload.initiateMs', 'upload: 10×10k-part initiate wall (ms)', 'ms'],
  ['upload.initiateCpuMs', 'upload: 10×10k-part initiate CPU (ms)', 'ms'],
  ['upload.statusMs', 'upload: 10×10k-part status wall (ms)', 'ms'],
  ['upload.statusCpuMs', 'upload: 10×10k-part status CPU (ms)', 'ms'],
  ['delivery.sql', 'delivery: SQL / 500 delivers', 'int'],
  ['delivery.ms', 'delivery: 500 stream delivers wall (ms)', 'ms'],
  ['delivery.cpuMs', 'delivery: 500 stream delivers CPU (ms)', 'ms'],
  ['delivery.hotSql', 'delivery hot: SQL / 500 repeated delivers', 'int'],
  ['delivery.hotMs', 'delivery hot: 500 repeated delivers wall (ms)', 'ms'],
  ['delivery.hotCpuMs', 'delivery hot: 500 repeated delivers CPU (ms)', 'ms'],
  ['attach.sql', 'attach: SQL / 15 attaches (3 eager each)', 'int'],
  ['attach.ms', 'attach: 15 attaches wall (ms)', 'ms'],
  ['attach.cpuMs', 'attach: 15 attaches CPU (ms)', 'ms'],
];

const run = (root) => {
  const out = execFileSync('taskset', ['-c', cpus, process.execPath, script], {
    env: { ...process.env, BENCH_ROOT: root, BENCH_JSON: '1' },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    timeout: 600_000,
  });
  return JSON.parse(out.trim().split('\n').at(-1));
};

const get = (obj, path) => path.split('.').reduce((acc, key) => acc?.[key], obj);
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const fmt = (value, kind) => {
  if (kind === 'int') return String(Math.round(value));
  return Math.abs(value) >= 100 ? value.toFixed(1) : value.toFixed(2);
};
const cell = (xs, kind) => {
  const m = median(xs);
  return `${fmt(m, kind)} [${fmt(Math.min(...xs), kind)}–${fmt(Math.max(...xs), kind)}]`;
};

const results = { base: [], branch: [] };
for (let i = 0; i < rounds; i += 1) {
  const order = i % 2 === 0 ? ['base', 'branch'] : ['branch', 'base'];
  for (const side of order) {
    results[side].push(run(side === 'base' ? baseRoot : branchRoot));
  }
}

console.log(`rounds: ${rounds}, cpus: ${cpus}\n`);
console.log('| Metric | Baseline | Branch | Delta |');
console.log('| --- | ---: | ---: | ---: |');
for (const [key, label, kind] of METRICS) {
  const base = results.base.map((r) => Number(get(r, key)));
  const branch = results.branch.map((r) => Number(get(r, key)));
  const bm = median(base);
  const br = median(branch);
  const delta = bm === 0 ? (br === 0 ? 0 : Number.POSITIVE_INFINITY) : ((br - bm) / bm) * 100;
  const deltaText = Number.isFinite(delta) ? `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%` : 'n/a';
  console.log(`| ${label} | ${cell(base, kind)} | ${cell(branch, kind)} | ${deltaText} |`);
}
