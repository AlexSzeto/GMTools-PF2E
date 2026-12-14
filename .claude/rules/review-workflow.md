---
description: when implementing a feature, opening a pull request, or updating the review server
---

## Review Workflow

This is how Alex and the agent work on GMTools-PF2E. It applies to this repository only.

1. **Discuss.** Alex and the agent agree on a feature or fix in conversation.
2. **Cards.** The agent writes the cards (feature, stories, tickets) on the kanban board.
3. **Implement.** The agent builds it on a feature branch and opens a pull request against `main`.
4. **Put it on the review server.** The agent updates the running server so Alex can try the branch in a browser before approving.
5. **Review.** Alex reviews the live server and the pull request, and approves it when everything looks fine. Do not merge a pull request Alex has not approved.

### The review server

A Raspberry Pi on Alex's network runs the app for live review. Everything on it lives under `/mnt/ai`; nothing is installed or changed outside that folder.

| What            | Where                                                    |
| --------------- | -------------------------------------------------------- |
| Checkout        | `/mnt/ai/GMTools-PF2E`                                   |
| Node            | `/mnt/ai/node/bin` (not on `PATH`)                       |
| Server log      | `systemctl --user status gmtools` (recent lines)         |
| Port            | `3290` (from `server/config.default.json`)               |
| Sample campaign | `campaigns/shadow-of-ashes` (sample data, not committed) |

The server runs as a systemd user service, `gmtools.service`, which starts on boot and restarts if it crashes. Claude Code remote control also starts on boot, as `claude-remote.service`, inside a tmux session named `claude`.

To put a branch on it:

```bash
cd /mnt/ai/GMTools-PF2E
git fetch origin
git checkout <branch> && git pull --ff-only
PATH=/mnt/ai/node/bin:$PATH npm install --omit=dev   # only when package-lock.json changed
systemctl --user restart gmtools
```

Then check `systemctl --user status gmtools` (it shows the latest log lines) and that `http://localhost:3290` answers, before telling Alex it is ready.
