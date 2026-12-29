---
version: 1
id: 'heading-links'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T10:02:52Z'
modified: '2026-12-29T10:02:52Z'
completedAt: null
labels: ['story']
attachments: []
order: 'h0Zu'
metadata:
  feature: 'fast-follow'
---

# Links to Headings

## Goal

A document can link to one of its own headings (`[Setup & Installation](#setup--installation)`) or to a heading in another document (`[Installation Guide](./setup.md#setup--installation)`). Clicking the link opens the document as document links do today and scrolls to that heading. A heading that is not there opens or keeps the document where it is and says so.

## Tasks

### Phase 1 — Heading slugs, links and scrolling

- [x] Complete initial implementation
  - `public/js/app-ui/documents/heading-links.mjs` (new): `headingSlug(text)` (GitHub's rule: lower case, punctuation dropped, each space a hyphen, letters and digits of any script plus `-` and `_` kept), `headingText(token)` (a heading token's plain text, a link's text rather than its address), `linkHeading(href)` (the decoded slug after `#`, or null), `headingSlugs(root)` (the headings under an element in order, a repeat numbered `-1`, `-2` as GitHub does), the `headingRequest` store with `requestHeading(path, slug)`, and `useHeadingScroll(path, bodyRef, text, onMissing)`
  - `public/js/app-ui/documents/document-renderers.mjs` `documentRenderers`: headings carry `data-heading-slug`; a link whose href starts with `#` (and `fromPath` is set) is a heading link in the same document, drawn as a link that calls `requestHeading(fromPath, slug)`; a document link with `#slug` opens the document as before, then calls `requestHeading(path, slug)`; a link that does not resolve but starts with `docs/` (after any `./`) is tried again from the campaign `docs/` folder
  - `public/js/app-ui/workspace/workspace-link.mjs` `WorkspaceLink`: an optional `afterView` prop, called after `links.viewTarget`
  - `public/js/app-ui/documents/document-view.mjs` `FormattedDocument`: `useHeadingScroll` on its `data-document-body` element; a missing heading calls `state.notify` ("No heading #slug in <title>.")
  - Tests: `public/js/app-ui/documents/heading-links.test.mjs` (slugs for "Setup & Installation", punctuation, Unicode, markdown in a heading, repeats numbered, `linkHeading` decoding); `public/js/app-ui/documents/document-view.test.mjs` (a same-document heading link scrolls to its heading, a link to another document's heading opens it and scrolls there, `docs/`-prefixed links resolve, a missing heading notifies and does not scroll)
  - Docs: `docs/documents.md` (Links)

## Implementation Details

- From Alex: "Allow documents to link to a heading or another document's heading, via the format in this example" — `[Setup & Installation](#setup--installation)` in the same document, and `[Installation Guide](./docs/setup.md#setup--installation)` for another.
- **How `./docs/setup.md` maps onto GMTools.** Campaign documents live in the campaign's `docs/` folder, and a document link is relative to the linking document (or to `docs/` when it starts with `/`), as before. Taken literally, `./docs/setup.md` from a top-level document names `docs/docs/setup.md`. When that document does not exist and the link starts with `docs/`, the rest is read from the campaign `docs/` folder, so `./docs/setup.md` and `docs/setup.md` both find `setup.md`, while `./setup.md` and `/setup.md` keep working.
- **Repeated headings** are numbered when the link is followed, from the headings as drawn in order, so the renderer stays stateless.
- **The slug rule, confirmed by Alex (2026-12-29, quoting Gemini):** "1. Convert the heading text to all lowercase. 2. Replace spaces with hyphens (-). 3. Remove all punctuation and special characters (except hyphens and underscores)". That is GitHub's rule as built: each space stays its own hyphen, so "Setup & Installation" is `setup--installation`, and repeats get `-1`, `-2`.
