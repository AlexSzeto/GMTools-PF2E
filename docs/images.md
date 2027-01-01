# Image library

The campaign's `images/` folder is the image library. The server lists it, keeps each image's details and takes uploads; the client shows images in documents, previews them in the image preview modal and manages them in the **Images** column.

## Details and subtypes

Each image has a label, a subtype and tags. They are stored in the campaign's `data.json` under `images`, the same list the old tool used, with an optional `subtype`:

```json
{
  "images": [
    {
      "path": "portrait-zekie.png",
      "label": "Zekie",
      "subtype": "portrait",
      "tags": ["ally"]
    }
  ]
}
```

The subtypes are **location**, **portrait**, **item** and **map** (`public/js/shared/image-subtypes.mjs`). An image with no stored subtype gets one inferred from a tag or from the first word of its file name (`npc-`, `pc-` and `character-` read as portrait, `battlemap-` as map). An image with no stored label is labelled from its file name.

See [server.md](server.md#image-library) for the API.

## Image links

A link in a document whose target is a campaign image is an **image link**, a workspace link of kind `image` with the image's path under `images/`. Inline images (`![Zekie](portrait-zekie.png)`) are image links too:

- **Click:** opens the **image preview** modal (panel id `image-preview`, kind `modal`, size large). Its title is the image's label (set with `registry.setPanelTitle` once the library answers), and it shows only the picture and its tags as a line of text: no subtype, file name or action buttons. The same modal shows generated images, which are not in the library yet (`openImageSourcePreview`, with AnyTale's caption under the picture).
- **Right-click:** the context menu lists the image actions.

External images and links to other hosts stay plain links.

`public/js/app-ui/images/` holds the client side:

| File                      | What it holds                                                                                                        |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `image-library.mjs`       | Fetch, save and upload calls, `filterLibrary`, `imageSrc`, subtype labels                                            |
| `image-preview-panel.mjs` | The image preview modal, for library images and generated ones                                                       |
| `images-panel.mjs`        | The Images column body (also Insert image's picker), `ImageDetailsModal` (shared with Keep) and `SubtypeSelect`      |
| `index.mjs`               | `imagesFor`: registers the Images column and menu entry, the preview panel, the `image` viewer and the image actions |

## Images column

**Assets › Images** in the top menu opens the library as a floating panel over the columns (target `{ kind: 'images', path: 'images' }`, column view `images`); its Dock button puts it in the columns, where it sizes, moves and closes like any other column. Either way it is restored with the layout:

The Images panel is the template for panels that list one kind of resource: one filter line, the results under it (only the results scroll, so the filter stays in view, as in Search Documents and Search Rules; the Audio panel and the map editor's Tiles and Props lists do the same; the scrolling list keeps a 4px gap between its rightmost items and the scroll bar, from the shared `scrollingList` style; see `docs/list-conventions.md`), and Upload and Generate in the panel menu. It doubles as the picker for that resource (`onPick`), as in Insert image.

- **Filter:** one text box. A word that names a category (location, portrait, item, map) keeps images of that category; every other word must appear in the name, path or tags. "item health potion" finds an item named Health Potion.
- **Menu:** the menu button in the panel's header (as on documents) holds **Upload** and **Generate**, which opens Generate Media set to images. A picking panel (`onPick`) has no menu. Generate is not in the top menu.
- **Thumbnails:** each one shows the image's name on one line above the picture, left-aligned (cut short with an ellipsis; the full name is its tooltip).
- **Favorites:** a heart button over the top right of each thumbnail's picture adds the image to the current session's favorites (`images/<path>`; primary background while on). Favorites come first in the grid, so favoriting moves an image at once.
- **Properties:** choosing a thumbnail opens `ImageDetailsModal` (custom-ui `Modal`) with the image, cropped to a square like the grid, and its Name, Category (a dropdown, with None) and Tags (typed comma-separated), all three fields the same width. Under them is the **Prompt** section (`PromptSection` in `public/js/app-ui/media-prompt.mjs`): "Prompt" at the left with a copy button at the right, then an outlined block drawn like a multi-row text field (read-only) holding the prompt the image was generated from. An image with no recorded prompt reads "No prompt was recorded for this file." and its copy button is disabled. **Delete** at the bottom right, below the Prompt section, asks to confirm, then takes the image out of the library: its file moves to the campaign's `deleted/images/` folder (a number is added to the name when one of that name was deleted before) and its entry leaves `data.json`, so it is gone from the grid and stays gone. A deleted image can be recovered by moving its file back into `images/` by hand. Documents that show it lose the picture. There is no Save button: a text field saves when it loses focus, a subtype saves as soon as it is picked, and closing the modal (Escape, the close button or a click outside) saves whatever was still being typed. Nothing is sent when the details have not changed. A caption shows Saving… then Saved., or the error. A name is required. The **Edit Details** image action opens the column with the modal on that image (the `imageSelection` store in `index.mjs` holds the chosen path) and closes the image preview if it is open.
- **Changes from elsewhere:** `announceLibraryChange()` (`image-library.mjs`) bumps the `libraryChanges` store, and the column loads the library again, so a kept generation shows up if the filter lets it.
- **Drag into a document:** a thumbnail can be dragged onto a document column, which adds the image above the paragraph it is dropped on, or at the end when it is dropped under the last paragraph (see [documents.md](documents.md)).
- **Right-click:** a thumbnail in the gallery and the image in the details modal both open the context menu with the image actions (the modal leaves out Edit Details). A click on the image in the details modal runs its **View Full Size** action: the image preview opens above the modal, and closing it goes back to the details. The context menu sits above modals (z-index 15000) and below select popovers.
- **Upload:** **Upload** in the menu opens the browser's file picker at once. Choosing a file uploads it straight away, with the label taken from the file name and the subtype guessed from it, and opens the new image's details modal, as Keep does for a generated image. A file whose name is taken gets a `-2`, `-3`… suffix.

Deleting and renaming image files is not in the column yet; do that in the campaign folder.

The player display adds **Show as Background**, **Show on the Left** and **Show on the Right** (see [player-display.md](player-display.md)).

Other features add image actions with `links.registerLinkAction('image', …)`; they show in the context menu, including a right-click in the Images column, where, outside pick mode, **Delete** follows under a divider and asks first as the properties' Delete does (`confirmImageDelete` in `images-panel.mjs`).

## Images in the UI

Every library image the UI shows behaves the same way, through `public/js/app-ui/images/image-actions.mjs`:

- `imageActionProps(path, { label, links, onView, extraMenuItems })` returns the props that give an element that behaviour: a **click** views the image full size (`links.viewTarget({ kind: 'image', path })`, the image preview; `onView` replaces it), a **right-click** lists the image actions followed by `extraMenuItems`, and it is **draggable** (`startImageDrag`), so it can be dropped on the player display or into a document. With no path (a web address, card art) it returns nothing.
- `ImageActionsImg` is an `<img>` with those props and its label as hover text.

Document images (the `image` renderer in `document-renderers.mjs`) and the homebrew editor's illustration use them. A new place that shows a library image does too.

Picking an image always uses the Images panel in pick mode: `ImagePickerModal` (`image-picker-modal.mjs`, 640px) for a component that opens its own modal, as the homebrew editor does, or a modal panel holding the panel (Insert image, Select image).

## Generate Media

**Generate** in the Images or Audio panel menu opens the Generate Media panel, floating over the columns (target `{ kind: 'image-generation', path: 'image-generation' }`, column view `image-generation`). The server talks to AnyTale (see [server.md](server.md#image-generation)); the browser only talks to the server. Code is in `public/js/app-ui/image-generation/`:

| File                      | What it holds                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `generation-api.mjs`      | Calls to `/api/image-generation/*`, the events stream, `workflowForSubtype`, `defaultInputs` and the remembered choices         |
| `generation-panel.mjs`    | The column body: the form, the results list and Keep                                                                            |
| `generation-settings.mjs` | The Image generation section of Settings (System menu): the AnyTale host select, Reconnect and `requestAnyTaleReconnect`        |
| `index.mjs`               | `imageGenerationFor`, `openGenerationColumn`, the `generationRequest` store, and `afterKeep` / `placeKeptImage` for kept images |

- **When AnyTale is down:** the column says AnyTale isn't reachable (with the address and the error) and points to Settings, whose **Image generation** section has the AnyTale host select and **Reconnect**; both make the column connect again. Nothing else in DM Tools depends on AnyTale.
- **Form:** **Type** (Image, Music or Ambience) and **Category** side by side (for Image: Any or an image category; for Music: a music type; Ambience has none), a workflow dropdown (AnyTale's visible text-to-image workflows by name, or its music workflows for a music type; see Music below), the prompt (Ctrl+Enter generates), the chosen workflow's extra inputs under a collapsed **Additional Options** panel (custom-ui `CollapsiblePanel` with `size="medium"`, a 14px header and a small chevron button, one size down), each by type (select, number, checkbox, text, textarea) at its default, and **Generate** at the right. An image category only steers the workflow; the properties after Keep ask for the category again. A helper's request can bring one too, which picks a workflow of the matching orientation when the chosen one doesn't fit (portrait and item → portrait, location and map → landscape) and becomes the kept image's subtype. The last workflow and each workflow's inputs are kept in `localStorage` (`gmtools.image-generation`).
- **Results:** under a **Generate Results** heading, newest first, from the server's event stream, so they survive closing the column or reloading the page. Each one has its name (AnyTale's caption name, else the prompt's first words; the full prompt is its tooltip) on top, on one line ending in an ellipsis when too long. Under it, a square the size of the Images grid's previews holds the cropped picture once it is ready, or for music and ambience the music preview (`MusicPreview`); beside it, from the top of the picture down, come the status as plain text, the progress bar (with AnyTale's step while running, full once ready, or the error), and at the bottom the actions, at the right: **Cancel** while running, **Keep** / **Discard** when ready, **Remove** after a failure. Clicking a picture, or **View Full Size** on its right-click menu, opens the image preview modal.
- **Keep:** saves the image in the library at once, with the generation's name and subtype, and opens `ImageDetailsModal` on it to change its label, subtype and tags (each saved as it is made). The Images column loads the new image. When the modal closes, the image goes into the source document, if any, and a note says so.

### Music

Picking a music type as the Type makes music (see [sound.md](sound.md)):

- The workflow dropdown lists AnyTale's text-to-audio workflows instead, Text to Music ones first, then by name (`workflowsForSubtype` in `generation-api.mjs`).
- A finished track shows an audio player in its result instead of a picture.
- **Keep** puts the track in the sound library (the campaign's `audio/` folder and `data.json`'s `bgms`) with the music type, makes an open Sound column load the library again, and opens the track details modal to name, type and tag it.
- **Brew** works the same way for an ambient loop: the workflows list Text to Sound ones first, the job's `subtype` is `brew`, and Keep records the sound as a brew (in `ambiences`, with no type).

### Generate image helper

**Generate Image…** in the writing helpers opens the column with the editor's selection as the prompt and a subtype from the document type (character → portrait, location → location, item → item). The generation remembers its source (`context: { editor, path }`, stored with the job on the server). After Keep, the image markdown goes in at that editor's cursor if the editor is still open; otherwise it is added as a new last paragraph of the source document and saved.
