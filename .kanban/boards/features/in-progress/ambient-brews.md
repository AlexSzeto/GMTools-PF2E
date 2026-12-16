---
version: 1
id: 'ambient-brews'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T02:30:00Z'
modified: '2026-12-16T02:30:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'f0'
---

# Ambient Brews

## Goal

The GM can lay a looping ambient sound, a brew, under the music. A link to a brew in a document starts it, the Sound column shows the brew playing with its own volume and lists the campaign's brews, the duck switch drops brews with the music, and the Generation column can make a brew with AnyTale's Text to Sound workflow.

## Stories

- [ ] `brew-generation.md` — Brew Generation
- [ ] `brew-library.md` — Brew Library
- [ ] `brew-playback.md` — Brew Playback
- [ ] `brews-in-sound-column.md` — Brews in the Sound Column

## Tickets

## Notes

- **Release 4 (Sound), feature 2 of 2.** From Alex's release plan, as relayed on 2026-12-16: "ambient-brews: brew links in documents, where a brew is a single looping ambient sound for now. Brews are added to the music management panel and to generation." The branch stacks on `music` (PR #13); its PR targets `music` until that merges.
- **A brew is one looping ambient sound "for now"**: the old app's `ambiences` list in `data.json` (`{ label, path }`, files in `audio/`), plus optional `tags`. Mixing several sounds into one brew is a later feature.
- **Brew links are decided by the library, not the link (Jarvis's call, 2026-12-16; flag for Alex in the PR).** Every link to an audio file renders the same way (kind `music`, from the `music` feature). Clicking one plays it on the brew channel when the library lists the file as an ambience, else on the music channel. So `[Rain](rain.ogg)` is a brew link because `rain.ogg` is a brew. The old app never linked audio from documents, so there was nothing to copy.
- **One switch ducks everything:** brews follow the same `Duck to 20%` switch as music.
- **The Sound panel spawns floating after PR #12** (from `music`'s notes); the Brews section goes wherever the panel goes.
- **Running at the same time:** the split-rows session changes the layout code; this feature stays inside `public/js/app-ui/sound/`, the sound and generation server domains, and registered views.
