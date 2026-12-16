// A reference card drawn as a stat block: name and type, traits, the
// illustration, the stat lines and the description. See docs/cards.md.
import { html } from 'htm/preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { ACTION_COSTS } from '../../shared/card-format.mjs'
import { cardImageSrc } from './card-api.mjs'

/** An action glyph with its name for screen readers and on hover. */
export function ActionGlyph({ action }) {
  const cost = ACTION_COSTS[action]
  if (!cost) return null
  return html`<span
    class="action"
    title=${cost.label}
    aria-label=${cost.label}
    data-action=${action}
    >${cost.glyph}</span
  >`
}

const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_\s][^_]*_|\[[a-z]+\])/g

/**
 * A stat line's text with `**bold**`, `*italic*` and `[single]`-style action
 * tokens drawn; everything else is plain text (never HTML).
 *
 * @param {string} text
 * @returns {any[]}
 */
export function inlineCardText(text) {
  return String(text ?? '')
    .split(INLINE)
    .filter((part) => part !== '')
    .map((part, i) => {
      if (/^(\*\*|__).+\1$/.test(part)) {
        return html`<strong key=${i}>${part.slice(2, -2)}</strong>`
      }
      if (/^[*_].+[*_]$/.test(part) && part[0] === part[part.length - 1]) {
        return html`<em key=${i}>${part.slice(1, -1)}</em>`
      }
      const token = part.match(/^\[([a-z]+)\]$/)
      if (token && ACTION_COSTS[token[1]]) {
        return html`<${ActionGlyph} key=${i} action=${token[1]} />`
      }
      return part
    })
}

function blockClass(theme) {
  return css`
    position: relative;
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.small.gap};
    color: ${theme.colors.text.primary};
    font-size: ${theme.typography.fontSize.medium};
    line-height: 1.45;
    & .heading {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: ${theme.spacing.medium.gap};
      font-weight: ${theme.typography.fontWeight.bold};
      font-size: ${theme.typography.fontSize.large};
      border-bottom: ${theme.border.width} ${theme.border.style}
        ${theme.colors.border.secondary};
      padding-bottom: ${theme.spacing.small.padding};
    }
    & .traits {
      text-transform: uppercase;
      letter-spacing: 0.04em;
      font-size: ${theme.typography.fontSize.small};
      font-weight: ${theme.typography.fontWeight.medium};
      color: ${theme.colors.text.secondary};
    }
    & .illustration {
      display: block;
      max-width: 100%;
      max-height: 200px;
      object-fit: contain;
      align-self: center;
      border-radius: ${theme.border.radius.small};
    }
    & .frame {
      position: absolute;
      inset: 0;
      background-size: cover;
      background-position: center;
      opacity: 0.18;
      pointer-events: none;
      border-radius: ${theme.border.radius.small};
    }
    & .stats p {
      margin: 0;
    }
    & .stats hr {
      border: none;
      border-top: 1px ${theme.border.style} ${theme.colors.border.secondary};
      margin: ${theme.spacing.small.gap} 0;
    }
    & .stat-name {
      font-weight: ${theme.typography.fontWeight.bold};
    }
    & .action {
      margin: 0 0.2em;
      font-size: 0.85em;
    }
    & .description {
      margin: 0;
      white-space: pre-wrap;
      border-top: 1px ${theme.border.style} ${theme.colors.border.secondary};
      padding-top: ${theme.spacing.small.padding};
    }
  `
}

/**
 * Groups stat lines into paragraphs: a line with `newline` or `hr` starts a
 * new one, and `hr` draws a rule before it.
 */
function paragraphs(stats) {
  const groups = []
  for (const stat of stats ?? []) {
    if (!stat || typeof stat !== 'object') continue
    if (!groups.length || stat.newline || stat.hr) {
      groups.push({ hr: Boolean(stat.hr) && groups.length > 0, lines: [] })
    }
    groups[groups.length - 1].lines.push(stat)
  }
  return groups
}

/**
 * @param {{ card: object }} props
 */
export function StatBlock({ card }) {
  const theme = currentTheme.value
  const illustration = cardImageSrc(card.illustration)
  const frame = cardImageSrc(card.fullFrameImage)
  const traits = (card.traits ?? []).filter((trait) => String(trait).trim())
  return html`<article
    class=${blockClass(theme)}
    data-stat-block
    aria-label=${card.name}
  >
    ${
      frame &&
      html`<div
        class="frame"
        data-full-frame
        style=${{ backgroundImage: `url("${frame}")` }}
      ></div>`
    }
    <div class="heading">
      <span>${card.name}</span>
      ${card.type && html`<span>${card.type}</span>`}
    </div>
    ${
      traits.length > 0 &&
      html`<div class="traits" data-traits>${traits.join(' · ')}</div>`
    }
    ${
      illustration &&
      html`<img
        class="illustration"
        src=${illustration}
        alt=""
        loading="lazy"
      />`
    }
    <div class="stats">
      ${paragraphs(card.stats).map(
        (group, i) =>
          html`${group.hr && html`<hr key=${`hr-${i}`} />`}
            <p key=${`p-${i}`}>
              ${group.lines.map(
                (stat, j) =>
                  html`${j > 0 ? '; ' : ''}<span data-stat=${stat.name}
                      ><span class="stat-name">${stat.name}</span>${
                        stat.action
                          ? html`<${ActionGlyph} action=${stat.action} />`
                          : ' '
                      }${inlineCardText(stat.text)}</span
                    >`,
              )}
            </p>`,
      )}
    </div>
    ${
      card.description &&
      html`<p class="description">${inlineCardText(card.description)}</p>`
    }
  </article>`
}
