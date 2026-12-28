// The condensed card: a stat block cut down to its heading (name, then type
// and level) and one line of the numbers the table needs. The Party panel's
// members and documents' card links both draw it.
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { MEMBER_NUMBERS } from '../../shared/party-format.mjs'
import { signed } from '../../shared/rules-format.mjs'
import { statBlockClass } from '../rules/entry-block.mjs'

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

/** The card's box: a card's background and border round the stat block text. */
export function condensedCardClass(theme) {
  const quiet = theme.colors.text.secondary
  return css`
    box-sizing: border-box;
    padding: ${theme.spacing.small.padding} ${theme.spacing.medium.padding};
    background: ${theme.colors.background.card};
    border: ${theme.border.width} ${theme.border.style}
      ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    /* A full card's heading rule; here the one line under it says enough. */
    & .heading {
      align-items: center;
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
  `
}

/**
 * A condensed card.
 *
 * @param {{ name: any, type: any, stats?: [string, string][], class?: string,
 *   children?: any }} props - `name` and `type` are the heading's two ends
 *   (text or elements), `stats` the stats line (none when empty), and
 *   `children` follow it; other props go on the `article`
 */
export function CondensedCard({
  name,
  type,
  stats = [],
  class: extra = '',
  children,
  ...rest
}) {
  const theme = currentTheme.value
  return html`<article
    class=${`${statBlockClass(theme)} ${condensedCardClass(theme)} ${extra}`.trim()}
    data-condensed-card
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
    ${children}
  </article>`
}
