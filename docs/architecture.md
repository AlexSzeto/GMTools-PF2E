# Architecture

GMTools is an Express 5 server plus a build-free Preact client. The scaffold (server core, component library, tooling) is carried over from vr180-studio, which took it from AnyTale.

## Client (`public/`)

- **No build step.** Pages are static HTML in `public/` that load ES modules through an import map (`public/index.html`). Vendored libraries live in `public/lib/` and are fetched by `npm run libs` (`scripts/download-libs.mjs`, configured by `scripts/lib.config.json`): Preact, Preact hooks/compat/signals, htm, goober, boxicons, and for the map editor Three.js (with its STL, glTF and geometry addons) and meshoptimizer's simplifier. The client tests resolve `three`, `three/addons/…` and `meshoptimizer` to those files (`vitest.config.mjs`). Fonts land in `public/fonts/` with `public/css/fonts.css`.
- **Components.** `public/js/custom-ui/` is the shared component library (see `docs/components.md`), frozen against rework — additive changes only (see `.claude/rules/client.md`). Project-specific components go in `public/js/app-ui/`; `app-ui/result-list.mjs` is the clickable result list shared by searches, and `app-ui/error-panel.mjs` is how every panel, form and view shows an error (custom-ui's `FormStatusPanel`, announced as an alert).
- **Workspace.** `public/js/app-ui/workspace/` holds the document-first shell: top menu, file browser, columns, footer, floating and full-sized panels, and the link model. See `docs/workspace.md`.
- **Images.** `public/js/app-ui/images/` holds image links, the image preview modal and the Images panel. See `docs/images.md`.
- **Image generation.** `public/js/app-ui/image-generation/` holds the Image Generation column and the Generate image writing helper's hand-off. See `docs/images.md`.
- **Reference cards.** `public/js/app-ui/cards/` holds the card panel, `card:` links, the homebrew editor with Build from Tables and Pathbuilder import; the server side is `server/features/cards/`. See `docs/cards.md`.
- **Party.** `public/js/app-ui/party/` holds the Party panel; the server side is `server/features/party/`. See `docs/party.md`.
- **Rules library.** `scripts/rules-import.mjs` (`npm run rules:import`) turns the Foundry VTT pf2e data into one JSON file per entry under `rules.rulesRoot`; `server/features/rules/` loads, indexes and serves it; `public/js/app-ui/rules/` holds `rules:` links, the Search panel, the stat blocks shared with cards and the link helper. See `docs/rules.md`.
- **Combat.** `public/js/app-ui/combat/` holds the Initiative panel; `public/js/shared/combat-format.mjs` holds the turn rules for both sides; the server side is `server/features/combat/`, with combat kept in GM data. See `docs/combat.md`.
- **Player display.** `public/player.html` (entry `public/js/player.mjs`) is the players' screen; `public/js/app-ui/player-display/` holds it, the GM's Player display column and the send-to-display image actions. See `docs/player-display.md`.
- **Shared code.** `public/js/shared/` holds modules that run in both browser and server: `logger.mjs`, `image-subtypes.mjs`, and the card helpers (`card-format.mjs`, `gm-core-tables.mjs`, `creature-builder.mjs`, `pathbuilder.mjs`) and `party-format.mjs`.

## Server (`server/`)

- `server/server.mjs` — entry point: ensures `server/database/` and `server/logs/` exist, runs `migrateAll()`, loads config, prepares the campaign folder, serves `public/`, mounts feature routers, exposes `GET /status`.
- `server/core/` — `paths.mjs` (all path constants), `config.mjs` (loads `config.json`, created from `config.default.json` on first run, sanitized against `server/resource/schemas/config.schema.json`; `resolveCampaignsRoot`), `logger.mjs`, `sanitizer.mjs` (Ajv `sanitize`/`validate`), `data-versions.mjs` + `migrator.mjs` (data versioning, below), `child-process.mjs` (the only allowed `child_process` import).
- `server/features/<domain>/` — one folder per domain (router, service, repository, sanitizer, co-located tests):
  - `gm-data` — the GM's own state in `server/database/gm-data.json`: which campaign to load, the workspace layout, favorites and the player display.
  - `player-display` — what the players' screen shows (`display` in GM data), with a Server-Sent Events stream of changes.
  - `images` — the campaign image library: image files under `images/` with their label, subtype and tags from the `images` list of `data.json`, and uploads.
  - `tiles` — the campaign's map tiles for the map editor: each tile is `tiles/<id>.glb` (its simplified model) beside `tiles/<id>.json` (its info, `server/resource/schemas/tile-info.schema.json`). See [map-editor.md](map-editor.md).
  - `props` — the campaign's map props for the map editor: each prop is `props/<id>.glb` beside `props/<id>.json` (its info, `server/resource/schemas/prop-info.schema.json`), kept by the tile library's code. See [map-editor.md](map-editor.md#props).
  - `battle-maps` — the campaign's battle maps for the map editor, one `battle-maps/<id>.json` each (`server/resource/schemas/battle-map.schema.json`): a name, the placed tiles and props, and the labels. See [map-editor.md](map-editor.md#maps-and-saving).
  - `image-generation` — images made by AnyTale (formerly YAAIIC) on another machine: the text-to-image workflows, generation jobs with a Server-Sent Events stream, finished images staged in `server/database/generated/`, and the keep step that imports one into the image library. Every AnyTale call is in `anytale-client.mjs`.
  - `campaign` — the campaign folder `<campaignsRoot>/<campaign>/`, read in place in the [pf2e-gmtools-data](#campaign-data-pf2e-gmtools-data) format. Missing folders are created; existing files are never rewritten.
- Default port: `3290` (`server/config.default.json`).

## Campaign data (pf2e-gmtools-data)

A campaign is one folder under `campaignsRoot`, in the format called pf2e-gmtools-data. Campaign folders from the old DM tools are already in it and load in place. GMTools creates any missing sub-folder when it opens a campaign.

| Path                  | Holds                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| `data.json`           | The campaign's name and description, and the image, audio and document-order lists the libraries share |
| `docs/`               | The campaign documents, as markdown                                                                    |
| `images/`             | The image library's files ([images.md](images.md))                                                     |
| `audio/`              | The sound library's files ([sound.md](sound.md))                                                       |
| `cards/`              | Reference cards and homebrews ([cards.md](cards.md))                                                   |
| `card-illustrations/` | Pictures drawn on cards                                                                                |
| `tiles/`              | Map tiles for the map editor: `<id>.glb` and `<id>.json` ([map-editor.md](map-editor.md))              |
| `props/`              | Map props for the map editor: `<id>.glb` and `<id>.json` ([map-editor.md](map-editor.md#props))        |
| `battle-maps/`        | Battle maps from the map editor, `<id>.json` each ([map-editor.md](map-editor.md#maps-and-saving))     |
| `maps/`, `files/`     | Kept from the old DM tools; created, not read yet                                                      |
| `deleted/`            | What GMTools deletes, by kind (`deleted/images/`, `deleted/tiles/`, …), so nothing is lost             |

## Data versioning

Every persisted JSON file is a registered domain in `server/core/data-versions.mjs`'s `DATA_DOMAINS` with a `currentVersion`. On startup `migrateAll()` walks each domain's file from its stored `version` up to `currentVersion` using `scripts/migrate/<domain>/<N>-to-<M>.mjs`, writing a backup to `scripts/migrate/backups/` first. Registered: `config` (version 1), `gm-data` (version 1).

## Project management

Kanban Lite board under `.kanban/` (`npm run kanban`, port 2956), driven by the skills in `.claude/skills/` per `.claude/rules/planning.md`. Completed features are summarized in `project-management/archived/`; abandoned work is indexed in `project-management/abandoned.md`.
