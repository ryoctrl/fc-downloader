# CLAUDE.md — fc-downloader

This file orients an AI agent (and humans) working on this repo. Read it first,
then the docs it points to. Keep it up to date when architecture changes.

## What this is

A **local-first desktop app** to download and view content from fan-club
support sites (Fantia, Pixiv Fanbox, Patreon, ci-en). Everything runs on the
user's PC; nothing is uploaded anywhere. The user logs into each service inside
an embedded WebView; the app reuses those session cookies to download the
content the user already supports, then browses it in a built-in viewer.

Intended use is **personal / private backup only**. See
[docs/spec/security-and-legal.md](docs/spec/security-and-legal.md).

## Tech stack (decided — see docs/adr)

- **Electron** — desktop shell. Per-service cookie isolation via
  `session.fromPartition('persist:<serviceId>')`. ADR 0001.
- **React + TypeScript + Vite**, built with **electron-vite**. ADR 0002.
- **JSON metadata store** (`storage/db.ts`) — dedup ledger, zero native deps.
  SQLite is a documented future backend (M4). ADR 0003.

## Layout

```
src/
  main/        Electron main process (Node)
    services/  Per-site adapters implementing the Service interface
      types.ts     <- the Service contract every site implements
      registry.ts  <- register new services here
      fantia/ fanbox/ cien/ patreon/  <- one adapter per site
    session/   Per-service Electron session + cookie-aware fetch (net module),
               throttle.ts (per-service politeness gap)
    download/  Download engine (enumerate -> dedup -> fetch w/ concurrency)
    storage/   layout.ts (paths/dedup key), db.ts (JSON ledger), settings.ts,
               favorites.ts (favorite posts, shared with the phone app),
               downloadPrefs.ts (download form choices, shared with the phone app),
               viewer.ts, files.ts, thumbnails.ts, serve-file.ts (file
               responses shared by fcfile:// and the remote API)
    archive/   zip extraction (incl. ZipCrypto passwords)
    protocol/  fcfile:// (downloaded media) + fcicon:// handlers
    webview/   popup routing for the service <webview> (sign-in popups in-app)
    update/    GitHub release check (banner only, no auto-download)
    startup/   launch-at-login (OS login item)
    tray/      "keep running in the tray" (close hides the window; policy.ts is
               the pure, tested part)
    remote/    HTTP API for the phone app over Tailscale (127.0.0.1 only, off
               by default; server.ts + devices/paths/sign/translate are
               Electron-free and tested; index.ts wires it). tailscale.ts runs
               the tsnet sidecar that joins the tailnet as "fc-downloader"
               (approved in the browser) and forwards HTTPS to the API.
               ADR 0004, docs/spec/remote-api.md
    ipc/       handlers.ts: the main API table (createMainApi) + its ipcMain
               registration; events.ts: push-event bus (window is one subscriber)
    index.ts   App bootstrap
  preload/     contextBridge -> window.api (typed by shared/ipc.ts)
  renderer/    React UI (ported from the design handoff)
    src/design/    design system: icons, primitives, context, types,
                   i18n.ts (ja/en strings) + locales/zh-CN.ts, language.ts,
                   data.ts (per-service branding), library.ts (posts -> view)
    src/components/ Rail (shell: services, downloads, total size, nav),
                    ImageLightbox (shared by library images and post details)
    src/screens/   Service, Progress, Library, LibraryImages, Favorites, PostDetail,
                   PsdViewer, Settings
    src/App.tsx    prefs/state/routing/theme; src/theme.css  design tokens
  shared/      types.ts + ipc.ts, folderPattern.ts, period.ts, sessionCookie.ts
               (no Node/DOM imports — used by both sides)
sidecar/tsnet/  Go program (tailscale.com/tsnet) bundled as resources/tsnet/
               fc-tsnet[.exe]: the app's own Tailscale device + HTTPS proxy.
               Talks to main over stdin/stdout JSON lines. `go test ./...`
docs/          Spec, ADRs, roadmap (source of truth for design)
  design-handoff/  original Claude Design prototype = visual spec for the UI
```

## How everything connects

1. Renderer calls `window.api['channel'](...)` → preload `ipcRenderer.invoke`
   → main `ipcMain.handle` in `src/main/ipc/handlers.ts`.
2. A **Service** adapter enumerates creators/posts using a `ServiceContext`
   whose `fetchJson/fetchText` go through the service's isolated Electron
   session (so the user's login cookies apply).
3. The **DownloadEngine** walks posts, checks the **dedup** ledger
   (`storage/db.ts`) + disk, and writes files to
   `<root>/<serviceId>/<creator folder>/<post folder>/` — folder names from the
   user's patterns (`shared/folderPattern.ts`; default
   `<creatorId>/<year>/<month>/<postId>`), recorded per post in the ledger.
4. Progress is pushed to the renderer via typed events (`download:progress`).
5. The **viewer** rebuilds its tree by walking that same folder layout.

Dedup is keyed by (service, creator id, post id) in the ledger, not by the
folder path. Read
[docs/spec/storage-and-dedup.md](docs/spec/storage-and-dedup.md).

## Commands

```bash
npm install        # no native build required (pure-JS deps only)
npm run dev        # launch app with HMR
npm run typecheck  # tsc for both node + web projects — run before committing
npm run lint
npm test           # vitest
npm run build      # typecheck + electron-vite build
npm run build:sidecar  # build the Go Tailscale sidecar (needs Go) — dist runs it
npm run notices    # out/THIRD_PARTY_NOTICES.txt (third-party licenses; after build +
                   # build:sidecar) — dist runs it, shipped and opened from Settings > About
npm run dist       # package installers via electron-builder (dist:prepare = the build half)
```

> No native modules: the metadata store is pure JS (JSON-backed), so `npm
> install` needs no Python/MSVC toolchain. If/when SQLite is adopted (M4),
> revisit this note. The one exception to "JS only" is the Tailscale sidecar
> (`sidecar/tsnet`, Go): only `npm run dist` / `pack` / `build:sidecar` need Go;
> without the binary the app runs and the settings screen says it's missing.

## Conventions

- **Adding a service**: implement `Service` in `src/main/services/<id>/`,
  register it in `registry.ts`, add `<id>` to `ServiceId` in
  `src/shared/types.ts`. Nothing else should need to change. Full guide:
  [docs/spec/service-abstraction.md](docs/spec/service-abstraction.md).
- **IPC**: add the channel to `IpcApi` in `src/shared/ipc.ts` first, then to
  `IPC_CHANNELS` there (the typecheck fails if it's missing; the preload
  exposes exactly that list), then the handler in `createMainApi`
  (`handlers.ts`). Handlers publish push events with `emitMainEvent`
  (`ipc/events.ts`), never to a window directly. Types flow from the contract
  — don't hand-write `any`.
- `src/shared/*` must stay import-free of Node/Electron/DOM so both processes
  can use it.
- Anything depending on a live site's undocumented API is marked `VERIFY:` in
  comments. Treat those as "unverified until tested against the real site with a
  saved fixture." Don't present them as confirmed.
- **UI text**: every string goes into all three UI languages — `ja` and `en`
  in `src/renderer/src/design/i18n.ts`, `zh-CN` in `design/locales/zh-CN.ts`.
  `i18n.test.ts` fails on missing keys or mismatched placeholders. User-facing
  docs exist in the same three languages (`README.md` / `README.en.md` /
  `README.zh-CN.md`, same for `CONTRIBUTING`) — update all of them together.
- Security: `contextIsolation: true`, `nodeIntegration: false`. The renderer
  never gets Node access; everything goes through the typed `window.api`.
- **Never commit real user data, content identifiers, or credentials.** This is
  a public repo. Tests/fixtures MUST use **synthetic** values (fake creator ids,
  fake hashes, placeholder tokens) — never a real creator name, article id,
  content hash, or signed URL captured from a live account. Diagnostic probes
  go in throwaway `scripts/_*.cjs` (gitignored prefix), are run, then deleted —
  never committed. A secret scan (`.github/workflows/secret-scan.yml`:
  gitleaks + ggshield) runs in CI on every PR **and is a hard gate before every
  release** — a finding blocks the build. Add `GITGUARDIAN_API_KEY` as a repo
  secret to enforce the GitGuardian (ggshield) check. The `main` ruleset requires
  secret-scan, `check`, `sidecar` and the CodeQL jobs to pass (and blocks new
  high-severity CodeQL alerts), and GitHub secret scanning with push protection
  is on, so a push containing a known secret format is rejected before it lands.
- **Workflows**: least privilege — read-only `permissions` by default, write only
  on the job that needs it, and `persist-credentials: false` on checkouts in
  jobs that run `npm ci` (third-party package scripts).

## Current status & next steps

The app is wired end-to-end on **real data** (the mock layer is gone): real
per-service login state, real download (streaming + retry/backoff), a real
library/viewer from the metadata ledger with `fcfile://` media preview + image
lightbox, speed/ETA, creator names + avatars, bundled service logos, failed-retry,
offline-bundled fonts, an app icon, and a per-service politeness throttle
(`session/throttle.ts`). All four MVP adapters are implemented and registered.

Added since: publish-date period filters (last N days / range / "since last
sync" per creator, `shared/period.ts`), Fantia purchased shop products
(`services/fantia/purchases.ts`), a "New" badge from the home feed (Fanbox,
ci-en: `Service.recentPosts`), manual "add creator from page" (Patreon:
`Service.resolveCreator`), Patreon free memberships, folder-name patterns
(`shared/folderPattern.ts`), session-cookie paste login (`shared/sessionCookie.ts`),
zip extraction with remembered passwords, a PSD layer viewer/exporter, daily
scheduled download, launch at login, keep-running-in-the-tray (with a
single-instance lock), a GitHub release check (banner), and the UI in
ja / en / zh-CN.

**Live-API verification** (each via `scripts/probe-<svc>.cjs`):
- **Fanbox, Fantia, ci-en** — verified end-to-end (checkAuth → list creators →
  posts → real file download returning HTTP 200).
- **Patreon** — `checkAuth` + the `current_user` membership/pledge shape verified;
  the campaign-posts + media path is `VERIFY:` (the probe account had no active
  pledge, so it couldn't be exercised against real data).

Gotcha fixed (don't regress): the per-service `<webview>` is keyed by
`serviceId` in `App.tsx` so switching services remounts it with the correct
`persist:<id>` partition — the `partition` attribute is immutable after attach,
so without the key all logins leak into one partition.

Remaining: verify Patreon posts/media against an account with an active pledge;
minor polish (range-resume, filename collision, download history). External
blockers: Windows code signing (Smart App Control). The macOS build is signed
with a Developer ID and notarized by `release.yml`, which fails without the
signing secrets — [docs/spec/macos-signing.md](docs/spec/macos-signing.md). See [docs/roadmap.md](docs/roadmap.md).
