---
version: 1
id: 'party-roster'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T11:40:00Z'
modified: '2026-12-28T20:11:16.741Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVV'
---

# Party panel update

## Goal

The Party panel becomes two lists, **PCs** and **NPCs**, of condensed homebrew cards. Every party member is tied to a homebrew: a member joins by dragging a homebrew onto a list, shows that homebrew's name, class and level and its HP, AC, Perception, Fort, Ref and Will, and leaves when the homebrew is deleted. NPCs can carry a party name of their own. Members reorder by drag, and the initiative tracker adds and removes party members (PCs and NPCs) as the roster changes.

## Tasks

### Phase 1 — Party members tied to homebrews (server and shared format)

- [x] Complete initial implementation
  - `public/js/shared/party-format.mjs`: add `MEMBER_KINDS = ['pc', 'npc']`, `memberIdFor(name)` (`m-` plus the name's slug, the id a member without one gets), `newMemberId()` (random, for members added in the panel), `uniqueMemberName(members, name)` (`name`, or `name 2`, `name 3` … when the party has it, case ignored) and `memberFromCard(card, kind, members)` (`{ id, name, kind, card }`, the name made unique for an NPC). Keep `MEMBER_NUMBERS`, `blankMember`, `memberNumber`, `sameMemberName` and `memberSummary`.
  - `server/resource/schemas/party.schema.json`: member gains `id` (string, 1–80, `^[A-Za-z0-9_-]+$`) and `kind` (`pc` | `npc`, default `pc`). Other member fields stay as they are.
  - `server/features/party/sanitizer.mjs` `sanitizeParty`: a member without `id` gets `memberIdFor(name)` (made unique with `-2`, `-3` … if taken); two members with one id is a 400. Names stay unique (409).
  - `server/features/party/service.mjs`: `createPartyService({ campaign, cards })`. `get()` returns members resolved from their homebrews (see Implementation Details). `save()` stores, for a member with a `card`, only `id`, `name`, `kind`, `card` and fields that are not resolved ones; a member with no `card` (an old one) keeps its numbers. New `cardRenamed(oldName, newName)` and `cardRemoved(name)`.
  - `server/features/cards/service.mjs` `createCardLibraryService({ campaign, log, onRenamed, onRemoved })`: `save` calls `onRenamed(old, new)` after a rename, `remove` calls `onRemoved(name)` after the file is gone. `server/server.mjs` wires them to the party service.
  - Tests in `server/features/party/router.test.mjs` (or a new `service.test.mjs`): GET resolves class, level and the six numbers from the card; a member whose card is gone reads `cardMissing: true`; ids are filled and stable; saving drops resolved numbers for a carded member; renaming a card renames a PC member and keeps an NPC's own name while pointing its `card` at the new name; deleting a card removes every member tied to it. `server/features/cards/service.test.mjs`: the hooks fire with the right names.

### Phase 2 — The panel: two lists of condensed cards

- [x] Complete initial implementation
  - Rewrite `public/js/app-ui/party/party-panel.mjs` `PartyPanel`: the party level select, then **PCs** and **NPCs** headings, each over a list of `PartyMember` items and a blank drop slot.
  - `PartyMember` (same file): the stat block look (`statBlockClass(theme)` from `public/js/app-ui/rules/entry-block.mjs`): a heading line with the name (a dotted-underline button that shows the homebrew in the Card Grid) and the class and level (`creatureType`), then one line `HP 33; AC 18; Perception +5; Fort +6; Ref +6; Will +8` with bold labels, leaving out what is not set; and a ⋯ button (`dots-horizontal`, `showContextMenu`) as in the initiative rows. An NPC whose party name is not its homebrew's name shows the homebrew's name after it, quieter.
  - ⋯ menu: **Edit homebrew** (the card's `edit` link action), **Rename** (NPCs only: a small modal with the name), **Remove from the party** (a confirmation modal, as now). An old member with no homebrew has **Make a homebrew** (saves a card from its name, class, party level and numbers, then ties the member to it) instead of Edit homebrew; a member whose homebrew is missing says so.
  - Drop slot (`data-party-slot="pc"` / `"npc"`): a faint dashed box, "Drop a homebrew character here" / "Drop a homebrew creature here", with the shared drop outline while a card drag is over it. It takes `CARD_TARGET_DRAG_TYPE` (a Rules and Homebrews result) and `CARD_DRAG_TYPE` (a Card Grid card) drags whose target is a homebrew (`kind: 'card'`). A PC needs a homebrew with a class and not already a PC; otherwise an `ErrorPanel` says why. An NPC takes any homebrew, its name made unique.
  - Reorder: a member drags onto another member of its own list (outline on the target, it takes that place) or onto its list's slot (moves last). Members do not move between lists.
  - The panel reloads the party when a homebrew is saved or deleted (`cardChanges`), so numbers and deletions show at once.
  - `public/js/app-ui/party/party-import.mjs`: Import from Pathbuilder always saves the homebrew (the checkbox goes) and adds or updates the PC tied to it.
  - Tests in `public/js/app-ui/party/party.test.mjs`: the two lists and their items' text; name click opens the card target; menu items per kind; Rename changes an NPC's name only; Remove asks, then saves without the member; a drop of a classed homebrew on PCs adds it, a classless one shows the error; a drop on NPCs adds `Wolf 2` when `Wolf` is there; dragging a member onto another reorders; Make a homebrew saves a card and ties it. `party-import.test.mjs` updated for the card always being saved.

### Phase 3 — Initiative follows the roster

- [x] Complete initial implementation
  - `server/resource/schemas/gm-data.schema.json` combat entry: add `member` (string, max 80, default `''`): the party member the row is for.
  - `public/js/shared/combat-format.mjs`: `entryFromMember(member)` sets `kind` from the member (`pc` or `npc`), `member: member.id`, `card`, HP from `maxHp`. `syncParty(combat, members)` matches rows to members by `member` id (an old PC row with no `member` is claimed by name), renames and re-points a matched row in place (keeping HP, initiative, conditions and uses), removes party rows whose member left, and adds new members with `insertEntry` (at the end when they have no initiative, mid-encounter too). `endCombat` keeps party rows. `turnOrder` names a party NPC to the players instead of folding it into "NPCs".
  - `public/js/app-ui/combat/initiative-panel.mjs`: a party row (`member` set) shows its name as PC rows do (no inline rename, the card on a click) with a `PC` or `NPC` tag, and has no Rename or Remove (those are the Party panel's). The panel's sync passes every member.
  - Tests in `public/js/shared/combat-format.test.mjs` (or the existing combat tests): sync adds a PC and an NPC, keeps a renamed NPC's HP, removes a left member, appends mid-encounter; endCombat keeps a party NPC; turnOrder names it. `initiative.test.mjs`: a party NPC row has no Rename or Remove.
  - `docs/party.md`, `docs/combat.md`: the new format, panel and sync.

## Implementation Details

**Member** (stored in `data.json` `party.members`):

```json
{ "id": "m-southwind", "name": "Captain Vell", "kind": "npc", "card": "Southwind Swordsman" }
```

- `kind`: `pc` (a player character: its name is its homebrew's, not renamable) or `npc` (a companion or hireling: its own party name, which the initiative row uses; its homebrew keeps the creature's name).
- **Resolved fields** (GET only, never stored for a member with a card): `class` (card `class`), `level` (card `level`), `maxHp` (card `hp`), `ac`, `perception`, `fort`, `ref`, `will` (card `saves`), and `cardMissing: true` when the card file is gone. For a PC, `name` is the card's name.
- **Old members** (no `card`, made by the old panel): kept, shown with their stored numbers, and **Make a homebrew** ties them to a new card. Nothing is converted without the GM's click.
- The party level select stays: the party's level is still the party's.

**Drags.** `CARD_TARGET_DRAG_TYPE` carries `{ target, title }` (rules-search results); `CARD_DRAG_TYPE` carries a Card Grid column id, resolved through `state.columns` to its target. Both are in `public/js/app-ui/workspace/card-grid.mjs`. A dragover can only see the types, so whether the card fits is checked on drop. Member reorder uses its own type, `application/x-gmtools-party-member`.

**Decisions made while grooming** (asked of no one; say so if one is wrong):

- Stats are read from the homebrew rather than copied, so editing the homebrew changes the party at once and nothing drifts.
- Library creatures (not homebrews) are not taken by the NPC list: a member is always tied to a homebrew. Make a homebrew from the creature first.
- A party NPC in initiative is named to the players, as a PC is; enemies still fold into "NPCs".
- Members do not move between the PC and NPC lists; remove and drop again.
- Removing a member always asks first (Alex, 2026-12-28), unlike removing an initiative row.
