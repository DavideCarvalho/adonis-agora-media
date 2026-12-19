import { configProvider } from '@adonisjs/core';
import { describe, expect, it } from 'vitest';
import {
  buildConsoleService,
  consoleDiskNames,
  readConsoleServiceConfig,
} from '../../src/dashboard/console_service.js';

/** An app that only hosts the federated console: no `config/drive.ts`, no `disks`. */
function app(values: Record<string, unknown>) {
  return {
    config: { get: <T>(key: string, fallback?: unknown) => (values[key] ?? fallback) as T },
  } as never;
}

const manager = {
  hasResumable: false,
  storage: { defaultDisk: 'default', disk: () => ({}) },
} as never;

describe('console: an app with no storage of its own', () => {
  it('has no storage without config/drive.ts and without disks', async () => {
    const settings = await readConsoleServiceConfig(app({ media: { store: 'lucid' } }));
    expect(settings.storage).toBe(false);
    expect(consoleDiskNames(settings)).toEqual([]);
    expect(buildConsoleService(manager, settings).topology()).toMatchObject({
      disks: 0,
      storage: false,
    });
  });

  it('has storage with config/drive.ts, or with disks in config/media.ts', async () => {
    expect((await readConsoleServiceConfig(app({ drive: { default: 's3' } }))).storage).toBe(true);
    const withDisks = await readConsoleServiceConfig(app({ media: { disks: { s3: {} } } }));
    expect(withDisks.storage).toBe(true);
    expect(consoleDiskNames(withDisks)).toEqual(['default', 's3']);
  });

  it('a console that lists its disks keeps them', async () => {
    const settings = await readConsoleServiceConfig(
      app({ media_dashboard: { disks: ['archive'] }, media: {} }),
    );
    expect(consoleDiskNames(settings)).toEqual(['archive']);
  });
});

describe('console: configProvider-backed config files', () => {
  it('resolves config/media.ts and config/media_dashboard.ts configProviders', async () => {
    const settings = await readConsoleServiceConfig(
      app({
        media: configProvider.create(async () => ({
          disk: 'from-provider',
          disks: { from_provider: {} },
          delivery: { mode: 'proxy' },
        })),
        media_dashboard: configProvider.create(async () => ({ disks: ['archive'] })),
      }),
    );

    expect(settings.storage).toBe(true);
    expect(settings.media.disk).toBe('from-provider');
    expect(settings.media.delivery?.mode).toBe('proxy');
    expect(consoleDiskNames(settings)).toEqual(['archive']);
    expect(buildConsoleService(manager, settings).topology()).toMatchObject({
      disks: 1,
      storage: true,
    });
  });

  it('resolves a Drive configProvider and keeps its default disk name', async () => {
    const settings = await readConsoleServiceConfig(
      app({
        drive: configProvider.create(async () => ({
          config: { default: 's3', services: { s3: {} } },
        })),
        media: configProvider.create(async () => ({})),
      }),
    );

    expect(settings.storage).toBe(true);
    expect(settings.drive).toEqual({ default: 's3' });
    expect(consoleDiskNames(settings)).toEqual(['s3']);
  });

  it('keeps a plain media_dashboard object working', async () => {
    const settings = await readConsoleServiceConfig(
      app({
        media_dashboard: { disks: ['archive'] },
        media: { disk: 's3' },
        drive: { default: 's3' },
      }),
    );

    expect(settings.console.disks).toEqual(['archive']);
    expect(settings.media.disk).toBe('s3');
    expect(settings.drive).toEqual({ default: 's3' });
    expect(settings.storage).toBe(true);
  });
});
