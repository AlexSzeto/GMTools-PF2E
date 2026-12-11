# Writing helpers

Writing helpers act at the cursor of a markdown editor: a snippet being edited or the whole-document editor. The client code lives in `public/js/app-ui/helpers/`; `index.mjs` registers the helpers, their panels and shortcuts through `helpersFor({ state, registry })`.

## Opening the helper list

- **Ctrl+Space** in an editor opens the helper list below the cursor's line (`caretPoint(textarea)`).
- **Right-click** in an editor opens the same list at the pointer. Outside an editor, a right-click keeps its usual meaning (link actions).

The list is the workspace context menu, so Escape or a click elsewhere closes it.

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

A snippet editor normally finishes when it loses focus. While the helper list or a helper's panel is open the editor is held, so it stays open and gets the inserted text. Closing the list without a choice gives focus back to the editor.
