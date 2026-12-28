# Server API

| Method | Path                                                | Response                                                                                                                                                                                                                                                                                                                  |
| ------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/status`                                           | `{ ok: true, uptime }` — health/readiness                                                                                                                                                                                                                                                                                 |
| GET    | `/api/gm-data`                                      | The GM data object (`{ campaign, session, version, layout, favorites, display }`)                                                                                                                                                                                                                                         |
| GET    | `/api/gm-data/layout`                               | The saved workspace layout `{ columns, panels, widths }` (`widths` is optional: each column's last width by column id; a split column's top entry carries `split` and `rowHeight`, its bottom entry `row: 'bottom'`; the optional `floating` lists the targets of the floating panels)                                    |
| PUT    | `/api/gm-data/layout`                               | Replace the saved layout; 400 when it does not match the schema                                                                                                                                                                                                                                                           |
| GET    | `/api/campaigns`                                    | `{ campaigns: [{ id, name, description }], current }`: every folder in the campaigns folder (hidden ones left out), by name; `name` and `description` from its `data.json`, else the title-cased folder name                                                                                                              |
| POST   | `/api/campaigns`                                    | Make a campaign folder from `{ name, description? }` (checked against `campaign-entry.schema.json`), named after it (`-2` and on when taken), with the sub-folders, `data.json` and welcome document; returns it with 201                                                                                                 |
| PUT    | `/api/campaigns/current`                            | Load the campaign `{ id }` (`select-id.schema.json`): sets gm-data's `campaign` and prepares its folder; 404 for an unknown id                                                                                                                                                                                            |
| PUT    | `/api/campaigns/:id`                                | Set a campaign's `{ name, description? }` in its `data.json`, keeping the rest; 404 for an unknown id                                                                                                                                                                                                                     |
| GET    | `/api/campaign/session`                             | The current campaign session, `{ id, name, favorites }`; the first call makes one, "Session 1", from the favorites gm-data held before sessions                                                                                                                                                                           |
| PUT    | `/api/campaign/session`                             | Make `{ id }` the current session (`select-id.schema.json`); returns the list as `GET /api/campaign/sessions` does; 404 for an unknown id                                                                                                                                                                                 |
| GET    | `/api/campaign/sessions`                            | `{ sessions: [{ id, name }], current }`, in play order                                                                                                                                                                                                                                                                    |
| POST   | `/api/campaign/sessions`                            | Add a session `{ name }` (`session-entry.schema.json`) at the end; returns `{ id, name }` with 201                                                                                                                                                                                                                        |
| PUT    | `/api/campaign/sessions/order`                      | Put the sessions in the order of `{ ids }` (`session-order.schema.json`), which must name every session once (400 otherwise)                                                                                                                                                                                              |
| PUT    | `/api/campaign/sessions/:id`                        | Rename a session, `{ name }`; 404 for an unknown id                                                                                                                                                                                                                                                                       |
| DELETE | `/api/campaign/sessions/:id`                        | Delete a session with its favorites and its layouts; when it was current, the next session (else the one before) becomes current; 400 for the last session; returns the list                                                                                                                                              |
| GET    | `/api/campaign/session/favorites`                   | The current session's favorite paths (documents, `images/…`, `audio/…`)                                                                                                                                                                                                                                                   |
| PUT    | `/api/campaign/session/favorites`                   | Replace the current session's favorites with an array of unique paths; 400 otherwise                                                                                                                                                                                                                                      |
| GET    | `/api/player-display`                               | The player display `{ background, left, right, cover }`: image paths under `images/` (`''` for an empty slot) and whether the background covers the screen                                                                                                                                                                |
| PUT    | `/api/player-display`                               | Change some of those fields; returns the new state and pushes it to every event stream; 400 on unknown fields, a non-boolean cover or a path outside `images/`                                                                                                                                                            |
| GET    | `/api/player-display/events`                        | A Server-Sent Events stream: the state on connect and after every change, as `data:` JSON, with a `: ping` comment every 25 seconds                                                                                                                                                                                       |
| GET    | `/api/combat`                                       | The combat state `{ active, turn, entries }` from GM data's `combat` (see Combat)                                                                                                                                                                                                                                         |
| PUT    | `/api/combat`                                       | Replace the combat state; returns it as saved and pushes it to both event streams; 400 on unknown fields, two entries with one id or a turn past the last entry                                                                                                                                                           |
| GET    | `/api/combat/events`                                | A Server-Sent Events stream of the whole combat state, for GM panels                                                                                                                                                                                                                                                      |
| GET    | `/api/combat/turn-order/events`                     | A Server-Sent Events stream of what the players see: `{ active, rows }`, each row `{ name, current, npc }`, with runs of NPCs as one "NPCs" row and no HP, notes or uses; sent only when it changes                                                                                                                       |
| GET    | `/api/campaign`                                     | `{ id, name, description }` from the campaign folder's `data.json`                                                                                                                                                                                                                                                        |
| GET    | `/api/campaign/documents`                           | `[{ path, label, type, aliases }]` — every `.md` under `docs/`, recursive, in the GM's order (`documentOrder` in `data.json`), then by label; `type` and `aliases` come from front matter                                                                                                                                 |
| PUT    | `/api/campaign/documents/order`                     | Store the GM's order of the documents, `{ paths }` (checked against `document-order.schema.json`) as `documentOrder` in `data.json`; returns the list in its new order. A new document, a copy, and a save that changes a document's type put it last; a delete takes it out                                              |
| GET    | `/api/campaign/documents/search?q=`                 | `[{ path, label, type, aliases, match, excerpt }]`: documents with every word in the label, an alias or the text; `match` is `label`, `alias` or `text`, in that order, then by label; 20 at most; `[]` for an empty query                                                                                                |
| GET    | `/api/campaign/documents/content?path=`             | The document's raw markdown, with its version as the `ETag`; 400 outside the campaign, 404 if missing                                                                                                                                                                                                                     |
| PUT    | `/api/campaign/documents/content?path=`             | Overwrite an existing document with a `text/markdown` body or `{ text }`, written atomically; `If-Match` names the version the edit started from (428 without it), a newer version on disk answers 409 `{ error, conflict, version, text }`, and `?force=1` overwrites anyway; returns its details with the new `version` |
| POST   | `/api/campaign/documents/copy?path=`                | Save a `text/markdown` body as `<name>-copy.md` beside the document (then `-copy-2`, …), with " (copy)" added to its first heading; returns its details with 201                                                                                                                                                          |
| GET    | `/api/campaign/documents/history?path=`             | `[{ id, savedAt, reason, size, chars }]`: the document's kept versions, newest first (`size` in bytes, `chars` in characters) (see [documents.md](documents.md#history))                                                                                                                                                  |
| GET    | `/api/campaign/documents/history/content?path=&id=` | One kept version's markdown; 404 if it is gone                                                                                                                                                                                                                                                                            |
| POST   | `/api/campaign/documents/history/restore`           | Restore `{ path, id }`, keeping the current text as a version first; returns the details, `text` and `undo` (the id that puts it back)                                                                                                                                                                                    |
| POST   | `/api/campaign/documents`                           | Create `docs/<slug>.md` from `{ title, type? }` (a type is written as front matter; the body is checked against `new-document.schema.json`, so a `folder` is refused); 409 if it exists, 400 on an empty title or an invalid body                                                                                         |
| DELETE | `/api/campaign/documents?path=`                     | Delete a document after keeping its text in its history (`before-delete`); returns `{ path }`; 404 for a missing document                                                                                                                                                                                                 |
| GET    | `/api/campaign/documents/info?path=`                | `{ path, label, type, aliases, size, modified, version }` of one document; 400 outside the campaign, 404 if missing                                                                                                                                                                                                       |
| GET    | `/api/campaign/location`                            | `{ id, campaignsRoot, folder }`: where the loaded campaign lives on disk                                                                                                                                                                                                                                                  |
| GET    | `/api/campaign/images`                              | `[{ path, name, label, subtype, tags, prompt }]`: every image under `images/` (png, jpg, jpeg, gif, webp, svg, avif), recursive, sorted by path, with its details from `data.json` (see Image library)                                                                                                                    |
| PUT    | `/api/campaign/images/details?path=`                | Set an image's `{ label, subtype, tags }` in `data.json`; returns the image's entry; 400 on bad details, 404 for a missing image, 500 when `data.json` cannot be read                                                                                                                                                     |
| DELETE | `/api/campaign/images/details?path=`                | Remove an image's entry from `data.json`, leaving the file; returns the image as now listed                                                                                                                                                                                                                               |
| POST   | `/api/campaign/images?name=`                        | Upload an image (`image/*` body, 25 MB at most) with optional `label`, `subtype` and `tags` (comma-separated) in the query; returns the new entry with 201; the file name is slugged and never replaces a file                                                                                                            |
| GET    | `/campaign-media/<path>`                            | A file from the campaign's `images/` folder                                                                                                                                                                                                                                                                               |
| GET    | `/api/campaign/audio`                               | `[{ path, name, label, kind, type, tags, prompt }]`: every audio file under `audio/` (mp3, ogg, oga, wav, m4a, flac, webm, opus), recursive, sorted by path; `kind` is `ambience` for a file in `data.json`'s `ambiences`, else `music` (see Sound library)                                                               |
| PUT    | `/api/campaign/audio/details?path=`                 | Set a track's `{ label, type?, tags, kind? }`: a music track's in `data.json`'s `bgms`, a brew's (label and tags) in `ambiences`; `kind` (`music` or `ambience`) moves it between the two; returns the track's entry; 400 on bad details, 404 for a missing file, 500 when `data.json` cannot be read                     |
| DELETE | `/api/campaign/audio/details?path=`                 | Remove a track's entries from `bgms` and `ambiences`, leaving the file; returns the track as now listed                                                                                                                                                                                                                   |
| POST   | `/api/campaign/audio?name=`                         | Upload a track (`audio/*` body, 50 MB at most, 413 over it) with optional `label`, `type`, `kind` and `tags` (comma-separated) in the query (`kind=ambience` records a brew); returns the new entry with 201; the file name is slugged and never replaces a file                                                          |
| GET    | `/campaign-audio/<path>`                            | An audio file from the campaign's `audio/` folder                                                                                                                                                                                                                                                                         |
| GET    | `/api/campaign/cards`                               | Every reference card in the campaign's `cards/` folder, sorted by name (see Reference cards)                                                                                                                                                                                                                              |
| GET    | `/api/campaign/cards/one?name=`                     | One card by name (case-insensitive); 404 when there is none                                                                                                                                                                                                                                                               |
| PUT    | `/api/campaign/cards?name=`                         | Save the body as a card: `name` is the card it replaces (its old name when renaming), left out for a new card; returns the card as saved; 400 on an invalid card (with `details`), 404 when `name` is not a card, 409 when another card has the new name or would share its file                                          |
| DELETE | `/api/campaign/cards?name=`                         | Delete a card's file; 204, or 404 when there is none                                                                                                                                                                                                                                                                      |
| GET    | `/api/campaign/party`                               | The party: `{ level, members }` from `data.json`'s `party`, or `{ level: 1, members: [] }` (see Party)                                                                                                                                                                                                                    |
| PUT    | `/api/campaign/party`                               | Replace the party with the body; returns it as saved; 400 on an invalid party (with `details`), 409 when two characters share a name, 500 when `data.json` cannot be read                                                                                                                                                 |
| GET    | `/api/audio/appearance`                             | Config's `audio` section: the music preview backgrounds per type and theme mode, and a brightness percent per music category (see [sound.md](sound.md)'s Preview backgrounds)                                                                                                                                             |
| GET    | `/api/image-generation/status`                      | `{ reachable, url, message? }`: whether AnyTale answers at `imageGeneration.url`                                                                                                                                                                                                                                          |
| GET    | `/api/image-generation/workflows`                   | `[{ name, media, orientation, optionalPrompt, extraInputs }]`: AnyTale's visible text-to-image workflows (`media: "image"`), then its text-to-audio ones (`media: "audio"`); 503 when AnyTale is unreachable                                                                                                              |
| GET    | `/api/image-generation/jobs`                        | The generation jobs, newest first (see Image generation)                                                                                                                                                                                                                                                                  |
| POST   | `/api/image-generation/jobs`                        | Start a generation from `{ workflow, prompt, name?, seed?, inputs?, subtype?, context? }`; returns the job with 201; 400 on an unknown workflow, an empty prompt, an unknown input, a music workflow without a music type as `subtype`, or an image workflow with one                                                     |
| GET    | `/api/image-generation/events`                      | A Server-Sent Events stream of the whole job list: on connect and after every change, with a `: ping` comment every 25 seconds                                                                                                                                                                                            |
| GET    | `/api/image-generation/jobs/:id/image`              | A finished image job's image, from the staging folder; 409 before it is done, 404 for a music job                                                                                                                                                                                                                         |
| GET    | `/api/image-generation/jobs/:id/audio`              | A finished music job's track, from the staging folder; 409 before it is done, 404 for an image job                                                                                                                                                                                                                        |
| POST   | `/api/image-generation/jobs/:id/cancel`             | Stop a starting or running job (AnyTale is told too); 409 once it has ended                                                                                                                                                                                                                                               |
| POST   | `/api/image-generation/jobs/:id/keep`               | Import a finished image into the image library with `{ label, subtype, tags, fileName? }`, returning `{ image, context }`, or a finished track into the sound library with `{ label, type, tags, fileName? }`, returning `{ track, context }`; 201, and the job is cleared                                                |
| DELETE | `/api/image-generation/jobs/:id`                    | Discard a result, or clear a failed or cancelled job; 409 while it runs                                                                                                                                                                                                                                                   |
| POST   | `/api/helpers/names`                                | `{ names: [{ name, meaning, description }] }` for `{ kind, prompt, count? }`; 400 on an unknown kind or empty prompt, 502 when the model's answers are unusable after two retries, 503 when the model is unreachable                                                                                                      |
| GET    | `/api/backup/status`                                | `{ path, last }`: the backup folder and the last nightly backup's `{ startedAt, finishedAt, ok, snapshot, error }`, or `null` before the first (see [backups.md](backups.md))                                                                                                                                             |

Feature domains add their endpoints here as they land.

## Backups

Nightly restic backups of the campaigns, GM data and config are set in the `backup` block of `server/config.json` and run by `scripts/backup.mjs` from a systemd user timer. [backups.md](backups.md) covers the settings, installing the timer and restoring.

## Player display

The player display's state is GM data's `display` property, so it comes back after a restart. `server/features/player-display/` validates updates against the GM data schema, refuses slot paths that leave `images/`, saves through the GM data service and tells every subscriber; the events route subscribes each open stream and unsubscribes it when the browser closes it. The player screen (`/player`) and the GM's Player display column follow the stream.

## Combat

Combat is GM data's `combat` property, beside the player display, so a fight survives a reload and a restart. GM data belongs to the server, not the campaign, so a fight stays when the GM switches campaigns. `server/features/combat/` fills defaults, validates against the GM data schema, refuses repeated entry ids and a turn past the last entry, saves through the GM data service and tells every subscriber. The turn order the players see is `turnOrder()` from `public/js/shared/combat-format.mjs`, so it carries no HP, notes or uses; its stream skips states that look the same to the players. [combat.md](combat.md) describes the entries and turns.

## Image library

The `images` domain (`server/features/images/`) keeps each image's details in the `images` list of the campaign's `data.json`, where the old DM tools app kept them:

```json
{
  "label": "Zekie",
  "path": "portrait-zekie.png",
  "tags": ["portrait"],
  "subtype": "portrait"
}
```

- `path` is relative to `images/`. Only the `images` list is rewritten; every other key in `data.json` and every other field of an entry is kept, and so is the file's indentation. An unreadable `data.json` is never replaced.
- Subtypes are location, portrait, item and map (`public/js/shared/image-subtypes.mjs`). An image with no stored subtype gets one from a tag that names one, else from the first word of its file name (`npc-`, `character-` and `pc-` mean portrait, `battlemap-` means map).
- An image with no entry is still listed, with a label from its file name.
- **Prompt:** an entry may hold the `prompt` it was generated from. Keep in Image generation stores the job's prompt; a details save that leaves `prompt` out keeps the stored one. Listed entries carry `prompt` (`''` when none). The sound library does the same for tracks.
- Uploads take the raw image as the request body, so no multipart library is needed. The file name is the slug of the uploaded name, with `-2`, `-3`… added when it is taken.

## Sound library

The `sound` domain (`server/features/sound/`) keeps track details where the old DM tools app kept them in the campaign's `data.json`: music in `bgms` and ambient loops in `ambiences`, each `{ label, path }`. Music entries may also hold a music `type` and `tags`:

```json
{
  "label": "En Garde or Die",
  "path": "audio/bgm-engarde-or-die.mp3",
  "type": "combat",
  "tags": ["duel"]
}
```

- Old entries' paths start with `audio/`; new ones are relative to `audio/`. Both are read. Only the `bgms` list is rewritten; every other key and entry field is kept, and so is the file's indentation. An unreadable `data.json` is never replaced (it shares `server/features/campaign/data-file.mjs` with the image library).
- Music types are exploration, combat, boss, town, tension and calm (`public/js/shared/music-types.mjs`). A track with no stored type gets one from a tag that names one, else from any word of its file name.
- A file with no entry is still listed as music, labelled from its file name without `bgm`, `music` or `ost`.
- Uploads take the raw audio as the request body and are recorded in `bgms`, or in `ambiences` with `kind=ambience`.
- **Brews** (`ambient-brews`): an `ambiences` entry is a brew, one looping ambient sound, with a `label` and optional `tags`. Saving details with `kind` moves a track between `bgms` and `ambiences` and keeps the entry's other fields (a brew has no `type`). Without `kind`, a track stays in its list.

## Reference cards

Each card is one file, `cards/<slug of its name>.json` in the campaign, in the rules library's creature format; [cards.md](cards.md) describes it. A card is named by its `name`, matched case-insensitively. A save (`server/features/cards/sanitizer.mjs`) trims the name and traits, drops empty optional text, sets `id` (`card/<slug>`) and `kind` (`creature`), and checks the card against the rules entry schema. Saves are queued and written atomically; a rename writes the new file and removes the old one. `data.json`'s old `cards` list is not read.

## Rules library

The PF2e rules imported from Foundry VTT live in their own folder (`rules.rulesRoot`, `rules` by default), outside every campaign. [rules.md](rules.md) describes the import, the format and the `/api/rules` routes.

## Party

The party lives in `data.json`'s `party`: a `level` (1 to 20) and `members`, each with `name`, `class`, `maxHp`, `ac`, `perception`, `fort`, `ref`, `will` and `card` (a reference card's name); [party.md](party.md) describes it. A save validates against `server/resource/schemas/party.schema.json`, turns numeric strings into numbers and blanks into `null`, trims the names and refuses a name used twice (case ignored). Member fields the schema does not know are kept, and so is every other key of `data.json`.

## Image generation

Images are made by [AnyTale](https://codeberg.org/sylvancircle/anytale) (formerly YAAIIC), which runs ComfyUI on a machine with a graphics card. DM Tools never generates an image itself; the server relays requests, so the browser never talks to AnyTale and the Raspberry Pi review server does no image work. Its address is in `config.json`:

```json
"imageGeneration": { "url": "http://localhost:3000", "timeoutMs": 30000 }
```

`timeoutMs` limits each AnyTale request; a generation itself may take as long as it needs, as long as AnyTale keeps sending progress (10 minutes of silence counts as lost).

- **Calls** (`server/features/image-generation/anytale-client.mjs`): `GET /workflows`, `POST /generate/silent/async` (silent: AnyTale keeps the file but does not add it to its own gallery), `GET /events?channels=progress:<taskId>` (Server-Sent Events of `{ channel, event, data }` frames with the events `progress`, `complete`, `error-event` and `cancelled`; an older AnyTale's `GET /progress/:taskId` is used when `/events` answers 404), `POST /generate/cancel` and `GET /media/<file>`. They follow AnyTale's main branch of December 8, 2026; a change in AnyTale's API is fixed in that one file. AnyTale answers `503 services-not-ready` while its own services start, which shows as a failed generation that says to try again in a moment.
- **Workflows offered** are AnyTale's visible `image` workflows that need no input image. Their `imageFormat` input is always `png`, so the browser can show the result; other extra inputs (select, number, checkbox, text) are passed on after a check against the workflow.
- **Music:** AnyTale's visible `audio` workflows that need no input image or audio are offered too, after the image ones, each with `media: "audio"`. A music job needs a music type as its `subtype` (or `brew` for an ambient loop, which Keep records as a brew in `ambiences`), fetches AnyTale's `result.audioUrl` instead of `imageUrl`, is served from `/jobs/:id/audio`, and Keep puts the track in the sound library (`audio/` and `data.json`'s `bgms`) with its label, type and tags.
- **Jobs** have a `status` (`starting`, `running`, `done`, `failed`, `cancelled`), `progress` (0 to 100) and `step` from AnyTale, the request (`workflow`, `prompt`, `name`, `inputs`, `subtype`), an optional `context` the client attaches (the Generate image helper's source document), `media` (`image` or `audio`), and for a finished job `imageUrl` (or `audioUrl` for music) and AnyTale's `caption` (`name`, `description`) when its workflow writes them.
- **Staging:** a finished image is saved as `server/database/generated/<id>.<ext>` with `<id>.json` beside it, outside the campaign, so the campaign only holds images the GM kept, and results come back after a restart. Running jobs are not kept over a restart.
- **Keep** imports through the image library's upload, so the file name is the slug of the label (or `fileName`), never replaces a file, and the details are written to `data.json`.

## Language model

Name helpers ask a local [Ollama](https://ollama.com) server through `server/features/llm/ollama.mjs`. Its address and model are in `config.json`:

```json
"llm": { "url": "http://localhost:11434", "model": "llama3.2", "timeoutMs": 300000 }
```

Missing settings take these defaults, so an older `config.json` keeps working. The five-minute limit is for a small computer such as a Raspberry Pi, where llama3.2 writes about 5 tokens a second. The names service (`server/features/names/`) asks for 5 names unless the request gives a `count`. It adds the campaign's name and description to the prompt, asks for JSON, repairs an answer that was cut off and retries twice before giving up. Name kinds are person, place, tavern, faction and item.

### Switching AnyTale between computers

AnyTale can run on more than one computer. Name them in `anytale.hosts`, and `anytale.host` picks the one in use:

```json
"anytale": {
  "host": "Ultron",
  "hosts": {
    "Ultron": "http://192.168.0.69:3000",
    "Vision": "http://192.168.0.68:3000"
  }
}
```

- Image generation and AnyTale's language model both go to the chosen host, so its address replaces `imageGeneration.url` and `textGeneration.url`. Their other settings (model, time limits) still apply. With no `hosts`, those two addresses are used as before.
- `server/features/anytale/hosts.mjs` holds one pair of clients per host and passes each call to the chosen one. `GET /api/anytale/hosts` lists them with the one in use; `PUT /api/anytale/host` `{ name }` switches, writes the choice back into `config.json` (only `anytale.host` changes) and lets the language model fallback try AnyTale again at once. A switch while an image is generating is refused (409), since that generation would be lost.
- Settings has an **Image generation** section with the host select ("AnyTale host (images and names)") and Reconnect; switching reconnects the Image Generation column.

### AnyTale's language model first

With `textGeneration.enabled`, name helpers ask the bigger model that AnyTale serves (llama.cpp behind AnyTale) and use the Ollama model above only when AnyTale does not answer:

```json
"textGeneration": {
  "enabled": true,
  "url": "http://192.168.0.69:3000",
  "model": "mradermacher/Huihui-gemma-4-E4B-it-abliterated-GGUF:Q4_K_M",
  "timeoutMs": 120000,
  "connectTimeoutMs": 5000
}
```

- `server/features/llm/anytale.mjs` checks AnyTale's `GET /api/llm/models` within `connectTimeoutMs` and picks the listed model that `model` names: an exact name, or the shortest one holding every word of it, so `owner/model-GGUF:Q4_K_M` also finds `model-Q4_K_M`. The matched name is reused for ten minutes. It then asks `POST /api/chat` (`stream: false`, `thinking: false`), allowing `timeoutMs` for the answer.
- `server/features/llm/fallback.mjs` tries the clients in order. A client that cannot be reached, is still starting (`503 services-not-ready`), lacks the model or fails on its side (5xx) is skipped for a minute, so a switched-off computer costs one short wait, not one per request. A refused request (4xx) or an unreadable answer is passed on as an error.
- It is off by default, so a DM Tools without AnyTale behaves as before.

Tests use the stand-in server in `server/test/mocks/ollama.mjs`, which answers `/api/generate` from a script, and a small AnyTale stand-in in `server/features/llm/anytale.test.mjs`.
