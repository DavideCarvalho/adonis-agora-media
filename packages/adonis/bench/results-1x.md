# 1.x performance results — @adonis-agora/media

Branch `perf/1x-2026-12` against `origin/master` (`e5699a0`). No public export, signature, config,
default, event or wire-format change: two additive composite indexes (with migration stub and docs)
and parallel eager conversion rendering.

## Setup

- Postgres 17.12 (ephemeral `postgres:17-alpine` container on `127.0.0.1:55433`). MySQL 8.4.13 and
  Redis 7 were used by the test suite only. Node 24.22.2.
- Baseline is `origin/master` built with `pnpm build` in a separate worktree
  (`adonis-media-worktrees/perf-baseline`). The same script runs against both checkouts through
  `BENCH_ROOT` and resolves `@adonisjs/*` from the checkout under test.
- The box is shared (8 cores, other agents/containers). Both sides are pinned with `taskset -c 0-3`,
  run **interleaved** (5 rounds, order alternates) under `flock /tmp/perfaudit-bench.lock`, and
  reported as **median [min–max]**. Statement counts are deterministic and are the primary evidence;
  wall-clock on this box is noisy.
- SQL statements are counted on Knex's `query` event on the benchmark connection.

## Workload

| Scenario | What it runs |
| --- | --- |
| `store` | `LucidMediaStore` over 30,000 rows (100 owners × 3 collections × 100): 100× each of `listByOwner(owner, collection)`, `listByOwner(owner)`, `list(owner, limit 24)` and `nextOrder` = 400 queries |
| `upload` | `DirectUploadManager` + `LucidUploadSessionStore` + local fake multipart disk: SQL for initiate / confirmPart / status / complete, plus 10× 10,000-part initiate and status wall/CPU |
| `delivery` | `MediaLibrary.deliver({ mode: 'stream' })` over `LucidMediaStore` + `InMemoryDisk`, 500 calls |
| `attach` | `MediaLibrary.attach` + `SharpImageProcessor` with three eager conversions (`sm`/`md`/`lg` webp), 15 attaches |

## Results (5 interleaved rounds, median [min–max])

| Metric | Baseline | Branch | Delta |
| --- | ---: | ---: | ---: |
| store: SQL statements / 400 queries | 400 [400–400] | 400 [400–400] | +0.0% |
| store: 400 queries wall (ms) | 723.1 [571.4–1117.1] | 440.8 [401.3–530.8] | -39.0% |
| store: 400 queries CPU (ms) | 385.8 [329.1–439.4] | 331.2 [324.2–453.7] | -14.1% |
| upload: SQL / initiate | 1 [1–1] | 1 [1–1] | +0.0% |
| upload: SQL / confirmPart | 4 [4–4] | 4 [4–4] | +0.0% |
| upload: SQL / status | 2 [2–2] | 2 [2–2] | +0.0% |
| upload: SQL / complete | 4 [4–4] | 4 [4–4] | +0.0% |
| upload: 10×10k-part initiate wall (ms) | 64.19 [50.28–84.12] | 61.39 [45.73–85.08] | -4.4% |
| upload: 10×10k-part initiate CPU (ms) | 82.87 [44.92–96.71] | 64.54 [46.32–104.6] | -22.1% |
| upload: 10×10k-part status wall (ms) | 53.36 [48.68–59.30] | 62.78 [49.86–70.28] | +17.7% |
| upload: 10×10k-part status CPU (ms) | 60.46 [50.51–62.30] | 69.41 [52.89–97.18] | +14.8% |
| delivery: SQL / 500 delivers | 500 [500–500] | 500 [500–500] | +0.0% |
| delivery: 500 stream delivers wall (ms) | 193.6 [163.2–267.0] | 236.6 [108.7–332.6] | +22.2% |
| delivery: 500 stream delivers CPU (ms) | 145.6 [134.3–177.2] | 154.9 [88.47–172.4] | +6.4% |
| attach: SQL / 15 attaches (3 eager each) | 60 [60–60] | 60 [60–60] | +0.0% |
| attach: 15 attaches wall (ms) | 1121.5 [1044.5–1174.7] | 761.5 [710.5–831.4] | -32.1% |
| attach: 15 attaches CPU (ms) | 837.1 [818.8–913.9] | 851.6 [820.2–957.7] | +1.7% |

## Per-optimization notes

- **Owner-scoped composite indexes** (`media_owner_created_idx (owner_type, owner_id, created_at, id)`
  and `media_owner_order_idx (owner_type, owner_id, collection, order)`), added to
  `createMediaTables`, the migration stub and `docs/stores-and-processors.mdx`. They turn owner-scoped
  `list()` pages and `listByOwner`/`nextOrder` from scans of the global `created_at` index into index
  range scans. `EXPLAIN (ANALYZE, BUFFERS)` on the 30k-row table: owner-filtered newest-first page
  `3.12 ms → 0.024 ms` (rows examined 30k → 24). SQL statement counts are unchanged; store wall
  `-39.0%`, CPU `-14.1%`. Both indexes fit MySQL's 3072-byte key limit (verified on MySQL 8.4 in the
  full suite). Additive only: existing rows are untouched and the migration stub adds the same
  indexes for new installs.
- **Parallel eager conversions** in `MediaLibrary.#commit`: presets are independent Sharp pipelines,
  so they now run through `Promise.allSettled` and are stored in configuration order; the first
  rejection is rethrown after all settle, preserving rollback and emitted event ordering. Attach wall
  `-32.1%` with flat CPU (`+1.7%`, the work moves onto libvips' thread pool).
- **Upload and delivery** code paths are unchanged: SQL counts are identical and the wall/CPU
  deltas are shared-box noise (delivery ranges overlap heavily).

## Reproduce

```sh
# baseline worktree at origin/master, both built with pnpm build
cd /home/dudousxd/personal/oss/adonis/adonis-media-worktrees/perf-1x-2026-12
flock /tmp/perfaudit-bench.lock -c 'BENCH_BASE=/home/dudousxd/personal/oss/adonis/adonis-media-worktrees/perf-baseline \
  node packages/adonis/bench/compare.mjs 5'
# single side / scenario subset:
BENCH_ROOT=/path/to/checkout node packages/adonis/bench/media.mjs store attach
```
