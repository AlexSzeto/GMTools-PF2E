# Combat

Combat is the initiative list the GM runs at the table: who is in the fight, whose turn it is, each creature's hit points and what it has used up. The players see only the turn order.

## Combat format

Combat lives in GM data under `combat`, so a fight comes back after a reload or a restart:

```json
{
  "combat": {
    "active": true,
    "turn": 1,
    "entries": [
      {
        "id": "m5x1a2b3c4d",
        "name": "Abyssal Hound 2",
        "kind": "npc",
        "initiative": 15,
        "hp": 12,
        "maxHp": 18,
        "notes": "hiding behind the cart",
        "card": "Abyssal Hound",
        "uses": [
          { "label": "healing potion", "count": 1, "kind": "item" },
          {
            "label": "fear",
            "id": "spell/fear?rank=1",
            "count": 2,
            "kind": "spell",
            "rank": 1
          }
        ],
        "conditions": [
          { "id": "condition/frightened", "value": 2 },
          { "id": "condition/prone", "value": null },
          { "text": "Marked by the ranger", "value": 0 }
        ]
      }
    ]
  }
}
```

- `active`: whether the encounter has started. Before it starts, entries can be added and given initiative; `turn` is 0. There is no round count: GM data saved with a `round` loses it when loaded or saved.
- `turn`: the index of the entry whose turn it is.
- `entries`: the fight in turn order, up to 100.
  - `id`: made when the entry is added; it keeps the turn on the right entry when the list is sorted or changed.
  - `name`: copies of one creature share it (see Copies below); a rename to a name another row has gets a number (`Bandit 2`).
  - `kind`: `pc` for a player character, `npc` for everything else, the party's NPCs included.
  - `member`: the id of the party member the row is for (PCs and the party's NPCs), else `""`.
  - `initiative`: a number the GM types, or `null`. The app never rolls it.
  - `hp` and `maxHp`: whole numbers, or `null` when unknown.
  - `notes`: the GM's notes; blank when the entry joins, or `Token n` for a copy.
  - `card`: the reference card (homebrew) the entry came from, if any.
  - `rules`: the rules library creature the entry came from (`creature/goblin-warrior`), if any; `card` is then `""`.
  - `adjustment`: `elite` or `weak` when the card or creature joined with that monster adjustment, else `""`. The row's **Show the Homebrew** or **Show the Stat Block** opens it with it.
  - `uses`: what the entry can use up, one stack per item or spell: its `label`, how many are left (`count`, 0 to 99), its `kind` (`item` or `spell`) and a spell's `rank`. A use from the rules library has its `id`, with the rank a spell was prepared at. Uses saved by an earlier build (one `{ label, used }` per copy) become stacks of the copies not used when loaded or saved (`stackUses`).
  - Entries saved by an earlier build with `ac` and `perception` lose those fields when loaded or saved; any other unknown field is refused.
  - `conditions`: up to 30, each either a library condition's `id` or the GM's own `text` (1 to 80 characters), never both, and a `value` (0 to 99) or `null` for none. Any condition can have a number, whether or not the rules give it one.

## Uses from a card

Adding a reference card lists its consumables as stacks:

- **Items:** a stack per item, counting its `count` (2 healing potions are one stack of 2).
- **Spells:** a stack per spell and rank, counting its copies, with its library id and rank when the card has one. The same spell listed twice at one rank is one stack. Cantrips, spells with a frequency (constant, at will), focus spells and rituals are not tracked, because they do not run out.

In the Initiative panel a combatant's second line shows **Items (n)** and **Spells (n)**, n being the stacks with any left. Each opens a popup panel under it (`PopupPanel`, `public/js/app-ui/workspace/popup-panel.mjs`): items on one line, spells on a line per rank led by its label (`1st fear ×2, bless`), as on the card. A stack used up is struck through, and stays so it can be added back.

A use works like a condition. A click opens its rules entry (a spell at its rank). An item use without an id links to the item entry of its name, matched as in [rules.md](rules.md#item-links) (`healing potion` matches no entry, `Healing Potion (Minor)` does); the use is not rewritten, and a name that matches nothing keeps its menu on a click. A right-click opens its menu: **Add one**, **Subtract one** and **Set the Number…**. The popup stays open throughout. Its button closes it again, as do Escape and a click outside it.

### Popup layers

Popups can stack: the Items popup, its right-click menu, then the number prompt. Each joins one stack in `public/js/app-ui/workspace/popup-layers.mjs`, in the order they opened.

A single listener decides what a click closes. It finds the deepest popup holding the click (or the button that opened it), and closes only the managed popups above that one. A click outside them all closes every managed popup. Escape closes the top one.

The context menu and the number prompt join the stack as unmanaged layers. They still close themselves, but a click inside them no longer counts as a click outside the popup under them. Any number of layers works the same way.

## Adding to combat

- **The party:** party rows follow the party, PCs and the party's NPCs alike (see [party.md](party.md)). When the Initiative panel opens or the party changes, each member gets a row, matched by its id in `member` (an old PC row with none is claimed by name, case ignored), with HP from max HP. A matched row takes the member's name, kind and homebrew and keeps its HP, initiative, conditions and uses, so a member renamed in the Party panel keeps its row. A new member joins at the end when it has no initiative, during an encounter too, and a party row whose member left the party goes (`syncParty` in `public/js/shared/combat-format.mjs`). A party that cannot load leaves the rows as they are. Party rows have no trash button and no Rename, because the Party panel decides them.
- **A reference card:** **Join Encounter** in a card's right-click menu or its card panel's actions menu, or a drop on the panel's **add a creature…** row, adds it as an NPC: HP and max HP from its HP line, its uses, and the card's name so the row can show it. The Initiative panel opens (if it is closed) with the add form, which asks how many and their HP, filled from the card; a card with no HP line joins with HP blank. A card shown Elite or Weak joins that way: `Elite Abyssal Hound`, with the adjusted HP (see [cards.md](cards.md#monster-adjustments)). A card a party member links to adds nothing, because the party's row is already there. The panel shows a card that could not join.
- **A library creature:** **Join Encounter** on a rules creature (its right-click menu or its panel's actions menu), or a drop on **add a creature…**, adds it the same way, without making a homebrew first (`addRulesCreatureToCombat`): the entry is made from the creature (`cardFromEntry` in `public/js/shared/card-format.mjs`) and keeps its library id as `rules`. A creature shown Elite or Weak joins that way. The row menu's **Show the Stat Block** floats the creature's stat block with the same adjustment.
- **A creature:** **Add a Creature…** in the panel's menu asks for a name and HP, HP optional.
- **No initiative on adding.** A new row has none, so it joins at the end of the list, during the encounter too. Before the encounter, **Start Encounter** sorts it once its initiative is typed.
- **Count.** The add form has a **Count**, 1 by default and at most 20. Each copy is its own row with the HP typed.
- **Copies** (`addCopies` in `combat-format.mjs`): rows of the same creature are the same homebrew or library creature with the same Elite/Weak adjustment, or typed creatures with the same name (`creatureKey`); party rows never are. Copies keep the same name. When a creature has more than one row, each carries `Token n` in its notes: Token 1, Token 2, Token 3. Numbers continue from the highest already there, and a lone earlier copy whose notes are blank becomes Token 1 when the second joins. A single copy has no token.
- **Shared initiative:** typing an initiative on a row sets the same number on every copy of its creature (`shareInitiative`), as in the old DM tools.
- **Dropping:** the **add a creature…** row takes a Card Grid card or a Rules and Homebrews result with the shared dashed drop outline. A homebrew or a library creature joins as from **Join Encounter**; anything else shows "Only a creature or a homebrew joins the encounter." A Rule result is not taken.
- **No rolls:** the app never rolls for anyone. Initiative is typed, by the GM or from what the players say.

## Turns

- **Start encounter:** sorts the list, highest initiative first and blanks last (on a tie, NPCs before PCs, then the list keeps its order), and puts the turn on the first entry.
- **Next turn:** moves down the list, and after the last entry back to the top.
- **Jumping:** once the encounter has started, a click on a row (not on one of its controls) makes it the current turn.
- **Joining mid-encounter:** a new entry goes before the first entry with a lower or blank initiative, so a tie joins after the ones already there; without an initiative it goes to the end (`insertEntry`).
- **Changing the list:** moving or removing entries keeps the turn on the entry it was on. Removing that entry passes the turn to the one after it.
- **End encounter:** asks first. Creatures leave; the party (PCs and the party's NPCs) stays with its initiative cleared, ready for the next one.

## The Initiative panel

**Table › Initiative** in the top menu floats the Initiative panel, the GM's view of the fight (`public/js/app-ui/combat/initiative-panel.mjs`). It follows the server's combat stream, so a second window or a second device stays in step. It is laid out for the panel's default width.

- **Top:** before the encounter, **Start Encounter** (off while nobody is in it); during it, **Next Turn**. Everything else is in the menu button, in the panel's header: **Add a Creature…**, **Start Encounter** and **End Encounter…**.
- **Nobody yet:** a line saying how party members, creatures and cards join, and no table.
- **The table:** a header row, then two lines per entry, with no line between entries. The first line: the turn marker (only during the encounter, a chevron on the current turn), **Init** (only before the encounter), the name, current HP, a ⋯ button and, for a creature not in the party, the trash. Party rows are marked PC or NPC. Max HP is not shown.
- **Display and edit:** every value is a label, and a click on the label edits it, except the name. Before the encounter, a value not filled in yet (Init, HP, Notes) is the homebrew editor's blank slot: a faded dashed box holding the field's name; during the encounter a blank Init or HP shows `—` and blank notes a greyed Notes. **Init**, the notes and (from the row menu's **Rename**) an NPC's name turn into a field in place, with the themed inputs' border and background; Enter or a click outside (anything that takes the focus away) keeps the change, Escape drops it. A value that does not fit (initiative that is not a number, a blank name) leaves the old one. A party row's name is a plain label (or the dotted-underline button that shows its homebrew), because the party decides it.
- **Name:** a click on the name shows the row's homebrew (or a library creature's stat block) floating, for NPCs and PCs alike (`nameAction`); its tooltip says so. Such a name is a dotted-underline button, like the conditions and Items/Spells (solid underline on hover, pointer cursor, class `show`), in the label's box so it still lines up. A row with neither shows its name as plain text, and a click does nothing.
- **HP:** a click opens a small number pop-up (`public/js/app-ui/workspace/number-prompt.mjs`) titled **Apply Damage**, with the focus in its field. Enter or a click outside takes the number off HP, so `5` is 5 damage and `-5` heals 5, kept between 0 and max HP. When HP is blank, the pop-up is **Set HP** and the number sets HP and max HP. A number that is not whole stays in the pop-up, marked; a click outside with nothing usable typed, or Escape, closes it with no change. HP at 0 shows in red.
- **Second line:** always there: conditions by name and number, the **Items** and **Spells** buttons that open the uses popups, and the notes, always shown: a label (Notes, greyed, when empty) that a click turns into a field. Condition and uses buttons have the name label's box (a 2px transparent border and 1px 4px padding), so whichever leads the line starts its text under the name's text.
- **Row menu** (the ⋯ button or a right-click): **Show the Homebrew** (or **Show the Stat Block** for a library creature), **Add a Condition…**, **Rename** for an NPC, and **Remove** for an NPC.
- **Alignment:** the table is one grid, and the header and every row take its columns (CSS subgrid), so they line up before, during and after the encounter. The column widths are in em of the table's own font size; the header's smaller text is set on its cells only. Every column is left aligned, and each header starts where its labels' text does.
- **Reordering:** drag a row (not by one of its controls) onto another, which shows the shared dashed drop outline all round; dropped there, the row takes its slot (moving down it goes after it, moving up before it). Rows keep a transparent border of the same width, so nothing moves. After the last row an empty row, a faint dashed box reading "add a creature…" (`data-row-end`), takes a dropped row to the end, takes a dropped creature or homebrew (see Dropping above), and a click on it opens **Add a Creature**. In the table it starts in the name column, so its left edge lines up with the names' text before and during the encounter; it shows under the empty-panel caption too. The panel takes only its own rows' drags.

**Conditions** (`public/js/app-ui/combat/conditions.mjs`): the row shows each condition by name and number (Frightened 2, Marked 0); the GM's own are in italics. Nothing changes the row's other numbers. A click on a library condition floats its rules, at its number. A right-click opens the condition's own menu (a click too, for the GM's own conditions, which have no rules): **Raise to** the next number (1 for one without a number), **Lower to** the one below (down to 0, where it stays on), **Set the Number…** (the number pop-up) and **Remove**. **Add a Condition…** opens **Add Condition**: its search box finds a library condition, or takes what is typed as the GM's own condition through **Add "…"** at the top of the list, which starts at 0. A library condition with a value is listed as "Clumsy (has a value)" and starts at 1; one without starts with no number. Enter in the search box picks the library condition named exactly as typed, or else adds the text. Adding a condition the row already has (the same id, or the same text with case aside) sets its number. The helpers are `setCondition`, `raiseCondition`, `lowerCondition`, `setConditionValue` and `removeCondition` in `combat-format.mjs`, which find a condition by `conditionKey`. Without an imported rules library the picker still takes the GM's own conditions.

Buttons and checkboxes save at once.

The fields listen for `onfocusout` in lower case. The Preact the browser loads (`public/lib/preact`, 10.19.2) never fires `onFocusOut` in Chrome, though the test suite's newer Preact does.

## What the players see

The players' screen (`/player`) shows the turn order alone, in a panel at the top right: the party's names (PCs and the party's NPCs), each run of other creatures as one "NPCs" row, and the current row bold and marked. It fades in when the encounter starts and out when it ends. The page follows only the turn-order stream, so HP, notes and uses never reach it. [player-display.md](player-display.md) describes the rest of the screen.

`public/js/shared/combat-format.mjs` holds these rules for the server and the client. [server.md](server.md) lists the routes.
