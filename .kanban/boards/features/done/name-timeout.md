---
version: 1
id: 'name-timeout'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T20:40:00Z'
modified: '2026-12-14T20:50:00Z'
completedAt: '2026-12-14T20:50:00Z'
labels: ['ticket']
attachments: []
order: 'a3'
metadata:
  feature: 'player-display'
---

# Name Generation Within the Time Limit

## Goal

On Jarvis (Raspberry Pi 5, llama3.2 at about 5 tokens a second) 10 tavern names took 68 to 93 seconds, so every request hit the 60-second limit. Alex (2026-12-14): "Let's do 5 names and 5 minutes."

## Tasks

- [x] The names service asks for 5 names by default
- [x] The language model limit defaults to 300000 ms (config default, schema, Ollama client)
- [x] Tests; server.md
- [x] Jarvis's own `config.json` set to 300000 (it names the old 60000 explicitly)

## Notes

- Shipped on the player-display branch (PR #9) because PR #8 was already merged.
