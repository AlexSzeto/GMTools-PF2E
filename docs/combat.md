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
        "notes": "Per +7",
        "card": "Abyssal Hound",
        "uses": [
          { "label": "healing potion", "used": true },
          { "label": "healing potion", "used": false }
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
  - `notes`: the GM's notes, starting with the entry's Perception.
  - `card`: the reference card the entry came from, if any.
  - `uses`: what the entry can use up, each ticked when used.

## Uses from a card

Adding a reference card lists its consumables as uses:

- **Items:** each item, split at commas. `healing potion (2)` is two uses.
- **Spells:** each spell in a rank group (`**2nd** heal (2), bless`), with the same counting. Cantrips, constant and at-will spells and rituals are not tracked, because they do not run out.

Using one ticks it rather than removing it, so a mistake is undone with one click.

## Adding to combat

- **A reference card:** **Add to combat** in a card's right-click menu or its card panel adds it as an NPC: HP and max HP from its HP line, its Perception in the notes, its uses, and the card's name so the row can float it. A second copy gets a number; a card with no HP line joins with HP blank. The Initiative panel opens if it is closed, and shows a card that could not join.
- **The party:** **Add party** in the Initiative panel adds each party member who is not in the fight yet (by name) as a PC, with HP from max HP and Perception in the notes. See [party.md](party.md).
- **Initiative for NPCs:** **Roll for NPCs** rolls d20 + Perception for each NPC that has no initiative yet: Perception from its card, or from its notes when it has no card. Players roll their own.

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
- **Each row:** the turn marker, the name, the initiative, HP and max HP, an amount with **Damage** and **Heal**, the notes and the uses as checkboxes. Its buttons float the reference card it came from, move it up or down, make it the current turn and remove it. HP at 0 shows in red.

Typed fields save when they lose focus or the GM presses Enter; a value that is not a number goes back to what it was. A name already in the fight gets a number. Buttons and checkboxes save at once.

## What the players see

The players' screen (`/player`) shows the turn order alone, in a panel at the top right: PC names, each run of NPCs as one "NPCs" row, the current row bold and marked, and the round. It fades in when combat starts and out when it ends. The page follows only the turn-order stream, so HP, notes and uses never reach it. [player-display.md](player-display.md) describes the rest of the screen.

`public/js/shared/combat-format.mjs` holds these rules for the server and the client. [server.md](server.md) lists the routes.
