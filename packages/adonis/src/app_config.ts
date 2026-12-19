import { configProvider } from '@adonisjs/core';
import type { ApplicationService } from '@adonisjs/core/types';

/**
 * Read a config key and resolve it when `config/<key>.ts` exports a `configProvider`
 * (`configProvider.create(async () => ...)`), the same way the media provider resolves
 * `config/media.ts` at boot. A plain config object is returned unchanged.
 */
export async function resolveAppConfig<T>(
  app: ApplicationService,
  key: string,
  fallback: T,
): Promise<T> {
  const raw = app.config.get<unknown>(key, fallback);
  const resolved = await configProvider.resolve<unknown>(app, raw);
  return (resolved ?? raw) as T;
}
