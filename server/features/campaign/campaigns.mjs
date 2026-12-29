/**
 * The campaigns in the campaigns folder: each sub-folder is one, named in
 * its data.json (`name`, `description`). The current campaign is `campaign`
 * in gm-data.json; switching sets it and prepares the folder.
 */
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import { createCampaignDataFile } from './data-file.mjs'
import { CampaignPathError } from './errors.mjs'
import { resolveInside, slugify, titleFromName } from './service.mjs'

/**
 * @param {{
 *   campaignsRoot: string,
 *   gmData: { getCampaignId: () => string, setProperty: (key: string, value: any) => object },
 *   campaign: { ensureFolder: (id?: string) => void },
 * }} deps
 */
export function createCampaignList({ campaignsRoot, gmData, campaign }) {
  const root = () => path.resolve(campaignsRoot)

  /** The data.json of the campaign in `id`, read and written in place. */
  const dataFileOf = (id) =>
    createCampaignDataFile(
      { getFolder: () => resolveInside(root(), id) },
      'campaigns',
    )

  /** `{ id, name, description }` of one campaign folder. */
  function infoOf(id) {
    const { data } = dataFileOf(id).read()
    return {
      id,
      name:
        typeof data.name === 'string' && data.name.trim()
          ? data.name
          : titleFromName(id),
      description: typeof data.description === 'string' ? data.description : '',
    }
  }

  /** The campaign folders' ids, hidden folders left out. */
  function ids() {
    if (!fs.existsSync(root())) return []
    return fs
      .readdirSync(root(), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
  }

  function requireCampaign(id) {
    if (typeof id !== 'string' || !ids().includes(id)) {
      throw new CampaignPathError('No such campaign', 404)
    }
  }

  /**
   * Every campaign, by name, and the current one's id.
   * @returns {{ campaigns: { id: string, name: string, description: string }[], current: string }}
   */
  function list() {
    const current = gmData.getCampaignId()
    const campaigns = ids()
      .map(infoOf)
      .sort((a, b) => a.name.localeCompare(b.name))
    return { campaigns, current }
  }

  /** Writes a campaign's name and description, keeping the rest of data.json. */
  function writeInfo(id, { name, description }) {
    const file = dataFileOf(id)
    const stored = file.read({ forWrite: true })
    stored.data.name = name.trim()
    if (description !== undefined) stored.data.description = description
    file.write(stored)
    return infoOf(id)
  }

  /**
   * A new campaign folder, named after `name` (`-2` and on when taken),
   * with the usual sub-folders, data.json and welcome document.
   * @param {{ name: string, description?: string }} body
   */
  function create({ name, description = '' }) {
    const base = slugify(name)
    if (!base) throw new CampaignPathError('A campaign needs a name')
    const taken = new Set(ids().map((id) => id.toLowerCase()))
    let id = base
    for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`
    campaign.ensureFolder(id)
    log('campaign', 'info', `Created campaign "${name}" in ${id}`)
    return writeInfo(id, { name, description })
  }

  /** Renames a campaign or changes its description. */
  function update(id, body) {
    requireCampaign(id)
    return writeInfo(id, body)
  }

  /** Makes `id` the campaign DM Tools loads, preparing its folder. */
  function switchTo(id) {
    requireCampaign(id)
    gmData.setProperty('campaign', id)
    campaign.ensureFolder(id)
    log('campaign', 'info', `Switched to campaign ${id}`)
    return list()
  }

  return { list, create, update, switchTo }
}
