# Image Generation

Completed 2026-12-16 · branch `image-generation` (PR #10, merged 2026-12-14; archived on `ui-adjustments`)

## Goal

The GM generates images for the campaign without leaving DM Tools. A generation column sends a prompt to AnyTale, shows the progress and the result, and keeps the images the GM accepts by importing each one into the campaign's image library with a label, subtype and tags. A "Generate image…" writing helper starts from the text being edited and puts the kept image back into that document. Name helpers use AnyTale's language model, with the local Ollama model as a fallback.

## What shipped

- **Story** — Image Generation Server: AnyTale client, job store with progress events, results staged outside the campaign until kept or discarded, and the `/api/image-generation/*` routes.
- **Story** — Image Generation Column: workflow choice, prompt (Ctrl+Enter), extra inputs, progress, and Keep / Discard / Cancel per result.
- **Story** — Generate Image From a Document: the "Generate image…" helper opened the column with the selection as prompt and the document type as subtype, and put the kept image back into the document.
- **Story** — AnyTale Text Model With Local Backup: name helpers asked AnyTale's chat model first and fell back to Ollama when AnyTale did not answer.
- **Ticket** — Release 3 Review Round: the modal and no-pill rules, `ResultList`, `ErrorPanel`, a reworked results layout, Keep opening the details modal, an AnyTale host switch in Settings, one-step uploads, dragging images into documents, and plain code blocks.

## Notable decisions

### AnyTale

- **The server talks to AnyTale, never the browser**: no cross-origin trouble, the address lives in `server/config.json`, and keeping an image is one server step that copies the file into `images/`. Every AnyTale image call sits in `server/features/image-generation/anytale-client.mjs`, so an API change is a one-file fix.
- **Only `image` workflows that need no input image** are offered. Results wait in `server/database/generated/` until kept, so the campaign folder only ever holds accepted images and a restart loses nothing.
- **Language model**: a short model-list check (5 s) runs before each chat request, because a switched-off machine drops connections rather than refusing them. A client that did not answer is skipped for a minute (`server/features/llm/fallback.mjs`).
- **Host switch**: `anytale.host` / `anytale.hosts` switch image generation and the language model together between Ultron and Vision, from Settings.

### Lasting UI rules (Alex, Release 3 review)

- Every new floating panel or dialog is a modal; no pills anywhere in the editor; clickable result lists use `ResultList`; errors use `ErrorPanel` (custom-ui `FormStatusPanel` with `role="alert"`).
- One drop-area look everywhere: the 2px dashed highlight outline from `workspace/drop-area.mjs`.

### Placement

- A kept image goes into its source document when the details modal closes, so the alt text uses the label the GM settled on: at the cursor if that editor is open, otherwise as a new last paragraph.

## Deferred / descoped

- The column and its routes keep their `image-generation` names even after the UI became Generate Media (see the `ui-adjustments` summary).
