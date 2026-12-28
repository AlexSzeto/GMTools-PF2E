# Party

The party is the campaign's player characters and the NPCs who travel with them, kept for the table: what the GM checks during play and what the initiative tracker adds to combat.

## Party format

The party lives in the campaign's `data.json` under `party`:

```json
{
  "party": {
    "level": 3,
    "members": [
      { "id": "m-grom", "name": "Grom", "kind": "pc", "card": "Grom" },
      {
        "id": "mk2x1a9f3c",
        "name": "Captain Vell",
        "kind": "npc",
        "card": "Southwind Swordsman"
      }
    ]
  }
}
```

- `level` (1 to 20) is the party's level; the whole party shares it, as in the old DM tools.
- A member is tied to a homebrew (`card`, its name; see [cards.md](cards.md)). `kind` is `pc` (a player character, named after its homebrew) or `npc` (one of the party's NPCs, with a party name of its own while its homebrew keeps the creature's name). `name` is required and unique in the party, case ignored; `id` is the member's own, and one without it gets `m-` and its name's slug (`memberIdFor`).
- **Read from the homebrew.** `GET /api/campaign/party` fills in each member's `class`, `level`, `maxHp` (the card's `hp`), `ac`, `perception`, `fort`, `ref` and `will` (the card's `saves`) and `description` (the card's `body`) from its card, so the party always shows the homebrew as it is; a member whose card file is gone reads `cardMissing: true`. None of these is stored for a member with a card (`RESOLVED_FIELDS` in `public/js/shared/party-format.mjs`).
- **The homebrew leads.** Renaming a homebrew renames its PC and points every member at the new name (an NPC keeps its party name); deleting a homebrew takes every member tied to it out of the party. The card library tells the party service (`onRenamed`, `onRemoved` in `server/features/cards/service.mjs`, wired in `server/server.mjs`).
- A member made before members were tied to homebrews has no `card` and keeps its own `class` and numbers (whole numbers or `null`). Other fields are kept as they are.
- Current HP, conditions and initiative belong to combat, not to the party.

The old app kept players in a separate `players/<group>/data.json` with `characters` (`name`, `class`, `hp`, `perception`), `partyLevel` and a treasure `ledger`; the ledger is not part of the rewrite. The routes are in [server.md](server.md); `public/js/shared/party-format.mjs` holds the shape's helpers.

## In the workspace

- **Party panel** (top menu **Party**, `party` column view, `public/js/app-ui/party/party-panel.mjs`): the party level, then two lists, **PCs** and **NPCs**. It floats like the Rules and Homebrews panel and can be docked.
  - **Each member is a condensed homebrew card** in the stat block's look, as wide as the panel (a document's link cards are 200px; otherwise the same format): the heading (name, then class and level, `Cleric 3` or `Creature 1`), one line, `HP 40; AC 18; Perception +9; Fort +8; Ref +5; Will +11`, leaving out what is not set, and the first eight lines of the homebrew's description. The server fills in `description` (the card's `body`) with the numbers, and never stores it. An NPC whose party name is not its homebrew's shows the homebrew's name after it, quieter. A click on the name (dotted underline) floats the homebrew.
  - **The ⋯ button** (or a right-click) lists **Show the homebrew**, **Edit homebrew**, **Rename** (NPCs only: a modal with the party name; initiative uses it, the homebrew keeps its own) and **Remove from the party**, which always asks first. An old member with no homebrew lists **Make a homebrew** instead, which saves a homebrew from its name, class, the party level and its numbers, and ties the member to it; one whose homebrew is gone says so.
  - **Joining.** Each list ends in a blank slot ("Drop a homebrew character here", "Drop a homebrew creature here"). Drag a homebrew onto it, from the Rules and Homebrews results or the Card Grid; it shows the shared drop outline while one is over it. A PC needs a homebrew with a class, and joins once; an NPC can be any homebrew, its name made unique (`Wolf`, `Wolf 2`). A library creature does not join: make a homebrew of it first.
  - **Reordering.** Drag a member onto another of its own list (outlined) to take its place, or onto the list's slot to move it last. Members do not move between the lists.
  - Every change is saved at once, as one save of the whole party. The panel reads the party again whenever a homebrew is saved or deleted (`cardChanges`), so the numbers follow the homebrews and a deleted homebrew's members are gone.
- `partyStore` (`party-api.mjs`) holds the party as last loaded or saved, for other views such as the initiative tracker. Other features add buttons to the panel with `registerPartyTool`.
- **Import from Pathbuilder** (Party panel, `party-import.mjs`): paste a Pathbuilder 2e JSON export (Menu, Export JSON). **Import** saves the character as a homebrew (`pathbuilderToCard` in `public/js/shared/pathbuilder.mjs`, fields in [pathbuilder.md](pathbuilder.md)) and adds the PC tied to it, or, when a PC already has that homebrew or name, updates the homebrew and ties that PC to it. The modal says which. When the party has no PCs yet, the import also sets the party level to the character's.
