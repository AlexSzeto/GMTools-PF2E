# Text Generation Helpers

Completed 2026-12-11 · branch `text-generation-helpers`

## Goal

While writing a document, the GM calls up a helper with a shortcut key combo or by right-clicking. Name helpers generate different types of names (people, places, taverns, factions, items and so on) from a short prompt, and the chosen name is inserted at the cursor.

## What shipped

- **Story** — Name Generation Service: added the Ollama client and `llm` settings, the names service with campaign-aware prompts, answer repair and retries, `POST /api/helpers/names`, a stand-in Ollama for tests, and `GET /api/campaign/images`.
- **Story** — Writing Helpers: added the helper registry and editor targets, the helper list on Ctrl+Space or a right-click in an editor, one name helper per kind with Insert and Copy, the Name generator menu panel and the Insert image helper.

## Notable decisions

### Server

- **Language model**: a local Ollama through the server, as the old tool used, rather than AnyTale's endpoint, which not every machine can reach. `config.json` gains `llm.url`, `llm.model` and `llm.timeoutMs` with schema defaults (`http://localhost:11434`, `llama3.2`, 60 seconds), so an older config keeps working.
- **Answers** are requested as JSON (`format: 'json'`) and still repaired: think blocks and code fences are stripped, an array cut off mid-way is closed, entries without a name and duplicates are dropped. Unusable answers are retried twice, then the request fails with a 502; an unreachable model or a missing model is a 503 with a message that names the address.
- **Prompts** keep the old tool's shape (name, meaning, description) and add the kind of name and the campaign's name and description.

### Client

- **Helpers live in editors**, where the cursor is known: Ctrl+Space or a right-click inside a snippet editor or the whole-document editor. The helper list is the workspace context menu.
- **Editor targets and holds**: each editor registers under an id; a helper records the editor it came from and holds it, so a snippet editor stays open while focus is in the helper's panel. When the helper closes without inserting, focus goes back to the editor, or the snippet finishes if the GM moved on.
- **Name kinds** are person, place, tavern, faction and item, as chips in one Names panel; each kind also has its own entry in the helper list.
- **Name generator** in the top menu is the same panel without an editor, so it copies to the clipboard like the old page.
- **Insert image** inserts `![Title](path)` with the title from the file name and URL-encoded path segments, so the formatted view renders it.

## Deferred / descoped

- Description helpers (rooms, NPC appearance, read-aloud text) stay in a later release, as Alex decided on 2026-10-11.
- No real language model or browser was available in the build environment: the Ollama calls were tested against the stand-in server and the panels in happy-dom, so both need a try on a machine running Ollama.
