---
version: 1
id: 'fast-follow'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-29T08:47:01Z'
modified: '2026-12-29T08:47:01Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'h0'
---

# Fast Follow

## Goal

Fixes and small changes found once Release 6 and the live Drakonis campaign are in use, shipped together on one branch, one PR and one review server, as a release is.

## Stories

- [ ] `backslash-escapes.md` — Backslash Escapes in the Document View
- [ ] `closing-column-keeps-scroll.md` — Closing a Column Keeps the Others' Scroll
- [ ] `drag-document-blocks.md` — Drag Document Blocks
- [ ] `heading-links.md` — Links to Headings
- [ ] `helpers-prefill-selection.md` — Helpers Start from the Selected Text
- [ ] `image-details-preview-click-views.md` — Clicking the Image Details Preview Views It Full Size
- [ ] `panel-title-follows-heading.md` — Panel Title Follows the Top Heading
- [ ] `remove-tavern-names.md` — Remove Tavern Names
- [ ] `search-all-documents.md` — Search All Documents
- [ ] `text-model-setting.md` — Text Model in Settings

## Tickets

- [ ] `delete-image-details-keeps-image.md` — Delete Image Details Keeps the Image
- [ ] `delete-track-details-keeps-track.md` — Delete Track Details Keeps the Track

## Notes

- From Alex: "Let Jarvis open up a new feature card for fast follow tickets, starting with this one: confirming the Delete Image Details action currently doesn't do anything - the image isn't removed from the results list at all, and the image comes back after a new filter search so it isn't a caching issue either."
- The live campaign is The World of Drakonis on 3290. A review copy tests against a copy of it; deletes are never tried on 3290.
- From Alex, on whether audio should work the same way: "Yes, same for audio"
- From Alex: "Small polish: clicking on the the preview image in the image Edit Details modal should trigger its "View Full Size" action."
- From Alex: "Both servers should have the model mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M. Allow the model to be selectable in the Settings section - once an AnyTale server is connected, there should be an endpoint for fetching the current server's text generation LLM list."
- From Alex: "Allow documents to link to a heading or another document's heading, via the format in this example" (same document: `[Setup & Installation](#setup--installation)`; another: `[Installation Guide](./docs/setup.md#setup--installation)`).
- From Alex, on heading slugs (quoting Gemini): lower case, spaces to hyphens, all punctuation and special characters removed except hyphens and underscores.
- From Alex: "When a context action starts for a document's edit text (insert image/audio, link to document/rule/homebrew), the corresponding modal should prefill its search/filter field with the currently selected text, as they already do for text generation requests." and "Delete the generate tavern name action (it is too specific)."
