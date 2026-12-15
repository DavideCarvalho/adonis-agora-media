# @adonis-agora/media-dashboard

## 10.0.1

### Patch Changes

- [#418](https://github.com/DavideCarvalho/adonis-agora-media/pull/418) [`67de4fd`](https://github.com/DavideCarvalho/adonis-agora-media/commit/67de4fdec5b4e95ee63b828b4598258313f7ee2e) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - chore(deps): refresh dependency versions within patch/minor ranges.

## 10.0.0

### Major Changes

- [#284](https://github.com/DavideCarvalho/adonis-agora-media/pull/284) [`ddf507b`](https://github.com/DavideCarvalho/adonis-agora-media/commit/ddf507bf477c00e89f8ca4ab033f56efd56519ad) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The media console is closed in production until you set `authorize`. Without `authorize` in `config/media_dashboard.ts`, the console is open outside production and in production answers `403` to every page and API request. Either way it logs once at boot: ``[@adonis-agora/media] console has no `authorize` configured: it is open outside production and denies every request in production. Set `authorize` in config/media_dashboard.ts.`` Before, it was open in every environment unless `middleware` or `auth` closed it. `authorize` runs before `middleware`, so a console guarded only by `middleware` needs `authorize` too, for example `authorize: () => true` to keep your middleware as the gate.
  
  `authorize` now takes the access contract shared by every Agora console, in three forms: an inline function `(ctx) => result`, a `ConsoleAuthorizer` class (built through the container, so `@inject()` works), or a lazy import of one (`() => import('#policies/console_access')`, loaded once). A check may also answer `{ redirectTo: '/login' }`: page navigations are redirected there and API calls get `401`. Every result the hook accepted before keeps working, and a check that throws is still a `403`.
  
  API refusals now answer `{ error: 'forbidden' }` (`403`) and `{ error: 'unauthenticated' }` (`401`, plus `redirectTo` when the check asked for a redirect), the same bodies as every other Agora console. Before they were `{ error: 'Forbidden' }` and `{ error: 'Unauthorized' }`.
  
  New `authorizeByToken({ token })` for machine access: `authorize: authorizeByToken({ token: env.get('CONSOLE_TOKEN') })` allows requests with `Authorization: Bearer <token>` and answers `401` otherwise. An empty or missing token throws when the config loads.
  
  The `DashboardAuthorize`, `AuthorizeResult` and `AuthorizeDecision` types are replaced by `ConsoleAuthorize`, `ConsoleAuthorizeResult` and `ConsoleAuthorizer`, exported from `@adonis-agora/media/dashboard` together with `resolveConsoleAuthorize` and `authorizeByToken`.
  
  The console no longer has a login of its own: the `auth` option of `config/media_dashboard.ts` is removed, with no alias. Gone with it: the console's login screen and sign out button, the `GET /me`, `POST /login`, `POST /session` and `POST /logout` API routes, the `media_dashboard_session` cookie and its `secret`/`ttl`/`session`/`login`/`revalidate` hooks, and the exports `resolveConsoleAuth`, `signSessionCookie`, `verifySessionCookie` and the types `ConsoleAuthOptions`, `ResolvedConsoleAuth`, `ConsoleSession`, `ConsoleSessionUser`, `ConsoleSessionUserInfo`, `AuthMode`, `SessionHook`, `LoginHook`, `RevalidateHook`, `MeResponse` and `LoginBody` (from `@adonis-agora/media/dashboard` and `@adonis-agora/media-dashboard`). Sign-in is your app's own: gate the console in `authorize` and return `{ redirectTo: '/login' }` for a signed-out visitor. When one of the console's API calls answers `401`, the console follows that `redirectTo`, or reloads the page when there is none. `@adonis-agora/media-dashboard`'s client drops `me()`, `login()`, `logout()` and `ConsoleAuthState`, and takes an `onUnauthenticated` option (default `followUnauthenticated`).
  
  `@adonis-agora/media-react` drops the console launcher, which only minted the removed console session: `OpenMediaDashboardButton`, `useOpenMediaDashboard`, `openMediaDashboardMutationOptions`, `openMediaDashboard`, `mintMediaDashboardSession`, `mediaDashboardSessionUrl`, `mediaDashboardUrl`, `ConsoleSessionError` and their types. Link to the console's `basePath` instead.

- [#281](https://github.com/DavideCarvalho/adonis-agora-media/pull/281) [`94f8af1`](https://github.com/DavideCarvalho/adonis-agora-media/commit/94f8af12bb87bf614a8ff0262958dd6120708851) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Remove the standalone console provider. The console ships in `@adonis-agora/media`; register its provider instead.
  
  - **Removed:** the `@adonis-agora/media-dashboard/media_dashboard_provider` subpath and the `MediaDashboardProvider` export from `@adonis-agora/media-dashboard`. Replace `() => import('@adonis-agora/media-dashboard/media_dashboard_provider')` with `() => import('@adonis-agora/media/dashboard_provider')` in `adonisrc.ts`. `config/media_dashboard.ts` is unchanged.
  - The package now only exports the console's API types (`.` and `./types`).
  - The console reads its runtime config only from the JSON data block the provider injects; a `window.__MEDIA_DASHBOARD__` global is no longer read.
  - The `@adonis-agora/media` and `@adonisjs/core` peers are removed: the package no longer imports either, so installing it requires neither.

- [#301](https://github.com/DavideCarvalho/adonis-agora-media/pull/301) [`4fdd451`](https://github.com/DavideCarvalho/adonis-agora-media/commit/4fdd4513f77c5d640bafee365ef7bf22afb557cc) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The console's list routes use the `@adonis-agora/filter` list format.
  
  - `GET /objects`: `?disk=&prefix=` → `?filter[disk]=&filter[prefix]=` (`filter[disk]` required). Paging stays `after` / `first` (default and max 1000). The response is `{ data, meta: { nextCursor, prevCursor, hasNext, hasPrev } }`; `data` holds folders, then files, each tagged `type: 'folder' | 'file'` (was `{ folders, files, nextCursor, prevCursor, hasNext, hasPrev }`). `sort` accepts only `key`.
  - `GET /collections`: `?collection=&ownerType=&ownerId=&prefix=` → `?filter[collection]=&filter[ownerType]=&filter[ownerId]=&filter[prefix]=`. Paging stays `after` / `first` (default 50, max 200). The response is `{ data, meta }` (was `{ items, nextCursor, prevCursor, hasNext, hasPrev }`). `sort` accepts only `-createdAt`.
  - `GET /uploads`: `?disk=&prefix=` → `?filter[disk]=&filter[prefix]=`; `sort=createdAt|-createdAt` (default newest first). Response `{ data }` (was `{ uploads }`).
  - `GET /disks` answers `{ data }` (was `{ disks }`); `GET /collections/summary` answers `{ data }` (was `{ collections }`).
  - An unknown filter field, an operator other than equality, a sort outside the route's list, or `before` / `last` is a `400`.
  - `DashboardService`: `objects()` and `collections()` return `CursorPageResponse<T>` (`{ data, meta }`); `disks()`, `uploads()` and `collectionsSummary()` return `{ data }`; `uploads()` takes `order: 'asc' | 'desc'`.
  - Types: `CursorPage` and `CursorPageInfo` are removed; new `CursorPageResponse<T>`, `CursorPageMeta`, `ListResponse<T>`, `ObjectListItem`, `UploadFilter`. `ObjectListResponse`, `CollectionListResponse`, `DiskListResponse`, `UploadListResponse` and `CollectionsSummaryResponse` change shape as above.
  - New `readObjectsQuery`, `readCollectionsQuery` and `readUploadsQuery` in `@adonis-agora/media/dashboard` read these routes' query strings for your own routes.
  - `@adonis-agora/media` now depends on `@adonis-agora/filter`.

### Minor Changes

- [#304](https://github.com/DavideCarvalho/adonis-agora-media/pull/304) [`a1a5ab4`](https://github.com/DavideCarvalho/adonis-agora-media/commit/a1a5ab4315225caa605e44f37ba034b761d5481b) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console shell: the media console is rebuilt on the Agora console kit, the shell every `@adonis-agora` console now shares. Its accent is amber (the access-denied page follows).
  
  - Left sidebar with the brand (the console switcher), nav grouped as LIBRARY (Library, Collections) and TRANSFERS (Uploads, Upload), and a footer with the signed-in user, a theme toggle and sign-out. Below 768px the sidebar becomes a drawer.
  - Topbar with the page title, the organization picker, the disk / uploads / actions pills, the live dot and ⌘K search across consoles.
  - Each page opens with metric cards (disks and folder contents, record totals, sessions in progress). Library rows keep Preview inline and move copy key / copy / move / rename / delete into a row menu. Lists page with "Load more" on the cursor envelope.
  - Light mode. The theme is remembered per console in localStorage.
  - Fonts are bundled (Sora, JetBrains Mono); the page no longer loads Google Fonts.
  - Every page and region has its own error boundary with a retry button, shaped skeletons and empty states.
  
  Server: the page's data block gains `search`, `viewer` and `signOut`. The new `viewer(ctx)` config option sets the user row; without it the console reads `ctx.auth.user` when the request is already authenticated. The new `signOut` option takes a POST action path, `{ href }` or `false`; without it the console uses the sign-out an account console announces on the `agora.consoles` registry (`account.signOut`). A POST sign-out carries the request's CSRF token.

- [#342](https://github.com/DavideCarvalho/adonis-agora-media/pull/342) [`32c3445`](https://github.com/DavideCarvalho/adonis-agora-media/commit/32c3445e7cd5413d2d2f72c6ec5c64f6a9f28272) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Federated console: `proxyActions` on an `apps` entry sends this console's actions on that app's media (delete, copy, move, folders, delete record, cancel upload) to the app's own console API over HTTP (`POST` on its `origin` + `apiPath`, headers only to that origin, `redirect: 'manual'`), and the app runs them with its own store and disks. A new per-app `actions` overrides the console's own switch for that app. `/apps` now says, per app, `mode: 'federated'` and who runs its actions (`actions: 'app' | 'none'`).
  
  App side: `authorizeAppCaller({ identify, permit })` lets another app's console read object bytes (`media:objects:read`) and run the action routes (`media:objects:write`, listed in `MEDIA_ACTION_ROUTES`), with presets `identifyAgoraCaller()` / `identifySharedSecret()` and `permitTokenCapabilities()` / `permitAll()`. `authorizeAgoraCaller()` takes `actions: true` to open the action routes. `mediaCallerCsrfExceptions()` lets those calls through shield's CSRF check.
  
  Console UI: federated apps carry a "federated" badge in the App picker, a notice at the top of the page says where their data comes from and who runs actions, and the actions of a read-only federated app show disabled with the reason.

- [#336](https://github.com/DavideCarvalho/adonis-agora-media/pull/336) [`53d7ddd`](https://github.com/DavideCarvalho/adonis-agora-media/commit/53d7dddc463993f1509e37d1bdaac872c6d78d36) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Federated console: the media console can also show other apps' media, with an **App** selector (`?app=` in the URL). Each app keeps its own tables, disks and credentials. `config/media_dashboard.ts` gains `apps` (`label`, `store`, `uploadSessions`, `controlPlane: { connection, prefix }`, `origin`, `timeoutMs`) and `appLabel`; records, collections and upload sessions are read from the other app's tables (read-only, never created or altered), and disks, object URLs and the actions are asked of that app over Redis, which answers with `consoleCommands: { connection, prefix, actions }` in its `config/media.ts` (one instance runs each command, claimed with `SET NX`). New `GET <api>/apps`; `authorize` may grant `apps`. An unknown app answers 404, an app that does not answer 503, an app error 502, a command it does not run 501. Uploading from the console stays the console app's own.

- [#287](https://github.com/DavideCarvalho/adonis-agora-media/pull/287) [`bbca45d`](https://github.com/DavideCarvalho/adonis-agora-media/commit/bbca45d5ef0f0090291cdaf5b0617d6ad198009c) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The media console joins the Agora console switcher. It registers itself in the app's `'agora.consoles'` registry (created by whichever console boots first), and its brand becomes a menu to the other Agora consoles the viewer may open, each checked with that console's own `authorize` (300 ms each, in parallel; `ctx.agoraProbe` is `true` while they run). Ctrl/Cmd-K searches every console the viewer may open; media answers record ids, collection names and disk names. New routes: `GET <apiBase>/consoles` and `GET <apiBase>/consoles/search?q=`, behind the console's `authorize`. `registerAgoraConsole` is exported from `@adonis-agora/media/dashboard` for consoles an app mounts itself. The Collections view opens filtered from `#/collections?collection=<name>`. Nothing changes for an app with a single console.

- [#349](https://github.com/DavideCarvalho/adonis-agora-media/pull/349) [`f9345d8`](https://github.com/DavideCarvalho/adonis-agora-media/commit/f9345d83b99aabe7a6007d62d9aedbb0a9bc15a6) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Control plane and tenants: several apps can keep their media on one central app. `config/media.ts` gains `topology: 'standalone' | 'control-plane' | 'tenant'`.
  
  - **Control plane** (`topology: 'control-plane'`, `verifyTenant`, `controlPlane: { prefix, collections, maxBytes, accounts }`): mounts the tenant API under `/_media/v1`. Each request carries an app's service token (`authkitTenantVerifier({ issuer, resource: 'urn:agora:media' })` or `sharedSecretVerifier({ partitions })`); the app and its capabilities (`media:read`, `media:write`) come from the token. Each app's records and files are kept apart (owner type `<app>/<ownerType>`, keys under `<app>/`), and the control plane runs the collections' rules and conversions.
  - **Tenant** (`topology: 'tenant'`, `tenant: { url, partition, token, urls, timeoutMs, uploadTimeoutMs, retries }`): `media.library` keeps its API (`attach`, `list`, `find`, `for`, `page`, `rename`, `delete`, `ensureConversion`, `url`, `signedUrl`, `image`, `deliver`) and runs it on the control plane; `media.access` and the delivery route work unchanged. `url` takes `controlPlaneUrl({ issuer, resource: 'urn:agora:media' })`. URLs point at the app's own delivery route by default (`urls: 'app'`), or at the control plane's storage URLs (`urls: 'control-plane'`). A control plane that does not answer fails every call fast with `MediaControlPlaneError` (`503`, `E_MEDIA_CONTROL_PLANE_UNAVAILABLE`); its refusals keep their status and code.
  - **Account files** (`controlPlane.accounts`): a person's own files shared by every app (an avatar). Apps read them with their service token; the person writes and removes them with their own access token. In a tenant: `media.accounts.serve()`, `read()`, `records()`, `replace()`, `remove()`.
  - **Console**: `apps` entries with `mode: 'control-plane'` list the control plane's tenant apps (their media lives here, actions run here), hinted **control plane** in the App selector.
  - `agora:doctor` checks `media.topology` and `media.control-plane` (the tenant reaches the control plane, and its token is accepted for its app with `media:read` and `media:write`). A tenant describes itself to telescope as using the control plane for its media files.

- [#355](https://github.com/DavideCarvalho/adonis-agora-media/pull/355) [`7ee2095`](https://github.com/DavideCarvalho/adonis-agora-media/commit/7ee2095cc9df0897600353812f49c75468790bad) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Record and upload-session details show Created and Updated; the Collections "Created" column and the Uploads "Age" column show the full timestamp on hover. `UploadInfo` has `updatedAt`.

- [#288](https://github.com/DavideCarvalho/adonis-agora-media/pull/288) [`a2d73fd`](https://github.com/DavideCarvalho/adonis-agora-media/commit/a2d73fded8a53f62c60a60d4029a8e2234fafa4a) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Organizations as tenants. When tenancy is on in `config/context.ts` (new `tenancy` option in `config/media.ts`: `'inherit'` by default, `false` opts out, plus `kinds`, `nullRows` and `pathPrefix`), new files and upload sessions are stamped with the active tenant and stored under `t/<tenantId>/`, and every app-facing read (`find`, `list`, `url`, `image`, `deliver`, the delivery and stream routes, upload sessions) only sees the active tenant's files; another tenant's file is not found. Public collections and signed delivery URLs stay readable from every tenant. New nullable `tenant_id` column via `node ace media:publish-migration tenancy` (also published by `configure`, and added automatically with `autoCreateSchema`); without it and with tenancy on, queries fail with `E_MEDIA_TENANCY_SCHEMA`. New `node ace media:tenancy:backfill --owner-type=Organization`, `authorizers.sameTenant()`, `tenantId` on `attach`/`attachExisting`, `MediaStore.listTenants`, `tenantIds` on `MediaStore.list`/`collectionTotals`. New `@adonis-agora/media/commands` barrel (`configure` registers it; add it to `adonisrc.ts` `commands` on an existing app). Console: `authorize` may return `{ allowed: true, tenants: '*' | string[] }`; an Organization picker in the header (`?tenant=`, out-of-scope picks see nothing and are logged), an Organization column, and tenant-prefixed disk browsing for confined viewers; `GET <apiBase>/tenants`. Nothing changes while tenancy is off.

- [#332](https://github.com/DavideCarvalho/adonis-agora-media/pull/332) [`9c6514b`](https://github.com/DavideCarvalho/adonis-agora-media/commit/9c6514bc9d07241602a25d0bcb3b59c1b70a1358) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The Collections view's filters now live in the URL, so a filtered view can be shared, bookmarked and reloaded, and back/forward step through it: collection, owner type, owner id and path prefix sit in the hash's query (`#/collections?collection=gallery&ownerType=Post&ownerId=42`, the prefix as `keyPrefix`). The `collection` param is the one search hits already link with, so existing links open as before.

### Patch Changes

- [#281](https://github.com/DavideCarvalho/adonis-agora-media/pull/281) [`94f8af1`](https://github.com/DavideCarvalho/adonis-agora-media/commit/94f8af12bb87bf614a8ff0262958dd6120708851) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console fixes:
  
  - The console now sends shield's CSRF token (`x-xsrf-token`, from the `XSRF-TOKEN` cookie) on every POST, including uploads from the Upload tab, so actions work in apps that use `@adonisjs/shield`. A redirected or non-2xx response now shows as an error instead of a silent success.
  - The Uploads tab shows `upload sessions table missing — run the media migration (node ace migration:run)` (HTTP 503) instead of a 500 when the `lucid` upload-session store's tables do not exist.
  - `FolderBody` is exported from `@adonis-agora/media/dashboard` and `@adonis-agora/media-dashboard`.

- [#312](https://github.com/DavideCarvalho/adonis-agora-media/pull/312) [`922a1b0`](https://github.com/DavideCarvalho/adonis-agora-media/commit/922a1b065c2d2188aa6ddc855e74b5d2d0d4aff7) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console sidebar matches the old authkit admin console exactly (Agora console kit): nav rows are 32px with no gap between them, section labels and the brand/switcher header use authkit's spacing, the footer role shows as sent (no forced uppercase), and the theme toggle sits left-aligned with a 13px icon next to a 26px sign-out button.

- [#309](https://github.com/DavideCarvalho/adonis-agora-media/pull/309) [`3950127`](https://github.com/DavideCarvalho/adonis-agora-media/commit/39501275ffbe5e1ce1d8e0e86361ba9b325c438d) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Server: the `agora.consoles` registry accepts the `flags` and `cms` icon keys, so those consoles show their own tile instead of `generic`. Console: the console switcher shows the CMS console with its own orange tile and glyph, and the kit gains a 16px `DocumentIcon`; the collapsible nav section toggle has a test pinning its focus ring (Agora console kit round 3).

- [#307](https://github.com/DavideCarvalho/adonis-agora-media/pull/307) [`9b9c638`](https://github.com/DavideCarvalho/adonis-agora-media/commit/9b9c63829e644925f24014c24ee633be175e5e2d) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console footer: the signed-in user's role now shows when no `viewer` hook is set. The structural read of `ctx.auth.user` takes `role`, `roles` (strings, `{ name }` or authz `{ role }` rows) and `globalRoles`, plus the global roles of authkit's per-request identity on `ctx.authkit` (read structurally, 250 ms cap). One role is shown: an admin-like one first, else the first.
  
  Console: inline SVG favicon in the console accent, so the browser no longer probes `/favicon.ico` and logs a 404 in the host app.

- [#337](https://github.com/DavideCarvalho/adonis-agora-media/pull/337) [`b6b9f95`](https://github.com/DavideCarvalho/adonis-agora-media/commit/b6b9f95669ec0acb4238187e3f76cec1c7a867ed) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - An app without `@adonisjs/drive` (no `drive.manager` binding) no longer fails every media call with "Cannot resolve binding drive.manager": Drive's service is only loaded when the app registers it, so the store and the console work; a disk outside `disks` then fails with `DriveNotConfiguredError`, which names the cause. The console of an app with no storage of its own (no `config/drive.ts`, no `disk`/`disks` in `config/media.ts`, e.g. one that only hosts the federated console) now says so, with a button for each of the other apps, instead of showing failing pages. `topology` gains `storage`.

- [#320](https://github.com/DavideCarvalho/adonis-agora-media/pull/320) [`01e035e`](https://github.com/DavideCarvalho/adonis-agora-media/commit/01e035e5294d55322e701130eed411e36529a00f) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The console kit gains charts on TanStack Charts (`agora-kit/charts`: TimeSeriesChart, BarChart, Sparkline, DonutChart) with a themed tooltip on hover and keyboard focus. No chart in this console uses it yet; nothing changes on screen and its JS bundle stays the same (the chart styles add a few lines of CSS).

- [#339](https://github.com/DavideCarvalho/adonis-agora-media/pull/339) [`2ad4a43`](https://github.com/DavideCarvalho/adonis-agora-media/commit/2ad4a435ec5360038ea89657de60cbd7341273f4) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console ⌘K: arrow keys now visibly move the selection. The highlighted item was styled with a bare `data-selected:` (cmdk marks every item `true` or `false`) and with the dialog's own surface color, so moving looked like nothing happened.

- [#341](https://github.com/DavideCarvalho/adonis-agora-media/pull/341) [`1ceea44`](https://github.com/DavideCarvalho/adonis-agora-media/commit/1ceea4400e9b4fd16a83b5b5437d573216a82a21) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console: the Collections filter's collection field autocompletes from the existing collections and still accepts a typed key. The console kit gains `ComboSelect` / `ComboMultiSelect`.

- [#321](https://github.com/DavideCarvalho/adonis-agora-media/pull/321) [`baba960`](https://github.com/DavideCarvalho/adonis-agora-media/commit/baba9604ffb3832c529494ba2b6543972c918054) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - ⌘K now navigates: it lists every page of the console's sidebar and every other Agora console you can open ("Go to Workflows", found by "durable" too), matched case- and accent-insensitively, before the console's own commands and the cross-console search hits. ⌘K opens even without a search endpoint, and shows the pages and consoles before anything is typed.

- [#346](https://github.com/DavideCarvalho/adonis-agora-media/pull/346) [`51e60fd`](https://github.com/DavideCarvalho/adonis-agora-media/commit/51e60fdbf7995c182a5ec83f33ab518364a2c792) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The App and Organization pickers use the console kit's shared `ScopeMenu` / `ScopeChip`, the same searchable picker as telescope's (federated apps hinted, the shown app's mode badge kept). Going to another console, a sidebar page or a ⌘K command keeps `?app=` / `?tenant=`.

- [#347](https://github.com/DavideCarvalho/adonis-agora-media/pull/347) [`a5b269b`](https://github.com/DavideCarvalho/adonis-agora-media/commit/a5b269b7a1d7cb0ee9df0ba48e1d007b614500c4) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - App and Organization pickers: screen readers hear "App: Hub" (not the two spans run together), search matches an option's hint, the highlight stays on a real option when the list shrinks, and focus returns to the button after a pick.

- [#308](https://github.com/DavideCarvalho/adonis-agora-media/pull/308) [`ac3a139`](https://github.com/DavideCarvalho/adonis-agora-media/commit/ac3a139fa656bc925d3d728e1e6517cebcce0232) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console ⌘K shows its loading state: a spinner in the search box while a request is in flight, skeleton rows until the first answer, earlier hits kept but dimmed during a re-search, "Nothing found" only after an empty answer, and a quiet "didn't answer" line with Retry when the search fails. Synced with the shared console kit (DataTable `rowClassName`/`subRow`, ⌘K console-local `commands`, collapsible nav sections).

- [#338](https://github.com/DavideCarvalho/adonis-agora-media/pull/338) [`fc58763`](https://github.com/DavideCarvalho/adonis-agora-media/commit/fc5876322c794372f0a46603fa6630ea85a240dd) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The console's object preview shows Parquet files (`application/vnd.apache.parquet`, `application/x-parquet`, or a `.parquet` key) as a table: the schema with column types, the row count, and the first 50 rows. Files up to 25 MB preview inline; larger ones, or ones compressed with a codec other than Snappy, fall back to "Open original". The reader loads only when a Parquet file is opened.

## 10.0.0-rc.22

### Minor Changes

- [#355](https://github.com/DavideCarvalho/adonis-agora-media/pull/355) [`7ee2095`](https://github.com/DavideCarvalho/adonis-agora-media/commit/7ee2095cc9df0897600353812f49c75468790bad) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Record and upload-session details show Created and Updated; the Collections "Created" column and the Uploads "Age" column show the full timestamp on hover. `UploadInfo` has `updatedAt`.

## 10.0.0-rc.21

### Minor Changes

- [#349](https://github.com/DavideCarvalho/adonis-agora-media/pull/349) [`f9345d8`](https://github.com/DavideCarvalho/adonis-agora-media/commit/f9345d83b99aabe7a6007d62d9aedbb0a9bc15a6) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Control plane and tenants: several apps can keep their media on one central app. `config/media.ts` gains `topology: 'standalone' | 'control-plane' | 'tenant'`.
  
  - **Control plane** (`topology: 'control-plane'`, `verifyTenant`, `controlPlane: { prefix, collections, maxBytes, accounts }`): mounts the tenant API under `/_media/v1`. Each request carries an app's service token (`authkitTenantVerifier({ issuer, resource: 'urn:agora:media' })` or `sharedSecretVerifier({ partitions })`); the app and its capabilities (`media:read`, `media:write`) come from the token. Each app's records and files are kept apart (owner type `<app>/<ownerType>`, keys under `<app>/`), and the control plane runs the collections' rules and conversions.
  - **Tenant** (`topology: 'tenant'`, `tenant: { url, partition, token, urls, timeoutMs, uploadTimeoutMs, retries }`): `media.library` keeps its API (`attach`, `list`, `find`, `for`, `page`, `rename`, `delete`, `ensureConversion`, `url`, `signedUrl`, `image`, `deliver`) and runs it on the control plane; `media.access` and the delivery route work unchanged. `url` takes `controlPlaneUrl({ issuer, resource: 'urn:agora:media' })`. URLs point at the app's own delivery route by default (`urls: 'app'`), or at the control plane's storage URLs (`urls: 'control-plane'`). A control plane that does not answer fails every call fast with `MediaControlPlaneError` (`503`, `E_MEDIA_CONTROL_PLANE_UNAVAILABLE`); its refusals keep their status and code.
  - **Account files** (`controlPlane.accounts`): a person's own files shared by every app (an avatar). Apps read them with their service token; the person writes and removes them with their own access token. In a tenant: `media.accounts.serve()`, `read()`, `records()`, `replace()`, `remove()`.
  - **Console**: `apps` entries with `mode: 'control-plane'` list the control plane's tenant apps (their media lives here, actions run here), hinted **control plane** in the App selector.
  - `agora:doctor` checks `media.topology` and `media.control-plane` (the tenant reaches the control plane, and its token is accepted for its app with `media:read` and `media:write`). A tenant describes itself to telescope as using the control plane for its media files.

## 10.0.0-rc.20

### Patch Changes

- [#347](https://github.com/DavideCarvalho/adonis-agora-media/pull/347) [`a5b269b`](https://github.com/DavideCarvalho/adonis-agora-media/commit/a5b269b7a1d7cb0ee9df0ba48e1d007b614500c4) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - App and Organization pickers: screen readers hear "App: Hub" (not the two spans run together), search matches an option's hint, the highlight stays on a real option when the list shrinks, and focus returns to the button after a pick.

## 10.0.0-rc.19

### Patch Changes

- [#346](https://github.com/DavideCarvalho/adonis-agora-media/pull/346) [`51e60fd`](https://github.com/DavideCarvalho/adonis-agora-media/commit/51e60fdbf7995c182a5ec83f33ab518364a2c792) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The App and Organization pickers use the console kit's shared `ScopeMenu` / `ScopeChip`, the same searchable picker as telescope's (federated apps hinted, the shown app's mode badge kept). Going to another console, a sidebar page or a ⌘K command keeps `?app=` / `?tenant=`.

## 10.0.0-rc.18

### Minor Changes

- [#342](https://github.com/DavideCarvalho/adonis-agora-media/pull/342) [`32c3445`](https://github.com/DavideCarvalho/adonis-agora-media/commit/32c3445e7cd5413d2d2f72c6ec5c64f6a9f28272) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Federated console: `proxyActions` on an `apps` entry sends this console's actions on that app's media (delete, copy, move, folders, delete record, cancel upload) to the app's own console API over HTTP (`POST` on its `origin` + `apiPath`, headers only to that origin, `redirect: 'manual'`), and the app runs them with its own store and disks. A new per-app `actions` overrides the console's own switch for that app. `/apps` now says, per app, `mode: 'federated'` and who runs its actions (`actions: 'app' | 'none'`).
  
  App side: `authorizeAppCaller({ identify, permit })` lets another app's console read object bytes (`media:objects:read`) and run the action routes (`media:objects:write`, listed in `MEDIA_ACTION_ROUTES`), with presets `identifyAgoraCaller()` / `identifySharedSecret()` and `permitTokenCapabilities()` / `permitAll()`. `authorizeAgoraCaller()` takes `actions: true` to open the action routes. `mediaCallerCsrfExceptions()` lets those calls through shield's CSRF check.
  
  Console UI: federated apps carry a "federated" badge in the App picker, a notice at the top of the page says where their data comes from and who runs actions, and the actions of a read-only federated app show disabled with the reason.

## 10.0.0-rc.17

### Patch Changes

- [#341](https://github.com/DavideCarvalho/adonis-agora-media/pull/341) [`1ceea44`](https://github.com/DavideCarvalho/adonis-agora-media/commit/1ceea4400e9b4fd16a83b5b5437d573216a82a21) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console: the Collections filter's collection field autocompletes from the existing collections and still accepts a typed key. The console kit gains `ComboSelect` / `ComboMultiSelect`.

## 10.0.0-rc.16

### Patch Changes

- [#338](https://github.com/DavideCarvalho/adonis-agora-media/pull/338) [`fc58763`](https://github.com/DavideCarvalho/adonis-agora-media/commit/fc5876322c794372f0a46603fa6630ea85a240dd) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The console's object preview shows Parquet files (`application/vnd.apache.parquet`, `application/x-parquet`, or a `.parquet` key) as a table: the schema with column types, the row count, and the first 50 rows. Files up to 25 MB preview inline; larger ones, or ones compressed with a codec other than Snappy, fall back to "Open original". The reader loads only when a Parquet file is opened.

## 10.0.0-rc.15

### Patch Changes

- [#337](https://github.com/DavideCarvalho/adonis-agora-media/pull/337) [`b6b9f95`](https://github.com/DavideCarvalho/adonis-agora-media/commit/b6b9f95669ec0acb4238187e3f76cec1c7a867ed) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - An app without `@adonisjs/drive` (no `drive.manager` binding) no longer fails every media call with "Cannot resolve binding drive.manager": Drive's service is only loaded when the app registers it, so the store and the console work; a disk outside `disks` then fails with `DriveNotConfiguredError`, which names the cause. The console of an app with no storage of its own (no `config/drive.ts`, no `disk`/`disks` in `config/media.ts`, e.g. one that only hosts the federated console) now says so, with a button for each of the other apps, instead of showing failing pages. `topology` gains `storage`.

## 10.0.0-rc.14

### Patch Changes

- [#339](https://github.com/DavideCarvalho/adonis-agora-media/pull/339) [`2ad4a43`](https://github.com/DavideCarvalho/adonis-agora-media/commit/2ad4a435ec5360038ea89657de60cbd7341273f4) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console ⌘K: arrow keys now visibly move the selection. The highlighted item was styled with a bare `data-selected:` (cmdk marks every item `true` or `false`) and with the dialog's own surface color, so moving looked like nothing happened.

## 10.0.0-rc.13

### Minor Changes

- [#336](https://github.com/DavideCarvalho/adonis-agora-media/pull/336) [`53d7ddd`](https://github.com/DavideCarvalho/adonis-agora-media/commit/53d7dddc463993f1509e37d1bdaac872c6d78d36) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Federated console: the media console can also show other apps' media, with an **App** selector (`?app=` in the URL). Each app keeps its own tables, disks and credentials. `config/media_dashboard.ts` gains `apps` (`label`, `store`, `uploadSessions`, `controlPlane: { connection, prefix }`, `origin`, `timeoutMs`) and `appLabel`; records, collections and upload sessions are read from the other app's tables (read-only, never created or altered), and disks, object URLs and the actions are asked of that app over Redis, which answers with `consoleCommands: { connection, prefix, actions }` in its `config/media.ts` (one instance runs each command, claimed with `SET NX`). New `GET <api>/apps`; `authorize` may grant `apps`. An unknown app answers 404, an app that does not answer 503, an app error 502, a command it does not run 501. Uploading from the console stays the console app's own.

## 10.0.0-rc.12

### Minor Changes

- [#332](https://github.com/DavideCarvalho/adonis-agora-media/pull/332) [`9c6514b`](https://github.com/DavideCarvalho/adonis-agora-media/commit/9c6514bc9d07241602a25d0bcb3b59c1b70a1358) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The Collections view's filters now live in the URL, so a filtered view can be shared, bookmarked and reloaded, and back/forward step through it: collection, owner type, owner id and path prefix sit in the hash's query (`#/collections?collection=gallery&ownerType=Post&ownerId=42`, the prefix as `keyPrefix`). The `collection` param is the one search hits already link with, so existing links open as before.

## 10.0.0-rc.11

### Patch Changes

- [#321](https://github.com/DavideCarvalho/adonis-agora-media/pull/321) [`baba960`](https://github.com/DavideCarvalho/adonis-agora-media/commit/baba9604ffb3832c529494ba2b6543972c918054) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - ⌘K now navigates: it lists every page of the console's sidebar and every other Agora console you can open ("Go to Workflows", found by "durable" too), matched case- and accent-insensitively, before the console's own commands and the cross-console search hits. ⌘K opens even without a search endpoint, and shows the pages and consoles before anything is typed.

## 10.0.0-rc.10

### Patch Changes

- [#320](https://github.com/DavideCarvalho/adonis-agora-media/pull/320) [`01e035e`](https://github.com/DavideCarvalho/adonis-agora-media/commit/01e035e5294d55322e701130eed411e36529a00f) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The console kit gains charts on TanStack Charts (`agora-kit/charts`: TimeSeriesChart, BarChart, Sparkline, DonutChart) with a themed tooltip on hover and keyboard focus. No chart in this console uses it yet; nothing changes on screen and its JS bundle stays the same (the chart styles add a few lines of CSS).

## 10.0.0-rc.9

### Patch Changes

- [#312](https://github.com/DavideCarvalho/adonis-agora-media/pull/312) [`922a1b0`](https://github.com/DavideCarvalho/adonis-agora-media/commit/922a1b065c2d2188aa6ddc855e74b5d2d0d4aff7) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console sidebar matches the old authkit admin console exactly (Agora console kit): nav rows are 32px with no gap between them, section labels and the brand/switcher header use authkit's spacing, the footer role shows as sent (no forced uppercase), and the theme toggle sits left-aligned with a 13px icon next to a 26px sign-out button.

## 10.0.0-rc.8

### Patch Changes

- [#309](https://github.com/DavideCarvalho/adonis-agora-media/pull/309) [`3950127`](https://github.com/DavideCarvalho/adonis-agora-media/commit/39501275ffbe5e1ce1d8e0e86361ba9b325c438d) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Server: the `agora.consoles` registry accepts the `flags` and `cms` icon keys, so those consoles show their own tile instead of `generic`. Console: the console switcher shows the CMS console with its own orange tile and glyph, and the kit gains a 16px `DocumentIcon`; the collapsible nav section toggle has a test pinning its focus ring (Agora console kit round 3).

## 10.0.0-rc.7

### Patch Changes

- [#308](https://github.com/DavideCarvalho/adonis-agora-media/pull/308) [`ac3a139`](https://github.com/DavideCarvalho/adonis-agora-media/commit/ac3a139fa656bc925d3d728e1e6517cebcce0232) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console ⌘K shows its loading state: a spinner in the search box while a request is in flight, skeleton rows until the first answer, earlier hits kept but dimmed during a re-search, "Nothing found" only after an empty answer, and a quiet "didn't answer" line with Retry when the search fails. Synced with the shared console kit (DataTable `rowClassName`/`subRow`, ⌘K console-local `commands`, collapsible nav sections).

## 10.0.0-rc.6

### Patch Changes

- [#307](https://github.com/DavideCarvalho/adonis-agora-media/pull/307) [`9b9c638`](https://github.com/DavideCarvalho/adonis-agora-media/commit/9b9c63829e644925f24014c24ee633be175e5e2d) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console footer: the signed-in user's role now shows when no `viewer` hook is set. The structural read of `ctx.auth.user` takes `role`, `roles` (strings, `{ name }` or authz `{ role }` rows) and `globalRoles`, plus the global roles of authkit's per-request identity on `ctx.authkit` (read structurally, 250 ms cap). One role is shown: an admin-like one first, else the first.
  
  Console: inline SVG favicon in the console accent, so the browser no longer probes `/favicon.ico` and logs a 404 in the host app.

## 10.0.0-rc.5

### Minor Changes

- [#304](https://github.com/DavideCarvalho/adonis-agora-media/pull/304) [`a1a5ab4`](https://github.com/DavideCarvalho/adonis-agora-media/commit/a1a5ab4315225caa605e44f37ba034b761d5481b) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console shell: the media console is rebuilt on the Agora console kit, the shell every `@adonis-agora` console now shares. Its accent is amber (the access-denied page follows).
  
  - Left sidebar with the brand (the console switcher), nav grouped as LIBRARY (Library, Collections) and TRANSFERS (Uploads, Upload), and a footer with the signed-in user, a theme toggle and sign-out. Below 768px the sidebar becomes a drawer.
  - Topbar with the page title, the organization picker, the disk / uploads / actions pills, the live dot and ⌘K search across consoles.
  - Each page opens with metric cards (disks and folder contents, record totals, sessions in progress). Library rows keep Preview inline and move copy key / copy / move / rename / delete into a row menu. Lists page with "Load more" on the cursor envelope.
  - Light mode. The theme is remembered per console in localStorage.
  - Fonts are bundled (Sora, JetBrains Mono); the page no longer loads Google Fonts.
  - Every page and region has its own error boundary with a retry button, shaped skeletons and empty states.
  
  Server: the page's data block gains `search`, `viewer` and `signOut`. The new `viewer(ctx)` config option sets the user row; without it the console reads `ctx.auth.user` when the request is already authenticated. The new `signOut` option takes a POST action path, `{ href }` or `false`; without it the console uses the sign-out an account console announces on the `agora.consoles` registry (`account.signOut`). A POST sign-out carries the request's CSRF token.

## 10.0.0-rc.4

### Major Changes

- [#301](https://github.com/DavideCarvalho/adonis-agora-media/pull/301) [`4fdd451`](https://github.com/DavideCarvalho/adonis-agora-media/commit/4fdd4513f77c5d640bafee365ef7bf22afb557cc) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The console's list routes use the `@adonis-agora/filter` list format.
  
  - `GET /objects`: `?disk=&prefix=` → `?filter[disk]=&filter[prefix]=` (`filter[disk]` required). Paging stays `after` / `first` (default and max 1000). The response is `{ data, meta: { nextCursor, prevCursor, hasNext, hasPrev } }`; `data` holds folders, then files, each tagged `type: 'folder' | 'file'` (was `{ folders, files, nextCursor, prevCursor, hasNext, hasPrev }`). `sort` accepts only `key`.
  - `GET /collections`: `?collection=&ownerType=&ownerId=&prefix=` → `?filter[collection]=&filter[ownerType]=&filter[ownerId]=&filter[prefix]=`. Paging stays `after` / `first` (default 50, max 200). The response is `{ data, meta }` (was `{ items, nextCursor, prevCursor, hasNext, hasPrev }`). `sort` accepts only `-createdAt`.
  - `GET /uploads`: `?disk=&prefix=` → `?filter[disk]=&filter[prefix]=`; `sort=createdAt|-createdAt` (default newest first). Response `{ data }` (was `{ uploads }`).
  - `GET /disks` answers `{ data }` (was `{ disks }`); `GET /collections/summary` answers `{ data }` (was `{ collections }`).
  - An unknown filter field, an operator other than equality, a sort outside the route's list, or `before` / `last` is a `400`.
  - `DashboardService`: `objects()` and `collections()` return `CursorPageResponse<T>` (`{ data, meta }`); `disks()`, `uploads()` and `collectionsSummary()` return `{ data }`; `uploads()` takes `order: 'asc' | 'desc'`.
  - Types: `CursorPage` and `CursorPageInfo` are removed; new `CursorPageResponse<T>`, `CursorPageMeta`, `ListResponse<T>`, `ObjectListItem`, `UploadFilter`. `ObjectListResponse`, `CollectionListResponse`, `DiskListResponse`, `UploadListResponse` and `CollectionsSummaryResponse` change shape as above.
  - New `readObjectsQuery`, `readCollectionsQuery` and `readUploadsQuery` in `@adonis-agora/media/dashboard` read these routes' query strings for your own routes.
  - `@adonis-agora/media` now depends on `@adonis-agora/filter`.

## 10.0.0-rc.3

### Minor Changes

- [#288](https://github.com/DavideCarvalho/adonis-agora-media/pull/288) [`a2d73fd`](https://github.com/DavideCarvalho/adonis-agora-media/commit/a2d73fded8a53f62c60a60d4029a8e2234fafa4a) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Organizations as tenants. When tenancy is on in `config/context.ts` (new `tenancy` option in `config/media.ts`: `'inherit'` by default, `false` opts out, plus `kinds`, `nullRows` and `pathPrefix`), new files and upload sessions are stamped with the active tenant and stored under `t/<tenantId>/`, and every app-facing read (`find`, `list`, `url`, `image`, `deliver`, the delivery and stream routes, upload sessions) only sees the active tenant's files; another tenant's file is not found. Public collections and signed delivery URLs stay readable from every tenant. New nullable `tenant_id` column via `node ace media:publish-migration tenancy` (also published by `configure`, and added automatically with `autoCreateSchema`); without it and with tenancy on, queries fail with `E_MEDIA_TENANCY_SCHEMA`. New `node ace media:tenancy:backfill --owner-type=Organization`, `authorizers.sameTenant()`, `tenantId` on `attach`/`attachExisting`, `MediaStore.listTenants`, `tenantIds` on `MediaStore.list`/`collectionTotals`. New `@adonis-agora/media/commands` barrel (`configure` registers it; add it to `adonisrc.ts` `commands` on an existing app). Console: `authorize` may return `{ allowed: true, tenants: '*' | string[] }`; an Organization picker in the header (`?tenant=`, out-of-scope picks see nothing and are logged), an Organization column, and tenant-prefixed disk browsing for confined viewers; `GET <apiBase>/tenants`. Nothing changes while tenancy is off.

## 10.0.0-rc.2

### Minor Changes

- [#287](https://github.com/DavideCarvalho/adonis-agora-media/pull/287) [`bbca45d`](https://github.com/DavideCarvalho/adonis-agora-media/commit/bbca45d5ef0f0090291cdaf5b0617d6ad198009c) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The media console joins the Agora console switcher. It registers itself in the app's `'agora.consoles'` registry (created by whichever console boots first), and its brand becomes a menu to the other Agora consoles the viewer may open, each checked with that console's own `authorize` (300 ms each, in parallel; `ctx.agoraProbe` is `true` while they run). Ctrl/Cmd-K searches every console the viewer may open; media answers record ids, collection names and disk names. New routes: `GET <apiBase>/consoles` and `GET <apiBase>/consoles/search?q=`, behind the console's `authorize`. `registerAgoraConsole` is exported from `@adonis-agora/media/dashboard` for consoles an app mounts itself. The Collections view opens filtered from `#/collections?collection=<name>`. Nothing changes for an app with a single console.

## 10.0.0-rc.1

### Major Changes

- [#284](https://github.com/DavideCarvalho/adonis-agora-media/pull/284) [`ddf507b`](https://github.com/DavideCarvalho/adonis-agora-media/commit/ddf507bf477c00e89f8ca4ab033f56efd56519ad) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - The media console is closed in production until you set `authorize`. Without `authorize` in `config/media_dashboard.ts`, the console is open outside production and in production answers `403` to every page and API request. Either way it logs once at boot: ``[@adonis-agora/media] console has no `authorize` configured: it is open outside production and denies every request in production. Set `authorize` in config/media_dashboard.ts.`` Before, it was open in every environment unless `middleware` or `auth` closed it. `authorize` runs before `middleware`, so a console guarded only by `middleware` needs `authorize` too, for example `authorize: () => true` to keep your middleware as the gate.
  
  `authorize` now takes the access contract shared by every Agora console, in three forms: an inline function `(ctx) => result`, a `ConsoleAuthorizer` class (built through the container, so `@inject()` works), or a lazy import of one (`() => import('#policies/console_access')`, loaded once). A check may also answer `{ redirectTo: '/login' }`: page navigations are redirected there and API calls get `401`. Every result the hook accepted before keeps working, and a check that throws is still a `403`.
  
  API refusals now answer `{ error: 'forbidden' }` (`403`) and `{ error: 'unauthenticated' }` (`401`, plus `redirectTo` when the check asked for a redirect), the same bodies as every other Agora console. Before they were `{ error: 'Forbidden' }` and `{ error: 'Unauthorized' }`.
  
  New `authorizeByToken({ token })` for machine access: `authorize: authorizeByToken({ token: env.get('CONSOLE_TOKEN') })` allows requests with `Authorization: Bearer <token>` and answers `401` otherwise. An empty or missing token throws when the config loads.
  
  The `DashboardAuthorize`, `AuthorizeResult` and `AuthorizeDecision` types are replaced by `ConsoleAuthorize`, `ConsoleAuthorizeResult` and `ConsoleAuthorizer`, exported from `@adonis-agora/media/dashboard` together with `resolveConsoleAuthorize` and `authorizeByToken`.
  
  The console no longer has a login of its own: the `auth` option of `config/media_dashboard.ts` is removed, with no alias. Gone with it: the console's login screen and sign out button, the `GET /me`, `POST /login`, `POST /session` and `POST /logout` API routes, the `media_dashboard_session` cookie and its `secret`/`ttl`/`session`/`login`/`revalidate` hooks, and the exports `resolveConsoleAuth`, `signSessionCookie`, `verifySessionCookie` and the types `ConsoleAuthOptions`, `ResolvedConsoleAuth`, `ConsoleSession`, `ConsoleSessionUser`, `ConsoleSessionUserInfo`, `AuthMode`, `SessionHook`, `LoginHook`, `RevalidateHook`, `MeResponse` and `LoginBody` (from `@adonis-agora/media/dashboard` and `@adonis-agora/media-dashboard`). Sign-in is your app's own: gate the console in `authorize` and return `{ redirectTo: '/login' }` for a signed-out visitor. When one of the console's API calls answers `401`, the console follows that `redirectTo`, or reloads the page when there is none. `@adonis-agora/media-dashboard`'s client drops `me()`, `login()`, `logout()` and `ConsoleAuthState`, and takes an `onUnauthenticated` option (default `followUnauthenticated`).
  
  `@adonis-agora/media-react` drops the console launcher, which only minted the removed console session: `OpenMediaDashboardButton`, `useOpenMediaDashboard`, `openMediaDashboardMutationOptions`, `openMediaDashboard`, `mintMediaDashboardSession`, `mediaDashboardSessionUrl`, `mediaDashboardUrl`, `ConsoleSessionError` and their types. Link to the console's `basePath` instead.

## 10.0.0-rc.0

### Major Changes

- [#281](https://github.com/DavideCarvalho/adonis-agora-media/pull/281) [`94f8af1`](https://github.com/DavideCarvalho/adonis-agora-media/commit/94f8af12bb87bf614a8ff0262958dd6120708851) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Remove the standalone console provider. The console ships in `@adonis-agora/media`; register its provider instead.
  
  - **Removed:** the `@adonis-agora/media-dashboard/media_dashboard_provider` subpath and the `MediaDashboardProvider` export from `@adonis-agora/media-dashboard`. Replace `() => import('@adonis-agora/media-dashboard/media_dashboard_provider')` with `() => import('@adonis-agora/media/dashboard_provider')` in `adonisrc.ts`. `config/media_dashboard.ts` is unchanged.
  - The package now only exports the console's API types (`.` and `./types`).
  - The console reads its runtime config only from the JSON data block the provider injects; a `window.__MEDIA_DASHBOARD__` global is no longer read.
  - The `@adonis-agora/media` and `@adonisjs/core` peers are removed: the package no longer imports either, so installing it requires neither.

### Patch Changes

- [#281](https://github.com/DavideCarvalho/adonis-agora-media/pull/281) [`94f8af1`](https://github.com/DavideCarvalho/adonis-agora-media/commit/94f8af12bb87bf614a8ff0262958dd6120708851) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Console fixes:
  
  - The console now sends shield's CSRF token (`x-xsrf-token`, from the `XSRF-TOKEN` cookie) on every POST, including uploads from the Upload tab, so actions work in apps that use `@adonisjs/shield`. A redirected or non-2xx response now shows as an error instead of a silent success.
  - The Uploads tab shows `upload sessions table missing — run the media migration (node ace migration:run)` (HTTP 503) instead of a 500 when the `lucid` upload-session store's tables do not exist.
  - `FolderBody` is exported from `@adonis-agora/media/dashboard` and `@adonis-agora/media-dashboard`.

## 9.0.0

### Major Changes

- [#171](https://github.com/DavideCarvalho/adonis-agora-media/pull/171) [`637411b`](https://github.com/DavideCarvalho/adonis-agora-media/commit/637411b387062f27ba1261c72e928f8dd64ab0cc) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Drop Node.js 20 and 22: `engines.node` is now `>=24`. Node 20 reached end-of-life on 2026-04-30, and AdonisJS 7, which these packages require as a peer, needs Node 24 or later (`@adonisjs/core` declares `engines.node >=24.0.0`). The supported lines are the ones Node still maintains that AdonisJS 7 accepts: 24 and 26, both tested in CI.

## 8.2.0

### Minor Changes

- [`ab2cdb5`](https://github.com/DavideCarvalho/adonis-agora-media/commit/ab2cdb517f3854353e2a56b8f689cde1fc148fef) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Require @adonis-agora/media 0.18
  
  The peer range moves from `>=0.11.0 <1.0.0` to `>=0.18.0 <1.0.0`, and the exact copy
  pinned for types moves with it — the two are asserted equal by
  `src/provider/peer_resolution.spec.ts`, because a pin above the floor would leave the
  oldest supported version untested against the `./dashboard_provider` subpath this package
  delegates to.
  
  Projects on @adonis-agora/media 0.11 through 0.17 need to upgrade it alongside this
  release. Nothing in this package's own API changes.

## 8.1.0

### Minor Changes

- [#80](https://github.com/DavideCarvalho/adonis-agora-media/pull/80) [`e83f7d2`](https://github.com/DavideCarvalho/adonis-agora-media/commit/e83f7d2ca0d57ca2af770d7b9385b18fb96c60c2) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - **Breaking (0.x minor):** the dashboard's paginated listings now use the ecosystem's shared **cursor** pagination interface, the same one `@adonis-agora/filter` defines — `{ after, first }` in, `{ …items, nextCursor, prevCursor, hasNext, hasPrev }` out. Every `@adonis-agora/*` library is converging on that interface so a caller learns it once.
  
  Filter defines two mechanisms — offset and cursor. This package adopts the **cursor** one (not offset), because its listings are backed by S3's `ListObjectsV2` continuation token and, for `/collections`, a `createdAt`/`id` keyset. Those are opaque, forward-only handles to *what comes next*: there is no way to compute an offset or seek to page 7, so cursor is the honest match rather than a workaround.
  
  **Forward-only, deliberately.** Filter's `CursorParams` also carries `before` / `last`; this package does **not** accept them — better a compile error than a silently ignored parameter — and pins `prevCursor: null` / `hasPrev: false` in every response. Those two fields stay present so the page *is* the ecosystem's `CursorPage` shape rather than a near-miss of it. Walk forward and keep the pages you've seen (which is what the console SPA does).
  
  What changed:
  
  - `DashboardService.objects(disk, { prefix?, cursor?, limit? })` → `objects(disk, { prefix?, after?, first? })`. Its result `{ folders, files, cursor? }` → `{ folders, files, nextCursor, prevCursor, hasNext, hasPrev }`. `objects` keeps **two** payload arrays instead of a single `items`: a delimiter listing returns folders (common prefixes) *and* files in the same page, and merging them would lose that distinction — its type is `CursorPageInfo & { folders, files }`, i.e. filter's page envelope with a two-part payload.
  - `DashboardService.collections({ …filters, cursor?, limit? })` → `collections({ …filters, after?, first? })`, returning `CursorPage<MediaEntry>` verbatim (`items` + the envelope) instead of `{ items, nextCursor }`.
  - Routes: `GET /objects` and `GET /collections` now read `?after=&first=` instead of `?cursor=&limit=`.
  - New exported types on both `@adonis-agora/media/dashboard` and `@adonis-agora/media-dashboard/types`: `CursorParams`, `CursorPage<T>`, `CursorPageInfo`.
  - Page sizes are unchanged — the SPA still asks for 50 per page, only the parameter name moved.
  
  Not changed: `MediaStore.list` and the `ExtendedDisk.list` driver keep their `{ cursor, limit }` → `{ items, nextCursor }` / `{ folders, files, cursor }` vocabulary. Those are persistence/driver SPIs that custom stores and disks implement, not listing APIs a client calls; the dashboard maps `after` → `cursor` and `first` → `limit` at its boundary.
  
  Migration — a hand-rolled route over `DashboardService`:
  
  ```ts
  // before
  const page = await dashboard.objects('s3', {
    prefix: request.input('prefix'),
    cursor: request.input('cursor'),
    limit: 100,
  })
  render(page.folders, page.files)
  const more = page.cursor
  
  // after
  const page = await dashboard.objects('s3', {
    prefix: request.input('prefix'),
    after: request.input('after'),
    first: 100,
  })
  render(page.folders, page.files)
  const more = page.hasNext ? page.nextCursor : null // prevCursor is always null: forward-only
  ```
  
  And a browser client call:
  
  ```ts
  // before
  await client.collections({ ownerType: 'Post', cursor: page.nextCursor ?? undefined, limit: 50 })
  // after
  await client.collections({ ownerType: 'Post', after: page.nextCursor ?? undefined, first: 50 })
  ```

### Patch Changes

- [#81](https://github.com/DavideCarvalho/adonis-agora-media/pull/81) [`cbcd113`](https://github.com/DavideCarvalho/adonis-agora-media/commit/cbcd113708e2005830951683a3d4d5b6ee45d1a2) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Dashboard SPA rebuilt against `@base-ui/react` 1.8 and PostCSS 8.5.28. No source changes and no API change — the shipped `dist/spa` bundle just picks up the newer upstream components.

## 8.0.3

### Patch Changes

- [#63](https://github.com/DavideCarvalho/adonis-agora-media/pull/63) [`a90e230`](https://github.com/DavideCarvalho/adonis-agora-media/commit/a90e230d3fea035345238922052d0988bd3c4c2a) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Dashboard: every API request 404 under a nonce CSP — fixed.
  
  The provider used to hand the SPA its bootstrap (API base, uploads base, tus base, actions) as an
  inline `<script>` setting `window.__MEDIA_DASHBOARD__`. A host with `script-src 'self' 'nonce-…'`
  (`@adonisjs/shield`'s `@nonce`, the recommended setup) drops that script silently; the SPA then fell
  back to `/media/dashboard/api`, and on any other mount path every request from a console that
  rendered perfectly well answered 404. The bootstrap now travels as a
  `<script type="application/json">` data block, which is never executed and so cannot be refused.
  Nothing to change on the host; the global is still honoured as a fallback.

## 8.0.2

### Patch Changes

- [#61](https://github.com/DavideCarvalho/adonis-agora-media/pull/61) [`85979d7`](https://github.com/DavideCarvalho/adonis-agora-media/commit/85979d7014f5d95b01142aac91fe3268bbfa54ef) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Dashboard rebuilt on Tailwind 4, React 19 and Vite 8 — same tokens and layout; opacity
  modifiers now resolve through `color-mix` instead of the old colour-function trick.

## 8.0.1

### Patch Changes

- [#57](https://github.com/DavideCarvalho/adonis-agora-media/pull/57) [`331f53f`](https://github.com/DavideCarvalho/adonis-agora-media/commit/331f53f6294f3b7e4261bdbf65fb8090063aa673) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Ship TanStack Intent agent skills with every package. Each package now publishes a
  `skills/` directory (`media-*` SKILL.md files) that lands in `node_modules` on install, so
  AI coding agents can discover them via `npx @tanstack/intent list`; adds `@tanstack/intent`
  as a devDependency for `intent validate` in CI.

## 8.0.0

### Patch Changes

- Updated dependencies [[`e2baf99`](https://github.com/DavideCarvalho/adonis-agora-media/commit/e2baf993dae1a7d3574128085abe1cf48087a023)]:
  - @adonis-agora/media@0.12.0

## 7.0.0

### Major Changes

- [`ad61387`](https://github.com/DavideCarvalho/adonis-agora-media/commit/ad61387aba714ba85ce6a6cf810b97259db46a93) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - **Breaking:** the console's server-side logic (`defineConfig`/`MediaDashboardConfig`, `DashboardService`/`DashboardError`, the session-auth helpers, `ObjectInsightProvider`/`sanitizeInsight`) has moved to `@adonis-agora/media`'s new `@adonis-agora/media/dashboard` subpath, now that the console ships embedded there (see `@adonis-agora/media`'s changeset). Update any import of these from `@adonis-agora/media-dashboard` (or this package's root `.`) to `@adonis-agora/media/dashboard`.

  `@adonis-agora/media-dashboard/media_dashboard_provider` is unaffected in behavior and still works exactly as before — it is now a thin delegate to `@adonis-agora/media`'s embedded `dashboard_provider` (dynamically imported at boot, to avoid a monorepo build-time cycle between the two packages) rather than owning the routing/auth/service logic itself, so a fix to the console applies to both entry points identically. `config/media_dashboard.ts` is read from the same `media_dashboard` config key either way; author it against `@adonis-agora/media/dashboard`'s `defineConfig` regardless of which provider you register.

  This package's own remaining public surface (`.`) is now just the provider re-export plus the dashboard's wire-format API types (`DiskInfo`, `ObjectListResponse`, `MediaEntry`, ... — kept as this package's own copy so the SPA needs no dependency on `@adonis-agora/media`'s types).

  If you don't import from this package directly (most hosts only register its provider in `adonisrc.ts`), nothing changes for you — consider switching to `@adonis-agora/media/dashboard_provider` directly, since this package is no longer required.

### Patch Changes

- Updated dependencies [[`ad61387`](https://github.com/DavideCarvalho/adonis-agora-media/commit/ad61387aba714ba85ce6a6cf810b97259db46a93)]:
  - @adonis-agora/media@0.11.0

## 6.1.0

### Minor Changes

- [`a06b2df`](https://github.com/DavideCarvalho/adonis-media/commit/a06b2df5194259be83fa08e8af15e7f9b07c48b3) Thanks [@DavideCarvalho](https://github.com/DavideCarvalho)! - Dashboard rebuilt on Tailwind + `@base-ui-components/react` + CVA, with a substantial feature port: auth (session login/logout), object insights/raw preview proxy, and record/upload detail drill-ins.

  The hand-rolled CSS SPA is replaced with Tailwind utility classes, headless `@base-ui-components/react` primitives and `class-variance-authority` variants — matching the design system already used by the sibling NestJS console, so both ecosystems share the same visual language. `FolderTree`, `DataTable` and `Lightbox` are extracted as standalone, independently-tested components; `LibraryBrowseView` absorbs the disk/collection browsing UX previously spread across ad hoc markup.

  New server-side surface backing the above:

  - `auth.ts` / `cookie.ts` — session login, session check, logout, cookie handling for the console's own auth screen (`AuthScreen.tsx`).
  - `object_insights.ts` + `DashboardService#objectInsights` — host apps register `ObjectInsightProvider`s (via `config/media_dashboard.ts`'s `objectInsights`) that annotate an object with app-specific metadata; a provider that throws is skipped rather than blocking the view.
  - `DashboardService#objectStream` — same-origin raw byte proxy so text/PDF preview inline and a CORS-locked bucket is still previewable.
  - `DashboardService#mediaRecord` / `deleteMediaRecord` — full `MediaRecord` detail (with signed conversion-variant URLs) and actions-gated delete, backing the new record-detail drill-in.
  - `DashboardService#collectionsSummary` — per-collection record-count/byte rollup for the collection chips, bounded scan so a very large library degrades to a partial summary instead of an unbounded walk.
  - `DashboardService#uploadDetail` / `abortUpload` — full resumable-session detail (+ recorded parts) and actions-gated cancel, backing the new upload-detail drill-in.
  - `DashboardService#putObject` — bounded convenience upload (buffered, capped at 100MB) distinct from the resumable TUS path.

  All additive — existing `DashboardService` consumers and the previous SPA routes are unaffected.

## 6.0.0

### Patch Changes

- Updated dependencies [[`77337c8`](https://github.com/DavideCarvalho/adonis-media/commit/77337c8ecde9589f9a006600420327eae5b6a0f2)]:
  - @adonis-agora/media@0.10.0

## 5.0.0

### Patch Changes

- Updated dependencies [[`a44014e`](https://github.com/DavideCarvalho/adonis-media/commit/a44014eb05c1aea460c163b1dd68c98bee01c284), [`75649a9`](https://github.com/DavideCarvalho/adonis-media/commit/75649a9c6793f9f8fc83da07ee2418ab9ff8432b), [`f81478e`](https://github.com/DavideCarvalho/adonis-media/commit/f81478e7a683347fa4ba56c9fb8d5614c2e95477)]:
  - @adonis-agora/media@0.9.0

## 4.0.0

### Patch Changes

- Updated dependencies [[`92006a0`](https://github.com/DavideCarvalho/adonis-media/commit/92006a032290c6d7e61d4b34184553127992ea5c)]:
  - @adonis-agora/media@0.8.0

## 3.0.0

### Patch Changes

- Updated dependencies [[`afdc1f4`](https://github.com/DavideCarvalho/adonis-media/commit/afdc1f4ec0b46d5b8ed29e3e586e443dd28d940d)]:
  - @adonis-agora/media@0.7.0

## 2.0.0

### Patch Changes

- Updated dependencies [[`5ffebf8`](https://github.com/DavideCarvalho/adonis-media/commit/5ffebf8173a5aa69a83eb13675927da2107fa323)]:
  - @adonis-agora/media@0.6.0

## 1.0.0

### Patch Changes

- Updated dependencies [[`256a11e`](https://github.com/DavideCarvalho/adonis-media/commit/256a11e034118435b2c29a1b7ac7c0c6c05ac5b6)]:
  - @adonis-agora/media@0.5.0

## 0.2.0

### Minor Changes

- Server-side folder operations (create, truly-recursive delete, copy/move) + fix the empty-name "/" folder that froze the disk browser. Widen the `@adonis-agora/media` peer range to accept `0.4`.

## 0.1.0

Primeira versão. Console de gerenciamento de mídia (SPA React + API JSON) sobre o
`MediaManager` do `@adonis-agora/media`.

Peer em `@adonis-agora/media@^0.2.0`.
