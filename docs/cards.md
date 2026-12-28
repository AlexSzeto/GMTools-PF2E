# Reference Cards

Reference cards are the stat blocks of a campaign's creatures and NPCs. A card is a creature entry in the rules library's format ([rules.md](rules.md)), so one stat block shows both, and a library creature can become a card.

**The app calls them homebrews.** Every label people read says "homebrew" (**New homebrew**, **Edit homebrew**, **Make a homebrew**). The code, the `card:` link scheme, the `card`/`cards` view kinds, the `/api/campaign/cards` routes and the campaign's `cards/` folder keep the old word, so documents, saved layouts and campaigns keep working. This page says "card" for the record and "homebrew" for the labels.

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
- **`body`** (markdown, shown as the description), **`illustration`**, **`fullFrameImage`**, **`basedOn`** (the library creature the card was made from) and **`roadMap`** (the road map Build from tables last used, a `ROAD_MAPS` name, at most 40 characters) are optional. Fields the schema does not know are kept.

The schema is the rules library's (`server/resource/schemas/rules-entry.schema.json`, compiled in `server/features/rules/entry-schema.mjs`). `public/js/shared/card-format.mjs` reads cards on both sides (`cardHp`, `cardLevel`, `cardPerception`, `cardSpells`) and turns their lists into the editor's text and back (`formatSkills` and `parseSkills`, `formatRanks` and `parseRanks`, and so on).

Cards of the old DM tools (in `data.json`'s `cards` list) are not read. The server routes are in [server.md](server.md#reference-cards).

## Card art

`illustration` and `fullFrameImage` name a picture three ways: `card-illustrations/<file>` is a file in the campaign's `card-illustrations/` folder (served from `/campaign-card-art/<file>`), a web address is used as it is, and anything else is a picture of the image library (`images/`). The homebrew editor picks from the image library (the third kind); cards that already name card art or a web address keep it.

## In the workspace

- **Links.** `[the priest](card:Dagon)` in a document is a card link; a name with spaces is written `[two hounds](<card:Abyssal Hound>)` or `card:Abyssal%20Hound`. A click floats the card (`openCard`; [workspace.md](workspace.md#floating-panels)), or focuses it wherever it is already open; a right-click lists **Open in the Card Grid** (which also docks a floating card there) and **Edit homebrew**. The `card:` scheme is registered with `registerLinkScheme` (`public/js/app-ui/workspace/link-schemes.mjs`), which the document renderer checks before document links; `rules:` plugs in the same way.
- **Link cards.** A card link on a line of its own shows in a document's formatted view as the card's condensed stat block, and a homebrew dragged from the Rules and Homebrews results or the Card Grid into a document goes in as one ([documents.md](documents.md#formatted-view)).
- **Card panel** (`card` column view): the stat block (`CreatureBlock` in `public/js/app-ui/rules/entry-block.mjs`, shared with library creatures), with the card's actions in a menu button (`PanelMenuButton`, `data-actions-menu`) at the top; in the Card Grid there is no menu button but a close button, and the same actions, **Float** and **Close panel** are in the card's right-click menu. Spells, items and traits with a library id link to their entries, and an item without one links to the item entry of its name (see [rules.md](rules.md#item-links)); a name no item entry has stays plain text. It reloads whenever any card is saved or deleted (`cardChanges`).
- **Finding homebrews**: the **Rules and Homebrews** panel ([rules.md](rules.md#in-the-workspace)) lists every card first, filtered over name, heading (`Cleric 2`) and traits (`filterCards`). A click floats the card, a right-click lists its actions, **New homebrew** opens the editor. The retired Cards panel's `cards` view kind opens that panel, so a saved layout still works.
- **Homebrew editor**: the visual editor below, the only one. **New homebrew** in the Rules and Homebrews panel, **Edit homebrew** on a card and **Make a homebrew** on a library creature open it docked beside.
- **Make a homebrew** (a library creature's actions, see [rules.md](rules.md#in-the-workspace)): the new-card editor, filled from the creature, with `basedOn` naming it (`openVisualCardEditorWith`).
- **DCs panel** (top menu **DCs**, `dcs` column view, `public/js/app-ui/cards/dc-panel.mjs`): a DC by level, by proficiency (simple DCs) or by spell rank, adjusted for difficulty and rarity, with that basis's whole table below and the chosen row in bold. It floats like the Rules and Homebrews panel and keeps the last choices in `localStorage` (`gmtools.dcs`). `dcFor` in `creature-builder.mjs` does the sum.

### Monster adjustments

A creature card (one with no `class`, so not a PC or NPC) can be shown with GM Core's **Elite** or **Weak** adjustment. Click its name in the card view (it has a dotted underline) and pick **Normal**, **Elite** or **Weak**. The panel stays where it is and shows "Elite Gannandorf" with every number adjusted; the card file is never changed. `adjustCard(card, adjustment)` in `public/js/shared/monster-adjustment.mjs` applies the rules:

- **Level**: Elite +1 (+2 from level −1 or 0); Weak −1 (−2 from level 1).
- **±2** to AC, saves, Perception, skills, strike attack bonuses, spell DCs and spell attacks, and every `DC <n>` in an ability's text.
- **Damage ±2**: the first dice of each strike's damage (`1d8+6 B` → `1d8+8 B`) and the dice in offensive abilities' text, with any roll they link to. Dice followed by a duration (`1d4 rounds`) are left alone. GM Core gives ±4 to abilities usable a limited number of times; those are not told apart, so every damage change is the smaller ±2.
- **HP**, by the starting level: Elite +10 (level 1 or lower), +15 (2–4), +20 (5–19), +30 (20+); Weak −10 (2 or lower), −15 (3–5), −20 (6–20), −30 (21+), never below 1.

The adjustment is part of the panel's target, `Gannandorf?adjustment=elite`, as rules links carry `?rank=`. So a saved layout keeps it, a document can link `[the elite guard](<card:Gannandorf?adjustment=elite>)`, **Join encounter** adds the adjusted creature, and the initiative row opens its card adjusted again. **Edit homebrew** edits the card itself.

### Homebrew editor

The editor shows the card as it will look and edits it in place (`card-visual-editor` column view, `public/js/app-ui/cards/visual-card-editor.mjs`, with the draft in `visual-draft.mjs`). Its path is the card's name, empty for a new card. It replaced a form editor (`card-editor.mjs`), whose `card-editor` view kind still opens this editor so saved layouts keep working.

- **The card as it will look.** The stat block in its usual order at normal size (16px name, 14px text; `statBlockClass(theme, { size: 'normal' })`). Every value is a slot: a filled one shows its value, an empty one is a **blank slot**, a faded dashed box naming its section in lowercase: "set perception", "set description" for a single value. Each list (traits, senses, languages, skills, items, immunities, weaknesses, resistances, speeds, strikes, abilities in each of their three places, spellcasting, feats) ends in a blank slot that adds an entry ("add sense", "add resistance", "add offensive ability"), and its entries reorder by drag and drop within the list; dropping an entry on that blank slot moves it to the end. The panel and modal inputs show example placeholders ("darkvision", "fire").
- **Editing.** A slot opens the **field panel** under it (`field-panel.mjs`), its input focused: Enter or a click outside applies, Escape cancels, and a list entry has **Remove**. A strike, ability, spellcasting group, skill, weakness or resistance opens a modal with all its fields instead. A changed level rolls the tiered numbers for the new level.
- **Core numbers.** A number with a GM Core table (Perception, attributes, AC, saves, HP, skills, strike attack, spell DC and attack, weaknesses and resistances; `CORE_STATS` in `public/js/shared/creature-builder.mjs`) shows its tier (None or the table's tiers) beside the number. With a tier, the number is kept as the table's roll plus an adjustment: Moderate rolled 15 and set to 17 is 15 + 2, and another tier or a reroll keeps the +2. A ranged table (HP, skills, weaknesses and resistances) rolls a whole number between its minimum and maximum, as the old creature creator did (`rollCore`); the others have one value per tier. A strike's damage table fills in the dice in front of the damage type. **Reroll** rolls every tiered number again and leaves the tiers as they are.
- **Build from tables** (`build-from-tables.mjs`): GM Core's creature-building tables (`public/js/shared/gm-core-tables.mjs`), cut down to what rolls numbers: a road map, the stat tiers, the skills and the strikes. It only sets tiers. **Confirm and roll** writes them to the card and rolls again: a number whose tier changed starts from the table's roll; one whose tier stayed keeps its adjustment. A road map's skills are matched by name and its strikes' tiers go on the card's strikes in order; its abilities are not added. The road map confirmed (or None) is saved as the card's `roadMap`, and the modal opens on it next time, even after the card is reopened. Only the map is saved: the tiers start at None on a reopened card, as every tier does.
- **Illustration.** An empty illustration slot opens the **Set illustration** picker, the Images panel in pick mode (`ImagePickerModal`, the same picker as Insert image and Select image); picking an image sets the card's `illustration` to its library path. A set illustration is a banner the card's width, 80px tall, `object-fit: cover` from the top, as on every card (the stat block's `.illustration`, `rules/entry-block.mjs`). A library illustration has the standard image behaviour (`ImageActionsImg`, see [images.md](images.md#images-in-the-ui)): a click views it full size, a right-click lists the image actions and then **Change illustration** (the picker) and **Remove illustration**, and it can be dragged to the player display or into a document. Card art and web addresses have no library image, so a click opens the picker and the menu lists only Change and Remove. The illustration's area (`[data-field="illustration"]`, empty or set) takes an image dropped on it, from the Images column, a document or the player display, with the shared dashed drop outline.
- **Import from Pathbuilder** (`pathbuilder-import.mjs`): paste a Pathbuilder 2e JSON export (Menu, Export JSON) and **Import** replaces the draft with the character: name, class, level, the ancestry as a trait (a heritage only when it is a versatile heritage), senses, Perception, skills, attributes, items, AC, saves, HP, resistances, strikes, spellcasting with focus spells and rituals, and feats (`pathbuilderToCard` in `public/js/shared/pathbuilder.mjs`; [pathbuilder.md](pathbuilder.md) maps every field). Proficient ranks add the character's level. The description, illustration and `basedOn` stay. Nothing is saved before **Save**.
- **Saving.** Nothing is saved before **Save**. Each spell without a library id gets one when the library has a spell of exactly that name (`withSpellIds` in `card-draft.mjs`). A taken name shows an error; saving a new or renamed card points the editor at the new name. The editor has no Cancel: closing its panel drops unsaved changes. **Delete** always asks first. The card saves final numbers only: tiers and rolls last while the editor is open, so a card opened again starts with every tier at None.
