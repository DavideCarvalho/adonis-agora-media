import type { ApplicationService } from '@adonisjs/core/types';
import { resolveAppConfig } from '../app_config.js';
import type { MediaStore } from '../media_store.js';
import { partitionStore } from '../topology/partition_store.js';
import type { MediaDashboardConfig } from './define_config.js';
import type { ObjectUrlStrategy } from './object_urls.js';
import { DashboardError, DashboardService, type MediaManagerLike } from './service.js';
import { normalizePath } from './spa.js';
import { consoleKeyPrefixes, scopedManager } from './tenant_scope.js';

/** The slice of the app's config the console's service is built from. */
export interface ConsoleServiceConfig {
  /** `config/media_dashboard.ts`. */
  console: MediaDashboardConfig;
  /** `config/media.ts` (only `disk`, `disks` and `delivery.mode` are read). */
  media: { disk?: string; disks?: Record<string, unknown>; delivery?: { mode?: string } };
  /** `config/drive.ts` (only `default` is read). */
  drive: { default?: string };
  /**
   * Whether this app stores media anywhere: a `config/drive.ts`, or a `disk`/`disks` in
   * `config/media.ts`.
   * Without either (an app that only hosts the federated console), the console says so instead of
   * browsing disks that do not exist. Default: `true`.
   */
  storage?: boolean;
}

/**
 * Read {@link ConsoleServiceConfig} from an app's config, resolving `configProvider` values the
 * same way the media provider does at boot (`configProvider.resolve(app, raw) ?? raw`). A plain
 * config object keeps working unchanged.
 */
export async function readConsoleServiceConfig(
  app: ApplicationService,
  resolved?: { console?: MediaDashboardConfig },
): Promise<ConsoleServiceConfig> {
  const media = await resolveAppConfig<ConsoleServiceConfig['media']>(app, 'media', {});
  const rawDrive = app.config.get<unknown>('drive', undefined);
  const drive =
    rawDrive === undefined || rawDrive === null
      ? undefined
      : normalizeDriveConfig(await resolveAppConfig<unknown>(app, 'drive', undefined));
  const console =
    resolved?.console ?? (await resolveAppConfig<MediaDashboardConfig>(app, 'media_dashboard', {}));
  return {
    console,
    media,
    drive: drive ?? {},
    storage: rawDrive !== undefined && rawDrive !== null ? true : hasDisks(media),
  };
}

/**
 * `config/drive.ts` resolution yields `{ config: { default, services }, ... }` for Drive's
 * `defineConfig()` provider and `{ default, services }` for a hand-rolled config.
 */
function normalizeDriveConfig(value: unknown): ConsoleServiceConfig['drive'] {
  if (!value || typeof value !== 'object') return {};
  const wrapper = value as { config?: unknown; default?: unknown };
  const config =
    wrapper.config && typeof wrapper.config === 'object'
      ? (wrapper.config as { default?: unknown })
      : (value as { default?: unknown });
  return typeof config.default === 'string' ? { default: config.default } : {};
}

/** A disk named in `config/media.ts`: `disk`, or any key of `disks`. */
function hasDisks(media: ConsoleServiceConfig['media']): boolean {
  if (typeof media?.disk === 'string' && media.disk !== '') return true;
  return !!media?.disks && Object.keys(media.disks).length > 0;
}

/** The disks the console browses: the configured list, else the media default plus `disks` keys. */
export function consoleDiskNames(config: ConsoleServiceConfig): string[] {
  const listed = config.console.disks;
  if (listed && listed.length > 0) return listed;
  // No Drive and no `disks`: there is nothing to browse.
  if (config.storage === false) return [];
  const defaultName = config.media.disk ?? config.drive.default ?? 'default';
  const configured = config.media.disks ? Object.keys(config.media.disks) : [];
  return Array.from(new Set([defaultName, ...configured]));
}

/**
 * Which `url` the console reports for an object's bytes. An explicit `objectUrls` always wins;
 * when unset, the console follows the core media config: a host already streaming every read
 * through the app (`delivery.mode: 'proxy'`) has declared its store unreachable from a browser,
 * so a signed URL minted for the internal endpoint would be a link the console cannot open.
 * Anything else keeps the historical `'auto'`.
 */
export function consoleObjectUrlStrategy(config: ConsoleServiceConfig): ObjectUrlStrategy {
  if (config.console.objectUrls) return config.console.objectUrls;
  return config.media.delivery?.mode === 'proxy' ? 'proxy' : 'auto';
}

/** Where the console's JSON API is mounted. */
export function consoleApiBase(config: MediaDashboardConfig): string {
  const basePath = normalizePath(config.basePath ?? '/media/dashboard');
  return normalizePath(config.apiBasePath ?? `${basePath}/api`);
}

/**
 * The console's {@link DashboardService} over `manager`: its disks, its `actions` switch, its
 * object-URL strategy and its insight providers. With tenancy on it is confined to `ids` (`undefined`:
 * every tenant). The console's JSON API, its developer tools and the `media:*` commands all use it.
 */
export function buildConsoleService(
  manager: MediaManagerLike & { readonly tenancy?: { readonly enabled: boolean } | undefined },
  config: ConsoleServiceConfig,
  ids?: Array<string | null> | undefined,
): DashboardService {
  const objectUrls = {
    strategy: consoleObjectUrlStrategy(config),
    apiBasePath: consoleApiBase(config.console),
  };
  const options = {
    diskNames: consoleDiskNames(config),
    storage: config.storage !== false,
    actions: config.console.actions ?? false,
    objectUrls,
  };
  const insights = config.console.objectInsights ?? [];
  if (!manager.tenancy?.enabled) return new DashboardService(manager, options, insights);
  const keyPrefixes = consoleKeyPrefixes(ids);
  return new DashboardService(
    scopedManager(manager, ids),
    { ...options, ...(keyPrefixes !== undefined ? { keyPrefixes } : {}) },
    insights,
  );
}

/**
 * The console's {@link DashboardService} over one tenant app of this media control plane
 * (`apps: { <partition>: { mode: 'control-plane' } }`): that app's records only, and the disks
 * confined to its files (`<partition>/`). The data lives here and this server runs the actions; a
 * record is deleted with its files and conversions, as the tenant's own `delete` does.
 */
export function buildPartitionConsoleService(
  manager: MediaManagerLike & {
    controlPlaneLibrary(partition?: string): { delete(id: string): Promise<void> };
  },
  config: ConsoleServiceConfig,
  partition: string,
  actions: boolean,
): DashboardService {
  const store = partitionStore(manager.store as MediaStore, partition);
  const library = manager.controlPlaneLibrary(partition);
  const view: MediaManagerLike = {
    storage: manager.storage,
    // `library.delete`, below, publishes the deletion itself.
    emitDiagnostics: false,
    hasResumable: false,
    resumable: {
      list: async () => [],
      abort: () => Promise.reject(new DashboardError('no upload sessions for this app', 404)),
      listParts: async () => [],
    },
    store: {
      list: (options) => store.list(options),
      find: (id) => store.find(id),
      delete: async (id) => {
        if (await store.find(id)) await library.delete(id);
      },
    },
  };
  const service = new DashboardService(
    view,
    {
      diskNames: consoleDiskNames(config),
      storage: config.storage !== false,
      actions,
      objectUrls: {
        strategy: consoleObjectUrlStrategy(config),
        apiBasePath: consoleApiBase(config.console),
      },
      keyPrefixes: [`${partition}/`],
    },
    config.console.objectInsights ?? [],
  );
  // Another app's media: the console's own upload panel (this app's upload routes) stays off.
  const topology = service.topology.bind(service);
  service.topology = () => ({ ...topology(), app: partition });
  return service;
}
