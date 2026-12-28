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
- **Read from the homebrew.** `GET /api/campaign/party` fills in each member's `class`, `level`, `maxHp` (the card's `hp`), `ac`, `perception`, `fort`, `ref` and `will` (the card's `saves`) from its card, so the party always shows the homebrew as it is; a member whose card file is gone reads `cardMissing: true`. None of these is stored for a member with a card (`RESOLVED_FIELDS` in `public/js/shared/party-format.mjs`).
- **The homebrew leads.** Renaming a homebrew renames its PC and points every member at the new name (an NPC keeps its party name); deleting a homebrew takes every member tied to it out of the party. The card library tells the party service (`onRenamed`, `onRemoved` in `server/features/cards/service.mjs`, wired in `server/server.mjs`).
- A member made before members were tied to homebrews has no `card` and keeps its own `class` and numbers (whole numbers or `null`). Other fields are kept as they are.
- Current HP, conditions and initiative belong to combat, not to the party.

The old app kept players in a separate `players/<group>/data.json` with `characters` (`name`, `class`, `hp`, `perception`), `partyLevel` and a treasure `ledger`; the ledger is not part of the rewrite. The routes are in [server.md](server.md); `public/js/shared/party-format.mjs` holds the shape's helpers.

## In the workspace

- **Party panel** (top menu **Party**, `party` column view, `public/js/app-ui/party/`): the party level and one block per character (name, class, homebrew, max HP, AC, Perception, Fort, Ref and Will). It floats like the Rules and Homebrews panel and can be docked. A change is saved when the field loses focus or a select changes, as one save of the whole party; a character without a name is not saved until it has one, and an error keeps the typed values on screen. **Add character** adds a blank one, the trash button removes one after asking, and the button in the **Homebrew** field shows that homebrew in the Card Grid.
- `partyStore` (`party-api.mjs`) holds the party as last loaded or saved, for other views such as the initiative tracker. Other features add buttons to the panel with `registerPartyTool`.
- **Import from Pathbuilder** (Party panel, `party-import.mjs`): paste a Pathbuilder 2e JSON export (Menu, Export JSON). The modal says whether it adds the character or updates the one with the same name; **Import** fills name, class, max HP, AC, Perception and saves (`pathbuilderToMember` in `public/js/shared/pathbuilder.mjs`, the same numbers as the character's card) and keeps the character's other fields. **Also save as a reference card** (on by default) saves the character's card too and links it. When the party has no characters yet, the import also sets the party level to the character's.
