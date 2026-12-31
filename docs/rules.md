# Rules Library

The rules library holds the Pathfinder 2e rules the GM looks up at the table: spells, conditions, actions, spell effects, trait descriptions, the GM Screen's rule pages, equipment, and the creatures of every bestiary. It is imported from the [Foundry VTT pf2e system](https://github.com/foundryvtt/pf2e) and kept as plain JSON, one file per entry, so any entry can be read or edited by hand.

No Paizo text is in this repository. Each install builds its own library with `npm run rules:import`.

## Importing

```sh
npm run rules:import              # fetch Foundry pf2e at config.rules.foundryRef and import it
npm run rules:import -- --dry-run # report what would change, write nothing
npm run rules:import -- --from ../pf2e --to /tmp/rules
```

- **Where from.** Without `--from`, the script fetches the pinned commit with git into `server/temp/foundry` (a shallow, sparse checkout of the packs, the language files and `system.pf2e.json`, about 400 MB) and keeps it for the next run. `--ref` imports another commit; `--from` reads a checkout already on disk.
- **Where to.** `rules.rulesRoot` in `server/config.json` (default `rules/` in the project, git-ignored). On Jarvis it is a shared folder, `/mnt/ai/gmtools-rules`, so every worktree uses the same library and its edits. `--to` writes somewhere else.
- **What.** Conditions, spells, actions, spell effects, the traits they use, the GM Screen and the rule pages its text links to, all equipment (the `equipment-srd` pack, legacy and remaster: weapons, armor, shields, consumables, gear, treasure, ammunition, containers and kits), and the creatures (`npc` documents) of every Actor pack in `system.pf2e.json`: Monster Core, Monster Core 2 and NPC Core first, then the other bestiaries, adventure path bestiaries and NPC galleries. At commit 312d70f that is 16,756 entries (6,567 creatures, 6,005 items), 54 MB of JSON (95 MB on disk, being 16,756 small files), in about 20 seconds on Jarvis. Feats and hazards are not imported.
- **The order.** Packs are imported in a fixed order (the three core creature packs first, then equipment, then the other Actor packs), and an id taken first keeps its slug, so adding packs never renames an entry already imported. A second document with the same name gets `-2`: 72 creature names appear in two books (an adventure path and Monster Core, say), and both are kept, each with its book.
- **The pin.** `rules.foundryRef` is a full commit id, so an import gives the same files until it is changed on purpose.

### Hand edits are kept

`_import/manifest.json` remembers the hash of every file the importer wrote. On the next import, for each entry:

- no file yet: written;
- unchanged since the last import: replaced with the new version;
- edited by hand, or a file the importer never wrote (homebrew): kept, with Foundry's version written beside it as `<slug>.foundry.json` and listed in `_import/report.md`;
- renamed in Foundry: written under its new id, with the old id kept in `_import/aliases.json` so old links still work; the old file is removed only if it was not edited;
- gone from Foundry: kept, and listed as removed.

Every file is written atomically, and nothing is written when the import has blocking problems. To add a homebrew entry, write a new file in the right folder with `"source": { "book": "Homebrew" }`.

## The library on disk

```
rules/
  spell/fireball.json
  condition/frightened.json
  creature/goblin-warrior.json
  trait/fire.json
  rule/gm-screen.json
  item/longsword.json
  _import/manifest.json   what the importer last wrote
  _import/aliases.json    old ids that point to current ones
  _import/report.md       counts, kept hand edits, unmatched item names, warnings
```

**The path is the id:** `rules:spell/fireball` is `rules/spell/fireball.json`. Files are pretty-printed with a stable key order, so a diff reads well.

## Entry format

Every entry has `id`, `kind` (`spell`, `condition`, `action`, `effect`, `trait`, `rule`, `creature` or `item`), `name`, `body` (markdown) and `source` (`book`, `license`, `remaster`, and `foundry` for an imported entry). Depending on its kind it also has:

- **`rank`**, `subkind` (`spell`, `cantrip`, `focus`, `ritual`), `traditions` and `actions` (`1`, `2`, `3`, `free`, `reaction`, or a range such as `1 to 3`) for spells; `level` for creatures and other levelled entries; `rarity` and `traits`.
- **`stats`**: short lines such as `range`, `area`, `targets`, `defense`, `duration`, `trigger`, `requirements` and `frequency`.
- **`rolls`**: the dice in the body, by key. The body writes `[6d6 fire](roll:d0)`, and `rolls.d0` holds the formula and damage types.
- **`scaling`**: how a spell heightens. `by` (`rank` or `level`), `base`, and either `interval` with `add` (`{ "d0": "2d6" }`: 2d6 more per rank) or `fixed` with values per rank. The rank picker and the dice use it (`atRank` in `public/js/shared/rules-format.mjs`).
- **Conditions:** `valued` when they have a value (Frightened 2), and `modifiers` taken from Foundry (`{ type, selector, value }`; `value` may be a formula of `value`, `rank`, `level` or `actorLevel`). The tracker shows them; nothing applies them.
- **Creatures:** the stat block fields in [cards.md](cards.md#card-format), which reference cards share.
- **Items:** `level`, `rarity`, `traits`, `category` (the item type in words: Weapon, Armor, Shield, Consumable, Equipment, Treasure, Ammunition, Container or Kit) and `stats`, labelled lines in this order: **Price** (`1 gp`, `5 gp for 10`, `—` when none), **Bulk** (`L`, `—` or a number), then **Hands**, **Damage** (`1d8 slashing`), **Category**, **Group**, **Range** and **Reload** for weapons; **Usage** for the rest; **Category**, **Group**, **AC Bonus**, **Dex Cap**, **Strength**, **Check Penalty** and **Speed Penalty** for armor; **AC Bonus**, **Hardness**, **HP** and **BT** (half the HP, rounded down) for shields; **Category** and **Uses** for consumables. 199 items (mostly gems and art objects) have only a price, and their body is empty. Runes are not added up: a `+1 striking` weapon is only as its own entry describes it.

**Tables** in the body are markdown tables. A table with no header is written with an empty header row (`| | |` then `| --- | --- |`), since markdown tables need one; entry text (`EntryText`, `entryRenderers` in `entry-block.mjs`) draws such a table without its header row (`isHeaderless`). In a condensed card (document link cards, link previews, party cards) a table is cut by `condenseTable`: the first two columns, then a "..." column when there are more (never a fourth), the first two rows, then a row of "..." cells when there are more, and each cell at most two lines. Full views (the Rulebook, the Card Grid, card panels) show the whole table.

Links between entries are markdown links in the body: `[frightened 2](rules:condition/frightened?value=2)`, `[fireball](rules:spell/fireball?rank=5)`.

The schema is `server/resource/schemas/rules-entry.schema.json`, compiled in `server/features/rules/entry-schema.mjs`. A file that fails it is skipped with a warning naming the file, and the server still starts.

## On the server

`server/features/rules/library.mjs` loads every file in the background at startup, checks it, and builds a [MiniSearch](https://github.com/lucaong/minisearch) index (names above traits above text, prefix and typo tolerant), the aliases and the backlinks. The index is cached in `server/temp/rules-index.json` and rebuilt when any file changes. The folder is watched, so a hand edit shows in the app without a restart.

| Method | Path                                                        | Returns                                                                                                                             |
| ------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/rules/status`                                         | `imported`, `loading`, `entries`, `kinds` (counts), `ref`, `importedAt`                                                             |
| GET    | `/api/rules/entries/<kind>/<slug>`                          | `{ entry }`; an old id answers with the current entry and `resolvedFrom`                                                            |
| GET    | `/api/rules/summaries?ids=a,b`                              | `{ summaries }`: id, kind, name, rank or level, traits and so on, or `null` for an id the library lacks (200 at most)               |
| GET    | `/api/rules/search?q=&kind=&level=&trait=&remaster=&limit=` | `{ total, results }`: an exact name or alias first, then ranked matches; `remaster=true` hides legacy entries; no `q` lists by name |
| GET    | `/api/rules/backlinks/<kind>/<slug>`                        | `{ id, entries }`: the entries whose text links to it                                                                               |
| GET    | `/api/rules/keyword-links`                                  | config's `rules.keywordLinks` table (see Keyword links below)                                                                       |
| GET    | `/api/rules/item-links?name=a&name=b`                       | `{ links }`: the item entry id each name links to, or `null` (200 names at most; see Item links below)                              |

Until an import, every route but status and keyword links answers 404 with a message that says how to import; while loading, 503.

The library folder is in the nightly backup (see [backups.md](backups.md)); the index cache is not.

With everything imported (16,756 entries) the server on Jarvis loads the library in about 10 seconds when it builds the index and under 2 seconds from the cache (31 MB), and holds about 235 MB once settled, against 127 MB with the 5,400 core entries.

### Item links

A creature's items, a reference card's and the tracker's item uses name an item and seldom carry its id. `GET /api/rules/item-links` matches each name to an item entry: case-insensitively, with accents, apostrophes and punctuation folded, and the remaster entry first when a name has a legacy one too, then the lowest id (`createItemIndex` in `public/js/shared/item-names.mjs`, shared with the importer). The library rebuilds the matcher whenever an entry changes, so a homebrew item links as soon as its file appears. A name that matches nothing stays plain text and is logged once on source `rules`; the import report lists the unmatched names on library creatures with how many carry each, and the match rate (78% at 312d70f: names such as Spellbook, Thieves' Tools, Key, rune-bearing gear like `+1 Striking Handwraps of Mighty Blows`, and variants without their grade like `healing potion` match no entry). The report also lists item traits that have no trait entry.

On the client, `itemLinkFor(name)` (`public/js/app-ui/rules/item-links.mjs`) asks in batches and caches each answer for the page's life; `useItemLinks()` redraws as answers arrive.

## In the workspace

`public/js/app-ui/rules/`:

- **`rules:` links.** A `rules:` link in a document is a workspace link: a click floats the entry (`openRulesEntry`), or focuses it wherever it is already open (a link with no rank finds a spell open at its rank, `openHref`), or puts a Rule-kind entry (`rule/…`) in the Rulebook (below), and a right-click lists **Open in the Card Grid** (**Open in the Rulebook** for a rule), **What Links Here** (when something links to the entry) and, for a creature, **Make a Homebrew** and **Join Encounter**. While the library is imported, a link to an entry it does not have is struck through, like a link to a missing document. The scheme is registered with `registerLinkScheme(…, { render })`, which lets a scheme draw its own links in documents.
- **Link previews.** Hovering a link to a rules entry or a homebrew (`card:`) shows its condensed card in the tooltip, after the tooltip's usual delay: 200px wide, the same card a document draws for a link on its own line (see [documents.md](documents.md#formatted-view)), with eight lines of the description. It covers every rules link (in entry text, traits, items and spells, and in a document's sentences) and a homebrew link inside a document's sentence. The entry is asked for when the pointer enters and the card shown once it has arrived (`useLinkPreview` in `public/js/app-ui/cards/link-preview.mjs`, through the tooltip's `{ width, bare }` options). A link card alone in its paragraph is the card already and keeps its own tooltip; a struck-through link to a missing entry keeps its text tooltip. Buttons that show an entry (the tracker's names, conditions and uses) are not links and keep theirs.
- **Rules column** (`rules` column view; its path is the link target, such as `spell/fireball?rank=5`): the entry as a stat block, with its actions in a menu button (`PanelMenuButton`, `data-actions-menu`) in the panel's header. **What Links Here** is left out of that menu and of the right-click menu when the entry's summary says nothing links to it (`backlinks: 0`; `/api/rules/summaries` counts them); while the count is still unknown it is shown. A spell that heightens has its type in the stat block heading ("Spell 3") clickable (`PickText`): it lists the ranks the spell can be cast at ("Rank 3" … "Rank 10"), and picking one points the panel at `spell/fireball?rank=5` in place, retitled "Fireball (Rank 5)", with its dice at that rank. A spell opened without a rank points itself at its own rank, so its title always names the rank. In the Card Grid it has a close button instead of the menu button, and the menu's actions, **Float** and **Close Panel** are in its right-click menu, and a rank change keeps the card's slot. A valued condition shows its value. Trait names link to their trait entries, or to the entry a keyword link names.
- **Search panel** (top menu **Reference › Search Rules**, `rules-search` view, `rules-homebrews-panel.mjs`, titled Search Rules like its menu item; it was called Rules and Homebrews): one search over the rules library and the campaign's homebrews ([cards.md](cards.md)), with a **Kind** multi-select (none picked means everything; any mix of Homebrew and the rules kinds, sent as `kind=homebrew,spell`) and a **Remaster only** checkbox (checked by default, rules only), and **New Homebrew** above it. Homebrews are listed first, each with a second line starting "Homebrew" ("Homebrew · creature 3 · undead"); with no words typed, every homebrew is listed, while rules results need words. Homebrews are listed when no kind is picked or Homebrew is. **Homebrew** covers the campaign's homebrews and library entries not from Foundry, which also start their second line with "Homebrew"; the library search takes several kinds, as a list or comma-separated. A click floats the result (a rule goes to the Rulebook), and a result can be dragged into the Card Grid, onto a card's slot or the end (see [workspace.md](workspace.md#card-grid)), except a rule, which drags into the Rulebook instead; a right-click lists its link actions. The results take all the height the panel has left (`ResultList`'s `fill`) and scroll inside it.
- **Link to Rules or a Homebrew…** (writing helper, Ctrl+Space in an editor): the same search, started with the text selected in the editor when there is some; a click puts `[Name](rules:id)` or `[Name](<card:Name>)` at the cursor.
- **What Links Here** (`rules-links` column view): the entries that link to one, each opening on a click.
- **Rulebook** (top menu **Reference › Rulebook**, `rulebook` column view, `rulebook.mjs`): Rule-kind entries, which are long text with tables, one at a time across the panel's whole width. It opens floating at 640 × 560 px and docks and resizes like any column; there is only ever one, and its path is the shown entry's href (`rule/flanking`), so a saved layout restores it. Opening a rule from anywhere replaces the entry in place (`openRulebook`). The entry's heart and actions menu (**Favorites**, then the entry's link actions) are in the panel's header; at the top of the panel are the **breadcrumb trail** (`data-rulebook-trail`), then the entry. Following a rule link inside the Rulebook's entry adds the rule to the trail; a crumb goes back to its entry and cuts the trail there, and following a link already in the trail cuts back to it too. Any other open (a document link, a Search result, What links here, a drop, the top menu) starts a new trail, since several ways in make the path ambiguous. The trail is kept in memory only (`rulebookTrail`). Other kinds of links inside it (spells, conditions, creatures) open in the Card Grid as usual. A Rule result dragged from Search carries `application/x-gmtools-rulebook` as well as the card target type: the Rulebook takes it (with the dashed drop outline) and opens it, the Card Grid refuses it, and a document still takes it as a link card. The condensed view of a rule (link cards, link previews) does not change.
- **Rulebook favorites**: the heart in the panel's header, as on documents, adds the entry to the current session's favorites as `rules:<id>` (`rules:rule/flanking`). **Favorites** in the Rulebook's menu opens the **Favorite rules** modal (`rulebook-favorites`): the session's favorite rules by name; a click opens one in the Rulebook (a new trail) and closes the modal, and the heart beside it removes it. Rule favorites show nowhere else.
- **Make a Homebrew** (creatures): opens the new-card editor filled from the creature, with `basedOn` naming it. Nothing is saved before **Save**.
- **Join Encounter** (creatures): adds the creature to the encounter as it is, with no homebrew made (see [combat.md](combat.md)).
- **Elite and Weak** (creatures): the creature's name in its stat block has a dotted underline; a click picks **Normal**, **Elite** or **Weak**, as on a homebrew ([cards.md](cards.md#monster-adjustments)). The adjustment is part of the link, `creature/goblin-warrior?adjustment=elite` (`parseRulesHref` reads it, `rulesHref` writes it), so the panel stays where it is, is titled "Elite Goblin Warrior", and a document can link to the adjusted creature. The clickable text is `PickText` (`public/js/app-ui/rules/pick-text.mjs`), shared with homebrews.
- **System → Statistics → Rules library:** how many entries of each kind, the Foundry commit and date of the import, how to import or update, and the credit below.

**Action icons.** Action costs draw with the PF2E Actions font from the old DM tools (`public/fonts/pf2e-actions/`, declared in `public/css/fonts.css`): `a` one action, `d` two, `t` three, `f` free, `r` reaction (`ACTIONS` in `rules-format.mjs`). Rules text keeps the symbols ◆, ◆◆, ◆◆◆, ◇ and ⟲, which stay readable in a hand-edited file; `EntryText` draws them as icons (`splitActionSymbols`). Each icon is named for screen readers.

`rules-api.mjs` keeps a cache of summaries, asked for in batches, which rules links use to know whether their entry exists.

### Keyword links

A word in a trait line (a creature's size, its rarity and traits, or an entry's traits) links to `trait/<word>` by default. `rules.keywordLinks` in `server/config.json` sends chosen words somewhere else: it is a table of keyword → entry id. By default the six sizes, which have no trait entry, link to Size and Reach:

```json
"keywordLinks": {
  "Tiny": "rule/gm-screen/size-and-reach",
  "Small": "rule/gm-screen/size-and-reach",
  "Medium": "rule/gm-screen/size-and-reach",
  "Large": "rule/gm-screen/size-and-reach",
  "Huge": "rule/gm-screen/size-and-reach",
  "Gargantuan": "rule/gm-screen/size-and-reach"
}
```

Keywords match whatever their case, with hyphens read as spaces. The table is in config rather than in the library because the entries come from Foundry and a re-import would overwrite a link added to an entry file. A config without the table gets the default from the schema; a config with one keeps its own rows only, so to add a row, copy the defaults you want to keep. Restart the server after an edit. The client loads the table once (`loadKeywordLinks` in `rules-api.mjs`), and `traitHref(trait, table)` in `entry-block.mjs` checks it before `trait/<slug>`.

## Credit

Rules text comes from the Foundry VTT pf2e system (Apache 2.0) and is Paizo's, used under the ORC License and the Open Game License. This tool uses trademarks and copyrights owned by Paizo Inc. under Paizo's Community Use Policy. It is not published, endorsed, or specifically approved by Paizo. Statistics shows this credit.
