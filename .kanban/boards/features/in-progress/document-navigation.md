---
version: 1
id: 'document-navigation'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-31T10:00:00Z'
modified: '2026-12-31T10:00:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'b5'
metadata:
  feature: 'battle-map-editor'
---

# Document Navigation, Link Previews and Results That Scroll

## Goal

A document link opens its document in the same panel, with a breadcrumb trail back through the documents opened there, and previews the document on hover. The Search Rules panel is titled as its menu item. The Images, Audio and Tiles panels keep their filter still and scroll only their results.

## Tasks

### Phase 1 — Search Rules title, results that scroll

- [x] Complete initial implementation
  - `public/js/app-ui/rules/rules-homebrews-panel.mjs`: `SEARCH_TITLE` becomes "Search Rules" (the menu item's name in `workspace/menu-layout.mjs`). A restored panel takes the registered title (`columnTitle` in `session-store.mjs`), so saved layouts show it too.
  - `public/js/app-ui/images/images-panel.mjs`, `public/js/app-ui/sound/sound-panel.mjs`, `public/js/app-ui/map-editor/tile-library.mjs`: the panel fills its column's height (`height: 100%; min-height: 0`, a flex column); the filter, actions, captions and errors keep their height, and only the results grid grows and scrolls (`flex: 1 1 auto; min-height: 0; overflow-y: auto`), as Search Documents' and Search Rules' results do. In a modal (the pickers), the modal sizes as before.
  - The Maps sidebar and the documents sidebar already scroll only their lists; Manage Tiles and the link helper are modals and are left alone.
  - Tests assert: the panel title is "Search Rules"; each panel's grid is the only part marked to scroll (`data-results-scroll`) and the filter sits outside it.

### Phase 2 — Document link previews

- [x] Complete initial implementation
  - New `public/js/app-ui/documents/document-preview.mjs`: `documentExcerpt(text)` (pure): the document's text with front matter, headings, images (inline and reference), HTML comments and blank lines left out, links and emphasis reduced to their text, one line per paragraph or list item. `DocumentPreviewCard({ name, type, lines })`: a condensed card (`CondensedCard`'s frame, 200px wide) with the title on one line cut with "…", the document type at the right end of the same row, then the excerpt cut to eight lines. `useDocumentPreview(path, state)`: hover handlers that load the text through the document session (`documentSessionFor(state).load`) and show the card in the tooltip, as `useLinkPreview` does for homebrews and rules.
  - `public/js/app-ui/documents/document-renderers.mjs` `documentRenderers` `link`: a link to an existing document gets those hover handlers.
  - Tests assert: `documentExcerpt` drops headings, images and front matter and keeps link text; hovering a document link shows the card with the title, the type and the excerpt.
- [x] Parchment theme: links in documents are dotted-underlined at rest
  - In Parchment a link is the text's brown, so it looked like plain text until hovered. `parchmentTheme` (`theme/parchment-theme.mjs`) sets `linkUnderline: 'dotted'`, and `WorkspaceLink`'s default style (`workspace/workspace-link.mjs`, `linkUnderline(theme)`) then draws the initiative track's condition underline: dotted, secondary text colour, 2px offset, solid on hover. Light and Dark are unchanged.
  - Tests assert: Parchment's link CSS is dotted in the secondary text colour; Light and Dark give none.

### Phase 3 — In-panel document navigation and breadcrumbs

- [x] Complete initial implementation
  - New `public/js/app-ui/breadcrumbs.mjs` `BreadcrumbTrail({ trail, nameOf, onPick, label, ...rest })`: the Rulebook's crumbs, moved out of `rules/rulebook.mjs` (same class, "›" between crumbs, every crumb but the last a link, nothing for a trail of one). `rulebook.mjs` `Breadcrumbs` uses it with `data-rulebook-trail`, unchanged in look and behaviour.
  - New `public/js/app-ui/documents/document-trail.mjs`: `documentTrails` (a store, panel id → document paths, in memory like the Rulebook's) and `openDocumentHere(state, fromId, path)`: a document already open in another panel is focused (as before); otherwise the panel's document is replaced (`replaceColumn`, or `replaceFloating` for a floating panel) and the trail carried to the panel's new id (`nextTrail`: a document already on the trail cuts it back to there).
  - `public/js/app-ui/documents/document-view.mjs` `DocumentView`: shows `BreadcrumbTrail` above the document (`data-document-trail`); a crumb opens its document here, or focuses it where it is open. A link model for the document (`documentLinks(state, links, column)`) makes a document link's click call `openDocumentHere`, and adds **Open in New Panel** (icon `arrow-out-up-right-square`) to a document link's right-click menu, which opens it beside, right after this panel, as a click used to.
  - Tests assert: following a link replaces the panel's document and the trail reads A › B; a crumb back to A replaces it again; a link or crumb to a document open in another panel focuses that panel and replaces nothing; Open in New Panel opens a new column after this one.
  - Docs: `docs/` documents pages (links, previews, breadcrumbs), the rules panel title.

## Implementation Details

- **Trail in memory.** As the Rulebook's: a restored session starts each panel with a trail of its own document only.
- **Breadcrumbs show from two documents up**, as the Rulebook's do (Alex: "reuse the design and layout from the Rulebook Panel"); a panel showing the only document it has opened shows none.
- **Unsaved edits** are not lost by navigating: the document session keeps and saves a document's edits whether or not a panel shows it.

## Notes

- From Alex (2026-12-31): "Update the title of the Search Rules panel to match the menu item name (from Search -> Search Rules). Update the Images, Audio, Tiles, and similar search/filter panels I might have missed so that the scroll area is within the search results, the same way that the Search Documents/Search Rules layout work. Hovering a link in Document view that links to a document now shows a preview of the document, in a format similar to Rules and Homebrews: Title (truncated with ...), Document type on the same row at the right edge, then 8 lines of preview text. All Images and headings are skipped. All documents now gain breadcrumbs (reuse the design and layout from the Rulebook Panel). Opening a document link now opens the new document within the same panel and creates a breadcrumb trail within that panel by default, and the breadcrumbs allow the user to reopen previously opened documents within the same panel. The previous behavior of opening a link in a new panel is captured as a right click context action for the link as the "Open in New Panel" action. Linking to a document that is already open in a different panel resumes the previous behavior of refocusing on it, as is trying to follow a breadcrumb back to a document that is currently open in another panel."
