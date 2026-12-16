# Reference Cards

Reference cards are the stat blocks of a campaign's creatures, NPCs, hazards and items. They come from the old DM tools and keep its format, so a campaign's existing cards work as they are.

## Card format

Cards live in the campaign's `data.json` under `cards`:

```json
{
  "name": "Dagon",
  "type": "Cleric 2",
  "traits": ["Medium"],
  "stats": [
    { "name": "Perception", "text": "+8; darkvision" },
    { "name": "Str", "newline": true, "text": "+4" },
    { "name": "Dex", "text": "+2" },
    { "name": "AC", "hr": true, "text": "15" },
    { "name": "HP", "newline": true, "text": "28" },
    {
      "name": "Melee",
      "action": "single",
      "newline": true,
      "text": "Warhammer +9 1d6+4 B"
    }
  ],
  "description": "",
  "illustration": "card-illustrations/dagon.png"
}
```

- **`name`** names the card everywhere: in links, in the API and in combat. Names are unique, ignoring case.
- **`type`** is a kind and level, like `Creature 3` or `Cleric 2`. The number at its end is the card's level.
- **`traits`** are plain words. Size and rarity traits are shown first only because they are usually written first.
- **`stats`** are the stat lines in order. A line runs on after the one before it unless it has `newline: true`; `hr: true` draws a rule above it. `action` is one of `single`, `double`, `triple`, `free` or `reaction` (`turn` is read as three actions). `text` may use `**bold**`, `*italic*` and action glyph tokens such as `[single]`.
- **`description`**, **`illustration`** and **`fullFrameImage`** are optional; the images are paths inside the campaign folder.
- Any other field is kept as it is.

`public/js/shared/card-format.mjs` reads cards on both sides: `cardStat`, `cardHp`, `cardLevel`, `cardPerception` and the action glyphs.

The server routes are in [server.md](server.md).
