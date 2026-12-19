import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configProvider } from '@adonisjs/core';
import { IgnitorFactory } from '@adonisjs/core/factories/core/ignitor';
import { defineConfig as defineDriveConfig, services as driveServices } from '@adonisjs/drive';
import { describe, expect, it, vi } from 'vitest';
import MediaProvider from '../providers/media_provider.js';
import { defineConfig, type MediaConfig } from '../src/define_config.js';
import { MediaManager } from '../src/media_manager.js';

/**
 * Boot the provider's singleton against a fake app whose `media` config is `rawMedia` (a plain
 * object or a `configProvider`). Returns the single `MediaManager` it built.
 */
async function bootManager(rawMedia: unknown): Promise<MediaManager> {
  let factory: (() => Promise<unknown>) | undefined;
  const app = {
    config: {
      get: (key: string, def: unknown) => (key === 'media' ? rawMedia : def),
    },
    container: {
      singleton: vi.fn((token: unknown, fn: () => Promise<unknown>) => {
        if (token === MediaManager) factory = fn;
      }),
      make: vi.fn(async () => {
        throw new Error('nothing to resolve');
      }),
      hasBinding: () => false,
    },
    getEnvironment: () => 'console',
    inProduction: false,
    booted: vi.fn(),
  };
  new MediaProvider(app as never).register();
  expect(factory).toBeTypeOf('function');
  return (await factory!()) as MediaManager;
}

describe('configProvider + reload', () => {
  it('boots from a config/media.ts configProvider', async () => {
    const manager = await bootManager(
      configProvider.create(async () =>
        defineConfig({
          disk: 'from-provider',
          collections: [{ name: 'docs', single: true }],
        }),
      ),
    );

    expect(manager.storage.defaultDisk).toBe('from-provider');
    expect(manager.collections.get('docs').single).toBe(true);
  });

  it('reload() re-resolves the source and applies the new values in place', async () => {
    let current: MediaConfig = defineConfig({
      disk: 'v1',
      collections: [{ name: 'first', single: true }],
    });
    let resolutions = 0;
    const manager = await bootManager(
      configProvider.create(async () => {
        resolutions += 1;
        return current;
      }),
    );

    expect(resolutions).toBe(1);
    expect(manager.storage.defaultDisk).toBe('v1');
    expect(manager.collections.get('first').single).toBe(true);
    const sameManager = manager;

    current = defineConfig({
      disk: 'v2',
      collections: [{ name: 'second', single: true }],
      attachmentKeyPrefix: 'attachments-v2',
    });

    const applied = await manager.reload();

    expect(resolutions).toBe(2);
    expect(applied.disk).toBe('v2');
    expect(manager).toBe(sameManager);
    expect(manager.storage.defaultDisk).toBe('v2');
    expect(manager.collections.get('second').single).toBe(true);
    expect(manager.collections.get('first').single).toBeUndefined();
  });

  it('keeps the previous config when validation fails', async () => {
    let current: MediaConfig = defineConfig({
      disk: 'good',
      collections: [{ name: 'kept', single: true }],
    });
    const manager = await bootManager(configProvider.create(async () => current));

    current = { topology: 'control-plane' } as MediaConfig;

    await expect(manager.reload()).rejects.toThrow(/verifyTenant/);
    expect(manager.storage.defaultDisk).toBe('good');
    expect(manager.collections.get('kept').single).toBe(true);
  });

  it('keeps the previous config when building the next components fails', async () => {
    let current: MediaConfig = defineConfig({
      disk: 'good',
      collections: [{ name: 'kept', single: true }],
    });
    const manager = await bootManager(configProvider.create(async () => current));

    current = defineConfig({ disk: 'broken', store: 'missing-store' });

    await expect(manager.reload()).rejects.toThrow(/missing-store/);
    expect(manager.storage.defaultDisk).toBe('good');
    expect(manager.collections.get('kept').single).toBe(true);
  });

  it('keeps plain config objects working and accepts a direct config on reload(config)', async () => {
    const manager = await bootManager(
      defineConfig({
        disk: 'plain',
        collections: [{ name: 'docs', single: true }],
      }),
    );

    expect(manager.storage.defaultDisk).toBe('plain');
    expect(manager.collections.get('docs').single).toBe(true);

    const applied = await manager.reload(
      defineConfig({ disk: 'direct', collections: [{ name: 'fresh' }] }),
    );

    expect(applied.disk).toBe('direct');
    expect(manager.storage.defaultDisk).toBe('direct');
    expect(manager.collections.get('fresh').single).toBeUndefined();
  });

  it('rejects a direct reload with an invalid config and keeps the previous one', async () => {
    const manager = await bootManager(defineConfig({ disk: 'safe' }));

    await expect(manager.reload({ topology: 'unknown' } as MediaConfig)).rejects.toThrow(
      /unknown topology/,
    );
    expect(manager.storage.defaultDisk).toBe('safe');
  });

  it('boots a real AdonisJS app whose config/media.ts is a configProvider, and reloads it', async () => {
    const location = mkdtempSync(join(tmpdir(), 'adonis-media-reload-'));
    let disk = 'from-provider';
    try {
      const mediaConfig = configProvider.create(async () =>
        defineConfig({
          disk,
          collections: [{ name: 'docs', single: true }],
        }),
      );
      const ignitor = new IgnitorFactory()
        .withCoreProviders()
        .withCoreConfig()
        .merge({
          config: {
            media: mediaConfig,
            drive: defineDriveConfig({
              default: 'images',
              services: { images: driveServices.fs({ location, visibility: 'public' }) },
            }),
          },
          rcFileContents: {
            providers: [
              () => import('@adonisjs/drive/drive_provider'),
              () => import('../providers/media_provider.js'),
            ],
          },
        })
        .create(new URL('./', import.meta.url));
      const app = ignitor.createApp('console');
      await app.init();
      await app.boot();
      const manager = await app.container.make(MediaManager);
      expect(manager.storage.defaultDisk).toBe('from-provider');
      expect(manager.collections.get('docs').single).toBe(true);

      disk = 'after-reload';
      await manager.reload();

      expect(manager.storage.defaultDisk).toBe('after-reload');
      await app.terminate();
    } finally {
      rmSync(location, { recursive: true, force: true });
    }
  });
});
