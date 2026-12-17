// Making a card: a blank one from the Cards panel's New card, or one from a
// library creature. The card is saved at once under a free name, put at the
// top of the Cards panel, and opened at its name and traits for editing.
import { blankCard } from '../../shared/card-format.mjs'
import { fetchCards, saveCard } from './card-api.mjs'
import { requestCardEdit } from './editable-card.mjs'
import { freeCardName, sendToTray } from './tray-actions.mjs'

/**
 * @param {object} state - The workspace
 * @param {object} [card] - What the card starts from; blank when left out
 * @param {{ list?: typeof fetchCards, save?: typeof saveCard }} [api]
 * @returns {Promise<object>} The saved card
 */
export async function createCard(
  state,
  card = blankCard(),
  { list = fetchCards, save = saveCard } = {},
) {
  const taken = (await list()).map((other) => other.name)
  const name = freeCardName(card.name || 'New card', taken)
  const saved = await save({ ...card, name })
  requestCardEdit(saved.name, 'heading')
  sendToTray(state, { kind: 'card', path: saved.name })
  return saved
}
