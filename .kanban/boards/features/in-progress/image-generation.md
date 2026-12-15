---
version: 1
id: 'image-generation'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T00:45:00Z'
modified: '2026-12-15T00:45:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'c0'
---

# Image Generation

## Goal

The GM generates images for the campaign without leaving DM Tools. An Image Generation column sends a prompt to AnyTale (formerly YAAIIC), shows the progress and the result, and keeps the images the GM accepts: the server imports each one into the campaign's image library with a label, subtype and tags. A "Generate image…" writing helper starts from the text being edited and puts the kept image back into that document.

## Stories

- [ ] `generation-server.md` — Image Generation Server
- [ ] `generation-column.md` — Image Generation Column
- [ ] `generate-image-helper.md` — Generate Image From a Document
- [ ] `anytale-text-model.md` — AnyTale Text Model With Local Backup

## Tickets

- [ ] `release-3-review-round.md` — Release 3 Review Round

## Notes

- Release 3, feature 7 of the release plan. Alex asked for the release to be built the same way as Releases 1 and 2 (2026-12-14), so open questions take the recommended option.
- **A column, not a full-sized panel.** The plan says a full-sized panel, but Alex's Release 2 review turned the Images and Player display panels into columns. A column sits beside the document being written and the Images column.
- **The server talks to AnyTale.** The browser never calls AnyTale: no cross-origin trouble, the address lives in `server/config.json` (`imageGeneration.url`), and accepting an image is one server step that copies the file into `images/` and writes its details.
- **AnyTale's API** follows AnyTale's main branch of December 8, 2026, read from a clone on Jarvis (`/mnt/ai/AnyTale`), because Codeberg, where AnyTale now lives, is unreachable from cloud sessions. Every AnyTale image call sits in `server/features/image-generation/anytale-client.mjs`, so a changed API is a one-file fix. Calls used: `GET /workflows`, `POST /generate/silent/async` (silent: AnyTale does not add the image to its own gallery), `GET /events?channels=progress:<taskId>` (with the older `GET /progress/:taskId` as a fallback), `POST /generate/cancel`, and `GET /media/<file>`.
- **AnyTale runs on Ultron (192.168.0.69:3000)** since 2026-12-15, before that on Vision (192.168.0.68), and may be off. Every feature fails gracefully: the column says AnyTale is unreachable, and name helpers fall back to the local Ollama model (Alex, 2026-12-15).
- **Workflows offered:** AnyTale's visible workflows of type `image` that need no input image. Video, audio, inpaint and image-edit workflows are left out.
- **Results wait outside the campaign.** A finished image is kept in `server/database/generated/` until the GM keeps or discards it, so the campaign folder only ever holds accepted images, and a server restart does not lose a result.
- **The Raspberry Pi review server** does no image work itself; it only relays requests to the machine that runs AnyTale.
