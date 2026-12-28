---
version: 1
id: 'full-rule-excerpts'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-28T20:45:00Z'
modified: '2026-12-28T20:45:00Z'
completedAt: null
labels: ['idea']
attachments: []
order: 'z9o'
---

# Experiment: condensed rules show their whole description

## Goal

As an experiment, a condensed card of a Rule-kind entry (a document link card, a link preview) shows its whole description instead of six lines. It must be easy to revert.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/cards/condensed-card.mjs`: new exported flag `FULL_RULE_EXCERPTS = true`, commented as the experiment's switch (set it to `false`, or revert this commit, to bring the six-line limit back). `CondensedCard` takes `fullExcerpt`; with it, the article gets `data-full-excerpt` and the excerpt is not clamped.
  - `public/js/app-ui/documents/link-card.mjs`: `loadLinkShown` also returns the entry's `kind` for rules entries; `CondensedLinkCard` passes `fullExcerpt` when `FULL_RULE_EXCERPTS` and the kind is `rule`.
  - Tests in `public/js/app-ui/documents/link-card.test.mjs`: a rule's link card has `data-full-excerpt`; a spell's does not.
  - Docs: `docs/documents.md` (link cards) notes the experiment and the flag.

## Implementation Details

- Only Rule-kind entries: "the condensed rule". Spells, creatures, items and homebrews keep six lines. The condensed table rules (two columns and rows, "...") stay.
- The whole change is one commit, so `git revert` of it also restores the limit.

## Reverted 2026-12-28

The experiment failed (Alex): it was meant to expand every condensed card, not only Rule-kind entries, and either way the result was not wanted. `fee082d` is reverted, so `FULL_RULE_EXCERPTS` and `fullExcerpt` are gone. Instead every condensed card's description limit goes from six lines to eight (`condensed-excerpt-lines.md`).
