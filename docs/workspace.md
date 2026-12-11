# Workspace

The client is one page: the campaign workspace. Its code lives in `public/js/app-ui/workspace/`.

## Layout

| Region       | File               | What it shows                                                                                                  |
| ------------ | ------------------ | -------------------------------------------------------------------------------------------------------------- |
| Top menu     | `top-menu.mjs`     | Campaign name (click closes every column), description, then one button per registered menu entry              |
| File browser | `file-browser.mjs` | Campaign documents by label with a filter box; a click opens the document in the document column               |
| Columns      | `columns.mjs`      | The document column first, resource columns to its right; drag the gaps between columns to resize (240 px min) |
| Footer       | `footer.mjs`       | Word count of the document column, open column count, latest notification with its time                        |

`workspace-shell.mjs` places the four regions in a grid that fills the window and loads the campaign on mount.

## State

`workspace-state.mjs` exports `createWorkspaceState()` and the app's shared instance, `workspace`. Each field is a store from `store.mjs` (`value`, `subscribe`); components read them with `useStore`.

| Field / function                                  | Purpose                                                                                   |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `campaign`, `documents`                           | `{ id, name, description }` and the `{ path, label }` list, filled by `loadCampaign`      |
| `columns`                                         | `{ id, target, title, role, width }[]`; `role` is `document` (first) or `resource`        |
| `openColumn(target, { title, placement })`        | `placement: 'document'` replaces the document column, `'beside'` adds a resource column   |
| `closeColumn(id)`, `clearWorkspace()`             | Close one or every column                                                                 |
| `focusRequest`                                    | Set when an already open target is opened again; its column scrolls into view and flashes |
| `notify(message, { level })`                      | Adds to `notifications` (newest last, 50 kept); the footer shows the latest               |
| `registerMenuEntry({ id, label, icon, onClick })` | Adds a top menu button; returns a remover                                                 |

A **target** is `{ kind, path }`; a column's id is `<kind>:<path>`.

## Column views

`column-views.mjs` maps a target kind to the component that renders its column body (`registerColumnView(kind, Component)`). The component receives `{ column, state }`. The built-in `document` view shows the raw markdown and reports its word count; `useDocumentText(column, state)` is the shared loader.
