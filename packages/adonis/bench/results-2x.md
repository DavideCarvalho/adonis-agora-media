# 2.x performance results — @adonis-agora/media

Branch `perf/next-major` (based on `perf/1x-2026-12`, `08e9a51`) against `perf/1x-2026-12`.
It carries the 1.x wins (owner-scoped composite indexes, parallel eager conversions) plus the
breaking 2.x change: `LucidMediaStore.find()` is served from a read-through cache **by default**.

## Breaking change and migration

- `LucidMediaStore` options gain `cache?: boolean | { maxEntries?: number; ttlMs?: number }`
  (default `true`: 1000 LRU entries, 5000 ms TTL). Exported `LucidMediaCacheOptions`.
- `find()` returns cached records as defensive copies. `save()` updates the cached entry with the
  normalized row (`fromRow`), `delete()` evicts it, and `clearCache()` drops everything.
- **Staleness:** writes made through another process, connection or raw query are not visible to
  `find()` until the TTL expires. 1.x always read from the database.
  **Migration:** pass `cache: false` when the store is not the only writer, lower `ttlMs`, or call
  `clearCache()` after out-of-band writes. Tune with `cache: { ttlMs, maxEntries }`.
- Negative lookups (`find()` returning `null`) are not cached.

## Setup

- Postgres 17.12 (ephemeral `postgres:17-alpine` container on `127.0.0.1:55433`). Node 24.22.2.
- Both checkouts built with `pnpm build` in separate worktrees; the same `bench/media.mjs` runs
  against either via `BENCH_ROOT` and resolves `@adonisjs/*` from the checkout under test.
- Shared box (8 cores); both sides pinned with `taskset -c 0-3`, interleaved 5 rounds (order
  alternates) under `flock /tmp/perfaudit-bench.lock`, median [min–max]. SQL statement counts are
  deterministic and primary; wall/CPU are noisy.

## Workload

Same as `results-1x.md`, plus a `delivery hot` scenario: after warming 10 popular ids, 500 repeated
`deliver({ mode: 'stream' })` calls cycling over those 10 ids. `delivery` still runs 500 delivers
over 1000 distinct rows (warm-up touched row 0, which 2.x serves from cache).

## Results (5 interleaved rounds, median [min–max])

| Metric | 1.x baseline | 2.x branch | Delta |
| --- | ---: | ---: | ---: |
| store: SQL statements / 400 queries | 400 [400–400] | 400 [400–400] | +0.0% |
| store: 400 queries wall (ms) | 1390.1 [563.4–1656.9] | 828.0 [425.1–2871.0] | -40.4% |
| store: 400 queries CPU (ms) | 346.9 [249.8–378.5] | 352.3 [311.6–385.2] | +1.6% |
| upload: SQL / initiate | 1 [1–1] | 1 [1–1] | +0.0% |
| upload: SQL / confirmPart | 4 [4–4] | 4 [4–4] | +0.0% |
| upload: SQL / status | 2 [2–2] | 2 [2–2] | +0.0% |
| upload: SQL / complete | 4 [4–4] | 4 [4–4] | +0.0% |
| upload: 10×10k-part initiate wall (ms) | 166.6 [64.41–266.0] | 114.1 [72.42–136.3] | -31.5% |
| upload: 10×10k-part initiate CPU (ms) | 56.60 [43.70–74.89] | 50.87 [43.06–83.21] | -10.1% |
| upload: 10×10k-part status wall (ms) | 114.0 [44.41–284.7] | 121.5 [61.62–193.2] | +6.6% |
| upload: 10×10k-part status CPU (ms) | 64.39 [52.44–90.63] | 61.27 [54.69–68.06] | -4.8% |
| delivery: SQL / 500 delivers | 500 [500–500] | 499 [499–499] | -0.2% |
| delivery: 500 stream delivers wall (ms) | 581.1 [323.1–1299.6] | 547.8 [322.2–2094.1] | -5.7% |
| delivery: 500 stream delivers CPU (ms) | 173.8 [166.6–256.8] | 187.9 [164.5–249.4] | +8.1% |
| delivery hot: SQL / 500 repeated delivers | 500 [500–500] | 0 [0–0] | -100.0% |
| delivery hot: 500 repeated delivers wall (ms) | 530.3 [223.8–1296.9] | 3.85 [2.63–21.23] | -99.3% |
| delivery hot: 500 repeated delivers CPU (ms) | 113.6 [85.70–141.5] | 7.04 [3.83–8.15] | -93.8% |
| attach: SQL / 15 attaches (3 eager each) | 60 [60–60] | 45 [45–45] | -25.0% |
| attach: 15 attaches wall (ms) | 1914.0 [1350.2–4360.9] | 2425.1 [918.8–2675.8] | +26.7% |
| attach: 15 attaches CPU (ms) | 870.2 [810.2–879.8] | 843.1 [816.7–874.4] | -3.1% |

## Per-optimization notes

- **`LucidMediaStore.find` read-through cache (breaking, on by default).** LRU map keyed by id,
  TTL 5000 ms, max 1000 entries; entries are cloned on read/write so callers cannot mutate cached
  state. `save()` caches the normalized row, `delete()` evicts, `clearCache()` clears. `cache: false`
  restores 1.x uncached behavior. Hot delivery (10 ids × 50 reads each) goes from 500 SQL to 0
  (`-100%`), wall `530.3 → 3.85 ms` (`-99.3%`), CPU `113.6 → 7.04 ms` (`-93.8%`).
- **Attach SQL `60 → 45` (`-25%`).** Each attach saves the record (which populates the cache), and
  the eager-conversion commit path re-reads it via `find()`; that read is now a hit. Wall/CPU move
  within the noisy shared-box range (wall ranges overlap heavily, CPU `-3.1%`).
- **Store, upload and distinct-row delivery:** SQL counts are unchanged (except the single warm-up
  row hit in delivery, `500 → 499`); wall/CPU deltas are shared-box noise. The 1.x index and
  parallel-conversion gains remain in this branch.

## Reproduce

```sh
# both perf-1x-2026-12 and perf-next-major built with pnpm build
cd /home/dudousxd/personal/oss/adonis/adonis-media-worktrees/perf-next-major
flock /tmp/perfaudit-bench.lock -c 'BENCH_BASE=/home/dudousxd/personal/oss/adonis/adonis-media-worktrees/perf-1x-2026-12 \
  node packages/adonis/bench/compare.mjs 5'
# single side / scenario subset:
BENCH_ROOT=/path/to/checkout node packages/adonis/bench/media.mjs store delivery attach
```
