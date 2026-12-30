# GMTools-PF2E

Document-first Pathfinder 2e (Remaster) DM tools. The GM reads a campaign document, and links inside it open related resources in adjacent columns.

Rebuilds `pf2e-remaster-dm-tools`. Campaigns are plain folders in the pf2e-gmtools-data format ([docs/architecture.md](docs/architecture.md#campaign-data-pf2e-gmtools-data)), and campaign folders from the old DM tools load in place.

## Setup

```bash
npm install
npm run libs     # vendors preact/htm/goober/boxicons + fonts into public/ (already committed)
npm start        # http://localhost:3290
npm run kanban   # board on http://localhost:2956
```

## Choosing the campaign

On first start GMTools creates `server/config.json` and `server/database/gm-data.json`.

- `campaignsRoot` in `server/config.json` is the folder that holds campaign folders (default `campaigns/` in this repo). Point it at any folder of pf2e-gmtools-data campaign folders to use existing campaigns.
- `campaign` in `server/database/gm-data.json` is the folder name to load, for example `shadow-of-ashes`.

Restart the server after changing `campaignsRoot`. A missing campaign folder is created with the standard layout.
