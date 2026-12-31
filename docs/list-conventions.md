# List conventions

How a list of things the GM manages looks and behaves: initiative entries, sessions, campaigns, layouts. The Initiative panel (`public/js/app-ui/combat/initiative-panel.mjs`, described in [combat.md](combat.md)) set these rules. `ItemTable` (`public/js/app-ui/workspace/item-table.mjs`) builds them for the Sessions, Campaigns and Layouts modals. A new list follows them, and uses `ItemTable` where it fits.

## The rules

- **A table, one row per item.** A header row names the columns. Every column is left aligned, and rows have no borders between them. Each item is one line unless a second line carries something the GM needs at a glance, as the Initiative panel's conditions and notes do.
- **Values are labels.** A name or field that has one true value is shown as text. A click on it edits it in place: only that field turns into an input. Enter or a click outside (anything that takes the focus away) keeps the change, and Escape drops it. A value that does not fit leaves the old one.
- **A click on a row makes it current.** A click on the row, not on one of its controls, switches the session or campaign, loads the layout or jumps the turn. A chevron in the first column marks the current one. There is no "current" badge and no switch button.
- **Drag to reorder.** Where order matters, rows drag. The row under the pointer shows the shared dashed drop outline (`dropAreaBorder`); a row dropped there takes its slot. There are no up and down buttons. Where a list is split by a setting (a layout is global or this session's own), each part is its own list, and dragging a row between them changes the setting.
- **Add by typing in the last row.** The last row is an empty field in the homebrew editor's blank-slot look: a faded dashed box holding a hint ("new session"). Typing a name and pressing Enter adds the item at the end. There is no + button.
- **Destructive actions are a small icon at the far right** of the row, such as the trash. It asks first. A row that cannot go (the current session, the last one left) has no icon.
- **Rare actions go behind the menu button.** A panel shows at most its one constant action (Start Encounter, Next Turn) and a menu button (`PanelMenuButton`, in the panel's header through `HeaderActions`) for the rest. A modal's header holds only its title and close.
- **Inputs show their label as the hint.** A blank value is shown by its name in the blank-slot look ("init", "hp", "notes"), and a field's placeholder is its label.
- **A gap before the scroll bar.** A list that scrolls inside its own box keeps a 4px gap (`theme.spacing.small.padding`) between its rightmost items and the scroll bar, from the shared `scrollingList(theme)` style (`public/js/app-ui/scroll-list.mjs`). The Images, Audio, Tiles and Props lists, every `ResultList`, the Maps list, the Import / Manage Tiles and Props table, the filament palette and the Name Helper and name-linking lists use it; the Documents list in the file browser adds the same padding only while it scrolls (Alex, 2026-12-31).
- **Search and filter fields clear with an X.** Every field that searches or filters a list is a `SearchInput` (`public/js/app-ui/search-input.mjs`): custom-ui's `Input` with a plain X button (no outline or background: the embedded field button in the `transparent` colour) inside its border at the right, shown only while the field has text. A click empties the field and leaves the focus in it (Alex, 2026-12-31).
- **Compact over bulky.** Build these from small app-ui parts and theme tokens. Do not reach for custom-ui's card-style list (`DynamicList`) with a form, Save, Revert and Delete per item for a list like these: it hides each item's values behind a header, and it takes a button row to do what a click on a label does.

## Text case

These hold across the GM Tools editor, not only in lists. `public/js/ui-text-case.test.mjs` checks the literal ones.

- **Titles and button text are in title case**: every word is capitalized except the small words (a, an, the, and, or, nor, but, to, in, of, on, at, by, for, from, with, as, per, vs, via), which stay lowercase unless they come first or follow a colon. Titles are panel, modal and column titles ("New Document", "Card Grid", "Link to Rules or a Homebrew"), the top menu's groups and entries, section headings, table column headings and dialog titles ("End the Encounter?"). Button text is a button's label, a dialog's buttons and the items of right-click and panel menus ("Start Encounter", "Confirm and Roll", "Import from Pathbuilder", "Edit Details"). Names the user typed stay as written: the History modal of a document called "the old mill" is "History of the old mill".
- **Input hints are all lowercase**: a field's placeholder, a blank slot's text and a list's add row ("add a creature…", "new session", "filter documents", "init").
- **Tooltips that say what a control does are all lowercase** ("homebrew actions", "split into two rows", "delete Session 2"), apart from names kept as written: what the user named, keys (Ctrl+Enter, Escape, see below), products (AnyTale) and panel names (Rules and Homebrews, Card Grid). A tooltip that only shows information, such as a file path or a card's name, is left as it is.
- **Key labels are capitalized wherever an instruction names a keystroke**, even inside an otherwise lowercase hint line, input hint or tooltip (Alex, 2026-12-30): `Alt+Click`, `R`, `Shift+R`, `Ctrl+Z`, `D`, `Delete`, `Escape`, `Enter` ("pick a tile in the library, or Alt+Click one on the map, to draw with"; "drag to move, R turns, D deletes"). A mouse action alone keeps the case of the text around it ("right-click places").
- **Not covered**: field labels and select options, body text and captions keep sentence case. custom-ui's own default texts are left alone (the library is shared).

## Where the old style still fits

A record with many fields, edited as a whole and saved on purpose, such as a homebrew card, a party member or a settings page, still uses a form with Save, Revert and Delete (`useFormRecord`, `formButtonStates` in `app-ui/forms.mjs`). The rules above are for lists whose items are a name and a few values.
