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

## Card art

`illustration` and `fullFrameImage` name a picture three ways: `card-illustrations/<file>` is a file in the campaign's `card-illustrations/` folder (served from `/campaign-card-art/<file>`), a web address is used as it is, and anything else is a picture of the image library (`images/`). The editor's picker lists the first two kinds of local picture.

## In the workspace

- **Links.** `[the priest](card:Dagon)` in a document is a card link; a name with spaces is written `[two hounds](<card:Abyssal Hound>)` or `card:Abyssal%20Hound`. A click floats the card over the columns; a right-click lists **Open in a column** (which docks a floating card) and **Edit card**. The `card:` scheme is registered with `registerLinkScheme` (`public/js/app-ui/workspace/link-schemes.mjs`), which the document renderer checks before document links; later schemes (`rules:`) plug in the same way.
- **Card panel** (`card` column view): the stat block, with the card's actions as buttons. It reloads whenever any card is saved or deleted (`cardChanges`).
- **Cards panel** (top menu **Cards**, `cards` column view): every card with a filter over name, type and traits. A click floats the card, a right-click lists its actions, **New card** opens the editor.
- **Card editor** (`card-editor` column view, opened docked beside; its path is the card's name, empty for a new card): name, type, traits (comma-separated), illustration with a picker, stat lines (name, action, text, **New line**, **Rule above**, move and remove), and the description, with a live stat block beside them. Nothing is saved before **Save**; **Cancel** asks first when there are changes, and **Delete** always asks. Saving a new or renamed card points the editor at the new name. Other features add buttons to its toolbar with `registerCardEditorTool`.
- **Build from tables** (card editor, `creature-builder-panel.mjs`): a modal that fills a card's numbers from GM Core's creature-building tables (`public/js/shared/gm-core-tables.mjs`, the old app's tables). The GM picks a level (−1 to 24), a size, a road map (Brute, Sniper, Cleric, Fighter, Rogue, Ranger) and each stat's tier, plus skills and strikes, and sees the stat block as it builds. **Use these numbers** replaces the draft's type, traits and stat lines; the name, description and illustration stay. Where a table gives a range (skills, HP, resistances), the builder takes the top of it. The numbers come from `buildCreature` in `public/js/shared/creature-builder.mjs`.
- **Import from Pathbuilder** (card editor): paste a Pathbuilder 2e JSON export (Menu, Export JSON) and **Import** replaces the draft's name, type, traits and stat lines (`pathbuilderToCard` in `public/js/shared/pathbuilder.mjs`). Proficient ranks add the character's level. Nothing is saved before **Save**.
- **DCs panel** (top menu **DCs**, `dcs` column view, `public/js/app-ui/cards/dc-panel.mjs`): a DC by level, by proficiency (simple DCs) or by spell rank, adjusted for difficulty and rarity, with that basis's whole table below and the chosen row in bold. It floats like the Cards panel and keeps the last choices in `localStorage` (`gmtools.dcs`). `dcFor` in `creature-builder.mjs` does the sum.
