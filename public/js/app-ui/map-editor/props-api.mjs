/**
 * The campaign's props library on the server (server/features/props): the
 * tile library's calls over the props folder.
 */
import { modelLibraryApi } from './tiles-api.mjs'

const api = modelLibraryApi('props')

/** The address of a prop's model. */
export const propModelUrl = api.modelUrl

/** Every prop of the current campaign, by name. */
export const listProps = api.list

/** Store a prop: its model first, then its info, which is what lists it. */
export const saveProp = api.save

/** Store a prop's info only; its model stays as it is. */
export const savePropInfo = api.saveInfo

/** Delete a prop; the server moves its files to the campaign's deleted/props. */
export const deleteProp = api.remove
