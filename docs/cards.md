# Reference Cards

Reference cards are the stat blocks of a campaign's creatures and NPCs. A card is a creature entry in the rules library's format ([rules.md](rules.md)), so one stat block shows both, and a library creature can become a card.

## Card format

Each card is one file in the campaign, `cards/<slug of its name>.json`:

```json
{
  "id": "card/dagon",
  "kind": "creature",
  "name": "Dagon",
  "class": "Cleric",
  "level": 2,
  "size": "med",
  "traits": ["dwarf", "humanoid"],
  "perception": 8,
  "senses": ["darkvision"],
  "languages": ["Common", "Dwarven"],
  "skills": { "Religion": 9, "Athletics": 6 },
  "attributes": { "str": 4, "dex": 0, "con": 2, "int": 0, "wis": 3, "cha": 1 },
  "items": [{ "name": "healing potion", "count": 2 }],
  "ac": 17,
  "saves": { "fort": 9, "ref": 5, "will": 10 },
  "hp": 28,
  "speeds": { "land": 20 },
  "strikes": [
    {
      "name": "warhammer",
      "range": "melee",
      "actions": "1",
      "bonus": 9,
      "traits": ["shove"],
      "damage": "1d8+4 bludgeoning"
    }
  ],
  "abilities": [
    {
      "name": "Shield Block",
      "actions": "reaction",
      "category": "defensive",
      "body": "Dagon raises a shield."
    }
  ],
  "spellcasting": [
    {
      "name": "Divine Prepared Spells",
      "tradition": "divine",
      "type": "prepared",
      "dc": 19,
      "attack": 9,
      "ranks": [
        {
          "rank": 1,
          "spells": [{ "name": "heal", "id": "spell/heal", "count": 2 }]
        },
        { "rank": 0, "spells": [{ "name": "shield", "id": "spell/shield" }] }
      ]
    }
  ],
  "body": "Keeps the shrine.",
  "illustration": "card-illustrations/dagon.png",
  "basedOn": "creature/dwarf-priest"
}
```

- **`name`** names the card everywhere: in links, in the API and in combat. Names are unique, ignoring case. The server sets `id` (`card/<slug>`) and `kind` (`creature`) from it on every save.
- **`level`**, **`size`** (`tiny`, `sm`, `med`, `lg`, `huge`, `grg`), **`rarity`**, **`traits`** and an optional **`class`** make the heading: `Cleric 2`, or `Creature 2` without a class.
- **Numbers are numbers:** `perception`, `skills`, `attributes` (modifiers), `ac`, `saves` and `hp`. Notes that are not numbers go in `perceptionNote`, `languageNote`, `acNote`, `saveNote`, `hpNote` and `speedNote`.
- **`immunities`**; **`weaknesses`** and **`resistances`** as `{ type, value, note }`; **`speeds`** by kind (`land`, `fly`, `swim` and so on, in feet); **`feats`** for characters.
- **`strikes`**: `range` (`melee` or `ranged`), `actions`, `bonus`, `traits`, `damage` (dice and type in words) and optional `effects`.
- **`abilities`**: `category` places them in the stat block: `interaction` after the senses, `defensive` after HP, `offensive` after the strikes.
- **`spellcasting`**: groups with `tradition`, `type` (`prepared`, `spontaneous`, `innate`, `focus`, `ritual`), `dc`, `attack`, `focusPoints` and `ranks`, highest first; rank 0 is cantrips. A spell has `name`, an optional library `id`, a `count` for copies, and `frequency` (`at will`, `constant`) or a `note`.
- **`items`**: `name`, `count`, and an optional library `id`.
- **`body`** (markdown, shown as the description), **`illustration`**, **`fullFrameImage`** and **`basedOn`** (the library creature the card was made from) are optional. Fields the schema does not know are kept.

The schema is the rules library's (`server/resource/schemas/rules-entry.schema.json`, compiled in `server/features/rules/entry-schema.mjs`). `public/js/shared/card-format.mjs` reads cards on both sides (`cardHp`, `cardLevel`, `cardPerception`, `cardSpells`) and turns their lists into the editor's text and back (`formatSkills` and `parseSkills`, `formatRanks` and `parseRanks`, and so on).

Cards of the old DM tools (in `data.json`'s `cards` list) are not read. The server routes are in [server.md](server.md#reference-cards).

## Card art

`illustration` and `fullFrameImage` name a picture three ways: `card-illustrations/<file>` is a file in the campaign's `card-illustrations/` folder (served from `/campaign-card-art/<file>`), a web address is used as it is, and anything else is a picture of the image library (`images/`). The editor's picker lists the first two kinds of local picture.

## In the workspace

- **Links.** `[the priest](card:Dagon)` in a document is a card link; a name with spaces is written `[two hounds](<card:Abyssal Hound>)` or `card:Abyssal%20Hound`. A click floats the card over the columns; a right-click lists **Open in a column** (which docks a floating card) and **Edit card**. The `card:` scheme is registered with `registerLinkScheme` (`public/js/app-ui/workspace/link-schemes.mjs`), which the document renderer checks before document links; `rules:` plugs in the same way.
- **Card panel** (`card` column view): the stat block (`CreatureBlock` in `public/js/app-ui/rules/entry-block.mjs`, shared with library creatures), with the card's actions as buttons. Spells, items and traits with a library id link to their entries. It reloads whenever any card is saved or deleted (`cardChanges`).
- **Cards panel** (top menu **Cards**, `cards` column view): every card with a filter over name, heading (`Cleric 2`) and traits. A click floats the card, a right-click lists its actions, **New card** opens the editor.
- **Card editor** (`card-editor` column view, opened docked beside; its path is the card's name, empty for a new card; `public/js/app-ui/cards/card-editor.mjs`, with the draft in `card-draft.mjs`): name, level, size, class, traits, Perception and senses, languages, skills, attributes, items, AC and saves, HP, immunities, weaknesses and resistances, speeds, feats, the notes, rows for strikes, abilities and spellcasting groups (add, move and remove), the illustration with a picker and the description, with a live stat block beside them. Lists are typed as text: `Athletics +9, Stealth +6`; `25 feet, fly 40 feet`; `fire 10 (except magical)`; `arrows (20)`; a spell rank a line, `1: heal (x2), bless`, with `0:` for cantrips. On **Save**, each spell without a library id gets one when the library has a spell of exactly that name. Nothing is saved before **Save**; **Cancel** asks first when there are changes, and **Delete** always asks. Saving a new or renamed card points the editor at the new name. Other features add buttons to its toolbar with `registerCardEditorTool`.
- **Make a card** (a library creature's actions, see [rules.md](rules.md#in-the-workspace)): the new-card editor, filled from the creature, with `basedOn` naming it.
- **Build from tables** (card editor, `creature-builder-panel.mjs`): a modal that fills a card's numbers from GM Core's creature-building tables (`public/js/shared/gm-core-tables.mjs`, the old app's tables). The GM picks a level (−1 to 24), a size, a road map (Brute, Sniper, Cleric, Fighter, Rogue, Ranger) and each stat's tier, plus skills and strikes, and sees the stat block as it builds. **Use these numbers** replaces the draft's level, size, numbers, strikes and traits; the name, description, illustration and `basedOn` stay. Where a table gives a range (skills, HP, resistances), the builder takes the top of it. The numbers come from `buildCreature` in `public/js/shared/creature-builder.mjs`.
- **Import from Pathbuilder** (card editor): paste a Pathbuilder 2e JSON export (Menu, Export JSON) and **Import** replaces the draft with the character: name, class, level, ancestry and heritage as traits, Perception, skills, attributes, AC, saves, HP, strikes, spellcasting and feats (`pathbuilderToCard` in `public/js/shared/pathbuilder.mjs`). Proficient ranks add the character's level. Nothing is saved before **Save**.
- **DCs panel** (top menu **DCs**, `dcs` column view, `public/js/app-ui/cards/dc-panel.mjs`): a DC by level, by proficiency (simple DCs) or by spell rank, adjusted for difficulty and rarity, with that basis's whole table below and the chosen row in bold. It floats like the Cards panel and keeps the last choices in `localStorage` (`gmtools.dcs`). `dcFor` in `creature-builder.mjs` does the sum.

### Monster adjustments

A creature card (one with no `class`, so not a PC or NPC) can be shown with GM Core's **Elite** or **Weak** adjustment. Click its name in the card view (it has a dotted underline) and pick **Normal**, **Elite** or **Weak**. The panel stays where it is and shows "Elite Gannandorf" with every number adjusted; the card file is never changed. `adjustCard(card, adjustment)` in `public/js/shared/monster-adjustment.mjs` applies the rules:

- **Level**: Elite +1 (+2 from level −1 or 0); Weak −1 (−2 from level 1).
- **±2** to AC, saves, Perception, skills, strike attack bonuses, spell DCs and spell attacks, and every `DC <n>` in an ability's text.
- **Damage ±2**: the first dice of each strike's damage (`1d8+6 B` → `1d8+8 B`) and the dice in offensive abilities' text, with any roll they link to. Dice followed by a duration (`1d4 rounds`) are left alone. GM Core gives ±4 to abilities usable a limited number of times; those are not told apart, so every damage change is the smaller ±2.
- **HP**, by the starting level: Elite +10 (level 1 or lower), +15 (2–4), +20 (5–19), +30 (20+); Weak −10 (2 or lower), −15 (3–5), −20 (6–20), −30 (21+), never below 1.

The adjustment is part of the panel's target, `Gannandorf?adjustment=elite`, as rules links carry `?rank=`. So a saved layout keeps it, a document can link `[the elite guard](<card:Gannandorf?adjustment=elite>)`, **Join encounter** adds the adjusted creature, and the initiative row opens its card adjusted again. **Edit card** edits the card itself.

### Visual editor

A second editor, beside the form editor so the two can be compared: **New card (visual)** in the Cards panel, or **Edit card (visual)** on a card (`card-visual-editor` column view, `public/js/app-ui/cards/visual-card-editor.mjs`, with the draft in `visual-draft.mjs`).

- **The card as it will look.** The stat block in its usual order at normal size (16px name, 14px text; `statBlockClass(theme, { size: 'normal' })`). Every value is a slot: a filled one shows its value, an empty one is a **blank slot**, a faded dashed box naming its section in lowercase: "set perception", "set description" for a single value. Each list (traits, senses, languages, skills, items, immunities, weaknesses, resistances, speeds, strikes, abilities in each of their three places, spellcasting, feats) ends in a blank slot that adds an entry ("add sense", "add resistance", "add offensive ability"), and its entries reorder by drag and drop within the list; dropping an entry on that blank slot moves it to the end. The panel and modal inputs keep the form editor's example placeholders ("darkvision", "fire").
- **Editing.** A slot opens the **field panel** under it (`field-panel.mjs`), its input focused: Enter or a click outside applies, Escape cancels, and a list entry has **Remove**. A strike, ability, spellcasting group, skill, weakness or resistance opens a modal with all its fields instead. A changed level rolls the tiered numbers for the new level.
- **Core numbers.** A number with a GM Core table (Perception, attributes, AC, saves, HP, skills, strike attack, spell DC and attack, weaknesses and resistances; `CORE_STATS` in `public/js/shared/creature-builder.mjs`) shows its tier (None or the table's tiers) beside the number. With a tier, the number is kept as the table's roll plus an adjustment: Moderate rolled 15 and set to 17 is 15 + 2, and another tier or a reroll keeps the +2. A ranged table (HP, skills, weaknesses and resistances) rolls a whole number between its minimum and maximum, as the old creature creator did (`rollCore`); the others have one value per tier. A strike's damage table fills in the dice in front of the damage type. **Reroll** rolls every tiered number again and leaves the tiers as they are.
- **Build from tables** (`build-from-tables.mjs`): the form builder's layout cut down to what rolls numbers: a road map, the stat tiers, the skills and the strikes. It only sets tiers. **Confirm and roll** writes them to the card and rolls again: a number whose tier changed starts from the table's roll; one whose tier stayed keeps its adjustment. A road map's skills are matched by name and its strikes' tiers go on the card's strikes in order; its abilities are not added.
- **Saving** works as in the form editor. The card saves final numbers only: tiers and rolls last while the editor is open, so a card opened again starts with every tier at None.
