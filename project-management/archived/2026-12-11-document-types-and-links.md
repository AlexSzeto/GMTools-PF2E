# Document Types and Links

> The Preview link action described here was removed in `ui-adjustments` (2026-12-16); see [README.md](README.md).

Completed 2026-12-11 · branch `document-types-and-links`

## Goal

Every document has a type such as character, location, faction or session. The file browser groups documents by type and keeps favorites at the top. Left-clicking a document link opens it in an adjacent column, and right-clicking lists its actions. Typed documents get a formatted preview as a floating panel. A floating relationship search panel finds related documents and adds links to them, and a helper detects names of known characters, locations and so on and links them.

## What shipped

- **Story** — Document Types: a shared front matter reader and writer, `type` and `aliases` on every listed document, a type when creating a document, favorites in GM data (`/api/gm-data/favorites`), the file browser grouped into Favorites, one group per type and Uncategorized, a type picker and a favorite star in the document toolbar, an Add to favorites / Remove from favorites link action and a Type select in New document.
- **Story** — Document Links: links to `.md` files open the document beside (or flash its open column), links to missing documents are struck through, a Preview link action with key fields per type, the first image and the first paragraph, `GET /api/campaign/documents/search` and the **Link to document…** helper.
- **Story** — Name-Linking Helper: **Link known names…** finds unlinked names of typed documents and links or skips each one.

## Notable decisions

### Storage and syntax

- **Type** is a `type:` line in YAML front matter, so files stay where they are and older folders keep working. Any type the GM writes gets its own group; the suggested ones are character, location, faction, session, world and item.
- **Links** are ordinary markdown links, relative to the linking document or from `docs/` with a leading `/`, so files stay readable in any markdown viewer. `#heading` parts are ignored for now.
- **Front matter edits** change one line and leave the rest of the file byte-identical; emptying the block removes it.
- **Favorites** are a list of paths in GM data. A favorite is listed only under Favorites.

### Client

- Every save updates the document's file-browser entry from the server's answer, so a new title, type or alias shows without reloading.
- Action labels and icons may be functions of the target, so the favorite action reads Add or Remove.
- The search ranks label matches, then aliases, then text; every word must match.
- Name linking is whole-word and case-sensitive, prefers longer names, skips code, links, headings and front matter, and never links without a press, because common words can match names.

## Deferred / descoped

- Seeding types from the old `data.json` docs list stays for later; its labels cover only a few documents.
- Links to a `#heading` open the document at its top.
- Renaming or moving a document does not rewrite links to it.
- As with the earlier features, everything was tested in happy-dom without a browser, so the grouped file browser, the toolbar picker and the panels need a look on a real screen.
