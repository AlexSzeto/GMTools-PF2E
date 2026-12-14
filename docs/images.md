# Image library

The campaign's `images/` folder is the image library. The server lists it, keeps each image's details and takes uploads; the client shows images in documents, previews them full-sized and manages them in the **Images** panel.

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

- **Click:** opens the full-sized **Image preview** panel, with the image, its subtype and tags, and a button for each image action.
- **Right-click:** the context menu lists the image actions.

External images and links to other hosts stay plain links.

`public/js/app-ui/images/` holds the client side:

| File                      | What it holds                                                               |
| ------------------------- | --------------------------------------------------------------------------- |
| `image-library.mjs`       | Fetch, save and upload calls, `filterLibrary`, `imageSrc`, subtype labels   |
| `image-preview-panel.mjs` | The full-sized preview panel                                                |
| `index.mjs`               | `imagesFor`: registers the panels, the `image` viewer and the image actions |

## Images panel

**Images** in the top menu opens a floating panel with the whole library:

- **Filter:** a text box that matches every word in labels, paths and tags, and subtype chips (All, Location, Portrait, Item, Map).
- **Details:** choosing a thumbnail shows its label, subtype and tags (typed comma-separated, shown as pills) with **Save**, and a button for each image action. The **Edit details** image action opens the panel on that image.
- **Upload:** the Upload button shows a file picker. The label comes from the file name and the subtype is guessed from it; **Upload** sends the file with its details and selects the new image. A file whose name is taken gets a `-2`, `-3`… suffix.

Deleting and renaming image files is not in the panel yet; do that in the campaign folder.

The player display adds **Show as background**, **Show on the left** and **Show on the right** (see [player-display.md](player-display.md)).

Other features add image actions with `links.registerLinkAction('image', …)`; they show in the context menu and as buttons in the preview and the Images panel.
