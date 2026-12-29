---
version: 1
id: 'backslash-escapes'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T11:15:17Z'
modified: '2026-12-29T11:15:17Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'h0Zzzz'
metadata:
  feature: 'fast-follow'
---

# Backslash Escapes in the Document View

## Goal

A backslash before a punctuation character shows that character as itself in the formatted view: `\*not italic\*` reads as \*not italic\*, and `\*\*` as \*\*. The backslashes stay in the document's markdown.

## Tasks

### Phase 1 — Render escapes

- [x] Complete initial implementation
  - `public/js/custom-ui/layout/markdown/renderers.mjs` `defaultRenderers`: a new `escape` arm that renders the token's `text` (the character without its backslash). This is an additive change to custom-ui: an arm for a token type that had none
  - Test in `public/js/custom-ui/layout/markdown/markdown.test.mjs`: `\*not italic\*` renders "\*not italic\*" with no `<em>` and no backslash; `\*\*` renders "\*\*"
  - Test in `public/js/app-ui/documents/document-editing.test.mjs`: in a document, `\[Keep\](keep.md)` shows as text, not a link; `\# Not a heading` is a paragraph, not a heading; `\- not a list` is not a list; a heading with an escape (`## Rooms \& Halls`) gets the slug `rooms--halls`; editing a paragraph in place shows and saves the backslashes unchanged
  - `docs/documents.md`: say escapes render as the character

## Implementation Details

- Alex, 2026-12-29: "document markdown viewer currently doesn't process backslash escaped characters: Backslash escape. Type \* to render a single *. For example, \*not italic\* renders as _not italic_. For double asterisks, escape both (\*\*)."
- **Cause:** marked's lexer already reads CommonMark escapes. It turns `\*` into an `escape` token whose `text` is `*`, and it does not start emphasis, links, headings or lists from escaped characters. But custom-ui's `Markdown` has no `escape` arm, and a token type with no arm falls back to its `raw` text, so `\*` showed with its backslash.
- The document's text is never rewritten: escapes are only read when it is drawn, so editing keeps the backslashes.
