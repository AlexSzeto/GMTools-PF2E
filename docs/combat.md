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
        "ac": 19,
        "perception": 7,
        "notes": "hiding behind the cart",
        "card": "Abyssal Hound",
        "uses": [
          { "label": "healing potion", "used": true },
          { "label": "fear", "id": "spell/fear?rank=1", "used": false }
        ],
        "conditions": [
          { "id": "condition/frightened", "value": 2 },
          { "id": "condition/prone", "value": null }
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
  - `name`: unique in the fight. A second copy of a card is numbered: `Abyssal Hound 2`.
  - `kind`: `pc` for a party member, `npc` for everything else.
  - `initiative`: a number the GM types, or `null`. The app never rolls it.
  - `hp` and `maxHp`: whole numbers, or `null` when unknown.
  - `ac` and `perception`: whole numbers, or `null` when unknown, from the card or the party member.
  - `notes`: the GM's notes; blank when the entry joins.
  - `card`: the reference card the entry came from, if any.
  - `uses`: what the entry can use up, each ticked when used. A use from the rules library has its `id`, with the rank a spell was prepared at.
  - `conditions`: up to 30, each a library condition's `id` and a `value` (1 to 99) for a valued condition such as Frightened, or `null`.

## Uses from a card

Adding a reference card lists its consumables as uses:

- **Items:** each item; one with a `count` of 2 is two uses.
- **Spells:** each spell of each spellcasting rank, one use per copy (`count`), with its library id and rank when the card has one. Cantrips, spells with a frequency (constant, at will), focus spells and rituals are not tracked, because they do not run out.

Using one ticks it rather than removing it, so a mistake is undone with one click.

## Adding to combat

- **The party:** PC rows follow the party (see [party.md](party.md)). When the Initiative panel opens or the party changes, each member who has no row gets one (by name, case ignored), with HP from max HP, AC and Perception, and a PC row whose name is no longer in the party goes. A party that cannot load leaves the rows as they are. PC rows have no trash button, because the party decides them.
- **A reference card:** **Add to combat** in a card's right-click menu or its card panel, or a card dragged onto the Initiative panel, adds it as an NPC: HP and max HP from its HP line, its AC and Perception, its uses, and the card's name so the row can float it. A second copy gets a number; a card with no HP line joins with HP blank. Before the encounter it joins at the end. Once the encounter has started, the Initiative panel asks for its initiative first (and its HP, filled from the card) and it joins in order. The panel opens if it is closed, and shows a card that could not join.
- **A creature:** **Add a creature…** in the panel's menu asks for a name, an initiative and HP, all but the name optional.
- **No rolls:** the app never rolls for anyone. Initiative is typed, by the GM or from what the players say.

## Turns

- **Start encounter:** sorts the list, highest initiative first and blanks last (on a tie, NPCs before PCs, then the list keeps its order), and puts the turn on the first entry.
- **Next turn:** moves down the list, and after the last entry back to the top.
- **Jumping:** once the encounter has started, a click on a row (not on one of its controls) makes it the current turn.
- **Joining mid-encounter:** a new entry goes before the first entry with a lower or blank initiative, so a tie joins after the ones already there; without an initiative it goes to the end (`insertEntry`).
- **Changing the list:** moving or removing entries keeps the turn on the entry it was on. Removing that entry passes the turn to the one after it.
- **End encounter:** asks first. NPCs leave; PCs stay with their initiative cleared, ready for the next one.

## The Initiative panel

**Initiative** in the top menu floats the Initiative panel, the GM's view of the fight (`public/js/app-ui/combat/initiative-panel.mjs`). It follows the server's combat stream, so a second window or a second device stays in step. It is laid out for the panel's default width.

- **Top:** before the encounter, **Start encounter** (off while nobody is in it); during it, **Next turn**. Everything else is in the menu button: **Add a creature…**, **Start encounter** and **End encounter…**.
- **Nobody yet:** a line saying how party members, creatures and cards join, and no table.
- **The table:** a header row, then one line per entry: the turn marker (a chevron on the current turn), **Init** (only before the encounter; the label is the field's placeholder), the name, current HP, AC, Perception, a ⋯ button and, for an NPC, the trash. The name is a label, a link to the card when the entry has one, and PC rows are marked PC. AC and Perception are shown, not edited; a blank one shows as a dash. Max HP is not shown.
- **HP:** a click opens a small number pop-up (`public/js/app-ui/workspace/number-prompt.mjs`). Enter adds the number to HP, so `-5` is damage and `5` or `+5` heals, kept between 0 and max HP. When HP is blank, the number sets HP and max HP. A number that is not whole stays in the pop-up, marked; Escape or a click outside closes it with no change. HP at 0 shows in red.
- **Second line:** only when the entry has conditions, uses or notes: conditions as links by name, the uses as checkboxes (a use from the rules library has an info button that floats its entry at the rank it was prepared at), and the notes, which a click edits.
- **Row menu** (the ⋯ button or a right-click): **Show the card**, **Add a condition…**, **Lower** and **Remove** for each condition, **Add notes** or **Edit notes**, and **Remove** for an NPC.
- **Reordering:** drag a row (not by one of its controls) onto another; the drop line, above or below the row under the pointer, uses the shared dashed drop style.
- **Dropping a card:** a card dragged from the Cards panel or a document onto the panel joins as an NPC, as **Add to combat** does. The panel's dashed outline lights while it is over.

**Conditions** (`public/js/app-ui/combat/conditions.mjs`): the row shows each condition as a `rules:` link by name (Frightened 2); nothing changes the row's numbers. **Lower** takes one off a valued condition and removes it at 1; **Remove** takes it off. **Add a condition…** opens a picker of the library's conditions with a filter and, for a valued one, a value. Adding a condition the row already has replaces its value. The helpers are `setCondition`, `lowerCondition` and `removeCondition` in `combat-format.mjs`. Without an imported rules library the picker says how to import one.

Typed fields save when they lose focus or the GM presses Enter; a value that is not a number goes back to what it was. A name already in the fight gets a number. Buttons and checkboxes save at once.

## What the players see

The players' screen (`/player`) shows the turn order alone, in a panel at the top right: PC names, each run of NPCs as one "NPCs" row, and the current row bold and marked. It fades in when the encounter starts and out when it ends. The page follows only the turn-order stream, so HP, notes and uses never reach it. [player-display.md](player-display.md) describes the rest of the screen.

`public/js/shared/combat-format.mjs` holds these rules for the server and the client. [server.md](server.md) lists the routes.
