# Server API

| Method | Path                                    | Response                                                                                                              |
| ------ | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| GET    | `/status`                               | `{ ok: true, uptime }` — health/readiness                                                                             |
| GET    | `/api/gm-data`                          | The GM data object (`{ campaign, version }`)                                                                          |
| GET    | `/api/gm-data/layout`                   | The saved workspace layout `{ columns, panels }`                                                                      |
| PUT    | `/api/gm-data/layout`                   | Replace the saved layout; 400 when it does not match the schema                                                       |
| GET    | `/api/campaign`                         | `{ id, name, description }` from the campaign folder's `data.json`                                                    |
| GET    | `/api/campaign/documents`               | `[{ path, label }]` — every `.md` under `docs/`, recursive, sorted by label                                           |
| GET    | `/api/campaign/documents/content?path=` | The document's raw markdown; 400 outside the campaign, 404 if missing                                                 |
| PUT    | `/api/campaign/documents/content?path=` | Overwrite an existing document with a `text/markdown` body or `{ text }`; returns its details                         |
| POST   | `/api/campaign/documents`               | Create `docs/<folder>/<slug>.md` from `{ title, folder? }`; 409 if it exists, 400 on an empty title or outside folder |
| GET    | `/api/campaign/documents/info?path=`    | `{ path, label, size, modified }` of one document; 400 outside the campaign, 404 if missing                           |
| GET    | `/api/campaign/location`                | `{ id, campaignsRoot, folder }`: where the loaded campaign lives on disk                                              |
| GET    | `/campaign-media/<path>`                | A file from the campaign's `images/` folder                                                                           |

Feature domains add their endpoints here as they land.
