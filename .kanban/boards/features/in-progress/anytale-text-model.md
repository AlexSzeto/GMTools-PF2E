---
version: 1
id: 'anytale-text-model'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T02:30:00Z'
modified: '2026-12-15T02:30:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'c4'
metadata:
  feature: 'image-generation'
---

# AnyTale Text Model With Local Backup

## Goal

Name helpers use the bigger language model AnyTale serves on another computer, and fall back to the local Ollama model when that computer does not answer, so the helpers keep working when AnyTale is off.

## Tasks

### Phase 1 — Client, fallback and config

- [x] Complete initial implementation
  - Add `textGeneration: { enabled, url, model, timeoutMs, connectTimeoutMs }` to `server/resource/schemas/config.schema.json` and `server/config.default.json` (off by default; model `mradermacher/Huihui-gemma-4-E4B-it-abliterated-GGUF:Q4_K_M`, Alex 2026-12-15 (first the heretic gemma-4-E4B, which Ultron doesn't have), 120 s per answer, 5 s for the model list check)
  - `server/features/llm/anytale.mjs`: match the configured model name against `GET /api/llm/models`, ask `POST /api/chat`; unreachable, still starting, missing model or a 5xx answer throw `LlmUnavailableError`
  - `server/features/llm/fallback.mjs`: try clients in order, skip one that did not answer for a minute
  - `server/server.mjs`: AnyTale first and Ollama second when `textGeneration.enabled`, Ollama alone otherwise
  - Tests for the model match, the client against a stand-in AnyTale, and the fallback order and cooldown
  - Update `docs/server.md`

## Implementation Details

- **Why a model list check first:** a switched-off computer drops the connection rather than refusing it, so a request would wait for its whole time limit. The short list check notices it in 5 seconds, and the fallback then skips AnyTale for a minute.
- **JSON answers:** AnyTale's chat has no JSON mode, so a `json` request adds a system line asking for JSON only; the names service already repairs and retries answers.
