# Documents

Campaign documents are the markdown files under the campaign's `docs/` folder. The client code lives in `public/js/app-ui/documents/`; `index.mjs` registers the `document` column view and, through `documentsFor({ registry })`, the document panels.

## Snippets

A **snippet** is a block of a document between blank lines (`snippets.mjs`). A fenced code block (` ``` ` or `~~~`) is one snippet even with blank lines inside, because campaign docs use fences for read-aloud text. YAML front matter is never a snippet.

| Function                              | Returns                                                               |
| ------------------------------------- | --------------------------------------------------------------------- |
| `splitFrontMatter(text)`              | `{ frontMatter, body, bodyStart }`                                    |
| `splitSnippets(text)`                 | `[{ text, start, end }]`, offsets into the whole document             |
| `replaceSnippet(text, snippet, next)` | The document with only that snippet changed (empty `next` removes it) |
| `wordCount(text)`                     | Words outside front matter                                            |

Replacing a snippet splices it by offset, so the rest of the file stays byte-identical.

## Formatted view

`document-view.mjs` renders each snippet with custom-ui `Markdown` and the overrides from `document-renderers.mjs`:

- Headings 1 to 3 use the page-scale `H1`/`H2`/`H3`.
- A relative image path is a campaign image: `portrait-iga.jpg`, `./maps/keep.png` and `../images/keep.png` resolve to `/campaign-media/...` (the campaign `images/` folder) and render inline. Clicking one opens the floating **Image** panel. External images stay links, so opening a document never contacts another host.
