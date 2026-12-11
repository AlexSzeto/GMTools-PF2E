---
version: 1
id: 'name-generation-service'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-11T20:09:36Z'
modified: '2026-12-11T20:11:42.847Z'
completedAt: '2026-12-11T20:11:42Z'
labels: ['story']
attachments: []
order: 'a0'
metadata:
  feature: 'text-generation-helpers'
---

# Name Generation Service

## Goal

The server asks the configured language model for names of a given kind that fit a short prompt and the current campaign, and returns them as a clean list the client can show. When the model is unreachable or answers badly, the client gets a clear error instead of a hang or a crash.

## Tasks

### Phase 1 — Language model client and names endpoint

- [x] Complete initial implementation
  - `config.json` gains `llm: { url, model, timeoutMs }` with defaults `http://localhost:11434`, `llama3.2`, 60000 (schema defaults, so old config files keep working)
  - `server/features/llm/ollama.mjs`: `createOllamaClient({ url, model, timeoutMs, fetch })` with `generate(prompt, { json })` calling `POST /api/generate` with `stream: false`; a connection failure is an `LlmUnavailableError` (503) naming the address
  - `server/features/names/service.mjs`: `NAME_KINDS` (person, place, tavern, faction, item), `buildNamePrompt({ kind, prompt, campaign, count })` including the campaign name and description, `parseNames(text)` (strips think blocks and code fences, accepts an array or `{ names: [...] }`, repairs a cut-off array, keeps entries with a string `name`, trims meaning and description), `generateNames()` with up to two retries on unusable output (then 502)
  - `POST /api/helpers/names` with `{ kind, prompt, count? }` → `{ names: [{ name, meaning, description }] }`; 400 on an unknown kind or empty prompt
  - Mock Ollama in `server/test/mocks/ollama.mjs` (an http server with scripted answers) for service and router tests
  - Tests: prompt includes campaign and kind, parsing variants, retry then success, retry exhaustion 502, unreachable 503, validation 400

### Phase 2 — Campaign image list

- [x] Complete initial implementation
  - `listImages()` in the campaign service: every file under `images/` with an image extension, as `{ path, name }` sorted by path (`name` is the file name without extension)
  - `GET /api/campaign/images` returns that list
  - Tests: nested folders, non-image files skipped, empty folder

## Implementation Details

- The old page asked Ollama from the browser with a temperature in the wrong place and no timeout; the server call puts `temperature` under `options` and aborts after `timeoutMs`.
- `format: 'json'` asks Ollama for JSON, but the parser still repairs, because smaller models stop mid-array.
