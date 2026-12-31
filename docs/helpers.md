# Writing helpers

Writing helpers act at the cursor of a markdown editor: a snippet being edited or the whole-document editor. The client code lives in `public/js/app-ui/helpers/`; `index.mjs` registers the helpers, their panels and shortcuts through `helpersFor({ state, registry })`.

## Opening the helper list

- **Ctrl+Space** in an editor opens the helper list below the cursor's line (`caretPoint(textarea)`).
- **Right-click** in an editor opens the same list at the pointer. Outside an editor, a right-click keeps its usual meaning (link actions).

Under the helpers, after a divider, come the usual clipboard actions, in this order (`editor-clipboard.mjs`): **Cut**, **Copy**, **Paste** and **Select All**. They act on the editor's selection; Paste replaces it. The text is markdown, so there is no "paste and match style". Browsers only let a page read the clipboard over a secure connection (https or `localhost`), so Paste from the menu does nothing on a server reached by its LAN address over http, such as `http://192.168.0.201:3290`; it shows a notification that points to the keyboard shortcut instead (⌘V on a Mac, Ctrl+V elsewhere). Cut and Copy work either way. With no helpers registered, the menu holds only these four.

The list is the workspace context menu: Up and Down move between items (wrapping at the ends, with Home and End for the first and last), Enter runs the highlighted one, and Escape or a click elsewhere closes it. The menu takes these keys wherever focus is, so they work even if the editor kept focus.

## Helper registry

`registerHelper({ id, label, icon, run })` adds a helper (`helper-registry.mjs`). `run({ editor, state, registry })` gets the id of the editor it was started from.

## Editor targets

Every `MarkdownEditor` registers itself as an editor target with an id (`editor-targets.mjs`; the textarea carries it as `data-editor`).

| Function                     | Does                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| `insertIntoEditor(id, text)` | Replaces the selection with `text`, saves through the editor and leaves the cursor after |
| `holdEditor(id, reason)`     | Keeps a snippet editor open while a helper (menu or panel) has focus                     |
| `releaseEditor(id, reason)`  | Ends that hold                                                                           |
| `focusEditor(id, position?)` | Puts focus back in the editor                                                            |
| `hasEditor(id)`              | Whether the editor is still open                                                         |
| `editorPath(id)`             | The path of the document the editor edits, for helpers that write relative links         |

A snippet editor normally finishes when it loses focus. While the helper list or a helper's panel is open the editor is held, so it stays open and gets the inserted text. Closing the list without a choice gives focus back to the editor.

## Name helpers

One helper per kind of name: **Person name…**, **Place name…**, **Faction name…** and **Item name…**. Each opens the name generator (`name-helper-panel.mjs`) as a modal titled for its kind, such as **Faction names**, for the editor it came from. The menu already picked the kind, so the modal has no kind choice:

1. Describe the names in the **Description** text area, which has the focus when the modal opens, for example "gruff half-orc smith". Text selected in the editor when the helper opens fills the description.
2. **Generate** (below the text area, at the right, or Ctrl+Enter in it) asks `POST /api/helpers/names` (see [server.md](server.md)), which adds the campaign's name and description to the prompt.
3. The results appear under the title **Generate Results**. Each shows the name with its meaning on the line below, a little space, then a short description. The meaning is in italics at the description's size, and the title matches the modal's title. The whole entry, **Copy Description** included, is the insert target: clicking it (it highlights on hover like a document paragraph) puts the name at the editor's cursor, replacing any selected text, and closes the modal. **Copy Description** still copies the description.

The generator is not in the top menu. Opened with no editor (`panels.openPanel('name-helper', { kind })`), the entries are not buttons and only **Copy Description** acts. Server errors, such as Ollama not running, show in the modal.

## Insert image

**Insert Image…** opens a modal holding the Images panel in its picking mode (see [images.md](images.md)): the same filter line and favorites, without the panel menu (a picking panel has none). Text selected in the editor when the helper starts fills the filter, so the library opens already narrowed to it (the helper passes it as `query`, the panel takes it as `initialFilter`). Choosing an image inserts `![Name](path)` at the cursor, where the name is the image's library name (or a title from its file name, `portrait-iga.jpg` → "Portrait Iga") and each path segment is URL-encoded, so the formatted view shows it inline from `/campaign-media/`. The markdown helpers (`imageMarkdown`, `imageText`, `imageTitle`) live in `public/js/app-ui/media-markdown.mjs`. The helper still takes an `onGenerate` that opens Generate Media for the editor (a kept image then goes in at the cursor), but with no menu in the picker nothing calls it now.

## Insert audio

**Insert Audio…**, right under Insert image, works the same way with the Audio panel in its picking mode (`audio-helper-panel.mjs`, see [sound.md](sound.md)), including the selected text filling its filter. Choosing a track inserts `[Label](audio:path)` at the cursor (`audioMarkdown` in `public/js/app-ui/media-markdown.mjs`, with the label from the library or the file name and each path segment URL-encoded), which the formatted view shows as a music preview the document's width. Like Insert image it takes an `onGenerate` for Generate Media (a kept track then goes in at the cursor as an audio link), which nothing calls while the picker has no menu.

## Link to document

**Link to Document…** opens a modal with a search box, already holding the text selected in the editor (and searching for it) when there is some. Typing searches the campaign (`GET /api/campaign/documents/search?q=`): every word must appear in the label, an alias or the text, and label matches come first, then aliases, then text. Each result shows its label, type and a one-line excerpt, in the shared `ResultList` (`app-ui/result-list.mjs`): rows drawn like a document's clickable paragraphs, five tall, with the rest scrolling inside (or, with `fill`, as tall as the panel leaves room for). The document being edited is left out. Choosing one inserts `[Label](path)` at the cursor, relative to the edited document (`relativeDocumentLink` in `documents/document-links.mjs`), so the link opens the document in the same panel in the formatted view.

## Link known names

**Link Names**, in a document's actions menu, opens a modal for the whole document, editing or not. It lists the names of typed documents (labels and aliases) that appear in the text without a link (`findLinkSuggestions` in `documents/link-suggestions.mjs`):

- Matches are whole words and case-sensitive, so "brisa" or "Igathon" never match "Brisa" or "Iga".
- A longer name wins over a name inside it ("Ash Keep" before "Keep" and "Ash").
- Front matter, headings, fenced and inline code, links, images and URLs are skipped.
- The edited document's own names, untyped documents and names shared by two documents are left out.

Each suggestion shows the name (and the document it points to when that is an alias), its type, how many places it occurs and the first line it is on. **Link** links the first place, **Link All** every place, and **Skip** hides it while the modal is open. The three buttons sit at the right of each suggestion, each with an icon, and **Link All** is greyed out rather than hidden when the name is in one place only, so the buttons line up from one suggestion to the next. Changes go through the document session (`documentSessionFor`), so an open editor shows them and they save as usual. Links are relative to the document, and the rest of the text stays as it was. Nothing is linked without a press.
