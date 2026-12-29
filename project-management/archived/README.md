# Archived Features

One dated summary per completed feature (`<YYYY-MM-DD>-<feature-id>.md`), written by `archive-feature` when the feature's branch merges.

When a feature replaces an implementation whose history lives in these summaries, record the context here: what the old implementation was, when and by what it was removed, and which summaries describe it.

## Replaced implementations

- **Document folders and the Preview link action** (2026-12-16, `ui-adjustments`). New documents no longer take a folder; session favorites and types organise documents instead. The Preview action on document links was removed in favour of Edit details. They are described in [2026-12-11-markdown-documents.md](2026-12-11-markdown-documents.md) and [2026-12-11-document-types-and-links.md](2026-12-11-document-types-and-links.md).
- **The Sound column, its Brews section and the Duck switch** (2026-12-16, `ui-adjustments`). These were replaced by the Audio library panel and the three-channel Mixer, which has no duck switch. They are described in [2026-12-16-music.md](2026-12-16-music.md) and [2026-12-16-ambient-brews.md](2026-12-16-ambient-brews.md).
- **The flat top menu, the floating Shortcuts panel and the full-sized Settings panel** (2026-12-28, `release-5-redesign`). The menu became five items with Assets, Reference and Table groups, and Shortcuts and Settings became modals. The old menu is described in [2026-12-11-workspace-shell.md](2026-12-11-workspace-shell.md); the new one in [2026-12-28-release-5-redesign.md](2026-12-28-release-5-redesign.md).
- **Layouts in GM data and the campaign name closing every column** (2026-12-28, `release-6`). The one saved layout moved from GM data (`/api/gm-data/layout`) into the campaign as named, global or per-session layouts (`/api/campaign/layout`); the campaign name now opens the Campaigns modal, and Close every panel moved into the Layouts modal's menu. The Party panel's party level was removed. The old behaviour is described in [2026-12-11-workspace-shell.md](2026-12-11-workspace-shell.md) and [2026-12-28-player-management.md](2026-12-28-player-management.md); the new one in [2026-12-28-release-6.md](2026-12-28-release-6.md).
