# Combat

Combat is the initiative list the GM runs at the table: who is in the fight, whose turn it is, each creature's hit points and what it has used up. The players see only the turn order.

## Combat format

Combat lives in GM data under `combat`, so a fight comes back after a reload or a restart:

```json
{
  "combat": {
    "active": true,
    "round": 2,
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
        "notes": "",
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

- `active`: whether the fight has started. Before it starts, entries can be added and given initiative; `round` and `turn` are 0.
- `round`: counts from 1 when the fight starts.
- `turn`: the index of the entry whose turn it is.
- `entries`: the fight in turn order, up to 100.
  - `id`: made when the entry is added; it keeps the turn on the right entry when the list is sorted or changed.
  - `name`: unique in the fight. A second copy of a card is numbered: `Abyssal Hound 2`.
  - `kind`: `pc` for a party member, `npc` for everything else.
  - `initiative`: a number, or `null` before it is rolled.
  - `hp` and `maxHp`: whole numbers, or `null` when unknown.
  - `ac` and `perception`: whole numbers, or `null` when unknown. Entries saved before these fields kept Perception at the start of `notes` (`Per +7`); the panel and Roll for NPCs still read it there (`entryPerception` in `combat-format.mjs`).
  - `notes`: the GM's notes.
  - `card`: the reference card the entry came from, if any.
  - `uses`: what the entry can use up, each ticked when used. A use from the rules library has its `id`, with the rank a spell was prepared at.
  - `conditions`: up to 30, each a library condition's `id` and a `value` (1 to 99) for a valued condition such as Frightened, or `null`.

## Uses from a card

Adding a reference card lists its consumables as uses:

- **Items:** each item; one with a `count` of 2 is two uses.
- **Spells:** each spell of each spellcasting rank, one use per copy (`count`), with its library id and rank when the card has one. Cantrips, spells with a frequency (constant, at will), focus spells and rituals are not tracked, because they do not run out.

Using one ticks it rather than removing it, so a mistake is undone with one click.

## Adding to combat

- **A reference card:** **Add to combat** in a card's right-click menu or its card panel adds it as an NPC: HP and max HP from its HP line, its AC and Perception, its uses, and the card's name so the row can float it. A second copy gets a number; a card with no HP line joins with HP blank. The Initiative panel opens if it is closed, and shows a card that could not join.
- **The party:** **Add party** in the Initiative panel adds each party member who is not in the fight yet (by name) as a PC, with HP from max HP, AC and Perception. See [party.md](party.md).
- **Initiative for NPCs:** **Roll for NPCs** rolls d20 + Perception for each NPC that has no initiative yet: Perception from the row, then from its card, then from its notes. Players roll their own.

## Turns

- **Sorting:** highest initiative first, blanks last. On a tie, NPCs go before PCs, then the list keeps its order.
- **Start:** sorts the list and starts round 1 on the first entry.
- **Next turn:** moves down the list; after the last entry, the round goes up by one and the turn goes back to the top. Previous turn steps back the same way.
- **Changing the list:** sorting, moving or removing entries keeps the turn on the entry it was on. Removing that entry passes the turn to the one after it.
- **End combat:** NPCs leave; PCs stay with their initiative cleared, ready for the next fight.

## The Initiative panel

**Initiative** in the top menu floats the Initiative panel, the GM's view of the fight. It follows the server's combat stream, so a second window or a second device stays in step.

- **Add row:** a blank creature, named `Creature` until the GM types a name.
- **Sort:** orders the list by initiative, as Turns describes.
- **Start:** sorts, starts round 1 and marks the first entry's turn. While combat runs, the toolbar shows the round with **Previous** and **Next turn**, and **End combat**, which asks first.
- **A table:** a header row names the columns, and each creature takes at most two lines. The table keeps a minimum width (640px) and scrolls sideways in a narrow panel.
  - **First line:** the turn marker, initiative, name (with a button that floats the reference card it came from), HP / max HP, an amount with **Damage** and **Heal** buttons (Enter in the amount deals damage), AC and Perception, and a ⋯ button. HP at 0 shows in red.
  - **Second line:** the conditions with **Add condition**, the uses as checkboxes and the notes. A use from the rules library has an info button that floats its entry at the rank it was prepared at.
  - **Row menu:** the ⋯ button and a right-click on the row open the same menu: show the card, add a condition, make it the current turn, move up or down, and remove.
- **Dropping a card:** a card dragged from the Cards panel or a document onto the panel joins as an NPC, as **Add to combat** does. The panel's dashed outline lights while it is over.

**Conditions** (`public/js/app-ui/combat/conditions.mjs`): each condition is a `rules:` link (Frightened 2) with a short note of what it does to the numbers, from its Foundry modifiers (`-2 status to checks and DCs`; `modifierText` in `public/js/shared/rules-format.mjs`). The note is a reminder; nothing changes the row's numbers. **Lower** takes one off a valued condition and removes it at 1; **Remove** takes it off. **Add condition** opens a picker of the library's conditions with a filter and, for a valued one, a value. Adding a condition the row already has replaces its value. The helpers are `setCondition`, `lowerCondition` and `removeCondition` in `combat-format.mjs`. Without an imported rules library the picker says how to import one.

Typed fields save when they lose focus or the GM presses Enter; a value that is not a number goes back to what it was. A name already in the fight gets a number. Buttons and checkboxes save at once.

## What the players see

The players' screen (`/player`) shows the turn order alone, in a panel at the top right: PC names, each run of NPCs as one "NPCs" row, the current row bold and marked, and the round. It fades in when combat starts and out when it ends. The page follows only the turn-order stream, so HP, notes and uses never reach it. [player-display.md](player-display.md) describes the rest of the screen.

`public/js/shared/combat-format.mjs` holds these rules for the server and the client. [server.md](server.md) lists the routes.
