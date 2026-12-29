// The heart button that adds an item to the current session's favorites:
// an icon only, on the primary background while the item is a favorite.
import { html } from 'htm/preact'
import { Button } from '../../custom-ui/io/button.mjs'
import { isFavorite, toggleFavorite } from './favorites.mjs'
import { useStore } from './store.mjs'

/**
 * @param {{ state: object, path: string, name: string, size?: string }} props
 *   `path` is the favorite's key (a document path, `images/…`, `audio/…`);
 *   `name` names it in the button's label and in an error
 */
export function FavoriteButton({ state, path, name, size = 'tiny', ...rest }) {
  useStore(state.favorites)
  const favorite = isFavorite(state, path)
  return html`<${Button}
    type="button"
    size=${size}
    icon="heart"
    color=${favorite ? 'primary' : 'secondary'}
    aria-pressed=${favorite}
    aria-label=${`Favorite ${name}`}
    tooltip=${favorite ? 'remove from favorites' : 'add to favorites'}
    data-favorite-button
    onClick=${(event) => {
      event.stopPropagation()
      toggleFavorite(state, path, name)
    }}
    ...${rest}
  />`
}
