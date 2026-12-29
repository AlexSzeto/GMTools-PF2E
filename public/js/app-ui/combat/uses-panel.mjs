// A combatant's items and spells in the Initiative panel: an Items and a
// Spells button on its second line, each opening a popup panel of stacks with
// counts. A use works like a condition: a click shows its rules entry, a
// right-click opens its menu (add one, subtract one, set the number).
import { html } from 'htm/preact'
import { useContext } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { RANK_LABELS } from '../../shared/rules-format.mjs'
import { PopupPanel } from '../workspace/popup-panel.mjs'
import { itemLinkFor, useItemLinks } from '../rules/item-links.mjs'

/** What each kind of use is called, on its button and its panel. */
export const USE_KINDS = { item: 'Items', spell: 'Spells' }

/**
 * Buttons and uses drawn like a condition: dotted-underlined text. `inline`
 * lays buttons out like the conditions line, each in the box of the row's
 * name label; otherwise they flow as text.
 */
function linkClass(theme, { inline = false } = {}) {
  return css`
    ${
      inline
        ? `display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 ${theme.spacing.small.gap};`
        : 'display: block; margin: 0; line-height: 1.6;'
    }
    & button {
      padding: 0;
      border: none;
      background: none;
      font: inherit;
      color: ${theme.colors.text.primary};
      text-decoration: underline;
      text-decoration-style: dotted;
      text-decoration-color: ${theme.colors.text.secondary};
      text-underline-offset: 2px;
      cursor: pointer;
    }
    & button:hover,
    & button:focus-visible {
      text-decoration-style: solid;
      text-decoration-color: currentColor;
      outline: none;
    }
    & [data-spent] button {
      color: ${theme.colors.text.secondary};
      text-decoration-line: line-through;
    }
    ${
      /* On the row's second line a button has the name label's box, so its
         text starts where the name's text does. */
      inline
        ? `& button {
      padding: 1px 4px;
      border: 2px solid transparent;
    }`
        : ''
    }
  `
}

/** A use's kind, for uses saved before kinds. */
const kindOf = (use) => use.kind ?? 'item'

/** The stacks of `kind` an entry has, each with its index in `uses`. */
function stacksOf(entry, kind) {
  return (entry.uses ?? [])
    .map((use, index) => ({ use, index }))
    .filter(({ use }) => kindOf(use) === kind)
}

/**
 * The Items and Spells buttons of a combatant, each shown when it has that
 * kind of use, with how many stacks are left.
 *
 * @param {{ entry: object, open?: string|null,
 *   onOpen: (kind: string, button: Element) => void }} props - `open`: the
 *   kind whose panel is open for this entry
 */
export function UsesButtons({ entry, open = null, onOpen }) {
  const theme = currentTheme.value
  const tip = useContext(TooltipContext)
  const kinds = Object.keys(USE_KINDS).filter(
    (kind) => stacksOf(entry, kind).length > 0,
  )
  if (kinds.length === 0) return null
  return html`<span class=${linkClass(theme, { inline: true })} data-uses>
    ${kinds.map((kind) => {
      const left = stacksOf(entry, kind).filter(({ use }) => use.count > 0)
      return html`<button
        key=${kind}
        type="button"
        aria-haspopup="dialog"
        aria-expanded=${open === kind ? 'true' : 'false'}
        data-uses-button=${kind}
        ...${tooltipHandlers(tip, `show ${entry.name}'s ${USE_KINDS[kind].toLowerCase()}`)}
        onClick=${(e) => onOpen(kind, e.currentTarget)}
      >
        ${USE_KINDS[kind]} (${left.length})
      </button>`
    })}
  </span>`
}

/** `healing potion ×2`; a count of 1 shows no number. */
function useText(use) {
  return use.count === 1 ? use.label : `${use.label} ×${use.count}`
}

/**
 * The popup panel of one combatant's items or spells. Items are one line;
 * spells are a line per rank, highest first, led by its label ("1st").
 *
 * @param {{ entry: object, kind: 'item'|'spell', x: number, y: number,
 *   exempt?: () => Element|null, onClose: () => void,
 *   onShow: (use: object) => void,
 *   onMenu: (index: number, x: number, y: number) => void }} props
 */
export function UsesPanel({
  entry,
  kind,
  x,
  y,
  exempt,
  onClose,
  onShow,
  onMenu,
}) {
  const theme = currentTheme.value
  const tip = useContext(TooltipContext)
  const stacks = stacksOf(entry, kind)

  useItemLinks()
  // An item use without its own id links to the item entry of its name.
  const linked = (use) => {
    if (use.id || kindOf(use) !== 'item') return use
    const id = itemLinkFor(use.label)
    return id ? { ...use, id } : use
  }

  const useButton = ({ use: stored, index }) => {
    const use = linked(stored)
    return html`<span
      key=${index}
      data-use=${index}
      data-spent=${use.count > 0 ? undefined : ''}
    >
      <button
        type="button"
        aria-haspopup=${use.id ? undefined : 'menu'}
        ...${tooltipHandlers(
          tip,
          use.id
            ? `Show ${use.label}'s rules. Right-click to change the count.`
            : `Change the count of ${use.label}`,
        )}
        onClick=${(e) => {
          if (use.id) return onShow(use)
          const rect = e.currentTarget.getBoundingClientRect()
          onMenu(index, rect.left, rect.bottom + 2)
        }}
        onContextMenu=${(e) => {
          e.preventDefault()
          e.stopPropagation()
          onMenu(index, e.clientX, e.clientY)
        }}
      >
        ${useText(use)}
      </button>
    </span>`
  }

  const joined = (list) =>
    list.flatMap((stack, i) =>
      i > 0 ? [', ', useButton(stack)] : [useButton(stack)],
    )

  let body
  if (kind === 'spell') {
    const ranks = [...new Set(stacks.map(({ use }) => use.rank ?? 0))].sort(
      (a, b) => b - a,
    )
    body = ranks.map(
      (rank) =>
        html`<div class=${linkClass(theme)} key=${rank} data-rank=${rank}>
          <strong>${RANK_LABELS[rank] ?? `Rank ${rank}`}</strong>
          ${' '}${joined(stacks.filter(({ use }) => (use.rank ?? 0) === rank))}
        </div>`,
    )
  } else {
    body = html`<div class=${linkClass(theme)}>${joined(stacks)}</div>`
  }

  return html`<${PopupPanel}
    x=${x}
    y=${y}
    heading=${`${USE_KINDS[kind]}: ${entry.name}`}
    exempt=${exempt}
    onClose=${onClose}
    data-uses-panel=${kind}
  >
    ${body}
  <//>`
}
