---
version: 1
id: 'text-model-setting'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-29T09:41:42Z'
modified: '2026-12-29T09:41:42Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'h0Zt'
metadata:
  feature: 'fast-follow'
---

# Text Model in Settings

## Goal

The AnyTale language model that writes names is chosen in Settings, from the list the connected AnyTale host serves, instead of only by hand in `config.json`. It defaults to `mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M`. Jarvis's Ollama model stays the fallback when AnyTale does not answer or lacks the model.

## Tasks

### Phase 1 — The model list and the choice

- [x] Complete initial implementation
  - `server/features/llm/anytale.mjs`: `listModels()` asks the host's `GET /api/llm/models` (within `connectTimeoutMs`, `LlmUnavailableError` when it does not answer); the model check uses it. The default model becomes the heretic build
  - `server/features/anytale/hosts.mjs`: `textModels()` answers the current host's list with the model in use; `useTextModel(name)` takes a model the current host lists, remakes the text clients with it, writes `textGeneration.model` into `config.json` (`saveTextModelChoice`, only that key changes) and tells the listeners, so the fallback tries AnyTale again at once
  - `server/features/anytale/router.mjs`: `GET /api/anytale/text-models` → `{ host, url, enabled, model, reachable, models, message? }` (200 even when the host does not answer, with `reachable: false`); `PUT /api/anytale/text-model` `{ model }` → the same shape; 400 for no model or one the host does not list, 503 when the host does not answer
  - `public/js/app-ui/image-generation/generation-settings.mjs`: under the host select, a **Text generation model** select listing the host's models. A saved model the host does not have is still shown, marked "(not on <host>)", with a caption saying names come from the local model until one the host has is picked. When the host does not answer, a caption says so. The list loads again after a host switch and Reconnect
  - `server/config.default.json`: `textGeneration.model` is the heretic build
  - Tests: `server/features/llm/anytale.test.mjs` (`listModels`), `server/features/anytale/hosts.test.mjs` (list, choose, refuse an unlisted model, save only that key, listeners hear it, routes), `public/js/app-ui/image-generation/generation-panel.test.mjs` (Settings lists the models, picking one sends it, a missing model is marked)
  - Docs: `docs/server.md` (AnyTale's language model first, AnyTale hosts)

## Implementation Details

- From Alex: "Both servers should have the model mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M. Allow the model to be selectable in the Settings section - once an AnyTale server is connected, there should be an endpoint for fetching the current server's text generation LLM list."
- Checked 2026-12-29: Vision (192.168.0.68) lists the heretic build; **Ultron (192.168.0.69) does not** (it has `HauhauCS/Gemma-4-E2B-Uncensored-HauhauCS-Aggressive:Q2_K_P`, `HauhauCS/Gemma-4-E4B-Uncensored-HauhauCS-Aggressive:Q4_K_M` and `mradermacher/Huihui-gemma-4-E4B-it-abliterated-GGUF:Q4_K_M`).
- 3290's `config.json` still names the Huihui build with Vision selected, so its names come from Jarvis today. Once this ships, picking the heretic build in Settings fixes that on Vision.
- Decided (Alex, 2026-12-29: "once a server is chosen, the other one should be left alone, but Ollama should start on boot."): the fallback stays the chosen AnyTale host, then Jarvis; the other host is never tried. Ollama now starts on boot from the systemd user service `~/.config/systemd/user/ollama.service` (outside the repo).
