# Sound

Music plays in the GM's browser only, as it did in the old DM tools app; the player screen stays silent.

## The Sound column

The top menu's **Sound** button opens the Sound panel floating over the columns, like the other special panels (Images, Player display, Image generation), or focuses it where it is; its dock button puts it in the first free place among the columns. There is one, since there is one library (target `{ kind: 'sound', path: 'audio' }`, `openSoundColumn(state)` in `public/js/app-ui/sound/index.mjs`, which calls `state.openFloating`). Music keeps playing while it floats, docks or closes.

- **Now playing** shows the music track's label (or "Nothing playing") and the **Brew** line the brew's (or "No brew"), each with its own **Stop**, then the **Music volume** and **Brew volume** sliders and the **Duck to 20%** switch. A play the browser refused shows in an error panel.
- Below it, a text filter (every word must match the label, path or a tag) and a **Type** dropdown (All or one music type) narrow the campaign's music. Ambiences are not listed.
- Each track is a row: its label, then its type and tags as plain text. The one playing says "playing". Clicking a row plays it; right-clicking lists the music link actions.
- Under the music, **Brews** lists the brews the same way, matched by the text filter (the type filter is for music only). Clicking one plays it on the brew channel.
- **Upload** (in the column's action row) opens the file browser for audio. The chosen file uploads at once as music, labelled from its file name with a type guessed from it, and its details modal opens, where Kind can make it a brew.
- The **track details** modal (`track-details-modal.mjs`) edits the label, the **Kind** (Music or Brew, saved as soon as it is picked: it moves the track between the music list and Brews, and its links play on the other channel), the music type (or None, for music only) and the tags (comma-separated). There is no Save button: a text field saves when it loses focus, the type when one is picked, and anything unsaved when the modal closes; a caption says Saving… then Saved., and errors show in an error panel. Its **Play** button plays the track.

`public/js/app-ui/sound/sound-library.mjs` is the client for the library routes (`fetchSoundLibrary`, `saveTrackDetails`, `uploadTrack`, `filterTracks`), and `announceSoundLibraryChange()` makes an open Sound column load the library again.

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
