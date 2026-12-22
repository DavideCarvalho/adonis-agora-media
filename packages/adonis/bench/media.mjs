/**
 * Reproducible micro/meso benchmark for @adonis-agora/media's hot paths.
 *
 * Runs against this checkout by default, or against any built checkout through BENCH_ROOT:
 *
 *   BENCH_ROOT=/path/to/adonis-media-worktrees/perf-baseline node packages/adonis/bench/media.mjs
 *
 * Postgres comes from MEDIA_BENCH_PG_URL (default: the ephemeral perf-media-pg-202612 container on
 * 127.0.0.1:55433). Every run uses its own throwaway schema, created before and dropped after.
 * Wall-clock numbers should be produced through bench/compare.mjs, which interleaves baseline and
 * branch under flock. Deterministic SQL statement counts are printed as well.
 *
 * Scenarios:
 *   store    — LucidMediaStore reads over 30k seeded rows (listByOwner, list, nextOrder)
 *   upload   — DirectUploadManager + LucidUploadSessionStore + local fake multipart disk
 *   delivery — MediaLibrary.deliver over LucidMediaStore + InMemoryDisk
 *   attach   — MediaLibrary.attach + SharpImageProcessor with three eager conversions
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.env.BENCH_ROOT
  ? join(process.env.BENCH_ROOT, 'packages/adonis')
  : join(import.meta.dirname, '..');

// Resolve framework packages from the checkout under test so baseline and branch each run with
// their own @adonisjs/core / @adonisjs/lucid instances.
const targetRequire = createRequire(join(ROOT, 'package.json'));
const dep = (specifier) => import(pathToFileURL(targetRequire.resolve(specifier)).href);
const { Emitter } = await dep('@adonisjs/core/events');
const { Logger } = await dep('@adonisjs/core/logger');
const { Database } = await dep('@adonisjs/lucid/database');
const PG_URL =
  process.env.MEDIA_BENCH_PG_URL ?? 'postgres://postgres:postgres@127.0.0.1:55433/postgres';
const JSON_ONLY = process.env.BENCH_JSON === '1';

const mod = (path) => import(pathToFileURL(join(ROOT, 'dist/src', path)).href);

const [
  { LucidMediaStore },
  { createMediaTables },
  { MediaLibrary },
  { StorageManager },
  { DirectUploadManager },
  { LucidUploadSessionStore },
  { InMemoryDisk },
  { SharpImageProcessor },
  { default: sharp },
] = await Promise.all([
  mod('stores/lucid.js'),
  mod('stores/lucid-schema.js'),
  mod('media_library.js'),
  mod('storage_manager.js'),
  mod('direct_upload.js'),
  mod('upload_sessions/lucid.js'),
  mod('testing/in_memory_disk.js'),
  mod('processors/sharp.js'),
  dep('sharp'),
]);

const SCHEMA = `bench_media_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;

function openDb(searchPath, pool = 4) {
  return new Database(
    {
      connection: 'bench',
      connections: {
        bench: {
          client: 'pg',
          connection: { connectionString: PG_URL },
          ...(searchPath ? { searchPath: [searchPath] } : {}),
          pool: { min: 0, max: pool },
        },
      },
    },
    new Logger({ enabled: false }),
    new Emitter(undefined),
  );
}

function countStatements(db) {
  let n = 0;
  const client = db.connection().getWriteClient();
  client.on('query', () => {
    n += 1;
  });
  return {
    count: () => n,
    clear: () => {
      n = 0;
    },
  };
}

function cpuMs() {
  return process.cpuUsage();
}

function elapsed(c0) {
  const u = process.cpuUsage(c0);
  return Number(((u.user + u.system) / 1000).toFixed(2));
}

function ms(start) {
  return Number((performance.now() - start).toFixed(2));
}

/** Local native-multipart disk: presigning is pure async computation, like SigV4. */
class FakeMultipartDisk extends InMemoryDisk {
  constructor() {
    super('memory://s3', 'private');
    this.seq = 0;
  }

  async createMultipartUpload() {
    return { uploadId: `mp-${++this.seq}` };
  }

  async uploadPart(_key, _uploadId, partNumber) {
    return { partNumber, etag: `"e-${partNumber}"` };
  }

  async presignUploadPart(key, uploadId, partNumber, ttl) {
    return `https://s3.fake/${key}?uploadId=${uploadId}&partNumber=${partNumber}&ttl=${ttl}`;
  }

  async completeMultipartUpload() {}

  async abortMultipartUpload() {}
}

const results = {};

async function runStore(db) {
  const store = new LucidMediaStore(db);
  // Create the schema and warm the connection pool before counting.
  await createMediaTables(db);
  await store.listByOwner('Post', '0');

  const OWNERS = 100;
  const COLLECTIONS = 3;
  const PER_OWNER_COLLECTION = 100;
  const rows = [];
  let seq = 0;
  for (let o = 0; o < OWNERS; o += 1) {
    for (let c = 0; c < COLLECTIONS; c += 1) {
      for (let i = 0; i < PER_OWNER_COLLECTION; i += 1) {
        seq += 1;
        const collection = `c${c}`;
        rows.push({
          id: `m-${String(seq).padStart(7, '0')}`,
          owner_type: 'Post',
          owner_id: String(o),
          collection,
          name: `n${i}`,
          file_name: `n${i}.png`,
          mime_type: 'image/png',
          size: 1024 + i,
          disk: 'fs',
          path: `Post/${o}/${collection}/${seq}/n${i}.png`,
          order: i,
          custom_properties: '{}',
          conversions: '{}',
          created_at: 1_700_000_000_000 + seq * 1000,
          updated_at: 1_700_000_000_000 + seq * 1000,
        });
      }
    }
  }
  for (let i = 0; i < rows.length; i += 1000) {
    await db.table('media').multiInsert(rows.slice(i, i + 1000));
  }
  await db.rawQuery('ANALYZE media');

  const sql = countStatements(db);
  const ITER = 100;
  // 4 read patterns × ITER = 400 statements, deterministic across builds.
  sql.clear();
  const c0 = cpuMs();
  const t0 = performance.now();
  let touched = 0;
  for (let i = 0; i < ITER; i += 1) {
    const owner = String(i % OWNERS);
    const collection = `c${i % COLLECTIONS}`;
    touched += (await store.listByOwner('Post', owner, collection)).length;
    touched += (await store.listByOwner('Post', owner)).length;
    touched += (await store.list({ ownerType: 'Post', ownerId: owner, limit: 24 })).items.length;
    touched += await store.nextOrder('Post', owner, collection);
  }
  results.store = {
    sql: sql.count(),
    ms: ms(t0),
    cpuMs: elapsed(c0),
    rows: touched,
  };
}

async function runUpload(db) {
  await db.rawQuery(`
    CREATE TABLE media_upload_sessions (
      "id" VARCHAR(255) PRIMARY KEY,
      "disk" VARCHAR(255) NOT NULL,
      "key" TEXT NOT NULL,
      "content_type" VARCHAR(255),
      "size" BIGINT,
      "offset" BIGINT NOT NULL DEFAULT 0,
      "parts" INTEGER NOT NULL DEFAULT 0,
      "multipart_upload_id" VARCHAR(255),
      "metadata" TEXT,
      "created_at" BIGINT NOT NULL,
      "updated_at" BIGINT,
      "expires_at" BIGINT
    )`);
  await db.rawQuery('CREATE INDEX media_upload_sessions_disk_idx ON media_upload_sessions (disk)');
  await db.rawQuery(`
    CREATE TABLE media_upload_parts (
      session_id VARCHAR(255) NOT NULL,
      part_number INTEGER NOT NULL,
      etag VARCHAR(255) NOT NULL,
      PRIMARY KEY (session_id, part_number)
    )`);

  const disk = new FakeMultipartDisk();
  const storage = new StorageManager({ default: 's3', resolve: () => disk });
  const sessions = new LucidUploadSessionStore(db);
  let idSeq = 0;
  const manager = new DirectUploadManager({
    storage,
    sessions,
    partSize: 5 * 1024 * 1024,
    idGenerator: () => `s-${++idSeq}`,
    emitDiagnostics: false,
  });

  const PART = 5 * 1024 * 1024;
  const SQL_PARTS = 2000;
  // Warm up the updated_at probe and pool.
  await manager.initiate({ key: 'warm.bin', size: PART * 2, partSize: PART });

  const sql = countStatements(db);
  sql.clear();
  const initiated = await manager.initiate({
    key: 'workflow.bin',
    size: PART * SQL_PARTS,
    partSize: PART,
  });
  const initiateSql = sql.count();

  sql.clear();
  await manager.confirmPart(initiated.id, { partNumber: 1, etag: '"e-1"' });
  const confirmSql = sql.count();

  sql.clear();
  const status = await manager.status(initiated.id);
  const statusSql = sql.count();

  sql.clear();
  const allParts = Array.from({ length: SQL_PARTS }, (_, i) => ({
    partNumber: i + 1,
    etag: `"e-${i + 1}"`,
  }));
  await manager.complete(initiated.id, allParts);
  const completeSql = sql.count();

  // Wall/CPU: 10 initiates of the maximum 10,000 parts = 100,000 presigns.
  const WALL_PARTS = 10_000;
  const WALL_ITER = 10;
  const c0 = cpuMs();
  const t0 = performance.now();
  for (let i = 0; i < WALL_ITER; i += 1) {
    await manager.initiate({
      key: `wall-${i}.bin`,
      size: PART * WALL_PARTS,
      partSize: PART,
    });
  }
  const initiateMs = ms(t0);
  const initiateCpuMs = elapsed(c0);

  // Status over a session with one confirmed part (9,999 pending presigns).
  const pendingSession = await manager.initiate({
    key: 'pending.bin',
    size: PART * WALL_PARTS,
    partSize: PART,
  });
  await manager.confirmPart(pendingSession.id, { partNumber: 1, etag: '"e-1"' });
  const c1 = cpuMs();
  const t1 = performance.now();
  for (let i = 0; i < WALL_ITER; i += 1) {
    await manager.status(pendingSession.id);
  }
  const statusMs = ms(t1);
  const statusCpuMs = elapsed(c1);

  results.upload = {
    initiateSql,
    confirmSql,
    statusSql,
    completeSql,
    statusCompleted: status.completedParts.length,
    initiateParts: WALL_PARTS * WALL_ITER,
    initiateMs,
    initiateCpuMs,
    statusMs,
    statusCpuMs,
  };
}

function seedRecord(i, ownerId, collection, collectionCount) {
  return {
    id: `d-${String(i).padStart(7, '0')}`,
    owner_type: 'Post',
    owner_id: String(ownerId),
    collection,
    name: `name-${i}`,
    file_name: `file-${i}.png`,
    mime_type: 'image/png',
    size: 128,
    disk: 'fs',
    path: `Post/${ownerId}/${collection}/d-${i}/file-${i}.png`,
    order: i % collectionCount,
    custom_properties: '{}',
    conversions: '{}',
    created_at: 1_700_000_000_000 + i * 1000,
    updated_at: 1_700_000_000_000 + i * 1000,
  };
}

async function runDelivery(db) {
  await createMediaTables(db);
  const disk = new InMemoryDisk('memory://fs', 'private');
  const storage = new StorageManager({ default: 'fs', resolve: () => disk });
  const store = new LucidMediaStore(db);
  const library = new MediaLibrary({
    storage,
    store,
    collections: [{ name: 'gallery' }],
    emitDiagnostics: false,
  });

  const N = 1000;
  const rows = [];
  for (let i = 0; i < N; i += 1) {
    const row = seedRecord(i, i % 50, 'gallery', 20);
    rows.push(row);
    await disk.put(row.path, Buffer.from(`file-${i}`), { contentType: 'image/png' });
  }
  for (let i = 0; i < rows.length; i += 500) {
    await db.table('media').multiInsert(rows.slice(i, i + 500));
  }
  await db.rawQuery('ANALYZE media');

  // Warm the schema/cache and stream opener.
  await library.deliver(rows[0].id, { mode: 'stream' });

  const sql = countStatements(db);
  const ITER = 500;
  sql.clear();
  const c0 = cpuMs();
  const t0 = performance.now();
  let bytes = 0;
  for (let i = 0; i < ITER; i += 1) {
    const result = await library.deliver(rows[i % N].id, { mode: 'stream' });
    bytes += result.size ?? 0;
    result.stream.destroy();
  }
  const deliverySql = sql.count();
  const deliveryMs = ms(t0);
  const deliveryCpuMs = elapsed(c0);

  // Hot set: 500 delivers across 10 popular ids, the access pattern a read-through find cache
  // serves. Warm them first so the baseline's cost is visible per repeated lookup.
  for (let i = 0; i < 10; i += 1) await library.deliver(rows[i].id, { mode: 'stream' });
  sql.clear();
  const hc0 = cpuMs();
  const ht0 = performance.now();
  let hotBytes = 0;
  for (let i = 0; i < ITER; i += 1) {
    const result = await library.deliver(rows[i % 10].id, { mode: 'stream' });
    hotBytes += result.size ?? 0;
    result.stream.destroy();
  }
  results.delivery = {
    sql: deliverySql,
    ms: deliveryMs,
    cpuMs: deliveryCpuMs,
    calls: ITER,
    bytes,
    hotSql: sql.count(),
    hotMs: ms(ht0),
    hotCpuMs: elapsed(hc0),
    hotBytes,
  };
}

async function runAttach(db) {
  await createMediaTables(db);
  const disk = new InMemoryDisk('memory://fs', 'private');
  const storage = new StorageManager({ default: 'fs', resolve: () => disk });
  const store = new LucidMediaStore(db);
  let idSeq = 0;
  const library = new MediaLibrary({
    storage,
    store,
    collections: [
      {
        name: 'gallery',
        conversions: [
          { name: 'sm', width: 320, format: 'webp', quality: 80, eager: true },
          { name: 'md', width: 640, format: 'webp', quality: 80, eager: true },
          { name: 'lg', width: 1024, format: 'webp', quality: 80, eager: true },
        ],
      },
    ],
    imageProcessor: new SharpImageProcessor(),
    idGenerator: () => `a-${++idSeq}`,
    clock: () => new Date('2026-01-01T00:00:00.000Z'),
    emitDiagnostics: false,
  });

  const image = await sharp({
    create: {
      width: 1200,
      height: 800,
      channels: 3,
      background: { r: 90, g: 130, b: 190 },
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer();

  // Warm sharp's libvips/threadpool and schema before counting.
  await library.attach({
    ownerType: 'Post',
    ownerId: '0',
    collection: 'gallery',
    fileName: 'warm.jpg',
    mimeType: 'image/jpeg',
    contents: image,
  });

  const sql = countStatements(db);
  const ITER = 15;
  sql.clear();
  const c0 = cpuMs();
  const t0 = performance.now();
  let conversions = 0;
  for (let i = 0; i < ITER; i += 1) {
    const record = await library.attach({
      ownerType: 'Post',
      ownerId: String(i % 5),
      collection: 'gallery',
      fileName: `photo-${i}.jpg`,
      mimeType: 'image/jpeg',
      contents: image,
    });
    conversions += Object.keys(record.conversions).length;
  }
  results.attach = {
    sql: sql.count(),
    ms: ms(t0),
    cpuMs: elapsed(c0),
    calls: ITER,
    conversions,
  };
}

const admin = openDb(undefined, 1);
let db;
try {
  await admin.rawQuery(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
  await admin.rawQuery(`CREATE SCHEMA "${SCHEMA}"`);
  db = openDb(SCHEMA, 4);

  const scenarios = process.argv.slice(2);
  const run = scenarios.length > 0 ? scenarios : ['store', 'upload', 'delivery', 'attach'];
  const runners = { store: runStore, upload: runUpload, delivery: runDelivery, attach: runAttach };
  for (const name of run) {
    const runner = runners[name];
    if (!runner) throw new Error(`Unknown scenario: ${name}`);
    await runner(db);
  }
  console.log(JSON.stringify(results));
} finally {
  try {
    if (db) await db.manager.closeAll();
    await admin.rawQuery(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
    await admin.manager.closeAll();
  } catch (error) {
    if (!JSON_ONLY) console.error('cleanup:', error);
  }
}
