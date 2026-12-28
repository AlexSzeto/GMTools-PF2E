---
version: 1
id: 'pathbuilder-import-fields'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T19:40:00Z'
modified: '2026-12-28T20:11:16.784Z'
completedAt: null
labels: ['defect']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVV'
---

# Pathbuilder import: right traits, nothing dropped

## Goal

A Pathbuilder 2e JSON export becomes a card that says what the character sheet says: the ancestry is the trait (a heritage is not), and the equipment, focus spells, rituals, feat choices, low-light vision and size are kept. A format note in the repo maps every Pathbuilder field to the card, including the ones the card does not use.

## Tasks

### Phase 1 — Touch up the converter, with a format note

- [x] Complete initial implementation
  - `public/js/shared/pathbuilder.mjs` `pathbuilderToCard`:
    - `traits`: only `build.ancestry`, lowercased with spaces as dashes. The heritage becomes a trait only when it is a versatile heritage (`VERSATILE_HERITAGES`, e.g. Changeling, Nephilim, Dhampir, Aiuvarin, Dromaar). "Skilled Human" is not.
    - `feats`: leave out the entry whose type is `Heritage` (or whose name is the heritage), and add a feat's choice in brackets: `Assurance (Athletics)`.
    - `senses`: low-light vision, darkvision and greater darkvision from `specials`, in that order. Greater darkvision replaces darkvision.
    - `size`: from `sizeName`, else the number `size` (0 tiny, 1 small, 2 medium, 3 large, 4 huge, 5 gargantuan).
    - `class`: `Bard` plus `dualClass` when there is one (`Bard / Fighter`).
    - `items`: armor, weapons, then `equipment` (`[name, qty, …]`), each once by name with `count` when above 1.
    - `strikes`: add `extraDamage` (e.g. `1d6 fire`) to the damage. A weapon is ranged when its `range` is above 0 or its name is a known ranged weapon (bow, crossbow, sling, blowgun, dart, shuriken, javelin, bola, firearms).
    - `spellcasting`: `innate: true` casters become type `innate`. `build.focus` (tradition → ability → { proficiency, abilityBonus, itemBonus, focusCantrips, focusSpells }) becomes one `focus` group per tradition named "<Tradition> Focus Spells", with `focusPoints` from `build.focusPoints`, DC 10 + proficiency + level + ability + item bonus, focus spells at rank ⌈level/2⌉ and focus cantrips at rank 0. `build.rituals` becomes a `ritual` group.
    - `resistances`: strings such as `fire 5` become `{ type, value }`. Anything else is skipped.
  - `public/js/shared/pathbuilder.test.mjs`: a Hodor-like fixture (level 4 Human Bard with the Skilled Human heritage, the heritage in `feats` and `specials`, a Muses special, Low-Light Vision, equipment, a focus pool with a composition cantrip and a focus spell, a ritual, numeric size only). Assert: traits `['human']`; feats exclude Skilled Human and show `Assurance (Athletics)`; senses `['low-light vision']`; size `med` from the number; items with counts from equipment; the focus group's name, type, focus points, DC and ranks; the ritual group; and a shortbow strike as ranged with extra damage. The existing Valeros test changes to traits `['human']`.
  - `docs/pathbuilder.md` (new): the export's shape, and a table of every `build` field with where it goes on the card or "not used" and why. Link it from `docs/cards.md` (Import from Pathbuilder bullet) and `docs/party.md` where the import is described.
- [x] Test against Hodor's real export
  - Copy the real export from the campaign document "Hodor JSON" (`campaigns/shadow-of-ashes/docs/hodor-json.md`, read only) to `public/js/shared/fixtures/pathbuilder-hodor.json`.
  - `public/js/shared/pathbuilder.test.mjs`: a test that the real export gives traits `['human']`, no Skilled Human feat, the numbers from the sheet (Perception 8, AC 20, HP 48, Fort 8, Ref 10, Will 8), the composite longbow as a ranged strike, items with Arrows ×10, and the Occult Focus Spells group (DC 17, focus point 1, Counter Performance at rank 2, Courageous Anthem and Triple Time at rank 0). The hand-built export stays for what Hodor lacks (extra damage, rituals, versatile heritage, dual class).
  - `docs/pathbuilder.md`: say the fixture is a real export, and add the fields the real export has that the table missed (`mods`, `abilities.breakdown`, `proficiencies.casting<Tradition>`, the weapon and armor `grade`, the caster's `prepared` and `blendedSpells`, the feat's slot name, `acTotal.shieldBonus` as text).

## Implementation Details

- The Pathbuilder export is `{ success, build }`. Proficiencies are stored as twice the rank (2 trained, 4 expert, 6 master, 8 legendary), so the proficiency bonus is that number plus the level when above 0. The current code already does this.
- Field shapes come from the Foundry "Pathbuilder 2e importer" module (saved to `/mnt/ai/scratch/pathbuilder/foundry-import.js`) and the field list Alex's other session sent. pathbuilder2e.com serves a bot check to scripts, so no real export could be fetched. A pasted real export would make a better fixture.
- Fields the card has no place for (background, deity, age, gender, keyability, alignment, xp, money, class DC, weapon and armor proficiencies, containers, formulas, pets, familiars, specific proficiencies, inventor mods, special class features other than senses) stay out of the card and are listed in the note as unused.
