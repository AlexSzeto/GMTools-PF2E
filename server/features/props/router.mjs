/**
 * Props library routes: `/api/campaign/props` and `/campaign-props/<id>.glb`,
 * the tile library's routes over the props/ folder.
 */
import { createModelLibraryRouter } from '../tiles/router.mjs'

/**
 * @param {{ service: ReturnType<import('./service.mjs').createPropLibraryService> }} deps
 */
export function createPropsRouter({ service }) {
  return createModelLibraryRouter({
    service,
    folderName: 'props',
    noun: 'prop',
  })
}
