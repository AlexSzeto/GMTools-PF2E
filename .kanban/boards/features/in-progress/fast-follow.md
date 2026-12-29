---
version: 1
id: 'fast-follow'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-29T08:47:01Z'
modified: '2026-12-29T08:47:01Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'h0'
---

# Fast Follow

## Goal

Fixes and small changes found once Release 6 and the live Drakonis campaign are in use, shipped together on one branch, one PR and one review server, as a release is.

## Stories

## Tickets

- [ ] `delete-image-details-keeps-image.md` — Delete Image Details Keeps the Image
- [ ] `delete-track-details-keeps-track.md` — Delete Track Details Keeps the Track
- [ ] `image-details-preview-click-views.md` — Clicking the Image Details Preview Views It Full Size

## Notes

- From Alex: "Let Jarvis open up a new feature card for fast follow tickets, starting with this one: confirming the Delete Image Details action currently doesn't do anything - the image isn't removed from the results list at all, and the image comes back after a new filter search so it isn't a caching issue either."
- The live campaign is The World of Drakonis on 3290. A review copy tests against a copy of it; deletes are never tried on 3290.
- From Alex, on whether audio should work the same way: "Yes, same for audio"
- From Alex: "Small polish: clicking on the the preview image in the image Edit Details modal should trigger its "View Full Size" action."
