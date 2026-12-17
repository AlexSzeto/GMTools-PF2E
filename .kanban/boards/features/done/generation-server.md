---
version: 1
id: 'generation-server'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T00:45:00Z'
modified: '2026-12-17T00:43:27.225Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'image-generation'
---

# Image Generation Server

## Goal

The server lists AnyTale's image workflows, starts a generation, reports its progress, keeps the finished image until the GM decides, and imports a kept image into the campaign's image library.

## Tasks

### Phase 1 — AnyTale client, jobs and routes

- [x] Complete initial implementation
  - Add `imageGeneration: { url, timeoutMs }` to `server/resource/schemas/config.schema.json` and `server/config.default.json` (defaults `http://localhost:3000`, 30000 ms for each AnyTale request, not for the generation itself)
  - `server/features/image-generation/anytale-client.mjs`: `listWorkflows()`, `startGeneration(request)`, `followTask(taskId, onEvent)` (parses AnyTale's event stream), `cancel(taskId)`, `download(imageUrl)`; unreachable AnyTale throws `GenerationUnavailableError` (503)
  - `server/features/image-generation/service.mjs`: jobs (`id`, `status` queued/running/done/failed/cancelled, `progress`, `step`, `request`, `result`), one listener stream for all jobs, finished image saved as `server/database/generated/<id>.<ext>` with `<id>.json` beside it, results reloaded at start, `cancel`, `discard`, `keep(id, details)` through the image library's `upload`
  - `server/features/image-generation/router.mjs`: `GET /api/image-generation/status`, `GET /api/image-generation/workflows`, `GET /api/image-generation/jobs`, `POST /api/image-generation/jobs`, `GET /api/image-generation/events`, `GET /api/image-generation/jobs/:id/image`, `POST /api/image-generation/jobs/:id/cancel`, `POST /api/image-generation/jobs/:id/keep`, `DELETE /api/image-generation/jobs/:id`
  - Mount in `server/server.mjs`
  - Tests against a mock AnyTale (`server/test/mocks/anytale-mock.mjs`): workflow filtering, a full run to a stored result, an AnyTale error, cancel, keep (file in `images/`, entry in `data.json`), discard, results surviving a restart, unreachable AnyTale
  - Update `docs/server.md` and `docs/architecture.md`

## Implementation Details

- **Workflow filter:** `type === 'image'`, `inputImages` 0 or missing, not hidden (AnyTale already drops hidden ones from `/workflows`). Each workflow is sent to the client as `{ name, orientation, extraInputs }`.
- **Request:** `{ workflow, prompt, name?, seed?, inputs? }`. `inputs` holds the workflow's extra inputs (`id → value`), checked against the workflow's `extraInputs` (only known ids). The name defaults to the first words of the prompt.
- **Keep:** `{ label, subtype, tags, fileName? }`. The file name defaults to the label's slug; the image library's `upload` picks a free name and writes the details. The staged files go once the import succeeds.
- **Events** follow the player display's pattern: `GET /api/image-generation/events` sends every job on connect and each job again whenever it changes, with a heartbeat comment.
