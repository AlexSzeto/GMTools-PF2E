/**
 * Campaign list routes: every campaign, a new one, a campaign's name and
 * description, and which campaign is loaded.
 */
import express from 'express'
import { withPathErrors } from './router.mjs'
import { campaignEntryProblems, selectIdProblems } from './sanitizer.mjs'

/**
 * @param {{ campaigns: ReturnType<import('./campaigns.mjs').createCampaignList> }} deps
 */
export function createCampaignsRouter({ campaigns }) {
  const router = express.Router()

  router.get('/api/campaigns', (req, res) => {
    withPathErrors(res, () => res.json(campaigns.list()))
  })

  router.post('/api/campaigns', (req, res) => {
    const problems = campaignEntryProblems(req.body)
    if (problems) return res.status(400).json(problems)
    withPathErrors(res, () => res.status(201).json(campaigns.create(req.body)))
  })

  // Before `/:id`, so `current` is not read as a campaign id.
  router.put('/api/campaigns/current', (req, res) => {
    const problems = selectIdProblems(req.body)
    if (problems) return res.status(400).json(problems)
    withPathErrors(res, () => res.json(campaigns.switchTo(req.body.id)))
  })

  router.put('/api/campaigns/:id', (req, res) => {
    const problems = campaignEntryProblems(req.body)
    if (problems) return res.status(400).json(problems)
    withPathErrors(res, () =>
      res.json(campaigns.update(req.params.id, req.body)),
    )
  })

  return router
}
