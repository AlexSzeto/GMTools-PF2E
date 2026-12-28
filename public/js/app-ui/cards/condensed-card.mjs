// The condensed card: a stat block cut down to its heading (name, then type
// and level), one line of the numbers the table needs, and the first six
// lines of its description, 200px wide. The Party panel's members, documents'
// card links and link previews all draw it, in this one format.
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { MEMBER_NUMBERS } from '../../shared/party-format.mjs'
import { signed } from '../../shared/rules-format.mjs'
import { EntryText, statBlockClass } from '../rules/entry-block.mjs'

/** Every condensed card's width, in px. */
export const CONDENSED_CARD_WIDTH = 200

/** How many lines of its description a condensed card shows. */
export const CONDENSED_EXCERPT_LINES = 6

/**
 * EXPERIMENT (full-rule-excerpts): a condensed card of a Rule-kind entry
 * shows its whole description, with no line limit. Set to `false` (or
 * revert the commit that added it) to bring the six-line limit back.
 */
export const FULL_RULE_EXCERPTS = true

const numberOr = (value) => (Number.isFinite(value) ? value : null)

/**
 * The condensed numbers of a homebrew or a library creature: max HP (its
 * `hp`), AC, Perception and the saves.
 *
 * @param {object} creature - A card or a rules library creature entry
 * @returns {{ maxHp: number|null, ac: number|null, perception: number|null,
 *   fort: number|null, ref: number|null, will: number|null }}
 */
export function creatureNumbers(creature) {
  return {
    maxHp: numberOr(creature?.hp),
    ac: numberOr(creature?.ac),
    perception: numberOr(creature?.perception),
    fort: numberOr(creature?.saves?.fort),
    ref: numberOr(creature?.saves?.ref),
    will: numberOr(creature?.saves?.will),
  }
}

/**
 * The stats line as `[label, value]` pairs, leaving out what is not set:
 * `HP 40; AC 18; Perception +9; Fort +8; Ref +5; Will +11`.
 *
 * @param {object} numbers - `{ maxHp, ac, perception, fort, ref, will }`, as
 *   a party member or `creatureNumbers` has them
 */
export function condensedStats(numbers) {
  return MEMBER_NUMBERS.filter(({ key }) =>
    Number.isFinite(numbers?.[key]),
  ).map(({ key, label, signed: isSigned }) => [
    key === 'maxHp' ? 'HP' : label,
    isSigned ? signed(numbers[key]) : String(numbers[key]),
  ])
}

/** The item stats a condensed card shows, in order. */
export const ITEM_CARD_STATS = ['Price', 'Category', 'Damage', 'AC Bonus']

/**
 * The stats line of a rules library item: its Price, Category, Damage and AC
 * Bonus as its stat block shows them, leaving out those it lacks and a price
 * of `—` (none).
 *
 * @param {{ stats?: Record<string, string> }} item
 * @returns {[string, string][]}
 */
export function itemStats(item) {
  const stats = item?.stats ?? {}
  return ITEM_CARD_STATS.filter((label) => {
    const value = String(stats[label] ?? '').trim()
    return value && value !== '—'
  }).map((label) => [label, String(stats[label]).trim()])
}

/** The card's box: a card's background and border round the stat block text. */
export function condensedCardClass(theme) {
  const quiet = theme.colors.text.secondary
  return css`
    box-sizing: border-box;
    width: ${CONDENSED_CARD_WIDTH}px;
    padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
    background: ${theme.colors.background.card};
    border: ${theme.border.width} ${theme.border.style}
      ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    /* A full card's heading rule; here the one line under it says enough. */
    /* A long name wraps; the type and level stay on its first line. */
    & .heading {
      align-items: flex-start;
      border-bottom: none;
      padding-bottom: 0;
    }
    & .heading > .name {
      display: flex;
      align-items: baseline;
      gap: ${theme.spacing.small.gap};
      min-width: 0;
    }
    & .heading > .type {
      display: flex;
      align-items: center;
      gap: ${theme.spacing.tiny.gap};
      white-space: nowrap;
    }
    & .quiet {
      font-size: ${theme.typography.fontSize.small};
      font-weight: ${theme.typography.fontWeight.normal};
      color: ${quiet};
    }
    /* The description, cut to six lines with an ellipsis. */
    & .excerpt {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: ${CONDENSED_EXCERPT_LINES};
      line-clamp: ${CONDENSED_EXCERPT_LINES};
      overflow: hidden;
    }
    &[data-full-excerpt] .excerpt {
      display: block;
      -webkit-line-clamp: none;
      line-clamp: none;
      overflow: visible;
    }
    & .excerpt p {
      margin: 0;
    }
    /* A click anywhere on the card is the card's, links in the text included. */
    & .excerpt * {
      pointer-events: none;
    }
  `
}

/**
 * A condensed card.
 *
 * @param {{ name: any, type: any, stats?: [string, string][],
 *   excerpt?: string, rolls?: object, vars?: object, links?: object,
 *   class?: string, fullExcerpt?: boolean, children?: any }} props -
 *   `fullExcerpt` shows the whole description (see `FULL_RULE_EXCERPTS`);
 *   `name` and `type` are the
 *   heading's two ends (text or elements), `stats` the stats line (none when
 *   empty), `excerpt` the description (markdown, cut to six lines; `rolls`,
 *   `vars` and `links` are for its text), and `children` follow; other props
 *   go on the `article`
 */
export function CondensedCard({
  name,
  type,
  stats = [],
  excerpt = '',
  rolls,
  vars,
  links,
  class: extra = '',
  fullExcerpt = false,
  children,
  ...rest
}) {
  const theme = currentTheme.value
  return html`<article
    class=${`${statBlockClass(theme)} ${condensedCardClass(theme)} ${extra}`.trim()}
    data-condensed-card
    data-full-excerpt=${fullExcerpt ? '' : undefined}
    ...${rest}
  >
    <div class="heading">
      <span class="name">${name}</span>
      <span class="type">${type}</span>
    </div>
    ${
      stats.length > 0 &&
      html`<p class="line" data-condensed-stats>
        ${stats.map(
          ([label, value], i) =>
            html`${i > 0 ? '; ' : ''}<span class="label">${label}</span
              >${' '}${value}`,
        )}
      </p>`
    }
    ${
      String(excerpt ?? '').trim() &&
      html`<div class="excerpt" data-condensed-excerpt>
        <${EntryText}
          condensed
          text=${excerpt}
          rolls=${rolls ?? {}}
          vars=${vars ?? {}}
          links=${links}
        />
      </div>`
    }
    ${children}
  </article>`
}
