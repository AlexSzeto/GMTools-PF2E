# Server API

| Method | Path                                    | Response                                                                                                                                                                                                                   |
| ------ | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/status`                               | `{ ok: true, uptime }` — health/readiness                                                                                                                                                                                  |
| GET    | `/api/gm-data`                          | The GM data object (`{ campaign, version, layout, favorites, display }`)                                                                                                                                                   |
| GET    | `/api/gm-data/layout`                   | The saved workspace layout `{ columns, panels, widths }` (`widths` is optional: each column's last width by column id)                                                                                                     |
| PUT    | `/api/gm-data/layout`                   | Replace the saved layout; 400 when it does not match the schema                                                                                                                                                            |
| GET    | `/api/gm-data/favorites`                | The GM's favorite document paths, `[]` at first                                                                                                                                                                            |
| PUT    | `/api/gm-data/favorites`                | Replace the favorites with an array of unique paths; 400 otherwise                                                                                                                                                         |
| GET    | `/api/player-display`                   | The player display `{ background, left, right, cover }`: image paths under `images/` (`''` for an empty slot) and whether the background covers the screen                                                                 |
| PUT    | `/api/player-display`                   | Change some of those fields; returns the new state and pushes it to every event stream; 400 on unknown fields, a non-boolean cover or a path outside `images/`                                                             |
| GET    | `/api/player-display/events`            | A Server-Sent Events stream: the state on connect and after every change, as `data:` JSON, with a `: ping` comment every 25 seconds                                                                                        |
| GET    | `/api/campaign`                         | `{ id, name, description }` from the campaign folder's `data.json`                                                                                                                                                         |
| GET    | `/api/campaign/documents`               | `[{ path, label, type, aliases }]` — every `.md` under `docs/`, recursive, sorted by label; `type` and `aliases` come from front matter                                                                                    |
| GET    | `/api/campaign/documents/search?q=`     | `[{ path, label, type, aliases, match, excerpt }]`: documents with every word in the label, an alias or the text; `match` is `label`, `alias` or `text`, in that order, then by label; 20 at most; `[]` for an empty query |
| GET    | `/api/campaign/documents/content?path=` | The document's raw markdown; 400 outside the campaign, 404 if missing                                                                                                                                                      |
| PUT    | `/api/campaign/documents/content?path=` | Overwrite an existing document with a `text/markdown` body or `{ text }`; returns its details                                                                                                                              |
| POST   | `/api/campaign/documents`               | Create `docs/<folder>/<slug>.md` from `{ title, folder?, type? }` (a type is written as front matter); 409 if it exists, 400 on an empty title or outside folder                                                           |
| GET    | `/api/campaign/documents/info?path=`    | `{ path, label, type, aliases, size, modified }` of one document; 400 outside the campaign, 404 if missing                                                                                                                 |
| GET    | `/api/campaign/location`                | `{ id, campaignsRoot, folder }`: where the loaded campaign lives on disk                                                                                                                                                   |
| GET    | `/api/campaign/images`                  | `[{ path, name, label, subtype, tags }]`: every image under `images/` (png, jpg, jpeg, gif, webp, svg, avif), recursive, sorted by path, with its details from `data.json` (see Image library)                             |
| PUT    | `/api/campaign/images/details?path=`    | Set an image's `{ label, subtype, tags }` in `data.json`; returns the image's entry; 400 on bad details, 404 for a missing image, 500 when `data.json` cannot be read                                                      |
| POST   | `/api/campaign/images?name=`            | Upload an image (`image/*` body, 25 MB at most) with optional `label`, `subtype` and `tags` (comma-separated) in the query; returns the new entry with 201; the file name is slugged and never replaces a file             |
| GET    | `/campaign-media/<path>`                | A file from the campaign's `images/` folder                                                                                                                                                                                |
| POST   | `/api/helpers/names`                    | `{ names: [{ name, meaning, description }] }` for `{ kind, prompt, count? }`; 400 on an unknown kind or empty prompt, 502 when the model's answers are unusable after two retries, 503 when the model is unreachable       |

Feature domains add their endpoints here as they land.

## Player display

The player display's state is GM data's `display` property, so it comes back after a restart. `server/features/player-display/` validates updates against the GM data schema, refuses slot paths that leave `images/`, saves through the GM data service and tells every subscriber; the events route subscribes each open stream and unsubscribes it when the browser closes it. The player screen (`/player`) and the GM's Player display column follow the stream.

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
- Uploads take the raw image as the request body, so no multipart library is needed. The file name is the slug of the uploaded name, with `-2`, `-3`… added when it is taken.

## Language model

Name helpers ask a local [Ollama](https://ollama.com) server through `server/features/llm/ollama.mjs`. Its address and model are in `config.json`:

```json
"llm": { "url": "http://localhost:11434", "model": "llama3.2", "timeoutMs": 300000 }
```

Missing settings take these defaults, so an older `config.json` keeps working. The five-minute limit is for a small computer such as a Raspberry Pi, where llama3.2 writes about 5 tokens a second. The names service (`server/features/names/`) asks for 5 names unless the request gives a `count`. It adds the campaign's name and description to the prompt, asks for JSON, repairs an answer that was cut off and retries twice before giving up. Name kinds are person, place, tavern, faction and item.

Tests use the stand-in server in `server/test/mocks/ollama.mjs`, which answers `/api/generate` from a script.
