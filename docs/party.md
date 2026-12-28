# Party

The party is the campaign's player characters, kept for the table: what the GM checks during play and what the initiative tracker adds to combat.

## Party format

The party lives in the campaign's `data.json` under `party`:

```json
{
  "party": {
    "level": 3,
    "members": [
      {
        "name": "Grom",
        "class": "Cleric",
        "maxHp": 40,
        "ac": 18,
        "perception": 9,
        "fort": 8,
        "ref": 5,
        "will": 11,
        "card": "Grom"
      }
    ]
  }
}
```

- `level` (1 to 20) is the party's level; the whole party shares it, as in the old DM tools.
- A member's `name` is required and unique in the party, case ignored. `class` and `card` are text (`card` is the name of the character's reference card, see [cards.md](cards.md)). `maxHp`, `ac`, `perception`, `fort`, `ref` and `will` are whole numbers, or `null` when not filled in. Other fields are kept as they are.
- Current HP, conditions and initiative belong to combat, not to the party.

The old app kept players in a separate `players/<group>/data.json` with `characters` (`name`, `class`, `hp`, `perception`), `partyLevel` and a treasure `ledger`; the ledger is not part of the rewrite. The routes are in [server.md](server.md); `public/js/shared/party-format.mjs` holds the shape's helpers.

## In the workspace

- **Party panel** (top menu **Party**, `party` column view, `public/js/app-ui/party/`): the party level and one block per character (name, class, homebrew, max HP, AC, Perception, Fort, Ref and Will). It floats like the Rules and Homebrews panel and can be docked. A change is saved when the field loses focus or a select changes, as one save of the whole party; a character without a name is not saved until it has one, and an error keeps the typed values on screen. **Add character** adds a blank one, the trash button removes one after asking, and the button in the **Homebrew** field shows that homebrew in the Card Grid.
- `partyStore` (`party-api.mjs`) holds the party as last loaded or saved, for other views such as the initiative tracker. Other features add buttons to the panel with `registerPartyTool`.
- **Import from Pathbuilder** (Party panel, `party-import.mjs`): paste a Pathbuilder 2e JSON export (Menu, Export JSON). The modal says whether it adds the character or updates the one with the same name; **Import** fills name, class, max HP, AC, Perception and saves (`pathbuilderToMember` in `public/js/shared/pathbuilder.mjs`, the same numbers as the character's card) and keeps the character's other fields. **Also save as a reference card** (on by default) saves the character's card too and links it. When the party has no characters yet, the import also sets the party level to the character's.
