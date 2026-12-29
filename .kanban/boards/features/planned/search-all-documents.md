---
version: 1
id: 'search-all-documents'
boardId: 'features'
status: 'planned'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T10:18:52Z'
modified: '2026-12-29T10:18:52Z'
completedAt: null
labels: ['story']
attachments: []
order: 'h0Zx'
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

## Research

Researched 2026-12-29 at `9c59508`.

**Server: a whole-campaign scan already exists**

- `server/features/campaign/service.mjs` `searchDocuments(query, { limit = 20 })` splits the query into lower-case words. It returns documents whose label, an alias or the body (front matter removed) contains **every** word, ranked label, then alias, then text, then by label. Each result is `{ path, label, type, aliases, match, excerpt }`.
- It reads every document from disk on each call through `readAllDocuments()`, which walks `docs/` recursively for `.md` files. There is no index or cache.
- `documentExcerpt(body, words, size = 120)` flattens the body: it drops headings, image markdown and emphasis marks, turns links into their text and collapses whitespace. It returns about 120 characters around the **first** match only, with `…` at the cut ends.
- The route is `GET /api/campaign/documents/search?q=` in `server/features/campaign/router.mjs`. Its only client today is the Link to Document helper (`public/js/app-ui/helpers/link-helper-panel.mjs` `searchDocuments`), which shows one row per document.
- Size today: the Drakonis campaign has 33 documents, 208 KB in all, so a full scan per search is cheap at this size.

**Client: pieces to follow**

- Top menu: `public/js/app-ui/workspace/menu-layout.mjs` `TOP_MENU`. The Reference group currently holds Search (rules and homebrews), Rulebook, Card Grid, New Document… and New Homebrew…. An entry is registered with `state.registerMenuEntry({ id, label, icon, onClick })` and placed by id in `TOP_MENU`.
- The existing Reference › **Search** is the rules and homebrews search (`rules/rules-homebrews-panel.mjs`, column kind `rules-search`), opened floating by `openRulesSearch` (`state.openFloating(RULES_SEARCH_TARGET, { title })`). Its search field debounces 200 ms (`SEARCH_DELAY_MS`), and its results use `ResultList` with `fill` so they take the panel's height.
- Clickable results use `ResultList` / `ResultItem` (`public/js/app-ui/result-list.mjs`), per the client rules.
- The file browser's **filter documents** box (`workspace/file-browser.mjs` `filterDocuments`) matches only label, path and aliases, not the text.
- Opening a document: `state.openColumn({ kind: 'document', path }, { title })`. The heading-links work added a one-shot scroll request (`documents/heading-links.mjs` `requestHeading` / `useHeadingScroll`), which scrolls a document's formatted view to an element once it renders. There is no way yet to scroll to or highlight an arbitrary piece of text.
- The helper prefill work (`9c59508`) lets a picker start from a given query (`initialQuery` on `RulesSearch`, `query` on `LinkHelperPanel`).

## Open Questions

1. **Where the search lives** — a floating column like the rules Search (dockable, stays open while reading results), or a modal like the writing helpers (closes when a result is opened). The client rules say new dialogs are modals, while the rules Search is a column.
2. **Menu wording** — the Reference group already has an entry labelled "Search" (rules and homebrews). The new entry needs a name that tells them apart, and the existing one may or may not be renamed (for example "Search Documents" beside "Search Rules").
3. **Matches per document** — one row per document (first match only, as today), or a document heading with each matching line under it (IDE style), with a cap per document and overall.
4. **What counts as a match** — every word anywhere in the document (today's rule), or the words as one phrase. Also whether a label or alias match with no text match is listed.
5. **Searching raw or flattened text** — today's excerpt flattens markdown, so a match inside a link target, image path or front matter is found but not shown. Searching the flattened text would only find what the reader sees.
6. **Opening a result** — open the document only, or also scroll to the match and mark it briefly. This would extend the heading-links scroll request to text.
7. **Highlighting** — whether the matched words are emphasised in each preview.
8. **Result limits** — the current endpoint stops at 20 documents. This decides the cap for this search, and whether a "more results" note is shown.
9. **Endpoint** — extend `/api/campaign/documents/search` with an option for every match, or add a separate route, so that the Link to Document helper keeps its one-row-per-document shape.
