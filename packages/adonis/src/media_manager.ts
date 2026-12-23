import type { MediaIdentityResolver } from './access.js';
import {
  currentTenantId,
  currentTenantScope,
  type ResolvedMediaTenancy,
  TENANCY_OFF,
} from './agora/tenancy.js';
import { AttachmentManager } from './attachment.js';
import type { MediaConfig } from './define_config.js';
import type { DeliveryMode, OnDemandImageConfig } from './delivery.js';
import type { DeliverySigningConfig } from './delivery_signing.js';
import { DirectUploadManager } from './direct_upload.js';
import {
  DirectUploadsNotConfiguredError,
  MediaTenantUnsupportedError,
  ResumableUploadsNotConfiguredError,
} from './errors.js';
import type { ImageProcessor } from './image_processor.js';
import { MediaAccess } from './media_access.js';
import type { MediaCollectionConfig, MediaCollectionRegistry } from './media_collection.js';
import type { AttachExistingInput, MediaLibraryOptions } from './media_library.js';
import { MediaLibrary } from './media_library.js';
import type { MediaRecord } from './media_record.js';
import type { MediaStore } from './media_store.js';
import type { UploadSessionStore } from './resumable_upload.js';
import { ResumableUploadManager } from './resumable_upload.js';
import { StorageManager } from './storage_manager.js';
import { tenantScopedSessionStore } from './tenant_scoped_store.js';
import { FakeImageProcessor } from './testing/fake_image_processor.js';
import { InMemoryMediaStore } from './testing/in_memory_media_store.js';
import { InMemoryUploadSessionStore } from './testing/in_memory_upload_session_store.js';
import {
  lazyInMemoryDiskResolver,
  MediaFake,
  type MediaFakeOptions,
} from './testing/media_fake.js';
import { partitionStore } from './topology/partition_store.js';
import type { MediaTopology } from './topology/protocol.js';
import type { TenantAccounts } from './topology/tenant_accounts.js';
import type { DiskResolver, MultipartPart } from './types.js';
import {
  type AbortDirectUploadInput,
  type CompleteDirectUploadInput,
  type DirectUploadCreated,
  type InitiateDirectUploadInput,
  type ProxyUploadInput,
  UploadManager,
} from './upload_manager.js';
import type { UploadMode } from './upload_mode.js';

export interface MediaManagerOptions {
  /** Default disk name (resolved by `resolve`). */
  defaultDisk: string;
  /** Resolves a disk by name — `(name) => drive.use(name)` in production. */
  resolve: DiskResolver;
  store: MediaStore;
  imageProcessor?: ImageProcessor;
  collections?: readonly MediaCollectionConfig[];
  /** Who the current user is, for `media.access` (`access.identity`). Default: `ctx.auth.user`. */
  accessIdentity?: MediaIdentityResolver;
  attachmentKeyPrefix?: string;
  emitDiagnostics?: boolean;
  /** Default upload mode for direct-S3 uploads (`auto`/`proxy`/`direct`). Default `auto`. */
  uploadMode?: UploadMode;
  /** Default multipart part size in bytes (direct mode). Default 8 MiB. */
  uploadPartSize?: number;
  /** Presigned part-URL TTL in seconds (direct mode). Default 3600. */
  uploadPresignTtlSeconds?: number;
  /**
   * Session store for resumable (TUS) uploads. When provided, `media.resumable` exposes a
   * {@link ResumableUploadManager}; when omitted, accessing `media.resumable` throws a helpful error.
   */
  uploadSessions?: UploadSessionStore;
  /** Prefix for temporary resumable chunk parts on the target disk. Default `.uploads`. */
  resumableTmpPrefix?: string;
  /** Resumable session lifetime in seconds (TUS `expiration`). Omit for never-expiring sessions. */
  resumableSessionTtlSeconds?: number;
  /**
   * Session store for session-backed direct uploads. When provided, `media.direct` exposes a
   * {@link DirectUploadManager}; when omitted, accessing `media.direct` throws a helpful error.
   * May be the very same store instance (or the same Lucid tables) as `uploadSessions`.
   */
  directUploadSessions?: UploadSessionStore;
  /** Default part size for session-backed direct uploads. Default 20 MiB. */
  directPartSize?: number;
  /** Presigned part-URL TTL in seconds for session-backed direct uploads. Default 3600. */
  directPresignTtlSeconds?: number;
  /** Direct session lifetime in seconds. Omit for never-expiring sessions. */
  directSessionTtlSeconds?: number;
  /** Default read strategy (`auto`/`public`/`signed`/`proxy`) for `library.deliver`. Default `auto`. */
  deliveryMode?: DeliveryMode;
  /** Signed-URL lifetime in seconds when delivery resolves to `signed`. Default 300. */
  deliverySignedTtlSeconds?: number;
  /** On-demand resizing for `library.deliver(id, { width })` (`delivery.images`). */
  deliveryImages?: OnDemandImageConfig;
  /** Signed delivery URLs (`delivery.signing`). */
  deliverySigning?: DeliverySigningConfig;
  /** Route of the delivery handler, with `:id` (`delivery.path`). */
  deliveryPath?: string;
  /** Route of the stream handler, with `:id` and `:conversion` (`delivery.streamPath`). */
  deliveryStreamPath?: string;
  /** Organizations as tenants, resolved (`tenancy` in `config/media.ts`). Default: off. */
  tenancy?: ResolvedMediaTenancy;
  /**
   * Build the library from the options this manager would give it: a media tenant passes its
   * remote library here (its records and files live on the control plane). Never used by
   * {@link MediaManager.fake}, whose twin always runs the real library in memory.
   */
  library?: (options: MediaLibraryOptions) => MediaLibrary;
  /** The media topology this manager runs in. Default `standalone`. */
  topology?: MediaTopology;
  /** A person's own files on the control plane (`media.accounts`): a tenant's, or `accounts`. */
  accounts?: TenantAccounts;
  /**
   * Provider-supplied hooks used by {@link MediaManager.reload}. Set by `MediaProvider`; a
   * hand-built manager has no config source to re-resolve.
   *
   * @internal
   */
  configHooks?: MediaManagerConfigHooks;
}

/**
 * How a provider-bound manager re-resolves its config and rebuilds the config-dependent parts on
 * {@link MediaManager.reload}.
 *
 * @internal
 */
export interface MediaManagerConfigHooks {
  /**
   * No input: re-resolve `config/media.ts` (including a `configProvider`) and validate it. With an
   * input: validate that config directly. Either way runs `defineConfig` + the library's checks.
   */
  resolve: (input?: MediaConfig) => Promise<MediaConfig>;
  /** Build fresh {@link MediaManagerOptions} for a validated config. */
  build: (config: MediaConfig) => Promise<MediaManagerOptions>;
}

/**
 * The singleton bound into the AdonisJS container as `MediaManager`. Composes the two layers over a
 * shared {@link StorageManager}: {@link MediaLibrary} (owner collections + conversions) and
 * {@link AttachmentManager} (column attachments).
 *
 * ```ts
 * const media = await app.container.make(MediaManager)
 * await media.library.attach({ ownerType: 'Post', ownerId: '1', collection: 'gallery', ... })
 * const att = await media.attachments.createFromFile({ fileName, mimeType, contents })
 * ```
 */
export class MediaManager {
  #storage: StorageManager;
  #library: MediaLibrary;
  #access: MediaAccess;
  #attachments: AttachmentManager;
  #store: MediaStore;
  #uploads: UploadManager;
  /** Resumable (TUS) upload coordinator — present only when a session store is configured. */
  #resumable: ResumableUploadManager | undefined;
  /** Session-backed direct upload coordinator — present only when a session store is configured. */
  #direct: DirectUploadManager | undefined;
  /** Kept so {@link fake} can build an in-memory twin with the same collections and settings. */
  #options: MediaManagerOptions;
  /** Provider-supplied {@link reload} hooks. */
  #configHooks: MediaManagerConfigHooks | undefined;
  /** Serializes concurrent reloads so the last one always wins cleanly. */
  #reloadQueue: Promise<void> = Promise.resolve();
  /** The in-memory twin every accessor defers to while {@link fake} is active. */
  #fake: { manager: MediaManager; handle: MediaFake; access: MediaAccess } | undefined;
  /** {@link controlPlaneLibrary}'s libraries, by partition (`''`: the whole store). */
  readonly #partitionLibraries = new Map<string, MediaLibrary>();

  /** Whether this manager publishes its `agora:media:*` events. */
  get emitDiagnostics(): boolean {
    return this.#options.emitDiagnostics ?? true;
  }

  constructor(options: MediaManagerOptions) {
    const { configHooks, ...plainOptions } = options;
    this.#configHooks = configHooks;
    this.#options = plainOptions;
    this.#store = options.store;
    this.#storage = new StorageManager({ default: options.defaultDisk, resolve: options.resolve });
    const libraryOptions = this.#libraryOptions(options.store, options.tenancy);
    this.#library = options.library
      ? options.library(libraryOptions)
      : new MediaLibrary(libraryOptions);
    this.#access = new MediaAccess({
      library: this.#library,
      ...(options.accessIdentity !== undefined ? { identity: options.accessIdentity } : {}),
    });
    this.#attachments = new AttachmentManager({
      storage: this.#storage,
      ...(options.imageProcessor !== undefined ? { imageProcessor: options.imageProcessor } : {}),
      ...(options.attachmentKeyPrefix !== undefined
        ? { keyPrefix: options.attachmentKeyPrefix }
        : {}),
      ...(options.emitDiagnostics !== undefined
        ? { emitDiagnostics: options.emitDiagnostics }
        : {}),
    });
    this.#uploads = new UploadManager({
      storage: this.#storage,
      ...(options.uploadMode !== undefined ? { mode: options.uploadMode } : {}),
      ...(options.uploadPartSize !== undefined ? { partSize: options.uploadPartSize } : {}),
      ...(options.uploadPresignTtlSeconds !== undefined
        ? { presignTtlSeconds: options.uploadPresignTtlSeconds }
        : {}),
      ...(options.emitDiagnostics !== undefined
        ? { emitDiagnostics: options.emitDiagnostics }
        : {}),
    });
    // With tenancy on, upload sessions are stamped with the active tenant and another tenant's
    // session reads as missing (it cannot be resumed, completed or aborted from there).
    const tenancy = options.tenancy;
    const sessionsOf = (store: UploadSessionStore): UploadSessionStore =>
      tenancy?.enabled
        ? tenantScopedSessionStore(store, {
            scope: () => currentTenantScope(tenancy),
            stamp: () => currentTenantId(tenancy),
          })
        : store;
    if (options.uploadSessions !== undefined) {
      this.#resumable = new ResumableUploadManager({
        storage: this.#storage,
        sessions: sessionsOf(options.uploadSessions),
        ...(options.resumableTmpPrefix !== undefined
          ? { tmpPrefix: options.resumableTmpPrefix }
          : {}),
        ...(options.resumableSessionTtlSeconds !== undefined
          ? { sessionTtlSeconds: options.resumableSessionTtlSeconds }
          : {}),
        ...(options.emitDiagnostics !== undefined
          ? { emitDiagnostics: options.emitDiagnostics }
          : {}),
      });
    }
    if (options.directUploadSessions !== undefined) {
      this.#direct = new DirectUploadManager({
        storage: this.#storage,
        sessions: sessionsOf(options.directUploadSessions),
        // The manager reads the whitelist from the same registry attach uses, so the initiate
        // gate and the attach-time barrier cannot drift.
        collections: this.#library.collections,
        ...(options.directPartSize !== undefined ? { partSize: options.directPartSize } : {}),
        ...(options.directPresignTtlSeconds !== undefined
          ? { presignTtlSeconds: options.directPresignTtlSeconds }
          : {}),
        ...(options.directSessionTtlSeconds !== undefined
          ? { sessionTtlSeconds: options.directSessionTtlSeconds }
          : {}),
        ...(options.emitDiagnostics !== undefined
          ? { emitDiagnostics: options.emitDiagnostics }
          : {}),
      });
    }
  }

  /**
   * Reload the media configuration in place, keeping this same {@link MediaManager} instance (the
   * `@adonis-agora/media/services/main` singleton and anything holding the manager keep working).
   *
   * - Without arguments: re-resolves the config source — `config/media.ts`, including a
   *   `configProvider` that pulls values from a config server / `@adonis-agora/config`.
   * - With a config: validates and applies that config directly.
   *
   * The next config goes through the library's own `defineConfig` + topology/tenant validation and
   * the config-dependent pieces are built BEFORE anything is swapped (store, upload-session stores,
   * configured disks, image processor, library/collections/delivery/access, attachments, uploads,
   * tenancy, topology). If resolving, validating or building fails, this throws and the previous
   * configuration keeps serving untouched. The swap itself is synchronous: new calls see the new
   * config, while operations already in flight keep using the objects they started with (there are
   * no closeable transports to shut down; old clients are left to GC). An active {@link fake} twin is
   * preserved until {@link restore}.
   *
   * Boot-time wiring in `MediaProvider` is NOT remounted by a reload: HTTP routes and their
   * middleware, the account-console page registration and the federated console channel stay as
   * configured at boot. Reload covers the {@link MediaManager} and the services it composes.
   *
   * ```ts
   * import media from '@adonis-agora/media/services/main'
   * await media.reload()
   * ```
   */
  reload(nextConfig?: MediaConfig): Promise<MediaConfig> {
    const run = this.#reloadQueue.then(
      () => this.#performReload(nextConfig),
      () => this.#performReload(nextConfig),
    );
    this.#reloadQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async #performReload(nextConfig?: MediaConfig): Promise<MediaConfig> {
    const hooks = this.#configHooks;
    if (!hooks) {
      throw new Error(
        '[@adonis-agora/media] reload() is only available on the MediaManager bound by MediaProvider (config/media.ts). Register the media provider, or call reload() on that manager.',
      );
    }

    // Resolve + validate first, then build the next components; both happen before the swap, so a
    // throw here leaves the previous config serving untouched.
    const config = await hooks.resolve(nextConfig);
    const options = await hooks.build(config);
    const fresh = new MediaManager({ ...options, configHooks: hooks });

    // Atomic, synchronous swap of the config-dependent components. `#fake` is deliberately kept as
    // is: an active fake twin stays in place until `restore()`.
    this.#options = fresh.#options;
    this.#store = fresh.#store;
    this.#storage = fresh.#storage;
    this.#library = fresh.#library;
    this.#access = fresh.#access;
    this.#attachments = fresh.#attachments;
    this.#uploads = fresh.#uploads;
    this.#resumable = fresh.#resumable;
    this.#direct = fresh.#direct;
    this.#partitionLibraries.clear();
    return config;
  }

  /** What a {@link MediaLibrary} over `store` is built from: this manager's settings. */
  #libraryOptions(
    store: MediaStore,
    tenancy: ResolvedMediaTenancy | undefined,
  ): MediaLibraryOptions {
    const options = this.#options;
    return {
      storage: this.#storage,
      store,
      ...(options.collections !== undefined ? { collections: options.collections } : {}),
      ...(options.imageProcessor !== undefined ? { imageProcessor: options.imageProcessor } : {}),
      ...(options.emitDiagnostics !== undefined
        ? { emitDiagnostics: options.emitDiagnostics }
        : {}),
      ...(options.deliveryMode !== undefined ? { deliveryMode: options.deliveryMode } : {}),
      ...(options.deliverySignedTtlSeconds !== undefined
        ? { deliverySignedTtlSeconds: options.deliverySignedTtlSeconds }
        : {}),
      ...(options.deliveryImages !== undefined ? { deliveryImages: options.deliveryImages } : {}),
      ...(options.deliverySigning !== undefined
        ? { deliverySigning: options.deliverySigning }
        : {}),
      ...(options.deliveryPath !== undefined ? { deliveryPath: options.deliveryPath } : {}),
      ...(options.deliveryStreamPath !== undefined
        ? { deliveryStreamPath: options.deliveryStreamPath }
        : {}),
      ...(tenancy !== undefined ? { tenancy } : {}),
    };
  }

  /**
   * The library a media control plane runs a tenant app's requests on: this manager's disks,
   * collections, processor and delivery settings, over the store seen through `partition` (only
   * that app's records), with organization tenancy off. Without `partition`, the whole store
   * (account files, shared by every app). One instance per partition, so lazy conversions of the
   * same record are generated once.
   */
  controlPlaneLibrary(partition?: string): MediaLibrary {
    const key = partition ?? '';
    let library = this.#partitionLibraries.get(key);
    if (!library) {
      const store = partition === undefined ? this.#store : partitionStore(this.#store, partition);
      // Organization tenancy stays off here on purpose: a partition is an app, not an
      // organization, and the guard store is what scopes it. Tenant rows carry no tenant.
      library = new MediaLibrary(this.#libraryOptions(store, undefined));
      this.#partitionLibraries.set(key, library);
    }
    return library;
  }

  /** Storage façade the layers resolve disks through. */
  get storage(): StorageManager {
    return this.#fake ? this.#fake.manager.storage : this.#storage;
  }

  /** Owner collections + conversions. While {@link fake} is active, the recording in-memory twin. */
  get library(): MediaLibrary {
    return this.#fake ? this.#fake.handle.library : this.#library;
  }

  /** Authorization for media: the delivery route, authorized `image()`, `authorize()`/`can()`. */
  get access(): MediaAccess {
    return this.#fake ? this.#fake.access : this.#access;
  }

  /** Column attachments. */
  get attachments(): AttachmentManager {
    return this.#fake ? this.#fake.manager.attachments : this.#attachments;
  }

  /**
   * The configured persistence SPI. Exposed for management/console reads (e.g. the cross-owner
   * {@link MediaStore.list}); day-to-day writes go through {@link MediaManager.library}.
   */
  get store(): MediaStore {
    return this.#fake ? this.#fake.manager.store : this.#store;
  }

  /** Organizations as tenants, as resolved from `config/media.ts` and `config/context.ts`. */
  get tenancy(): ResolvedMediaTenancy {
    return this.#options.tenancy ?? TENANCY_OFF;
  }

  /** Where this app's media runs: `standalone`, `control-plane` (the Hub) or `tenant`. */
  get topology(): MediaTopology {
    return this.#options.topology ?? 'standalone';
  }

  /**
   * A person's own files on the media control plane, shared by every app (an avatar): read with
   * this app's token, written and removed with the person's own access token. On a media tenant, or
   * a standalone app with `accounts` in `config/media.ts`.
   */
  get accounts(): TenantAccounts {
    // Not faked: `media.fake()` covers `media.library`; account files still go to the control plane.
    if (!this.#options.accounts) {
      throw new MediaTenantUnsupportedError(
        'media.accounts (outside a tenant, and no `accounts` in config/media.ts)',
      );
    }
    return this.#options.accounts;
  }

  /** Direct-S3 upload coordinator (proxy + direct multipart modes). */
  get uploads(): UploadManager {
    return this.#fake ? this.#fake.manager.uploads : this.#uploads;
  }

  /**
   * Swap the whole manager onto in-memory doubles — the `drive.fake()` / `mail.fake()` of this
   * package. Because the swap happens INSIDE the manager, code that already holds it (the
   * `@adonis-agora/media/services/main` singleton, captured once at boot) sees the fake too.
   *
   * The twin runs the real {@link MediaLibrary} with this manager's collections and delivery
   * settings over an `InMemoryMediaStore`, in-memory disks for every disk name and a
   * `FakeImageProcessor`, so attach/list/deliver/signedUrl/delete keep their real semantics. Every
   * `media.library` call is recorded on the returned {@link MediaFake}, which can also stub a method.
   *
   * Calling it again replaces the previous fake with a fresh one. Undo with {@link restore}.
   *
   * ```ts
   * const fake = media.fake()
   * // ... exercise the app ...
   * fake.assertCalled('delete', (id) => id === record.id)
   * media.restore()
   * ```
   */
  fake(options: MediaFakeOptions = {}): MediaFake {
    this.restore();
    const { resolve, disks } = lazyInMemoryDiskResolver(
      this.#options.defaultDisk,
      options.visibility,
    );
    const store = options.store ?? new InMemoryMediaStore();
    const { library: _remote, accounts: _accounts, ...local } = this.#options;
    const manager = new MediaManager({
      ...local,
      resolve,
      store,
      imageProcessor: options.imageProcessor ?? new FakeImageProcessor(),
      ...(this.#options.uploadSessions !== undefined
        ? { uploadSessions: new InMemoryUploadSessionStore() }
        : {}),
      ...(this.#options.directUploadSessions !== undefined
        ? { directUploadSessions: new InMemoryUploadSessionStore() }
        : {}),
    });
    const handle: MediaFake = new MediaFake({
      library: manager.library,
      store,
      resolve,
      disks,
      onRestore: () => {
        if (this.#fake?.handle === handle) this.restore();
      },
    });
    // Access goes through the RECORDING library, so `media.access.image/serve` calls are recorded
    // and honour stubs, like a direct `media.library` call.
    const access = new MediaAccess({
      library: handle.library,
      ...(this.#options.accessIdentity !== undefined
        ? { identity: this.#options.accessIdentity }
        : {}),
    });
    this.#fake = { manager, handle, access };
    return handle;
  }

  /** Undo {@link fake}: the real store, disks and library are back. A no-op when not faked. */
  restore(): void {
    this.#fake = undefined;
  }

  /**
   * The resumable (TUS) upload coordinator. Throws {@link ResumableUploadsNotConfiguredError} unless
   * a session store was configured via `uploads.resumable` in `config/media.ts`.
   */
  get resumable(): ResumableUploadManager {
    if (this.#fake) return this.#fake.manager.resumable;
    if (this.topology === 'tenant') throw new MediaTenantUnsupportedError('media.resumable');
    if (!this.#resumable) throw new ResumableUploadsNotConfiguredError();
    return this.#resumable;
  }

  /**
   * Finish a resumable (TUS) upload and register the assembled object as a media record, in one
   * step and without ever reading the uploaded bytes back: `resumable.complete()` returns the final
   * `{ key, disk, size }`, which {@link MediaLibrary.attachExisting} adopts as-is.
   *
   * This lives here because the two layers meet only at the manager — {@link ResumableUploadManager}
   * knows nothing of the library. It is opt-in: {@link resumable}'s `complete()` stays the raw
   * primitive for uploads that should NOT become library assets.
   *
   * ```ts
   * await media.completeUploadToLibrary(sessionId, {
   *   ownerType: 'Post', ownerId: post.id, collection: 'gallery',
   *   fileName: 'scan.pdf', mimeType: 'application/pdf',
   * })
   * ```
   */
  async completeUploadToLibrary(
    sessionId: string,
    input: Omit<AttachExistingInput, 'key' | 'disk' | 'size'>,
  ): Promise<MediaRecord> {
    // Snapshot the components so a concurrent reload() cannot mix an old session store with a new
    // library mid-operation.
    const resumable = this.resumable;
    const library = this.library;
    const { key, disk, size } = await resumable.complete(sessionId);
    return library.attachExisting({ ...input, key, disk, size });
  }

  /**
   * The session-backed direct upload coordinator. Throws {@link DirectUploadsNotConfiguredError}
   * unless a session store was configured via `uploads.direct` in `config/media.ts`.
   */
  get direct(): DirectUploadManager {
    if (this.#fake) return this.#fake.manager.direct;
    if (this.topology === 'tenant') throw new MediaTenantUnsupportedError('media.direct');
    if (!this.#direct) throw new DirectUploadsNotConfiguredError();
    return this.#direct;
  }

  /** Whether session-backed direct uploads are configured (a session store is present). */
  get hasDirect(): boolean {
    return this.#fake ? this.#fake.manager.hasDirect : this.#direct !== undefined;
  }

  /**
   * Finish a session-backed direct upload and register the assembled object as a media record, in
   * one step — the direct-mode twin of {@link completeUploadToLibrary}, meeting the two layers at
   * the manager the same way. `attachExisting` adopts the object zero-copy and re-validates the
   * collection's whitelist against the REAL bytes (a short head read), so a client that lied about
   * `contentType` at initiate is caught here, exactly like every other upload path.
   *
   * ```ts
   * await media.completeDirectUploadToLibrary(sessionId, {
   *   ownerType: 'Lesson', ownerId: lesson.id, collection: 'video',
   *   fileName: 'original.mp4', mimeType: 'video/mp4',
   * }, partsFromClient)
   * ```
   */
  async completeDirectUploadToLibrary(
    sessionId: string,
    input: Omit<AttachExistingInput, 'key' | 'disk' | 'size'>,
    parts: MultipartPart[] = [],
  ): Promise<MediaRecord> {
    // Snapshot so a concurrent reload() cannot mix old sessions with a new library mid-operation.
    const direct = this.direct;
    const library = this.library;
    const { key, disk, size } = await direct.complete(sessionId, parts);
    return library.attachExisting({ ...input, key, disk, size });
  }

  /**
   * The registered collection configs — the single source of truth for `acceptsMimeTypes`. Exposed
   * so the upload edge (`TusUploadHandler`) can enforce the very same whitelist the library will
   * enforce at attach time, without the app restating it.
   */
  get collections(): MediaCollectionRegistry {
    return this.library.collections;
  }

  /** Whether resumable (TUS) uploads are configured (a session store is present). */
  get hasResumable(): boolean {
    return this.#fake ? this.#fake.manager.hasResumable : this.#resumable !== undefined;
  }

  /** Resolve a raw disk by name (escape hatch to the underlying Drive disk). */
  disk(name?: string) {
    return this.storage.disk(name);
  }

  /** Begin a direct-S3 multipart upload — returns presigned part URLs for the client. */
  initiateDirectUpload(input: InitiateDirectUploadInput): Promise<DirectUploadCreated> {
    return this.uploads.initiateDirect(input);
  }

  /** Assemble the client-uploaded parts into the final object. */
  completeDirectUpload(input: CompleteDirectUploadInput): Promise<{ key: string; disk: string }> {
    return this.uploads.completeDirect(input);
  }

  /** Abort an in-flight direct-S3 multipart upload. */
  abortDirectUpload(input: AbortDirectUploadInput): Promise<void> {
    return this.uploads.abortDirect(input);
  }

  /** Proxy upload: stream bytes through the app to the disk (works on any disk). */
  proxyUpload(input: ProxyUploadInput): Promise<{ key: string; disk: string }> {
    return this.uploads.proxyUpload(input);
  }
}
