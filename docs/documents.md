# Documents

Campaign documents are the markdown files under the campaign's `docs/` folder. The client code lives in `public/js/app-ui/documents/`; `index.mjs` registers the `document` column view and, through `documentsFor({ state, registry })`, the document panels, the editing shortcuts and a save on page unload.

## Front matter

A document may open with a front matter block between two `---` lines. Two fields are read:

- `type`: what the document is about, such as `character`, `location`, `faction`, `session`, `world`, `item` or `lore` (the catch-all, with the globe icon). It is case-insensitive and groups the document in the file browser.
- `aliases`: other names for the subject, as a single value or a list. Link suggestions use them.

```markdown
---
type: character
aliases: [Iga the Ferrywoman, Old Iga]
---

# Iga
```

Other fields are kept as written. The formatted view does not show the block. `public/js/shared/front-matter.mjs` reads it (`parseFrontMatter`) and changes one field while leaving the rest of the file as it was (`setFrontMatterField`); the server and the client share it.

The document's action buttons sit in its panel's header bar, between the float and split (or dock) buttons and Close (`HeaderActions` in `workspace/panel-actions.mjs`; see [workspace.md](workspace.md#panel-header-buttons)):

- **Favorite:** a heart button labelled Favorite that adds the document to Favorites or removes it (pressed while it is a favorite).
- **Document actions:** an icon-only menu button (`menu`). It opens the document's actions menu, the shared context menu, opened a small gap under the button and to its left, with its right edge lined up with the button's (`showContextMenu`'s `align: 'right'`) (`documentMenuItems` in `document-view.mjs`):
  - **Edit** opens the whole-document markdown editor; while it is open the item reads **Done Editing** and closes it.
  - **Link Names** opens the name-linking modal (see [helpers.md](helpers.md)).
  - **History…** opens the document's history (see History below).

New document actions go in this menu, not in the button row, so the row stays two buttons wide. Right-clicking the column's open area shows only **Close Panel**.

While the whole-document editor is open, a row between the action buttons and the editor holds the **Name** and **Document type** fields side by side, the same two fields as Edit Details (below; `DocumentNameField` and `DocumentTypeField` in `document-details.mjs`).

Every save updates the document's entry in the file browser from the server's answer, so a changed title, type or aliases shows without reloading. A document keeps its place in the list; one whose type changed goes last in its new type.

### Rearranging the documents list

The documents list is in the GM's order, kept as `documentOrder` (document paths) in the campaign's `data.json`; documents it does not name follow, by label, so a campaign that was never rearranged lists by label. A document row drags (`file-browser.mjs`, `documentDrop` in `workspace/document-types.mjs`):

- **Onto a row of its own type's group** it moves before that row; **onto its own group's header** it goes last. The list saves with `PUT /api/campaign/documents/order`.
- **Onto another type's group** (a row or the header) it takes that type: its front matter `type` is written through the document session (`setDocumentType`), and a save that changes a type puts the document last in the order, so it joins its new type at the end. Uncategorized means no type. A new document, or a copy, also goes last.
- **Into Favorites** it becomes a favorite at that place (last on the header), or, if it already is one, moves among the favorites; Favorites list in the order of the session's favorites. Other groups keep the list's order, favorites or not.

The row or header under the pointer shows the drop-area outline (`dropAreaBorder`). Drags from elsewhere, and drags of a row onto the columns, are unaffected. A failed save puts the list back and says so in the footer.

## Edit Details

**Edit Details** on a document link (right-click in the file browser or on a link) opens a modal (`documents/document-details.mjs`, registered by `builtins.mjs` as `document-details`):

- **Name** renames the document on Enter or when it loses focus (`renameDocument`). It sets the document's first `# ` heading, which is its title (or adds one at the top, after any front matter), through the document session's save, so an open column or editor shows the new heading and the save uses the usual version check (`setDocumentHeading` and `rename` in `document-session.mjs`). The file keeps its path, so links to it still work; open columns take the new title (`state.retitleDocument`). Editing the first `# ` heading directly does the same once the edit saves: the saved document's new label (`state.upsertDocument`) retitles every column, floating panel and Card Grid card showing it, as well as the file browser. An empty name shows "A name is needed." and is not saved.
- **Document type**: free text (custom-ui `AutocompleteInput`) suggesting the known types, which are the suggested types and then every other type the campaign's documents use (`knownTypes` in `workspace/document-types.mjs`). On Enter or when the field loses focus, the type, lower-cased, is written to `type:` (an empty field removes it, and an emptied block is removed) and saved at once (`setDocumentType`), so the file browser regroups the document.
- A caption shows Saving… then Saved., or the error.
- **Delete** asks to confirm, then `DELETE /api/campaign/documents?path=` keeps the text in the document's history (`before-delete`) and removes the file. The page forgets the document's pending saves, closes its columns, drops it from the file browser (`state.removeDocument`) and from the session's favorites.
- The documents sidebar's right-click menu has **Delete** too, last and after a divider, asking the same question (`confirmDeleteDocument` in `document-details.mjs`, registered by `documentsFor`). It is listed there only: the `document` link action carries `when: place === 'sidebar'`, and `FileBrowser` draws its links with `place="sidebar"` (`getLinkActions(target, { place })`), so a document link inside a document never offers it. A failed delete shows the server's reason as an error notification.

## Snippets

A **snippet** is a block of a document between blank lines (`snippets.mjs`). A fenced code block (` ``` ` or `~~~`) is one snippet even with blank lines inside, because campaign docs use fences for read-aloud text. YAML front matter is never a snippet.

| Function                              | Returns                                                                                       |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| `splitFrontMatter(text)`              | `{ frontMatter, body, bodyStart }`                                                            |
| `splitSnippets(text)`                 | `[{ text, start, end }]`, offsets into the whole document                                     |
| `replaceSnippet(text, snippet, next)` | The document with only that snippet changed (empty `next` removes it)                         |
| `appendSnippet(text, next)`           | The document with `next` added at the end after one blank line (blank `next` changes nothing) |
| `wordCount(text)`                     | Words outside front matter                                                                    |

Replacing a snippet splices it by offset, so the rest of the file stays byte-identical.

## Formatted view

`document-view.mjs` renders each snippet with custom-ui `Markdown` and the overrides from `document-renderers.mjs`:

- Headings 1 to 3 use the page-scale `H1`/`H2`/`H3`.
- **Backslash escapes** follow CommonMark: a backslash before a punctuation character shows the character itself, so `\*not italic\*` reads as \*not italic\* and `\*\*` as \*\*, and an escaped `[`, `#` or `-` starts no link, heading or list (custom-ui `Markdown`'s `escape` arm). The markdown keeps the backslashes.
- A fenced block shows as a plain box (the code block's background, border and monospace font) with no header bar, language label or copy button, and its lines wrap like the rest of the document instead of scrolling sideways, because campaign docs use fences for read-aloud and description text. DM Tools draws it itself (`document-renderers.mjs`) rather than using custom-ui's code block.
- A relative image path is a campaign image: `portrait-iga.jpg`, `./maps/keep.png` and `../images/keep.png` resolve to `/campaign-media/...` (the campaign `images/` folder) and render inline. Clicking one opens the image preview modal, and right-clicking it lists the image actions (see [images.md](images.md)). A link whose target is a campaign image, such as `[her portrait](portrait-iga.jpg)`, is an image link and behaves the same way. External images stay links, so opening a document never contacts another host.
- A link whose target is a campaign audio file (mp3, ogg, oga, wav, m4a, flac, webm, opus) is a music link: `calm.ogg`, `audio/calm.ogg`, `../audio/calm.ogg` and `/campaign-audio/calm.ogg` all name the file under the campaign `audio/` folder. Clicking one plays it, and right-clicking it lists Play in each channel and Edit Details (see [sound.md](sound.md)).
- A link with the `audio` scheme, `[Label](audio:path)`, is an audio link: the formatted view shows it as a music preview the document's full width, under the link text, with the same right-click actions (see [sound.md](sound.md#audio-links)). Other features can register schemes of their own (`registerLinkScheme` in `workspace/link-schemes.mjs`).
- **A link card.** A homebrew or rules link alone in its paragraph (`[Dagon](<card:Dagon>)`, `[Fireball](rules:spell/fireball)`, nothing else on the line) shows as a condensed card; several such links on one line, with only spaces, commas or semicolons between them, show as a row of condensed cards side by side that wraps (`cardLinks` in `document-renderers.mjs`, `data-link-card-row`), where one that cannot be loaded shows as its link (`documents/link-card.mjs`, the `card` renderer `registerLinkScheme` takes, drawn by the `paragraph` arm when `documentRenderers` gets `linkCards: true`, as the document view does). Every condensed card has one format (`CondensedCard` in `cards/condensed-card.mjs`, also the Party panel's members, which are as wide as the panel instead): 200px wide, the heading, a creature's numbers, then the first eight lines of the description, cut with an ellipsis. A homebrew or a library creature shows its name, then class and level (`Cleric 2`, `Creature 3`), then `HP 28; AC 17; Perception +8; Fort +9; Ref +5; Will +10`, then its description. An item has a stats line too, with its Price, Category, Damage and AC Bonus as its stat block shows them, leaving out those it lacks (`Price 2 gp; Category medium; AC Bonus +3`; `itemStats` in `cards/condensed-card.mjs`). Any other entry shows its name and type (`Spell 4` for a `?rank=4` link, `Trait`) and its description, what a stat block shows under its rule (no traits or stat lines). A click (or Enter) floats it (a rule goes to the Rulebook); a right-click lists those of **Edit Homebrew**, **Join Encounter** and **What Links Here** that apply, in place of the paragraph menu. A link inside a sentence stays a link, and hovering it shows the same card as a preview ([rules.md](rules.md#in-the-workspace)); one whose homebrew or entry cannot be loaded is drawn as the link it is (a missing rules entry struck through).
- A link to a `.md` file is a document link (`resolveDocumentLink(href, fromPath)` in `document-links.mjs`). It is relative to the linking document, or to `docs/` when it starts with `/`. A link that names no document but starts with `docs/` (`./docs/setup.md`, as written in a repository) is read again from the campaign `docs/` folder, where every document lives. A document link is a workspace link: a click opens the document **in the same panel**, in place of the linking one, or flashes its column if it is already open in another panel. A right-click lists its actions, starting with **Open in New Panel** (`arrow-out-up-right-square`), which opens it in a full-height column right after the linking document's (ignoring empty bottom rows elsewhere), the way a click used to (`documentLinks` in `documents/document-trail.mjs`). Unsaved edits are safe: the document session keeps and autosaves them whichever panel shows the document.
- **Breadcrumbs.** Each document panel keeps the trail of documents opened in it by following links (`documentTrails`, in memory only), drawn under the panel's actions once it holds two documents, with the Rulebook's design (`BreadcrumbTrail` in `app-ui/breadcrumbs.mjs`, `data-document-trail`). A crumb reopens its document in the same panel and cuts the trail there; following a link to a document already in the trail cuts back to it too. A crumb whose document is open in another panel flashes that panel instead. Closing the panel forgets its trail.
- **Link previews.** Hovering a link to an existing document shows a preview card (`documents/document-preview.mjs`, `data-link-preview`): the title on one line, cut with an ellipsis, the document type at the right of the same row, then the first eight lines of its text, leaving out headings, images, code blocks and front matter (`documentExcerpt`). A link to a document that does not exist is struck through, with the missing path as its tooltip. Other links open in a new browser tab.
- **Links to headings.** Every heading carries a GitHub-style slug (`data-heading-slug`; `headingSlug` in `documents/heading-links.mjs`): lower case, punctuation dropped, each space a hyphen, so "Setup & Installation" is `setup--installation`. A repeated heading is numbered as GitHub numbers it, the second "Notes" being `notes-1`. `[Setup & Installation](#setup--installation)` links to a heading in the same document: a click scrolls the document to it. `[Installation Guide](setup.md#setup--installation)` links to a heading in another document: a click opens the document as a document link does (or flashes its column), then scrolls it to the heading once it has loaded (`requestHeading` and `useHeadingScroll`). Either way the heading's paragraph is marked for two seconds, as a Search Documents result is. A heading the document does not have leaves it where it is and says "No heading #slug in <title>." in the footer.

## Editing

Every open document has one shared text in the **document session** (`document-session.mjs`, one per workspace state through `documentSessionFor(state)`). Column views read it with `useDocument(column, state)`, which returns `{ text, error, update }`; the document column also reports its word count to the footer.

- `update(path, text)` replaces the text and saves one second after the last change (`AUTOSAVE_DELAY_MS`) with `PUT /api/campaign/documents/content`.
- A document is also saved when the last column or floating panel showing it closes (and then forgotten, so the next open reads the file; a document moved between the columns and a floating panel is kept) and on page unload (`flushAll()`).
- Saves of one document go one at a time, and an edit made during a save is saved right after it.

## Safe saves

Every save is checked and written so that nothing is lost silently (`server/core/safe-write.mjs`, `server/features/campaign/service.mjs`):

- **Atomic writes.** The server writes a temporary file in the same folder, flushes it to disk and renames it over the document, so a crash mid-save leaves the old file or the new one, never half of each. Writes to one file are queued.
- **Versions.** A document's version is the first 16 hex digits of the SHA-256 of its text. Opening a document reads it from the `ETag`, and each save sends it as `If-Match`. When the file changed since (another tab, another computer, an edit on disk), the server answers 409 with its text and the save stops.
- **Conflicts.** A 409 opens the **Save conflict** modal (`save-conflict-panel.mjs`): **Keep the Saved Version** drops your edits and shows the file as it is; **Save Mine as a Copy** writes your text to `<name>-copy.md` beside it and opens the copy; **Overwrite with Mine** saves anyway (the saved version goes into history first).
- **Save status.** The column header shows an icon left of the title (`save-status.mjs`): **Saved** (`check-circle`), **Saving** (`sync`), **Unsaved**, edits waiting for the autosave (`dots-circle`), **Save failed**, a refused save or a conflict (`exclamation-circle`), and **Offline** (`unlink`). Save failed and Offline are drawn in the danger colour; the others in the secondary text colour. The word is the icon's accessible name and the tooltip says what it means. A save that fails on the network or a server error (5xx, 408, 429) is retried after 2, 4, 8, 16, then every 30 seconds, and at once when the browser comes back online; the error is shown once per run of failures. Other refusals are not retried. The icon is `SaveStatusIcon`, which the map editor shows for the open battle map too.
- **Leaving the page.** On unload, pending edits are sent (with `keepalive` when they are under 60,000 characters), and the browser asks before leaving while anything is unsaved.

## History

Earlier versions of each document are kept in the campaign's hidden `.history/` folder, at `.history/<document path without .md>/<time>--<reason>.md` (`server/features/campaign/history.mjs`). A version is kept:

- on the first save after an hour without one (`earlier`), so a session's worth of edits can be undone;
- before a conflict is overwritten (`before-overwrite`);
- before a restore (`before-restore`);
- before the document is deleted (`before-delete`). The file is gone, but its history folder stays, so making a document at the same path again lists that version.

The newest 10 per document are kept, and a version the same as the newest kept one is skipped. **History…** in the document's actions menu opens a modal listing the versions (`history-panel.mjs`) with a preview of the chosen one and **Restore This Version**. A restore saves pending edits first, keeps the current text as a version, and offers **Undo Restore**. The list itself is `VersionHistory`, and the conflict modal's text and choices are `SaveConflictChoices` (`save-conflict-panel.mjs`); battle maps reuse both ([map-editor.md](map-editor.md#maps-and-saving)).

Nightly backups of the whole campaign are separate: see [backups.md](backups.md).

## Editing views

The document view has two ways to edit:

- **Snippet editing:** double-click a snippet to swap it for a textarea that grows with its text. Each keystroke splices the draft into the document as it was when editing began, so the rest of the file stays byte-identical. Escape or a click elsewhere finishes and keeps the change (saved by the usual one-second autosave). Ctrl+Enter (Cmd+Enter on a Mac) finishes and saves at once. An emptied snippet is removed with its blank line.
- **Paragraph menu:** right-clicking a snippet shows **Edit** (the same as a double-click) and **Delete**, which removes the snippet with its blank line and saves at once. A link or picture inside the snippet keeps its own menu.
- **Checkboxes:** a GFM task item (`- [ ] item` or `- [x] item`) shows as a custom-ui `Checkbox`, and so does a line that starts with a loosely written box: `[ ] item`, `[] item`, `[   ] item`, `[x] item` or `[  x   ] item` (spaces anywhere inside the brackets, an x or none). The item's text is the checkbox's label, so clicking the text ticks it too (a link in it keeps its own click, and a nested list stays outside the label). Ticking or clearing one in the formatted view rewrites just that box in the markdown, as `[x]` or `[ ]`, and saves at once, without opening the editor (`task-items.mjs`). Nested task items work the same way; boxes inside code blocks stay text.
- **Adding a paragraph:** below the last snippet, a blank slot (labeled "Add a paragraph" for screen readers and on hover) opens the same editor for a new snippet, appended to the end of the document as you type. Ctrl+Enter accepts it the same way. Leaving it empty adds nothing.
- **Dropping an image or a track:** a thumbnail dragged from the Images column, or a track dragged from the Audio panel, can be dropped on the document. A track goes in as an audio link (`[Label](audio:path)`, shown as a music preview). Dropped on a paragraph, the image becomes a new paragraph just above it, and the paragraph shows the drop-area outline (a 2px dashed border in the highlight colour, from `workspace/drop-area.mjs`) while the image is over it; dropped in the gap between two paragraphs, it goes above the lower one; dropped in the empty space under the last paragraph (which fills the rest of the column), it goes at the end. The document saves at once. Drops are ignored while a paragraph is being edited. Inline images and audio links in the formatted view drag the same way (onto the Player display, a Mixer channel or another document; a drop on the same document adds a copy). The drag carries `application/x-gmtools-image` (`images/image-drag.mjs`) or `application/x-gmtools-audio` (`sound/audio-drag.mjs`); other drags are left alone. Both also carry the media's markdown as `text/plain` (`![Name](path)` or `[Label](audio:path)`), so in the whole-document markdown editor the browser's own drop puts the image or audio link where it lands, rather than just its name.
- **Dropping a homebrew or a rules entry:** a Search result, or a card dragged out of the Card Grid, drops the same way and in the same places, as its link on a line of its own, so it shows as a link card: `[Dagon](<card:Dagon>)` (an Elite or Weak card keeps its `?adjustment=`, `[Elite Dagon](<card:Dagon?adjustment=elite>)`) or `[Fireball](rules:spell/fireball)`, named after what was dragged (`linkCardMarkdown` in `link-card.mjs`). A Card Grid card stays in the grid. The drag carries `application/x-gmtools-card-target` or `application/x-gmtools-card` (`workspace/card-grid.mjs`, read with `droppedCardTarget`).
- **Search Documents** (top menu **Reference › Search Documents**, `document-search` column view, `documents/document-search.mjs`): the full text of every document, like an editor's Search All Files. It opens floating and docks like any column. Typing a word or phrase (matched as typed, ignoring case; front matter is not searched) lists, under "5 matches in 2 documents", each document that holds it in the GM's document order, with its type, how many matches and how many lines are not listed, then up to five of its lines, the phrase marked in each (`GET /api/campaign/documents/text-search?q=`). A horizontal rule, with 8px above and below, divides one document's rows from the next. Long lines are cut around the match. Clicking a document opens it; clicking a line opens it and scrolls to that line's paragraph, which is marked for two seconds (`data-scroll-mark`; `requestMatch` and `useHeadingScroll` in `heading-links.mjs`). At most 50 documents are listed, and the summary says so when there are more. Match case, whole words and regular expressions are not offered yet.
- **Dragging blocks:** each paragraph (a snippet, the block a double-click edits) can be dragged by itself; an image or link inside it keeps its own drag. Dropped on another block of the **same document**, the two swap places; dropped under the last block, it moves to the end; dropped on itself, nothing changes. Dropped into **another document**, it is copied above the block it lands on (or at the end) and its own document is left as it was. A block that is only a heading goes in instead as a link to that heading, titled "Heading (Document Title)": dragging "The Gaping Maw" from Stormhaven gives `[The Gaping Maw (Stormhaven)](places/stormhaven.md#the-gaping-maw)`, relative to the document it lands in, with a repeated heading's numbered slug. The target shows the drop-area outline and the document saves at once. The drag carries `application/x-gmtools-block` (`documents/block-drag.mjs`) and the block's text as `text/plain`, so dropping it into a markdown editor inserts it. Because a block drags, selecting text with the mouse in the formatted view needs **Edit**.
- **Whole-document editing:** **Edit** in the actions menu shows the full markdown, front matter included; **Done Editing** in the same menu, Ctrl+Enter (Cmd+Enter on a Mac), or Escape, returns to the formatted view.

`document-editor.mjs` holds the shared `MarkdownEditor` textarea. Escape inside it is stopped there, so it never closes an open panel.

## New documents

The **New document** menu entry opens a small modal (`new-document-panel.mjs`, small inputs, **Create** on the right; closing it cancels) that takes a title and an optional type (free text suggesting the known types, like Edit Details' Document type). Documents have no folder: session favorites and types organise them, so a new document is always `docs/<slug>.md`. It calls `POST /api/campaign/documents` (`{ title, type? }`; any other field, such as `folder`, is refused with 400), adds the result to the file browser (`addDocument(state, doc)`: last in its type's group, as the server's order puts it) and opens it in the document column. A name that already exists shows the server's error in the panel.
