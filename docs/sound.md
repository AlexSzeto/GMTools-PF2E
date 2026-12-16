# Audio

The GM sees this feature as **Audio**; the code still calls it sound (`public/js/app-ui/sound/`).

Music plays in the GM's browser only, as it did in the old DM tools app; the player screen stays silent.

## The Audio panel

The top menu's **Audio** button opens the Audio panel floating over the columns, like the other special panels, or focuses it where it is (target `{ kind: 'sound', path: 'audio' }`, `openSoundColumn(state)` in `public/js/app-ui/sound/index.mjs`). It only manages the library, laid out like the Images panel (see [images.md](images.md)); live playback is in the Mixer.

- **Filter:** one text box; every word must appear in the name, path, Type (music, ambience), Category (the music type) or a tag.
- **Menu:** the menu button on its own row at the top right holds **Upload** and **Generate** (Generate Media set to music). A picking panel has no menu.
- **Grid:** each track is a `MusicPreview` (`music-preview.mjs`): a 96px square with its Type and Category at the top left, and at the bottom its time (the length, or the playhead while playing, `00:00`), a full-width scrubber on its own row, then play/stop and loop. Its background is the colour of its Type for the theme's mode, shaded by a brightness percent for its Category (see Preview backgrounds below). Previews play on the shared `globalAudioPlayer`, so one plays at a time, apart from the Mixer. A heart over each preview's top right adds the track to the current session's favorites (`audio/<path>`). Tracks sort favorites first, then by Type (music, then ambience), then by Category (in `MUSIC_TYPES` order, none last), then by name (`compareTracks`). The name sits under the preview. Clicking a track (but not its controls) opens its properties; right-clicking lists the music link actions.
- **Upload** opens the file browser for audio. The chosen file uploads at once as music, named from its file name with a category guessed from it, and its properties open.
- **Picking:** with `onPick` the panel picks a track instead of opening it. The Mixer opens it this way in the `sound-picker` modal, titled **Select Audio**.
- **Audio properties** (`track-details-modal.mjs`), laid out like Image properties with the music preview where the picture would be: **Name**, **Type** (Music or Ambience, saved as soon as it is picked: it moves the track between `bgms` and `ambiences`, and its links play on the other channel), **Category** (the music type, or None; music only) and **Tags** (comma-separated). There is no Save button: a text field saves when it loses focus, a select when one is picked, and anything unsaved when the modal closes. **Delete** at the bottom right asks to confirm, then removes the track's entry from `data.json` and leaves the file.

## The Mixer

The top menu's **Mixer** opens the live sound controls floating over the columns (target `{ kind: 'mixer', path: 'mixer' }`, `openMixer(state)`; `mixer-panel.mjs`). It has a row for the music channel, then one for ambience (the brew channel):

- Row 1: the track's name ("Nothing playing" / "No ambience" before anything plays).
- Row 2: its Type · Category ("Music · Combat", "Ambience"), from the cached library index.
- Row 3: the channel's volume slider, an icon button that opens the Sound panel as a modal to choose a track (choosing it plays it on that channel), and **Play** / **Stop**. After a Stop the row keeps the track, so Play starts it again.

Under the rows, the **Duck to 20%** switch lowers both channels. A play the browser refused shows in an error panel.

`public/js/app-ui/sound/sound-library.mjs` is the client for the library routes (`fetchSoundLibrary`, `saveTrackDetails`, `deleteTrackDetails`, `uploadTrack`, `filterTracks`), and `announceSoundLibraryChange()` makes an open Sound column load the library again.

## Preview backgrounds

Config's `audio.previewBackgrounds` (`server/config.default.json`, schema `server/resource/schemas/config.schema.json`) sets how music previews look, and nothing else:

- `types.music` and `types.ambience`: a `light` and a `dark` background colour.
- `categoryBrightness`: a brightness percent per music category (`exploration`, `combat`, `boss`, `town`, `tension`, `calm`); 100 leaves the colour as it is. An ambience, or music with no category, stays at 100.

`GET /api/audio/appearance` returns the section. The page loads it once at start (`loadPreviewAppearance()` in `public/js/app-ui/sound/preview-appearance.mjs`), and `previewBackground()` picks the colour for the theme's mode (`currentTheme.value.name`) and the brightness. The preview draws it on a layer behind its content with a CSS `brightness()` filter, so the text keeps its colours.

## Brews

A **brew** is one looping ambient sound (rain, a crackling fire, a crowd) that plays under the music on its own channel. In the library a brew is a track whose `kind` is `ambience`: an entry in `data.json`'s `ambiences`, the old app's list.

## Music and brew links

A link in a document to a campaign audio file is a music link (see [documents.md](documents.md)). Clicking it plays the track: on the brew channel when the library lists the file as a brew, else as music. So `[the rain](rain.ogg)` is a brew link because `rain.ogg` is a brew, and making a track a brew changes what its links do. The track is labelled with the link text; a link that shows only its path takes the library's label, else one made from the file name without `bgm`, `music` or `ost`. Right-clicking it lists:

- **Play**: the same as clicking.
- **Stop music** or **Stop brew**: fades that channel out.
- **Edit details**: opens the Sound column with the track's details modal (`trackSelection` in `public/js/app-ui/sound/index.mjs`).

## The sound player

`public/js/app-ui/sound/sound-player.mjs` holds the page's one player, `soundPlayer`, and `useSoundState()` for components that show it.

- Two channels, **music** and **brew**, each play one track at a time, looping, from `/campaign-audio/<path>`. A new track fades in over 1.5 seconds while the one before on that channel fades out and stops; playing the track already playing does nothing. A brew and a music track play together.
- Each channel has a volume (0 to 1, 0.8 at first).
- `sound-index.mjs` keeps the library by path (`soundIndex`), loaded on first use and again after `announceSoundLibraryChange()`; `channelFor(path)` says which channel a link plays on.
- The **duck** switch drops every channel to 20% of its volume (`DUCK_LEVEL`) and back, fading both ways, so the GM can talk over the music.
- Volumes and the duck switch are remembered in the browser's `localStorage` under `gmtools.sound`.
- Fades step the audio element's volume every 50 ms; there is no Web Audio graph.
- If the browser refuses to play (autoplay rules before the page has been clicked), the player's state carries an `error` and nothing is marked as playing.

## Generating music

The Image Generation column makes music too: picking a music type as its **Type** offers AnyTale's Text to Music workflows, a finished track plays in the result list, and **Keep** adds it to the library with that type and opens its details (see [images.md](images.md)'s Music). Picking **Brew** offers Text to Sound first, and Keep adds the sound as a brew.

The server side, the library of tracks and their details, is in [server.md](server.md)'s Sound library.
