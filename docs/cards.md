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

The schema is the rules library's (`server/resource/schemas/rules-entry.schema.json`, compiled in `server/features/rules/entry-schema.mjs`). `public/js/shared/card-format.mjs` reads cards on both sides (`cardHp`, `cardLevel`, `cardPerception`, `cardSpells`) and turns their lists into the fields' text and back (`formatSkills` and `parseSkills`, `formatRanks` and `parseRanks`, and so on).

Cards of the old DM tools (in `data.json`'s `cards` list) are not read. The server routes are in [server.md](server.md#reference-cards).

## Card art

`illustration` and `fullFrameImage` name a picture three ways: `card-illustrations/<file>` is a file in the campaign's `card-illustrations/` folder (served from `/campaign-card-art/<file>`), a web address is used as it is, and anything else is a picture of the image library (`images/`). The illustration picker lists the first two kinds of local picture.

## In the workspace

- **Cards everywhere show in full.** Outside pickers (Find, the link helpers), a card shows its whole stat block (`CreatureBlock` in `public/js/app-ui/rules/entry-block.mjs`, shared with library creatures). Spells, items and traits with a library id link to their entries. A card reloads whenever any card is saved or deleted (`cardChanges`).
- **Links.** `[the priest](card:Dagon)` in a document is a card link; a name with spaces is written `[two hounds](<card:Abyssal Hound>)` or `card:Abyssal%20Hound`. A click puts the card in the Cards panel; a right-click lists the card's actions. The `card:` scheme is registered with `registerLinkScheme` (`public/js/app-ui/workspace/link-schemes.mjs`), which the document renderer checks before document links; `rules:` plugs in the same way.
- **Cards in documents.** `![Dagon](card:Dagon)` (or `![Fireball](rules:spell/fireball)`) shows the whole card in the document, 340px wide, inline: cards in one paragraph sit side by side and wrap. A scheme draws these with the `embed` option of `registerLinkScheme` (`reference-embed.mjs`). A card in a document can be dragged out, has the card's right-click menu, and edits in place like any card. Dropping a card on a card in a document writes it right after that one, in the same paragraph (`insertReferenceAfter` in `reference-drag.mjs`); dropping it anywhere else in the document writes it as a paragraph, as images and audio drop. The dashed drop outline shows where it lands.
- **Cards panel** (top menu **Cards**, `public/js/app-ui/cards/card-tray.mjs`): a reading tray. It holds only the cards and rules entries sent to it, by a link click, **Find**, a menu, or a drop, up to 40 (`tray-store.mjs`); the tray and its layout are saved with the workspace layout (`layout.tray`). A **grid** shows the cards side by side; a **stack** overlaps them so each card's heading line shows, and hovering a card lifts all of it above the others. Each card can be dragged into a document, onto the Initiative or Party panel, has a right-click menu, a favorite heart and a remove button. **New card** saves a blank card under a free name (`New card`, `New card 2`) and opens its heading for editing.
- **Find** (top menu **Find**, `reference-search.mjs`): one search window, a modal, over the campaign's cards and the rules library, with a kind filter and a **Remaster only** switch. With nothing typed it lists favorites. A pick puts it in the Cards panel. **Insert card or rules…** (writing helper) is the same search; a pick writes the full card into the document at the cursor.
- **Editing in place** (`editable-card.mjs`, with the fields in `card-fields.mjs`): double-clicking a section of a card, or **Edit …** in its right-click menu, opens that section's fields where the section sits: name and traits, Perception, skills and items, defenses and HP, speed, strikes, spellcasting, abilities, feats and the description. Changes save on their own about a second after typing stops (`AUTOSAVE_DELAY`), and the status shows under the fields. **Done** or Escape closes the section. A rename is saved when the section closes; a name another card has shows an error and keeps the section open. Lists are typed as text: `Athletics +9, Stealth +6`; `25 feet, fly 40 feet`; `fire 10 (except magical)`; `arrows (20)`; a spell rank a line, `1: heal (x2), bless`, with `0:` for cantrips. Strikes, abilities and spellcasting groups are rows to add, move and remove. The description section has the illustration picker. Renaming a card does not change `card:` links or cards written in documents.
- **Delete card…** (right-click menu) asks first, deletes the card and takes it out of the Cards panel.
- **Make a card** (a library creature's actions, see [rules.md](rules.md#in-the-workspace)): saves a new card filled from the creature, with `basedOn` naming it, and puts it in the Cards panel.
- **Build from tables…** (right-click menu, `creature-builder-panel.mjs`): a modal that fills a card's numbers from GM Core's creature-building tables (`public/js/shared/gm-core-tables.mjs`, the old app's tables). The GM picks a level (−1 to 24), a size, a road map (Brute, Sniper, Cleric, Fighter, Rogue, Ranger) and each stat's tier, plus skills and strikes, and sees the stat block as it builds. **Use these numbers** replaces the card's level, size, numbers, strikes and traits and saves it; the name, description, illustration and `basedOn` stay (`mergeBuilt`). Where a table gives a range (skills, HP, resistances), the builder takes the top of it. The numbers come from `buildCreature` in `public/js/shared/creature-builder.mjs`.
- **Import from Pathbuilder…** (right-click menu): paste a Pathbuilder 2e JSON export (Menu, Export JSON) and **Import** replaces the card with the character and saves it: name, class, level, ancestry and heritage as traits, Perception, skills, attributes, AC, saves, HP, strikes, spellcasting and feats (`pathbuilderToCard` in `public/js/shared/pathbuilder.mjs`). Proficient ranks add the character's level.
- **Card panel** (`card` column view): a card docked in a column, from **Open in a column**. Layouts saved with the old `card-editor` column show the card the same way.
- **DCs panel** (top menu **DCs**, `dcs` column view, `public/js/app-ui/cards/dc-panel.mjs`): a DC by level, by proficiency (simple DCs) or by spell rank, adjusted for difficulty and rarity, with that basis's whole table below and the chosen row in bold. It floats like the Cards panel and keeps the last choices in `localStorage` (`gmtools.dcs`). `dcFor` in `creature-builder.mjs` does the sum.
