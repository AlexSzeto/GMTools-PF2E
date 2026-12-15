# Image library

The campaign's `images/` folder is the image library. The server lists it, keeps each image's details and takes uploads; the client shows images in documents, previews them full-sized and manages them in the **Images** column.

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

- **Click:** opens the full-sized **Image preview** panel. Its title is the image's label (set with `registry.setPanelTitle` once the library answers), and it shows only the picture and its tags: no subtype, file name or action buttons.
- **Right-click:** the context menu lists the image actions.

External images and links to other hosts stay plain links.

`public/js/app-ui/images/` holds the client side:

| File                      | What it holds                                                                                                        |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `image-library.mjs`       | Fetch, save and upload calls, `filterLibrary`, `imageSrc`, subtype labels                                            |
| `image-preview-panel.mjs` | The full-sized preview panel                                                                                         |
| `images-panel.mjs`        | The Images column body and `SubtypeSelect`, shared with the Insert image helper                                      |
| `index.mjs`               | `imagesFor`: registers the Images column and menu entry, the preview panel, the `image` viewer and the image actions |

## Images column

**Images** in the top menu opens the library as a workspace column beside the documents (target `{ kind: 'images', path: 'images' }`, column view `images`), so it sizes, moves and closes like any other column and is restored with the layout:

- **Filter:** a text box that matches every word in labels, paths and tags, and a subtype dropdown (All, Location, Portrait, Item, Map).
- **Details:** choosing a thumbnail opens a modal (custom-ui `Modal`) with the image and its label, subtype (a dropdown, with None) and tags (typed comma-separated, shown as pills). There is no Save button: a text field saves when it loses focus, a subtype saves as soon as it is picked, and closing the modal (Escape, the close button or a click outside) saves whatever was still being typed. Nothing is sent when the details have not changed. A caption shows Saving… then Saved., or the error. A label is required. The **Edit details** image action opens the column with the modal on that image (the `imageSelection` store in `index.mjs` holds the chosen path) and closes the full-sized preview if it is open.
- **Right-click:** a thumbnail in the gallery and the image in the details modal both open the context menu with the image actions (the modal leaves out Edit details). The context menu sits above modals (z-index 15000) and below select popovers.
- **Upload:** the Upload button, in the column's action row at the top right, shows a file picker. The label comes from the file name and the subtype is guessed from it; **Upload** sends the file with its details and opens the new image's details modal. A file whose name is taken gets a `-2`, `-3`… suffix.

Deleting and renaming image files is not in the column yet; do that in the campaign folder.

The player display adds **Show as background**, **Show on the left** and **Show on the right** (see [player-display.md](player-display.md)).

Other features add image actions with `links.registerLinkAction('image', …)`; they show in the context menu, including a right-click in the Images column.

## Image generation

**Generate image** in the top menu opens the Image Generation column (target `{ kind: 'image-generation', path: 'image-generation' }`, column view `image-generation`). The server talks to AnyTale (see [server.md](server.md#image-generation)); the browser only talks to the server. Code is in `public/js/app-ui/image-generation/`:

| File                   | What it holds                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `generation-api.mjs`   | Calls to `/api/image-generation/*`, the events stream, `workflowForSubtype`, `defaultInputs` and the remembered choices         |
| `generation-panel.mjs` | The column body: the form, the results list, the Keep modal and the full-sized view                                             |
| `index.mjs`            | `imageGenerationFor`, `openGenerationColumn`, the `generationRequest` store, and `afterKeep` / `placeKeptImage` for kept images |

- **When AnyTale is down:** the column says AnyTale isn't reachable (with the address and the error) and offers **Reconnect**. Nothing else in DM Tools depends on AnyTale.
- **Form:** a subtype dropdown, a workflow dropdown (AnyTale's visible text-to-image workflows, with their orientation), the prompt (Ctrl+Enter generates) and the chosen workflow's extra inputs, each by type (select, number, checkbox, text, textarea) at its default. Picking a subtype picks a workflow of the matching orientation when the chosen one doesn't fit: portrait and item → portrait, location and map → landscape. The last workflow, subtype and each workflow's inputs are kept in `localStorage` (`gmtools.image-generation`).
- **Results:** newest first, from the server's event stream, so they survive closing the column or reloading the page. A running generation shows a progress bar with AnyTale's step and **Cancel**; a finished one shows the image, AnyTale's caption and **Keep** / **Discard**; a failed one shows the error and **Remove**. Clicking or right-clicking a result image opens it full size.
- **Keep:** a modal with label (AnyTale's caption name, else the prompt's first words), subtype and tags. **Keep in library** adds the image to the library, opens the Images column with it selected, and notifies.

### Generate image helper

**Generate image…** in the writing helpers opens the column with the editor's selection as the prompt and a subtype from the document type (character → portrait, location → location, item → item). The generation remembers its source (`context: { editor, path }`, stored with the job on the server). After Keep, the image markdown goes in at that editor's cursor if the editor is still open; otherwise it is added as a new last paragraph of the source document and saved.
