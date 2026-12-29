# Fast Follow

Completed 2026-12-29 · branch `fast-follow`

## Goal

Fixes and small changes found once Release 6 and the live Drakonis campaign were in use, shipped together on one branch, one PR and one review server. The batch grew from two delete fixes into document work: links to headings, full-text search, dragging blocks between documents, backslash escapes, and panels that keep their scroll and follow a document's new name. It also adds a text model picker in Settings.

## What shipped

- **Ticket** — Delete Image Details Keeps the Image: Delete in an image's properties now moves the file to the campaign's `deleted/images/` folder, so the image leaves the library instead of coming back under its file name.
- **Ticket** — Delete Track Details Keeps the Track: the same for audio, into `deleted/audio/`.
- **Story** — Clicking the Image Details Preview Views It Full Size: the preview picture in the image properties modal opens View Full Size above it.
- **Story** — Text Model in Settings: Settings lists the connected AnyTale host's text models and saves the pick; the default is `mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M`.
- **Story** — Links to Headings: `[text](#slug)` and `[text](other.md#slug)` scroll a document to a heading, with GitHub-style slugs, numbered repeats and a footer warning for a heading that is not there.
- **Story** — Helpers Start from the Selected Text: Insert Image, Insert Audio, Link to Document and Link to Rules or a Homebrew open with the editor's selected text in their filter or search field.
- **Story** — Remove Tavern Names: the Tavern name helper and the `tavern` name kind are gone.
- **Story** — Search All Documents: Reference › Search Documents searches the full text of every document and lists each matching line under its document; a line opens the document scrolled to it, its paragraph marked for 2 s.
- **Story** — Closing a Column Keeps the Others' Scroll: closing a docked panel no longer remounts the panels after it.
- **Story** — Drag Document Blocks: in the formatted view a block dragged onto another block of the same document swaps with it; dropped into another document it is copied, and a heading-only block becomes a link "Heading (Document Title)".
- **Story** — Panel Title Follows the Top Heading: editing a document's `# ` heading retitles its panels as soon as it saves.
- **Story** — Backslash Escapes in the Document View: `\*` shows as `*` and starts no markup.

## Notable decisions

### Deleting media

- **The library is the files on disk.** `data.json` only holds details, so removing the entry (the old Delete) left the file listed under a name made from its file name. Alex chose to move the file to `deleted/images/` or `deleted/audio/` in the campaign folder: gone from the app, recoverable by hand. The shared helper is `moveToDeleted(campaignFolder, kind, file, key)` in `server/features/campaign/deleted.mjs`, which never overwrites an earlier deleted file.

### Text generation

- **Fallback order is the chosen AnyTale host, then Ollama on Jarvis.** Alex: "once a server is chosen, the other one should be left alone". The other AnyTale host is never tried.
- **`GET /api/anytale/text-models`** returns the host's models and the current pick; **`PUT /api/anytale/text-model`** saves a pick only if the host lists it (400 otherwise). A saved model the host lacks shows as "(not on <Host>)" in Settings.
- Ollama now starts on boot from the systemd user service `~/.config/systemd/user/ollama.service` on Jarvis (outside the repo).

### Documents

- **Heading slugs are GitHub's**, confirmed by Alex: lower case, punctuation dropped, each space its own hyphen (`Setup & Installation` → `setup--installation`); repeats are `-1`, `-2` in document order, counted when a link is followed so the renderer stays stateless. A link written `./docs/setup.md` from a top-level document falls back to the campaign `docs/` folder when `docs/docs/setup.md` does not exist.
- **One scroll request for links and search.** `headingRequest` in `documents/heading-links.mjs` carries either `{ path, slug }` (a heading link) or `{ path, offset }` (a search match, `requestMatch`), and `useHeadingScroll` serves both. Either way the paragraph reached gets `data-scroll-mark` for 2 s.
- **Full-text search has its own route**, `GET /api/campaign/documents/text-search?q=`, so Link to Document keeps its word-based, one-row-per-document search. The phrase is matched as typed (any case), front matter is skipped, the raw markdown lines are searched, and results stop at 50 documents and 5 lines each while the totals count everything. Alex reviewed the first pass and kept it as built, adding only a rule between documents and the paragraph mark for heading links. Match case, whole word and regex were asked for later, not now; `phraseMatches` builds one RegExp, so they become flags on it.
- **Blocks are whole-paragraph drags.** The snippet itself is `draggable` (not a handle), as Alex described it, so selecting text with the mouse in the formatted view now needs Edit. A same-document drop swaps; a drop into another document copies, and a heading-only block becomes `[Heading (Title)](relative-path#slug)` with the numbered slug. The drag carries `application/x-gmtools-block` and the block's text as `text/plain`.
- **Columns are keyed as pairs.** `Columns` rendered each column and its divider as an unkeyed two-root template, which Preact matched by position, so closing one remounted every column after it. Each pair is now a `Fragment` keyed by the column id.
- **Panel titles follow labels.** `upsertDocument`, which every save goes through, now calls `retitleDocument`, which also covers Card Grid cards and leaves a list untouched when no title differs.
- **Escapes are a custom-ui arm.** marked already lexes CommonMark escapes into `escape` tokens; custom-ui `Markdown` had no arm for them and fell back to the raw text. The new `escape` arm is an additive change to custom-ui.

### Writing helpers

- The selected text is passed to a picker as `query` (`initialFilter` on `ImagesPanel` and `SoundPanel`, `initialQuery` on `RulesSearch`, `query` on `LinkHelperPanel`); a panel opened any other way starts empty.
- The names route stays for person, place, faction and item; only the tavern kind was removed.

## Deferred / descoped

- **Ultron lacks the heretic model.** Vision (192.168.0.68) lists `mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M`; Ultron (192.168.0.69) does not, so with Ultron chosen the Settings picker shows the default as "(not on Ultron)". Alex asked for both servers to have it; installing it on Ultron is outside this repo.
- **3290's config still names the Huihui model**, so live names come from Jarvis until the heretic build is picked in Settings after this merges.
- **Search options** (match case, whole word, regex) are left for later, as Alex said.
- **`docs/rules.md`** says the shared rules library on Jarvis is `/mnt/ai/gmtools-rules`, while the live and review configs use `/mnt/ai/gmtools-rules-full`. Not changed in this release.
