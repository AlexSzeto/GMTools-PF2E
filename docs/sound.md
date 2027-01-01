# Audio

The GM sees this feature as **Audio**; the code still calls it sound (`public/js/app-ui/sound/`).

Music plays in the GM's browser only, as it did in the old DM tools app; the player screen stays silent.

## The Audio panel

The top menu's **Assets › Audio** opens the Audio panel floating over the columns, like the other special panels, or focuses it where it is (target `{ kind: 'sound', path: 'audio' }`, `openSoundColumn(state)` in `public/js/app-ui/sound/index.mjs`). It only manages the library, laid out like the Images panel (see [images.md](images.md)); live playback is in the Mixer.

- **Filter:** one text box; every word must appear in the name, path, Type (music, ambience), Category (the music type) or a tag.
- **Menu:** the menu button in the panel's header holds **Upload** and **Generate** (Generate Media set to music). A picking panel has no menu.
- **Grid:** each track is a `MusicPreview` (`music-preview.mjs`): a 96px square with its Type and Category at the top left, and at the bottom its time (the length, or the playhead while playing, `00:00`, right-aligned), a full-width scrubber on its own row, then, 4px under it, play/stop and loop. Its background is the colour of its Type for the theme's mode (the Light theme takes the light colour, Dark and Parchment the dark one, and in Parchment the preview's text is white on it and the scrubber's fill is the buttons' light brown, `secondary.background`), shaded by a brightness percent for its Category (see Preview backgrounds below). Previews play on the shared `globalAudioPlayer`, so one plays at a time, apart from the Mixer. A heart over each preview's top right adds the track to the current session's favorites (`audio/<path>`). Tracks sort favorites first, then by Type (music, then ambience), then by Category (in `MUSIC_TYPES` order, none last), then by name (`compareTracks`). The name sits above the preview, left-aligned on one line (a long name ends in an ellipsis; the full name is its tooltip). Clicking a track (but not its controls) opens its properties; right-clicking lists the music link actions, then, outside pick mode, **Delete** under a divider, which asks first as the properties' Delete does (`confirmTrackDelete` in `track-details-modal.mjs`). Outside pick mode a track can be dragged (by anything but its preview's controls and heart, which stay usable): onto a Mixer channel to play it there, or into a document (see [documents.md](documents.md)). The drag carries `application/x-gmtools-audio` with the track's path and label, and its audio link as `text/plain` (`sound/audio-drag.mjs`).
- **Upload** opens the file browser for audio. The chosen file uploads at once as music, named from its file name with a category guessed from it, and its properties open.
- **Picking:** with `onPick` the panel picks a track instead of opening it. The Mixer opens it this way in the `sound-picker` modal, titled **Select Audio**.
- **Audio properties** (`track-details-modal.mjs`), laid out like Image properties with the music preview where the picture would be: **Name**, **Type** (Music or Ambience, saved as soon as it is picked: it moves the track between `bgms` and `ambiences`, and its links play on the other channel: Channel 2 for an ambience, Channel 1 for music), **Category** (the music type, or None; music only) and **Tags** (comma-separated), then the **Prompt** section the same as Image properties (see [images.md](images.md)). There is no Save button: a text field saves when it loses focus, a select when one is picked, and anything unsaved when the modal closes. **Delete** at the bottom right asks to confirm, then takes the track out of the library: its file moves to the campaign's `deleted/audio/` folder (keeping its sub-folder; a number is added to the name when one of that name was deleted before) and its entries leave `data.json`'s `bgms` and `ambiences`, so it is gone from the list and stays gone. A deleted track can be recovered by moving its file back into `audio/` by hand. Links to it no longer play.

## The Mixer

The top menu's **Table › Mixer** opens the live sound controls floating over the columns (target `{ kind: 'mixer', path: 'mixer' }`, `openMixer(state)`; `mixer-panel.mjs`). The menu button in the panel's header holds **Stop All Playback**. The panel has one row per channel of the sound player, **Channel 1** to **Channel 3**; any track, music or ambience, plays on any channel:

- At the left, the loaded track's name (the channel's name while it is empty) and under it its Type · Category ("Music · Combat", "Ambience"; "Empty" with nothing loaded), from the cached library index.
- To their right, centred, three icon buttons: **Choose** (a folder) opens the Audio panel as the **Select Audio** modal, and choosing a track plays it on that channel; **Play** / **Stop**; and **Unload**, which stops the channel and frees it. After a Stop the row keeps the track, so Play starts it again.
- Under them, the channel's volume slider, with no label text.
- Each row is a drop area: a track dragged from the Audio panel and dropped on it plays on that channel (labelled from the library), and the row shows the shared dashed drop outline (`dropAreaBorder`) while the track is over it.

A play the browser refused shows in an error panel.

`public/js/app-ui/sound/sound-library.mjs` is the client for the library routes (`fetchSoundLibrary`, `saveTrackDetails`, `deleteTrack`, `uploadTrack`, `filterTracks`), and `announceSoundLibraryChange()` makes an open Sound column load the library again.

## Preview backgrounds

Config's `audio.previewBackgrounds` (`server/config.default.json`, schema `server/resource/schemas/config.schema.json`) sets how music previews look, and nothing else:

- `types.music` and `types.ambience`: a `light` and a `dark` background colour.
- `categoryBrightness`: a brightness percent per music category (`exploration`, `combat`, `boss`, `town`, `tension`, `calm`); 100 leaves the colour as it is. An ambience, or music with no category, stays at 100.

`GET /api/audio/appearance` returns the section. The page loads it once at start (`loadPreviewAppearance()` in `public/js/app-ui/sound/preview-appearance.mjs`), and `previewBackground()` picks the colour for the theme's mode (`currentTheme.value.name`) and the brightness. The preview draws it on a layer behind its content with a CSS `brightness()` filter, so the text keeps its colours.

## Brews

A **brew** is one looping ambient sound (rain, a crackling fire, a crowd) that plays beside the music on another channel (Channel 2 from a document link). In the library a brew is a track whose `kind` is `ambience`: an entry in `data.json`'s `ambiences`, the old app's list.

## Music and brew links

A link in a document to a campaign audio file is a music link (see [documents.md](documents.md)). Clicking it plays the track: on Channel 2 when the library lists the file as a brew (an ambience), else on Channel 1. So `[the rain](rain.ogg)` is a brew link because `rain.ogg` is a brew, and making a track a brew changes what its links do. The track is labelled with the link text; a link that shows only its path takes the library's label, else one made from the file name without `bgm`, `music` or `ost`. Right-clicking it lists:

- **Play in Channel 1**, **Play in Channel 2**, **Play in Channel 3**: one per channel of the player (`CHANNELS`), so a new channel gets its own.
- **Edit Details**: opens the Sound column with the track's details modal (`trackSelection` in `public/js/app-ui/sound/index.mjs`).

### Audio links

A link with the `audio` scheme, `[Label](audio:path)` with the path under the campaign `audio/` folder, is an audio link (the scheme is registered through `registerLinkScheme` in `public/js/app-ui/workspace/link-schemes.mjs`, the same mechanism as Release 5's `card:` links). In a document's formatted view it is drawn by `AudioLinkPreview` (`sound/audio-link-preview.mjs`): the link text on its own line, in the text colour rather than link colours, then a `MusicPreview` with `fullWidth` (the document's width) and `padding="medium"` (8px; 104px high, so its content has the grid preview's room) showing the track's Type and Category from the library. The preview's own play and loop buttons play it as the Audio panel's previews do; clicking the name plays it like a music link (Channel 2 for a brew, else Channel 1), and right-clicking anywhere on it lists the same actions as a music link, above. An audio link drags like an Audio panel track (onto a Mixer channel, or into a document), except from the preview's play and loop buttons and scrubber. Insert audio (see [helpers.md](helpers.md)) writes these links. A plain link to an audio file stays an inline music link.

## The sound player

`public/js/app-ui/sound/sound-player.mjs` holds the page's one player, `soundPlayer`, and `useSoundState()` for components that show it.

- `CHANNEL_COUNT` (3) numbered channels, `CHANNELS` (`'1'`, `'2'`, `'3'`), named "Channel 1"… by `channelLabel()`. Each plays one track at a time, looping, from `/campaign-audio/<path>`. A new track fades in over 1.5 seconds while the one before on that channel fades out and stops; playing the track already playing does nothing. Channels play together.
- The state holds `channels[id]`: `{ path, label, playing }` while a track is loaded, else null. `play(track, id)`, `stop(id)` (fades out and keeps the track loaded), `unload(id)` (stops and frees the channel), `stopAll()` and `setVolume(id, volume)`.
- Each channel has a volume (0 to 1, 0.8 at first), remembered in the browser's `localStorage` under `gmtools.sound`. Volumes saved before the channels were numbered move over: music to Channel 1, the brew to Channel 2.
- `sound-index.mjs` keeps the library by path (`soundIndex`), loaded on first use and again after `announceSoundLibraryChange()`; `channelFor(path)` says which channel a document link plays on (`AMBIENCE_CHANNEL` for an ambience, else `MUSIC_CHANNEL`).
- Fades step the audio element's volume every 50 ms; there is no Web Audio graph.
- If the browser refuses to play (autoplay rules before the page has been clicked), the player's state carries an `error` and the channel keeps the track, not playing.

## Generating music

The Image Generation column makes music too: picking a music type as its **Type** offers AnyTale's Text to Music workflows, a finished track plays in the result list, and **Keep** adds it to the library with that type and opens its details (see [images.md](images.md)'s Music). Picking **Brew** offers Text to Sound first, and Keep adds the sound as a brew.

The server side, the library of tracks and their details, is in [server.md](server.md)'s Sound library.
