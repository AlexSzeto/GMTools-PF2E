# Ambient Brews

Completed 2026-12-16 · branch `ambient-brews` (PR #14, merged 2026-12-15; archived on `ui-adjustments`)

> The Brews section of the Sound column described here was replaced by the Audio panel and the Mixer in `ui-adjustments`; see [README.md](README.md).

## Goal

The GM can lay a looping ambient sound, a brew, under the music. A link to a brew in a document starts it, the Sound column shows the brew playing with its own volume and lists the campaign's brews, the duck switch drops brews with the music, and the generation column can make a brew with AnyTale's Text to Sound workflow.

## What shipped

- **Story** — Brew Library: a track becomes a brew or music; brews keep label and tags in `data.json`'s `ambiences`; uploads can be brews.
- **Story** — Brew Playback: a brew plays looping on its own channel under the music, with its own volume and the shared Duck switch; a link to a brew starts it.
- **Story** — Brews in the Sound Column: the playing brew with Stop and volume, the campaign's brews to play, and a music/brew switch in a track's details.
- **Story** — Brew Generation: Brew as the Type in the generation column offered Text to Sound, and Keep added the sound as a brew.

## Notable decisions

- **A brew is one looping ambient sound for now**: the old app's `ambiences` list (`{ label, path }`), plus optional `tags`. Mixing several sounds into one brew is a later feature.
- **The library decides what a link is, not the link.** Every link to an audio file renders the same way; clicking one plays it on the brew channel when the library lists the file as an ambience, else on the music channel. So making a track a brew changes what its links do.
- **One switch ducks everything**: brews follow the same Duck switch as music.

## Deferred / descoped

- Brews made of several mixed sounds.
