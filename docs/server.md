# Server API

| Method | Path                                    | Response                                                                                                                                                                                                                   |
| ------ | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/status`                               | `{ ok: true, uptime }` — health/readiness                                                                                                                                                                                  |
| GET    | `/api/gm-data`                          | The GM data object (`{ campaign, version, layout, favorites }`)                                                                                                                                                            |
| GET    | `/api/gm-data/layout`                   | The saved workspace layout `{ columns, panels }`                                                                                                                                                                           |
| PUT    | `/api/gm-data/layout`                   | Replace the saved layout; 400 when it does not match the schema                                                                                                                                                            |
| GET    | `/api/gm-data/favorites`                | The GM's favorite document paths, `[]` at first                                                                                                                                                                            |
| PUT    | `/api/gm-data/favorites`                | Replace the favorites with an array of unique paths; 400 otherwise                                                                                                                                                         |
| GET    | `/api/campaign`                         | `{ id, name, description }` from the campaign folder's `data.json`                                                                                                                                                         |
| GET    | `/api/campaign/documents`               | `[{ path, label, type, aliases }]` — every `.md` under `docs/`, recursive, sorted by label; `type` and `aliases` come from front matter                                                                                    |
| GET    | `/api/campaign/documents/search?q=`     | `[{ path, label, type, aliases, match, excerpt }]`: documents with every word in the label, an alias or the text; `match` is `label`, `alias` or `text`, in that order, then by label; 20 at most; `[]` for an empty query |
| GET    | `/api/campaign/documents/content?path=` | The document's raw markdown; 400 outside the campaign, 404 if missing                                                                                                                                                      |
| PUT    | `/api/campaign/documents/content?path=` | Overwrite an existing document with a `text/markdown` body or `{ text }`; returns its details                                                                                                                              |
| POST   | `/api/campaign/documents`               | Create `docs/<folder>/<slug>.md` from `{ title, folder?, type? }` (a type is written as front matter); 409 if it exists, 400 on an empty title or outside folder                                                           |
| GET    | `/api/campaign/documents/info?path=`    | `{ path, label, type, aliases, size, modified }` of one document; 400 outside the campaign, 404 if missing                                                                                                                 |
| GET    | `/api/campaign/location`                | `{ id, campaignsRoot, folder }`: where the loaded campaign lives on disk                                                                                                                                                   |
| GET    | `/api/campaign/images`                  | `[{ path, name }]`: every image under `images/` (png, jpg, jpeg, gif, webp, svg, avif), recursive, sorted by path                                                                                                          |
| GET    | `/campaign-media/<path>`                | A file from the campaign's `images/` folder                                                                                                                                                                                |
| POST   | `/api/helpers/names`                    | `{ names: [{ name, meaning, description }] }` for `{ kind, prompt, count? }`; 400 on an unknown kind or empty prompt, 502 when the model's answers are unusable after two retries, 503 when the model is unreachable       |

Feature domains add their endpoints here as they land.

## Language model

Name helpers ask a local [Ollama](https://ollama.com) server through `server/features/llm/ollama.mjs`. Its address and model are in `config.json`:

```json
"llm": { "url": "http://localhost:11434", "model": "llama3.2", "timeoutMs": 60000 }
```

Missing settings take these defaults, so an older `config.json` keeps working. The names service (`server/features/names/`) adds the campaign's name and description to the prompt, asks for JSON, repairs an answer that was cut off and retries twice before giving up. Name kinds are person, place, tavern, faction and item.

Tests use the stand-in server in `server/test/mocks/ollama.mjs`, which answers `/api/generate` from a script.
