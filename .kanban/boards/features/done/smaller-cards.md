---
version: 1
id: 'smaller-cards'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-27T20:59:45Z'
modified: '2026-12-28T20:11:17.120Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
---

# Smaller Cards

## Goal

Cards read smaller: every font size in a card drops by one step, so titles are about 14px and paragraphs about 12px. Text that is already 12px stays 12px.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/rules/entry-block.mjs`, `blockClass(theme)`: the block's body `font-size` goes from `theme.typography.fontSize.medium` (14px) to `fontSize.small` (12px); `.heading` goes from `fontSize.large` (16px) to `fontSize.medium` (14px); `.traits` stays `fontSize.small` (12px).
  - `public/js/app-ui/rules/entry-block.mjs`, `EntryText`: pass `fontSize=${theme.typography.fontSize.small}` to `Markdown`, which otherwise sets its own 14px body size.
  - Sizes given in `em` inside the block (the action glyphs, `.action`) are left alone; they follow the smaller body size.
  - Test in `public/js/app-ui/cards/stat-block.test.mjs`: the stat block's class rule (read from goober's sheet) has `font-size:12px`, its `.heading` rule `font-size:14px`, its `.traits` rule `font-size:12px`, and the Markdown text inside it renders at 12px.

## Implementation Details

- **One step down** means one step on the theme's `typography.fontSize` scale (`small` 12px, `medium` 14px, `large` 16px); `small` is the bottom of the scale, so 12px text stays 12px.
- **Which cards.** A reference card (`cards/stat-block.mjs`) is drawn by `CreatureBlock`, and every rules entry (`rules/rules-view.mjs`, rules search previews) by `EntryBlock`. Both use the one `blockClass`, so both get smaller; they keep looking the same.
- The theme itself is unchanged: only the block's own sizes move.
