import type { MediaConfig } from '../define_config.js';
import { MediaTenantUnsupportedError } from '../errors.js';
import { MediaManager, type MediaManagerOptions } from '../media_manager.js';
import { TenantAccounts } from './tenant_accounts.js';
import { accountsClientOf, tenantClientOf } from './tenant_client.js';
import { RemoteMediaStore, TenantMediaLibrary } from './tenant_library.js';

/** The disk name a tenant reports: it has none of its own. */
export const TENANT_DISK = 'control-plane';

export { tenantClientOf };

/**
 * `media.accounts` of a standalone app (`accounts` in `config/media.ts`): a person's own files on
 * the control plane, while this app keeps its own media. None without `accounts`.
 */
export function standaloneAccountsOf(
  config: MediaConfig,
  options: { fetch?: typeof fetch } = {},
): TenantAccounts | undefined {
  const client = accountsClientOf(config, options);
  return client ? new TenantAccounts(client) : undefined;
}

/**
 * The {@link MediaManager} of a tenant: `media.library` runs on the control plane, `media.accounts`
 * reads and writes a person's own files there. This app keeps its collection `access` rules and its
 * delivery settings (route, signing); it has no disk, store or upload session of its own.
 */
export function tenantManagerOptions(
  config: MediaConfig,
  options: { fetch?: typeof fetch } = {},
): MediaManagerOptions {
  const client = tenantClientOf(config, options);
  const urls = config.tenant?.urls;
  return {
    defaultDisk: TENANT_DISK,
    resolve: () => {
      throw new MediaTenantUnsupportedError('A disk');
    },
    store: new RemoteMediaStore(client),
    topology: 'tenant',
    accounts: new TenantAccounts(client),
    library: (libraryOptions) =>
      new TenantMediaLibrary(libraryOptions, { client, ...(urls !== undefined ? { urls } : {}) }),
    ...(config.collections !== undefined ? { collections: config.collections } : {}),
    ...(config.emitDiagnostics !== undefined ? { emitDiagnostics: config.emitDiagnostics } : {}),
    ...(config.delivery?.mode !== undefined ? { deliveryMode: config.delivery.mode } : {}),
    ...(config.delivery?.images !== undefined ? { deliveryImages: config.delivery.images } : {}),
    ...(config.delivery?.signing !== undefined ? { deliverySigning: config.delivery.signing } : {}),
    ...(config.delivery?.path !== undefined ? { deliveryPath: config.delivery.path } : {}),
    ...(config.access?.identity !== undefined ? { accessIdentity: config.access.identity } : {}),
  };
}

/** The {@link MediaManager} of a tenant: its options, wrapped in the manager. */
export function buildTenantManager(
  config: MediaConfig,
  options: { fetch?: typeof fetch } = {},
): MediaManager {
  return new MediaManager(tenantManagerOptions(config, options));
}
