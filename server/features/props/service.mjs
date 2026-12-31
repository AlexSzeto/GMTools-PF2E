/**
 * Props library: the map props of the current campaign. Each prop is two
 * files in the campaign's props/ folder, its model (`<id>.glb`) and its
 * info (`<id>.json`), kept by the same code as the tile library.
 */
import { createModelLibraryService } from '../tiles/service.mjs'
import { sanitizePropInfo } from './sanitizer.mjs'

/**
 * @param {{ campaign: ReturnType<import('../campaign/service.mjs').createCampaignService> }} deps
 */
export function createPropLibraryService({ campaign }) {
  return createModelLibraryService({
    campaign,
    folderName: 'props',
    noun: 'prop',
    sanitizeInfo: sanitizePropInfo,
  })
}
