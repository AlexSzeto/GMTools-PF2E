---
version: 1
id: 'search-all-documents'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T10:18:52Z'
modified: '2026-12-29T10:46:23.765Z'
completedAt: null
labels: ['story']
attachments: []
order: 'h0ZzV'
metadata:
  feature: 'fast-follow'
---

# Search All Documents

## Goal

The GM can search the full text of every document in the campaign from one place, the way an IDE's "Search All Files…" works: type words, see every document that contains them, each with its name and a preview of the text around the match, and open a document from its result. It is opened from **Reference** in the top menu.

## Notes

- Alex, 2026-12-29: "create a new feature/story card (let Jarvis choose depending on scope) that allows the full text of all existing documents be searchable, effectively replicating a typical "Search All Files..." UI in a typical IDE, with search result item showing document names and a preview of the text surrounding the matching text. Case sensitivity, match whole words, regex search are not requirements right now, but may be added later. The search UI would be opened under the Reference section in the main menu."
- **Later, not now:** match case, match whole word and regex options. Whatever is built should leave room for them (a row of toggles beside the search field, and a matcher the server can swap).
- **Sized as a story, not a feature.** It is one user capability with one panel and one endpoint. The server already reads every document on each search and has a text-excerpt helper, so no index or new storage is needed. The new work is the result shape (several matches per document), one panel, and taking the reader to the match. Estimated at two or three phases.

## Tasks

### Phase 1 — Search Documents panel

- [x] Complete initial implementation
  - `server/features/campaign/service.mjs`: `phraseMatches(text, phrase, { perDocument, previewSize })` (exported) and the service's `searchDocumentText(phrase, { maxDocuments, perDocument })`; route `GET /api/campaign/documents/text-search?q=` in `router.mjs`. The Link to Document search route is unchanged
  - `public/js/app-ui/documents/document-search.mjs`: `DocumentSearchPanel`, `openDocumentSearch`, `searchSummary`; registered as the `document-search` column view with the **Search Documents** menu entry in `documents/index.mjs`
  - `public/js/app-ui/workspace/menu-layout.mjs`: Reference starts with **Search Documents**, then the rules search renamed **Search Rules** in the menu
  - `documents/heading-links.mjs`: `requestMatch(path, offset)`; `useHeadingScroll` takes a `findBlock` for it, scrolls the block holding the offset to the middle and marks it `data-search-hit` for 2 s (`document-view.mjs` styles it)
  - Tests: `router.test.mjs` (lines, ranges, case, offsets, phrase as typed, front matter skipped, empty phrase), `service.test.mjs` (`phraseMatches`: long-line preview, per-document cap, regex characters as text), `document-search.test.mjs` (summary wording, rows and marks, no-match caption, a line opens and scrolls to its paragraph, a document row opens without scrolling)
  - Docs: `documents.md`, `server.md`, `workspace.md`, `rules.md`

- [x] Divide the documents in the results with a rule
  - `documents/document-search.mjs`: a horizontal rule, with 8px above and below, between one document's rows and the next document's
  - Test in `document-search.test.mjs`: one rule between the two documents, none before the first
- [x] Mark a heading's paragraph when a heading link is followed
  - `documents/heading-links.mjs` `useHeadingScroll`: after scrolling to a linked heading, mark its paragraph (the snippet holding it) for 2 s, the same mark a search result gives (`data-scroll-mark`, renamed from `data-search-hit`; styled in `document-view.mjs`)
  - Test in `document-links.test.mjs`: following a heading link marks that heading's paragraph and the mark clears after 2 s

## Implementation Details

**Alex's answers, 2026-12-29** (given before the review below, which keeps the first pass as built):

- "the flow should be Open Full Text Search -> Enter search term -> Select result item -> View document containing search term, scroll view so search term is visible."
- Opens as: "Panel" — a workspace panel like the card search, not a modal.
- Menu name: "Split search into "Card Search" and "Document Search"."
- Results: "each matching line under its document like an IDE. Link to document already has the template on how the list items should look - just center the text on the search term and highlight it by reversing background/font colors."
- Opening a result: "scroll to the match. highlight the document panel, same as following a link to a heading."
- Review of the first pass, 2026-12-29: "The implementation works fine - no big changes, ignore my requests, just add a horizontal rule with 8px top/bottom padding between documents in the search results so the division between documents are more clear; in fact, when linking to a document heading, the heading paragraph should also highlight like the full text search link do." So the first pass stands as built (including answers 4, 5, 8 and 9), and the menu, row and panel-flash changes above are dropped.

**First pass (built before the hold reached this session):**

Built with the recommended answer to each question, as the relayed request asked; Alex's answers above supersede 1, 2, 3, 6 and 7 where they differ:

1. **Where it lives:** a floating column like the rules Search, so the results stay open while documents are read and it docks like any column.
2. **Menu wording:** **Reference › Search Documents**, first in the group; the rules search's menu item is renamed **Search Rules** (its panel title stays "Search").
3. **Matches per document:** IDE style. A document row (label, type, how many matches and how many lines are not listed), then up to 5 matching lines under it.
4. **What counts as a match:** the phrase as typed (trimmed, any case), words together, which is how a Search All Files box behaves. A label or alias with no match in the text is not listed. The title heading is part of the text, so a title still matches.
5. **Raw or flattened text:** the raw markdown lines, front matter skipped, so the preview shows the line as written.
6. **Opening a result:** a line opens the document (as a document link does) and scrolls to the paragraph holding the match, marked with the hover background for 2 s. The document row opens it without scrolling.
7. **Highlighting:** the phrase is marked in each preview (bold, in the primary highlight colour).
8. **Limits:** 50 documents and 5 lines per document; the totals count everything, and the summary says "the first 50 documents listed" when there are more.
9. **Endpoint:** a separate route, `/api/campaign/documents/text-search`, so Link to Document keeps its one-row-per-document search.

Later, not now: match case, whole word and regex options. `phraseMatches` builds one RegExp from the phrase, so they become flags on it, plus toggles beside the field.

The research this was built from is in the card's history at `5e076db`.
