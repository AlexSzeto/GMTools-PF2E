---
version: 1
id: 'card-illustration-images'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T18:00:00Z'
modified: '2026-12-28T20:11:15.974Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVV'
---

# Card illustrations use the app's image picker and image actions

## Goal

The homebrew editor picks a card's illustration with the same Images picker as Insert image, takes images dropped on it, and shows the illustration as a short banner with the same click, right-click and drag actions as any other image. Those image behaviours live in one place, so the next image shown in the UI gets them by using it.

## Tasks

### Phase 1 — Shared image picker and image actions

- [x] Complete initial implementation
  - New `public/js/app-ui/images/image-actions.mjs`: `imageActionProps(path, { label, links, onView })` returns the props that give an element the standard image behaviour (`IMAGE_ACTION_PROPS` below), and `ImageActionsImg` renders an `<img>` with them through `TooltipTarget` (tooltip = label). `extraMenuItems` (optional) adds items after the image actions in the right-click menu.
  - New `public/js/app-ui/images/image-picker-modal.mjs`: `ImagePickerModal({ title, onPick, onClose, state })`, a custom-ui `Modal` 640px wide holding `ImagesPanel` in pick mode with `autoFocus`, the same content as the Insert image (`helpers/image-helper-panel.mjs`) and Select image (`player-display/index.mjs`) modals.
  - `public/js/app-ui/documents/document-renderers.mjs` (`image` renderer): uses `imageActionProps` in place of its own click, right-click and drag handlers; its `onImage` override stays (`onView`).
  - `.claude/rules/client.md`, GM Tools editor rules: add "One picker per media type" (images: `ImagesPanel` in pick mode, through `ImagePickerModal` or a modal panel; audio: `SoundPanel` in pick mode) and "Images shown in the UI use `imageActionProps` / `ImageActionsImg`".
  - New `public/js/app-ui/images/image-actions.test.mjs`: a click views the image (`links.viewTarget({ kind: 'image', path })`, or `onView` when given); a right-click shows the registered image actions followed by `extraMenuItems`; a drag start carries `application/x-gmtools-image` with the path and label; an image that is not a library image (web address) gets no actions.
  - Existing document image tests (`documents/*.test.mjs`) keep passing unchanged.

### Phase 2 — The card editor's illustration

- [x] Complete initial implementation
  - `public/js/app-ui/cards/visual-card-editor.mjs` (`VisualCardEditor`):
    - An empty illustration slot opens `ImagePickerModal` (title "Set illustration"); picking an image sets `draft.illustration` to its library path. The old text field and its Pick a picture button go.
    - A set illustration of the image library renders with `ImageActionsImg`: click views it full size, right-click lists the image actions (View full size, Edit details, Show as background / on the left / on the right) then **Change illustration** (opens the picker) and **Remove illustration**, and dragging it carries the image to the player display or a document. An illustration from `card-illustrations/` or the web has no library image, so it shows plainly: a click opens the picker and the right-click menu lists Change and Remove only.
    - The illustration section (`[data-field="illustration"]`, empty or set) is a drop area for images (`isImageDrag` / `readImageDrag`): a dropped image becomes the illustration. It shows `dropAreaBorder(theme, true)` while one is over it and a transparent border of the same width otherwise.
    - The illustration is the card's full width inside its padding, 80px tall, `object-fit: cover`, `object-position: top`, everywhere a card illustration shows: the stat block's `.illustration` in `public/js/app-ui/rules/entry-block.mjs` (`statBlockClass`, used by the card grid, card view, rules entries and the editor; was up to 200px tall, contained).
  - Delete `public/js/app-ui/cards/illustration-picker.mjs` (its only caller is the editor).
  - Tests in `cards/visual-card-editor.test.mjs`: the empty slot opens the Images picker modal and a pick sets the illustration; a set illustration's right-click lists the image actions then Change illustration and Remove illustration, and Remove clears it; a dropped image sets the illustration and the area is outlined while it is over it; the stat block's illustration style is 80px tall with cover and top position (stylesheet text).
  - Update `docs/cards.md` (homebrew editor illustration) and `docs/images.md` or the doc that lists image actions (the shared image behaviour).

## Implementation Details

- **IMAGE_ACTION_PROPS** (what `imageActionProps` returns for a library image): `data-target="image:<path>"`, `draggable="true"`, `ondragstart` → `startImageDrag(event, { path, label })`, `ondragend` → `endImageDrag`, `onClick` → `onView?.()` or `links.viewTarget({ kind: 'image', path }, { title: label })`, `onContextMenu` → `showContextMenu` with `links.getLinkActions({ kind: 'image', path })` then `extraMenuItems`.
- **Library image**: a path served from the campaign's `images/` folder, as `campaignImagePath` (documents) and `cardImageSrc` (cards) tell it from `card-illustrations/…` and web addresses.
- **The image actions** are the `image` link actions, registered by `images/index.mjs` (View full size, Edit details) and `player-display/index.mjs` (Show as background, Show on the left, Show on the right).
- The illustration style lives in the stat block (`rules/entry-block.mjs`), so the editor and every shown card share it.
