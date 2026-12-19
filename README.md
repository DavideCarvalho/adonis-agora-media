# adonis-media

[![npm version](https://img.shields.io/npm/v/@adonis-agora/media)](https://www.npmjs.com/package/@adonis-agora/media) [![npm downloads](https://img.shields.io/npm/dm/@adonis-agora/media)](https://www.npmjs.com/package/@adonis-agora/media) [![CI](https://github.com/DavideCarvalho/adonis-agora-media/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/DavideCarvalho/adonis-agora-media/actions/workflows/ci.yml) [![license](https://img.shields.io/npm/l/@adonis-agora/media)](https://www.npmjs.com/package/@adonis-agora/media)

Media-library for **AdonisJS**, part of the [Agora](https://github.com/DavideCarvalho) ecosystem — the
spatie/laravel-media-library feel, on top of [`@adonisjs/drive`](https://github.com/adonisjs/drive).

Attach files to entities, organize them into collections (MIME whitelist, single-file replace,
ordering), and generate image conversions (eager or lazy) — plus **content transformers**, the same
seam driven beyond images: the bundled `transformers.video()` packages a video for streaming, as CMAF segments with both an HLS and a DASH manifest, or HLS over TS (mediabunny by default, or `engines.ffmpeg({ ladder })` to transcode an adaptive-bitrate ladder with the system ffmpeg),
`transformers.probe()` records duration/codecs as metadata, and `transformers.placeholder()` stores an
inline blur-up preview + dimensions + dominant colour for images — all persisted into the same
`record.conversions` map. Storage is delegated entirely to Drive, so you reuse your existing
`local` / `s3` / `gcs` disks — this package never reimplements disk drivers.

## Packages

| Package | Role |
|---|---|
| [`@adonis-agora/media`](./packages/adonis) [![npm](https://img.shields.io/npm/v/@adonis-agora/media)](https://www.npmjs.com/package/@adonis-agora/media) | The core library: `MediaLibrary`, `AttachmentManager`, `MediaStore` SPI (in-memory + Lucid), `ImageProcessor` SPI (sharp), the `Transformer` SPI (HLS video + metadata probe), the bundled `disks.s3()` driver, proxy/direct/resumable uploads, configurable delivery, the embedded management console, provider + `defineConfig`, testing kit |
| [`@adonis-agora/media-react`](./packages/react) [![npm](https://img.shields.io/npm/v/@adonis-agora/media-react)](https://www.npmjs.com/package/@adonis-agora/media-react) | Rendering: `MediaImage` / `MediaPicture` (`next/image` for stored images: srcset, blur-up, lazy loading, layouts, art direction), `placeholderStyle`, `mediaImageLoader`. Uploads: `useMediaUpload`, `MediaUploader`, framework-free `createMediaUploadClient` (TUS / direct-S3 / proxy) |
| [`@adonis-agora/media-dashboard`](./packages/dashboard) [![npm](https://img.shields.io/npm/v/@adonis-agora/media-dashboard)](https://www.npmjs.com/package/@adonis-agora/media-dashboard) | Management console (React SPA): browse buckets, watch resumable uploads, copy/move/delete objects. **Ships embedded in `@adonis-agora/media`** (`./dashboard_provider`) — this package is the SPA's build-time source and exports the console's API types |

The core package uses **subpath exports** (the Agora idiom), so heavy backends stay optional:

| Subpath | What |
|---|---|
| `@adonis-agora/media` | barrel — `defineConfig`, `stores`, `processors`, `disks`, `uploadSessions`, `MediaManager`, `MediaLibrary`, `AttachmentManager`, `UploadManager`, `ResumableUploadManager`, `MediaDeliveryHandler`, SPIs, errors |
| `@adonis-agora/media/services/main` | the app-bound `MediaManager` singleton — `import media from '@adonis-agora/media/services/main'`, importable at any time (it resolves lazily on first use) |
| `@adonis-agora/media/media_provider` | the service provider (binds `MediaManager`, mounts optional upload/TUS routes) |
| `@adonis-agora/media/dashboard_provider` | the embedded management-console provider (React SPA + JSON API) |
| `@adonis-agora/media/dashboard` | `defineConfig` + types for `config/media_dashboard.ts`, `DashboardService`, the `authorize` contract (`authorizeByToken`), `ObjectInsightProvider` |
| `@adonis-agora/media/configure` | `node ace configure` hook |
| `@adonis-agora/media/single-file` | `storeSingleFile` / `removeSingleFile` / `storeSingleFileWith` / `removeSingleFileWith` / `isSingleFileStoreAvailable` — lets other packages delegate single-file uploads (e.g. avatars) to media without a hard dependency |
| `@adonis-agora/media/stores/lucid` | the Lucid `MediaStore` (`@adonisjs/lucid` peer) |
| `@adonis-agora/media/upload_sessions/lucid` | the Lucid resumable `UploadSessionStore` (`@adonisjs/lucid` peer) |
| `@adonis-agora/media/disks/s3` | the bundled `S3Disk` (`@aws-sdk/client-s3` peer; presigning is hand-rolled SigV4) |
| `@adonis-agora/media/processors/sharp` | the sharp `ImageProcessor` (`sharp` peer) |
| `@adonis-agora/media/telescope` | `mediaTelescopeExtension` (`@adonis-agora/telescope` optional peer) |
| `@adonis-agora/media/testing` | `InMemoryMediaStore`, `InMemoryDisk`, `inMemoryDiskResolver`, `FakeImageProcessor`, `InMemoryUploadSessionStore` |
| `@adonis-agora/media/types` | the structural `Disk` / `DiskResolver` / `ExtendedDisk` / `MultipartUploadDisk` contracts |

## Install

```sh
node ace add @adonisjs/drive   # storage backend (required)
npm i @adonis-agora/media
node ace configure @adonis-agora/media
```

`configure` registers **both** providers (the library and the embedded console), publishes
`config/media.ts` and `config/media_dashboard.ts`, and publishes **two** migrations — the `media`
table for the `lucid` store and the session table for the `lucid` upload-session store. Delete the
ones you don't need (the in-memory equivalents need no table); otherwise `node ace migration:run`.

Optional peers, loaded lazily only when selected: `@adonisjs/lucid` (the `lucid` store) and `sharp`
(image conversions).

## Configure

```ts
// config/media.ts
import { defineConfig, stores, processors } from '@adonis-agora/media'

export default defineConfig({
  // disk: 's3',                 // omit to use Drive's default disk
  store: 'lucid',
  stores: {
    memory: stores.memory(),
    lucid: stores.lucid({ connection: 'pg' }),
  },
  imageProcessor: processors.sharp(),
  collections: [
    { name: 'avatar', single: true, acceptsMimeTypes: ['image/png', 'image/jpeg'] },
    {
      name: 'gallery',
      conversions: [
        { name: 'thumb', width: 200, height: 200 },
        { name: 'og', width: 1200, eager: true },
      ],
    },
  ],
})
```

## Live config reload (no redeploy)

`config/media.ts` can stay a plain config object, or export a `configProvider` from `@adonisjs/core`
so its values are resolved from another source (a config server, `@adonis-agora/config`) at boot and
again on every reload:

```ts
// config/media.ts
import { configProvider } from '@adonisjs/core'
import { defineConfig, stores } from '@adonis-agora/media'
import config from '@adonis-agora/config/services/main'

export default configProvider.create(async () =>
  defineConfig({
    disk: config.media.disk,
    store: 'lucid',
    stores: { lucid: stores.lucid({ connection: config.media.database }) },
    collections: config.media.collections,
  })
)
```

The `MediaManager` singleton exposes `reload(nextConfig?)`. Without arguments it re-resolves
`config/media.ts` (runs `configProvider` again, then `defineConfig` and the topology/tenant
validation); with an argument it validates and applies that config directly. The config-dependent
pieces are built before anything is swapped, then swapped atomically **on the same manager instance**:
an invalid config throws and the previous configuration keeps serving. Reload covers the manager's
services (store, upload-session stores, configured disks, image processor,
collections/delivery/access, attachments, uploads, tenancy/topology). Boot-time wiring — mounted HTTP
routes and their middleware, the account-console page registration and the federated console
channel — stays as configured at boot. Operations in flight keep the objects they started with, and
an active `media.fake()` twin stays until `media.restore()`.

Wire it to the config server's change events in a provider:

```ts
import media from '@adonis-agora/media/services/main'
import config from '@adonis-agora/config/services/main'

config.onChange('media.*', () => {
  void media.reload().catch((error) => {
    logger.warn({ err: error }, 'invalid media config; keeping the previous one')
  })
})
```

## Use

The provider binds a singleton `MediaManager`; reach it with the service import (or `@inject()` it).
A real upload controller loads the owner, validates the file, and streams its tmp bytes into a
collection:

```ts
// app/controllers/post_images_controller.ts
import { createReadStream } from 'node:fs'
import Post from '#models/post'
import media from '@adonis-agora/media/services/main'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostImagesController {
  async store({ request, response, params }: HttpContext) {
    const post = await Post.findOrFail(params.id)

    const image = request.file('image', { size: '5mb', extnames: ['jpg', 'png', 'webp'] })
    if (!image) return response.badRequest({ error: 'An "image" file is required' })

    const record = await media.library.attach({
      ownerType: 'Post',
      ownerId: post.id, // string | number — coerced for you
      collection: 'gallery',
      fileName: image.clientName,
      mimeType: image.type!,
      contents: createReadStream(image.tmpPath!), // Buffer | Readable
    })

    return response.created({ id: record.id, url: await media.library.url(record.id) })
  }
}
```

Reading, listing and deleting go through the same `media` singleton:

```ts
await media.library.url(record.id)            // public url of the original
await media.library.url(record.id, 'thumb')   // generated lazily on first call, then cached
await media.library.list('Post', post.id, 'gallery')
await media.library.delete(record.id)

// Or bind an owner once for a bulk upload
const gallery = media.library.for('Post', post.id)
await gallery.attach({ collection: 'gallery', fileName: image.clientName, mimeType: image.type!, contents })

// Column attachments (adonis-attachment style) — store the value object on a JSON column
const att = await media.attachments.createFromFile(
  { fileName: image.clientName, mimeType: image.type!, contents },
  { variants: [{ name: 'thumb', width: 100 }] },
)
user.avatarData = att.toJSON()
await media.attachments.url(att, 'thumb')
```

### Image conversions

A `ConversionPreset` is `{ name, width?, height?, fit?, position?, format?, quality?, blur?,
withoutEnlargement?, onlyDownscale?, eager? }`. Eager presets are generated synchronously on `attach`;
the rest are generated lazily on the first `url(id, name)` and cached on the record, with their output
size in `meta`. `fit`, `position`, `format` and `blur` map straight onto sharp; images are
auto-oriented from EXIF first, and animated GIF/WebP keep their frames in WebP.

For blur-up placeholders, add `transformers.placeholder()` to the collection — it stores
`{ dataUrl, width, height, color }` on `record.conversions.placeholder.meta` (a ~300-byte inline WebP),
so the page can paint a blurred preview with the right aspect ratio before the image loads.

### Responsive images (`next/image`-style)

`media.library.image(id)` returns everything an `<img>` needs as plain JSON: `src`, a `srcSet` built
from the collection's same-picture presets, the intrinsic `width`/`height`, the blur-up
`placeholder` and the `focalPoint`. Render it with `<MediaImage>` from
`@adonis-agora/media-react`. It is one `<img>` with lazy loading, `priority`, `fill`, a
`layout` that computes `sizes`, and the blurred preview behind it until it loads.

```ts
// config/media.ts — presets at standard widths + the placeholder, from one flag
{ name: 'banner', responsive: true, stripMetadata: true }

// controller
return inertia.render('courses/show', { banner: await media.library.image(course.bannerMediaId) })
```

```tsx
<MediaImage image={banner} alt={course.title} layout="constrained" priority />
```

More on the image side:

- **Focal points:** `media.library.setFocalPoint(id, { x, y })` makes every crop keep that part, and so does `object-fit: cover` in the browser. Presets also take `position: 'attention'`.
- **Art direction:** `image(id, { conversions: [...] })` returns a group, which `<MediaPicture>` swaps in on some screens.
- **On-demand resizing:** the delivery route serves `?w=640`, resized once and cached, as WebP (or AVIF, when you opt in) depending on `Accept`. Only whitelisted widths are served, unless the URL is signed.
- **Signed URLs:** with `delivery.signing`, `media.library.deliveryUrl()` and `image()` hand out signed, expiring URLs, and the route serves nothing else.
- **`stripMetadata: true`:** removes GPS, camera and timestamps from uploaded originals.

### Authorization (`media.access`)

The library still never decides who may see a file, but it applies your rules for you. You
declare who may read and upload per collection, tell it who the current user is (authkit,
`@adonisjs/auth` or your own), and mount the ready delivery route:

```ts
import { authorizers } from '@adonis-agora/media'
import { authkitIdentity } from '@adonis-agora/media/authkit'
import { authz } from '@adonis-agora/media/authz'

defineConfig({
  access: { identity: authkitIdentity() },
  collections: [
    { name: 'avatar', access: { read: authorizers.owner(), write: authorizers.authenticated() } },
    { name: 'reports', access: { read: authz.can('reports.read') } },
  ],
})

const serveMedia = media.access.deliveryRoute()          // build once, at route definition
router.get('/media/:id', serveMedia)                      // 401/403/404/400 handled
const banner = await media.access.image(ctx, id)                       // authorized descriptor
```

`@adonis-agora/media/authkit` and `@adonis-agora/media/authz` load their packages only when used.
Both are optional peers.

## Diagnostics

All nine lifecycle events — `attach`, `delete`, `conversion`, `attachment.create`,
`attachment.delete`, `upload.start`, `upload.progress`, `upload.complete`, `upload.abort` — are
emitted on the `agora:media:*` channel via the `@agora/diagnostics:emit` global slot — read
structurally, with **no hard dependency** on `@adonis-agora/diagnostics`. When that package isn't
installed, emitting is an inert no-op; when it is, the Telescope generic watcher captures every media
event automatically.

## Testing

`@adonis-agora/media/testing` ships in-memory doubles for the SPIs so you can exercise the library
without a disk, database, or sharp:

```ts
import { MediaLibrary, StorageManager } from '@adonis-agora/media'
import { InMemoryMediaStore, inMemoryDiskResolver, FakeImageProcessor } from '@adonis-agora/media/testing'

const { resolve, disks } = inMemoryDiskResolver(['fs'])
const library = new MediaLibrary({
  storage: new StorageManager({ default: 'fs', resolve }),
  store: new InMemoryMediaStore(),
  imageProcessor: new FakeImageProcessor(),
})
```

In a real app you can also `drive.fake()` from `@adonisjs/drive` to back the disks with an in-memory
fake while keeping the rest of the wiring intact.

### Faking the `media` service in app tests

`import media from '@adonis-agora/media/services/main'` captures the manager once at boot, so
`app.container.swap(MediaManager, ...)` never reaches code that already imported it — and
monkeypatching `media.library.attach = ...` leaks between suites. Use `media.fake()` instead, the
same idea as `drive.fake()` / `mail.fake()`:

```ts
import media from '@adonis-agora/media/services/main'

test('uploads the avatar', async ({ assert, cleanup }) => {
  const fake = media.fake() // every `media.*` now runs in memory
  cleanup(() => media.restore())

  await client.post('/avatar').file('avatar', path).loginAs(user)

  // Real library semantics (collections, whitelist, single-file replace, delivery) over an
  // in-memory store, in-memory disks and a fake image processor:
  const [record] = await media.library.list('User', user.id, 'avatar')
  assert.equal(fake.disk().files.size, 1)

  // Every `media.library` call is recorded with its typed arguments:
  fake.assertCalled('attach', (input) => input.collection === 'avatar')
  assert.equal(fake.calls.signedUrl[0]?.[1], 300) // the TTL passed to signedUrl
  fake.assertNotCalled('delete')

  // Force a result or an error the in-memory library would not produce:
  fake.stub('deliver', async () => ({ kind: 'redirect', url: 'https://cdn.test/x' }))
  fake.stub('attach', () => {
    throw new Error('S3 is down')
  })
})
```

- `media.fake(options?)` — `{ visibility?: 'private' | 'public' | 'unknown', store?, imageProcessor? }`.
  Keeps the configured collections and delivery settings; every disk name resolves to an
  `InMemoryDisk` (`fake.disk(name)`). Calling it again starts a fresh fake.
- `fake.calls.<method>` — args tuples per call, for `attach`, `attachExisting`, `list`, `find`,
  `delete`, `url`, `deliver`, `signedUrl`, `ensureConversion`, `transform` (`for(...)` records as
  the method it calls). `fake.assertCalled` / `fake.assertNotCalled` take an optional predicate.
- `fake.stub(method, fn)` / `fake.unstub(method)` — stubbed calls are still recorded.
- `media.restore()` puts the real manager back (safe to call without a fake, or twice).

## Uploads, S3 and the dashboard

Large-file uploads ship in three flavours — **proxy** (bytes stream through your app), **direct-S3
multipart** (the browser uploads straight to the bucket via presigned part URLs), and **resumable
[tus](https://tus.io)** sessions (pluggable in-memory + Lucid session stores). Opt in under `uploads`
in `config/media.ts`; the provider mounts the routes under `/media/uploads` and `/media/uploads/tus`.
The bundled `disks.s3()` driver adds extended operations (copy/move/deleteMany/list/size/stat) and
native multipart over the optional AWS SDK peer. Drive it from the browser with
[`@adonis-agora/media-react`](./packages/react), and manage it all from the dashboard — embedded in
`@adonis-agora/media` (`node ace configure` wires it up for free).

## Roadmap (deferred)

These seams exist in the SPIs but are intentionally **not built** yet:

- Additional `MediaStore` drivers (document / Redis).
- Video/PDF thumbnail conversions and an antivirus/scanning hook in `attach`.
- A first-party collection reordering API (ordering is append-only today).

## Develop

```sh
pnpm install
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Sponsors

Every Agora library is MIT and stays free. The work is funded by partners and
sponsors — [become one](https://davidecarvalho.github.io/agora/partners).

## License

MIT
