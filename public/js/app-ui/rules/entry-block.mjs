// A rules entry drawn as a stat block: library spells, conditions, actions,
// effects, traits and rules pages, and creatures, which reference cards are
// too. Rolls in the text show their numbers at the chosen rank, and `rules:`
// links open the entry they name (struck through when the library has no
// such entry). See docs/rules.md.
import { PickText } from './pick-text.mjs'
import { html } from 'htm/preact'
import { useContext, useEffect, useMemo } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Markdown } from '../../custom-ui/layout/markdown/markdown.mjs'
import { defaultRenderers } from '../../custom-ui/layout/markdown/renderers.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import {
  ACTIONS,
  ACTION_FONT,
  ATTRIBUTES,
  KIND_LABELS,
  RANK_LABELS,
  SAVES,
  SIZES,
  atRank,
  creatureType,
  heightenRanks,
  rollText,
  signed,
  slugify,
  splitActionSymbols,
} from '../../shared/rules-format.mjs'
import { documentRenderers } from '../documents/document-renderers.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import { itemLinkFor, useItemLinks } from './item-links.mjs'
import { useLinkPreview } from '../cards/link-preview.mjs'
import { WorkspaceLink } from '../workspace/workspace-link.mjs'
import {
  hrefId,
  keywordLinks,
  libraryMissing,
  loadKeywordLinks,
  rulesTarget,
  summaryCache,
  summaryOf,
} from './rules-api.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'

const glyphClass = css`
  font-family: ${ACTION_FONT};
  font-weight: normal;
  font-style: normal;
  /* The font's icons are drawn short, so scale them to about capital height. */
  font-size: 1.3em;
  line-height: 1;
`

/** One action icon, drawn with the PF2E Actions font and named for readers. */
function Glyph({ cost }) {
  return html`<span
    class=${glyphClass}
    role="img"
    aria-label=${cost.label}
    data-glyph
    >${cost.glyph}</span
  >`
}

/**
 * An action cost as the PF2E Actions font's icons, with its name for screen
 * readers and on hover. Ranges such as `1 to 3` show both ends.
 */
export function ActionGlyph({ actions }) {
  const tip = useContext(TooltipContext)
  const text = String(actions ?? '').trim()
  if (!text) return null
  const range = text.match(/^(\S+)\s+(to|or)\s+(\S+)$/)
  if (range && ACTIONS[range[1]] && ACTIONS[range[3]]) {
    const label = `${ACTIONS[range[1]].label} ${range[2]} ${ACTIONS[range[3]].label.toLowerCase()}`
    return html`<span
      class="action"
      ...${tooltipHandlers(tip, label)}
      data-actions=${text}
      ><${Glyph} cost=${ACTIONS[range[1]]} />${` ${range[2]} `}<${Glyph}
        cost=${ACTIONS[range[3]]}
    /></span>`
  }
  const cost = ACTIONS[text]
  if (!cost)
    return html`<span class="action" data-actions=${text}>(${text})</span>`
  return html`<span
    class="action"
    ...${tooltipHandlers(tip, cost.label)}
    data-actions=${text}
    ><${Glyph} cost=${cost}
  /></span>`
}

function missingClass(theme) {
  return css`
    color: ${theme.colors.text.secondary};
    text-decoration: line-through;
    cursor: help;
  `
}

/**
 * A link to a rules entry. While the library is imported, a link to an entry
 * it does not have is struck through. Hovering an entry's link previews its
 * condensed card (`cards/link-preview.mjs`).
 *
 * @param {{ href: string, title?: string, links?: object, children?: any }} props
 */
export function RulesLink({ href, title, links = linkActions, children }) {
  const tip = useContext(TooltipContext)
  useStore(summaryCache)
  const missingLibrary = useStore(libraryMissing)
  const id = hrefId(href)
  const summary = id ? summaryOf(id) : null
  const missing = !id || (summary === null && !missingLibrary)
  const preview = useLinkPreview(missing ? null : rulesTarget(href), links)
  if (missing) {
    return html`<span
      class=${missingClass(currentTheme.value)}
      ...${tooltipHandlers(tip, `The rules library has no ${id ?? href}`)}
      data-missing-rules=${id ?? href}
      >${children}</span
    >`
  }
  return html`<${WorkspaceLink}
    target=${rulesTarget(href)}
    placement="beside"
    title=${title ?? summary?.name ?? id}
    links=${links}
    data-rules-link=${href}
    ...${preview}
    >${children}<//
  >`
}

/**
 * A roll in entry text. Damage and plain rolls show their dice at the chosen
 * rank; checks keep their words. Hovering shows the roll in full.
 */
export function RollText({ roll, vars, label }) {
  const tip = useContext(TooltipContext)
  if (!roll) return html`<span data-roll>${label}</span>`
  const full = rollText(roll, vars)
  const shown = roll.type === 'check' ? label : full || label
  return html`<span
    class="roll"
    ...${tooltipHandlers(tip, full)}
    data-roll=${roll.type}
    >${shown}</span
  >`
}

/**
 * Markdown renderers for entry text: document renderers, with `roll:` links
 * drawn as rolls and `rules:` links as links to entries.
 */
export function entryRenderers({
  rolls = {},
  vars = {},
  links = linkActions,
  condensed = false,
}) {
  const base = documentRenderers({ links })
  return {
    ...base,
    table: (token) => entryTable(token, condensed),
    // Action symbols in rules text (◆◆, ⟲) are drawn with the action font.
    text: (token) => {
      if (token.children?.length) return defaultRenderers.text(token)
      const parts = splitActionSymbols(token.text)
      if (parts.length === 1 && typeof parts[0] === 'string') {
        return defaultRenderers.text(token)
      }
      return html`<span key=${token.key}
        >${parts.map((part) =>
          typeof part === 'string'
            ? part
            : html`<${ActionGlyph} actions=${part.actions} />`,
        )}</span
      >`
    },
    link: (token) => {
      const href = String(token.href ?? '')
      const content = token.children ?? token.text
      if (href.startsWith('roll:')) {
        return html`<${RollText}
          key=${token.key}
          roll=${rolls[href.slice(5)]}
          vars=${vars}
          label=${content}
        />`
      }
      if (href.startsWith('rules:')) {
        return html`<${RulesLink}
          key=${token.key}
          href=${href.slice(6)}
          links=${links}
          >${content}<//
        >`
      }
      return base.link(token)
    },
  }
}

/** The "..." that stands for cut columns and rows in a condensed table. */
const MORE = '...'

/** Whether a table has no header: the importer writes it as blank cells. */
export function isHeaderless(header) {
  return (
    Array.isArray(header) &&
    header.every((cell) => !String(cell?.text ?? '').trim())
  )
}

const moreCell = () => ({ text: MORE, tokens: [] })

/**
 * A table cut for a condensed card: the first two columns, then a "..."
 * column when there are more (never a fourth); the first two rows, then a
 * row of "..." when there are more.
 *
 * @param {{ header: object[], rows: object[][], align?: any[] }} table
 * @returns {{ header: object[], rows: object[][], align: any[] }}
 */
export function condenseTable({ header = [], rows = [], align = [] }) {
  const width = Math.max(
    header.length,
    ...rows.map((row) => (Array.isArray(row) ? row.length : 0)),
  )
  const cutRow = (row, blank) => {
    const kept = (row ?? []).slice(0, 2)
    if (width > 2) kept.push(blank ? { text: '', tokens: [] } : moreCell())
    return kept
  }
  const headerless = isHeaderless(header)
  const body = rows.slice(0, 2).map((row) => cutRow(row, false))
  if (rows.length > 2) {
    body.push(Array.from({ length: Math.min(width, 3) }, moreCell))
  }
  return {
    header: cutRow(header, headerless),
    rows: body,
    align: (align ?? []).slice(0, Math.min(width, 3)),
  }
}

function entryTableClass(theme) {
  return css`
    &[data-headerless] thead {
      display: none;
    }
    & .cell {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow: hidden;
    }
    &[data-condensed-table] td,
    &[data-condensed-table] th {
      padding: ${theme.spacing.tiny.padding} ${theme.spacing.small.padding};
    }
  `
}

/**
 * A table in entry text: custom-ui's table, with no header row when it has
 * none, and cut to two columns and rows of two-line cells when condensed.
 */
function entryTable(token, condensed) {
  const headerless = isHeaderless(token.header)
  const table = condensed ? { ...token, ...condenseTable(token) } : token
  if (condensed && typeof token.renderChildren === 'function') {
    table.renderChildren = (tokens) =>
      tokens?.length
        ? [html`<span class="cell">${token.renderChildren(tokens)}</span>`]
        : []
  }
  return html`<div
    key=${token.key}
    class=${`entry-table ${entryTableClass(currentTheme.value)}`}
    data-headerless=${headerless ? '' : undefined}
    data-condensed-table=${condensed ? '' : undefined}
  >
    ${defaultRenderers.table({ ...table, key: undefined })}
  </div>`
}

/** Entry markdown text with its rolls and links. */
export function EntryText({ text, rolls, vars, links, fontSize, condensed }) {
  const renderers = useMemo(
    () => entryRenderers({ rolls, vars, links, condensed }),
    [rolls, vars, links, condensed],
  )
  if (!String(text ?? '').trim()) return null
  return html`<div class="text">
    <${Markdown}
      content=${text}
      renderers=${renderers}
      fontSize=${fontSize ?? currentTheme.value.typography.fontSize.small}
    />
  </div>`
}

/** How a keyword is compared: case, hyphens and outer space ignored. */
function keywordKey(word) {
  return String(word ?? '')
    .replace(/-/g, ' ')
    .trim()
    .toLowerCase()
}

/**
 * The entry config's keyword links (`rules.keywordLinks`) send `word` to, or
 * null: `medium`, `Medium` and ` MEDIUM ` all find a `Medium` row.
 *
 * @param {string} word
 * @param {Record<string, string>} [table]
 * @returns {string|null}
 */
export function keywordHref(word, table = {}) {
  const key = keywordKey(word)
  if (!key) return null
  for (const [keyword, href] of Object.entries(table ?? {})) {
    if (keywordKey(keyword) === key && href) return href
  }
  return null
}

/**
 * A trait's entry: a keyword link when `table` has one (`Large` → Size and
 * Reach), else `deadly-d10` → `trait/deadly`, `Undead` → `trait/undead`.
 */
export function traitHref(trait, table = {}) {
  const linked = keywordHref(trait, table)
  if (linked) return linked
  const slug = slugify(trait).replace(/-(?:d?\d+|[bps])$/, '')
  return slug ? `trait/${slug}` : null
}

/**
 * An item a creature or card carries: a link to its item entry, by its own id
 * or, without one, by name (`item-links.mjs`); plain text when no item entry
 * has that name.
 */
export function ItemName({ item, links }) {
  useItemLinks()
  const id = item.id || itemLinkFor(item.name)
  return id
    ? html`<${RulesLink} href=${id} links=${links}>${item.name}<//>`
    : item.name
}

/** A list of traits, each a link to its entry. */
export function TraitLinks({ traits, links }) {
  const table = useStore(keywordLinks)
  useEffect(() => {
    loadKeywordLinks()
  }, [])
  const list = (traits ?? []).filter((trait) => String(trait).trim())
  if (!list.length) return null
  return list.map((trait, i) => {
    const href = traitHref(trait, table)
    const label = String(trait).replace(/-/g, ' ')
    return html`${i > 0 ? ', ' : ''}${
      href
        ? html`<${RulesLink} key=${trait} href=${href} links=${links}
            >${label}<//
          >`
        : label
    }`
  })
}

/**
 * The width, in px, a column (or floating panel) showing one of these blocks
 * opens at: a reference card or a rules entry.
 */
export const CARD_COLUMN_WIDTH = 350

/**
 * The height, in px, of a card or rules entry floating: 350 × 490 is a
 * playing card's 5:7.
 */
export const CARD_PANEL_HEIGHT = 490

/**
 * A stat block's styles. `size: 'small'` (cards and rules entries) draws
 * 14px names and 12px text; `'normal'` (the visual card editor) 16px and
 * 14px. Traits stay 12px.
 */
export function statBlockClass(theme, { size = 'small' } = {}) {
  const text =
    size === 'normal'
      ? theme.typography.fontSize.medium
      : theme.typography.fontSize.small
  const heading =
    size === 'normal'
      ? theme.typography.fontSize.large
      : theme.typography.fontSize.medium
  return css`
    position: relative;
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.small.gap};
    color: ${theme.colors.text.primary};
    font-size: ${text};
    line-height: 1.45;
    & .heading {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: ${theme.spacing.medium.gap};
      font-weight: ${theme.typography.fontWeight.bold};
      font-size: ${heading};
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
    /* A trait link is a button, and browsers reset text-transform on buttons. */
    & .traits button {
      text-transform: inherit;
      letter-spacing: inherit;
    }
    /* A card's illustration: a banner the card's width, 80px tall, cropped
       from the top. */
    & .illustration {
      display: block;
      width: 100%;
      height: 80px;
      object-fit: cover;
      object-position: top;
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
    & p,
    & .line {
      margin: 0;
    }
    & hr {
      border: none;
      border-top: 1px ${theme.border.style} ${theme.colors.border.secondary};
      margin: ${theme.spacing.small.gap} 0;
      width: 100%;
    }
    & .label {
      font-weight: ${theme.typography.fontWeight.bold};
    }
    & .action {
      margin: 0 0.2em;
      font-size: 0.85em;
    }
    & .roll {
      font-weight: ${theme.typography.fontWeight.medium};
      border-bottom: 1px dotted ${theme.colors.text.secondary};
      cursor: help;
    }
    & .ability .text,
    & .ability .text p {
      display: inline;
    }
  `
}

/** `Label value` on one line; nothing when there is no value. */
function Line({ label: name, children, ...rest }) {
  return html`<p class="line" ...${rest}>${[label(name), ' ', children]}</p>`
}

/** `cold iron 5 (except magical)` for weaknesses and resistances. */
function amountText(amount) {
  return [amount.type, amount.value, amount.note ? `(${amount.note})` : '']
    .filter((part) => part !== undefined && part !== null && part !== '')
    .join(' ')
}

/** A name linked to its entry when it has a library id. */
function MaybeLinked({ id, children, links }) {
  return id
    ? html`<${RulesLink} href=${id} links=${links}>${children}<//>`
    : children
}

/** A bold label (`AC`, `Melee`), for building lines from parts. */
function label(text) {
  return html`<span class="label">${text}</span>`
}

/** Parts joined with `separator`, empty parts left out. */
function list(parts, separator = '; ') {
  const shown = parts.filter(
    (part) =>
      part !== null && part !== undefined && part !== '' && part !== false,
  )
  return shown.flatMap((part, i) => (i > 0 ? [separator, part] : [part]))
}

/** One ability: name, actions, traits and text. */
function Ability({ ability, rolls, vars, links }) {
  const traits = ability.traits?.length
    ? [
        ' (',
        html`<${TraitLinks} traits=${ability.traits} links=${links} />`,
        ')',
      ]
    : []
  const glyph = ability.actions
    ? [' ', html`<${ActionGlyph} actions=${ability.actions} />`]
    : []
  const text = html`<${EntryText}
    text=${ability.body}
    rolls=${rolls}
    vars=${vars}
    links=${links}
  />`
  return html`<p class="line ability" data-ability=${ability.name}>
    ${[label(ability.name), ...glyph, ...traits, ' ', text]}
  </p>`
}

/** One spell of a spellcasting group, linked when it has a library id. */
function spellPart(spell, rank, links) {
  const name = html`<em>${spell.name}</em>`
  const notes = [
    spell.count > 1 ? `×${spell.count}` : '',
    spell.frequency ?? '',
    spell.note ?? '',
  ].filter(Boolean)
  return [
    spell.id
      ? html`<${RulesLink} href=${`${spell.id}?rank=${rank}`} links=${links}
          >${name}<//
        >`
      : name,
    ...notes.map((note) => ` (${note})`),
  ]
}

/** One spellcasting group: DC, attack and spells by rank. */
function Spellcasting({ group, links }) {
  const level = (group.ranks ?? []).reduce(
    (top, rank) => Math.max(top, rank.rank),
    1,
  )
  const head = list([
    Number.isFinite(group.dc) ? `DC ${group.dc}` : null,
    Number.isFinite(group.attack) ? `attack ${signed(group.attack)}` : null,
    Number.isFinite(group.focusPoints)
      ? `${group.focusPoints} Focus Points`
      : null,
  ])
  const ranks = (group.ranks ?? []).map((rank) => {
    const name =
      rank.rank === 0
        ? `Cantrips (${RANK_LABELS[level] ?? level})`
        : (RANK_LABELS[rank.rank] ?? String(rank.rank))
    const spells = (rank.spells ?? []).map((spell) =>
      spellPart(spell, rank.rank || level, links),
    )
    return [label(name), ' ', ...list(spells, ', ').flat()]
  })
  return html`<p class="line" data-spellcasting=${group.name}>
    ${[label(group.name), ' ', ...list([head.length ? head : null, ...ranks]).flat()]}
  </p>`
}

/** A strike's line: `Melee ◆ jaws +9 (finesse), Damage 1d6+1 piercing`. */
function strikeParts(strike, links) {
  return [
    label(strike.range === 'ranged' ? 'Ranged' : 'Melee'),
    ' ',
    html`<${ActionGlyph} actions=${strike.actions ?? '1'} />`,
    ' ',
    strike.name,
    Number.isFinite(strike.bonus) ? ` ${signed(strike.bonus)}` : '',
    ...(strike.traits?.length
      ? [
          ' (',
          html`<${TraitLinks} traits=${strike.traits} links=${links} />`,
          ')',
        ]
      : []),
    ...(strike.damage ? [', ', label('Damage'), ' ', strike.damage] : []),
    strike.effects?.length ? ` plus ${strike.effects.join(' and ')}` : '',
  ]
}

/**
 * A creature: a library creature or a reference card.
 *
 * @param {{ entry: object, links?: object, imageSrc?: (path: string) => string|null,
 *   renderName?: (name: string) => any }} props - `renderName` draws the
 *   heading's name (default: the name as text)
 */
export function CreatureBlock({
  entry,
  links = linkActions,
  imageSrc,
  renderName,
}) {
  const theme = currentTheme.value
  const rolls = entry.rolls ?? {}
  const vars = { level: entry.level, actorLevel: entry.level }
  const illustration = imageSrc?.(entry.illustration)
  const frame = imageSrc?.(entry.fullFrameImage)
  const abilities = (category) =>
    (entry.abilities ?? [])
      .filter((ability) => (ability.category ?? 'offensive') === category)
      .map(
        (ability) =>
          html`<${Ability}
            key=${ability.name}
            ability=${ability}
            rolls=${rolls}
            vars=${vars}
            links=${links}
          />`,
      )
  const traits = [
    entry.rarity && entry.rarity !== 'common' ? entry.rarity : null,
    entry.size ? (SIZES[entry.size] ?? entry.size) : null,
    ...(entry.traits ?? []),
  ].filter(Boolean)
  const skills = Object.entries(entry.skills ?? {})
  const attributes = ATTRIBUTES.filter((key) =>
    Number.isFinite(entry.attributes?.[key]),
  )
  const saves = Object.keys(SAVES).filter((key) =>
    Number.isFinite(entry.saves?.[key]),
  )
  const speeds = Object.entries(entry.speeds ?? {})
  const has = (list) => Array.isArray(list) && list.length > 0
  return html`<article
    class=${statBlockClass(theme)}
    data-stat-block
    data-entry=${entry.id}
    aria-label=${entry.name}
  >
    ${frame && html`<div class="frame" data-full-frame style=${{ backgroundImage: `url("${frame}")` }}></div>`}
    <div class="heading">
      <span>${renderName ? renderName(entry.name) : entry.name}</span>
      <span>${creatureType(entry)}</span>
    </div>
    ${traits.length > 0 && html`<div class="traits" data-traits><${TraitLinks} traits=${traits} links=${links} /></div>`}
    ${illustration && html`<img class="illustration" src=${illustration} alt="" loading="lazy" />`}
    ${
      (Number.isFinite(entry.perception) || has(entry.senses)) &&
      html`<${Line} label="Perception" data-stat="Perception"
        >${list([
          Number.isFinite(entry.perception) ? signed(entry.perception) : null,
          has(entry.senses) ? entry.senses.join(', ') : null,
          entry.perceptionNote,
        ])}<//
      >`
    }
    ${
      (has(entry.languages) || entry.languageNote) &&
      html`<${Line} label="Languages" data-stat="Languages"
        >${list([(entry.languages ?? []).join(', '), entry.languageNote])}<//
      >`
    }
    ${
      skills.length > 0 &&
      html`<${Line} label="Skills" data-stat="Skills"
        >${skills.map(([name, value]) => `${name} ${signed(value)}`).join(', ')}<//
      >`
    }
    ${
      attributes.length > 0 &&
      html`<p class="line" data-stat="Attributes">
        ${list(
          attributes.map((key) => [
            label(key[0].toUpperCase() + key.slice(1)),
            ' ',
            signed(entry.attributes[key]),
          ]),
          ', ',
        ).flat()}
      </p>`
    }
    ${
      has(entry.items) &&
      html`<${Line} label="Items" data-stat="Items"
        >${list(
          entry.items.map((item) => [
            html`<${ItemName} item=${item} links=${links} />`,
            item.count > 1 ? ` (${item.count})` : '',
          ]),
          ', ',
        ).flat()}<//
      >`
    }
    ${abilities('interaction')}
    <hr />
    ${
      (Number.isFinite(entry.ac) || saves.length > 0) &&
      html`<p class="line" data-stat="Defenses">
        ${list([
          Number.isFinite(entry.ac)
            ? [
                label('AC'),
                ' ',
                entry.ac,
                entry.acNote ? ` (${entry.acNote})` : '',
              ]
            : null,
          ...saves.map((key) => [
            label(SAVES[key]),
            ' ',
            signed(entry.saves[key]),
          ]),
          entry.saveNote,
        ]).flat()}
      </p>`
    }
    ${
      Number.isFinite(entry.hp) &&
      html`<p class="line" data-stat="HP">
        ${list([
          [label('HP'), ' ', entry.hp, entry.hpNote ? `, ${entry.hpNote}` : ''],
          has(entry.immunities)
            ? [label('Immunities'), ' ', entry.immunities.join(', ')]
            : null,
          has(entry.weaknesses)
            ? [
                label('Weaknesses'),
                ' ',
                entry.weaknesses.map(amountText).join(', '),
              ]
            : null,
          has(entry.resistances)
            ? [
                label('Resistances'),
                ' ',
                entry.resistances.map(amountText).join(', '),
              ]
            : null,
        ]).flat()}
      </p>`
    }
    ${abilities('defensive')}
    <hr />
    ${
      speeds.length > 0 &&
      html`<${Line} label="Speed" data-stat="Speed"
        >${list([
          speeds
            .map(([type, feet]) =>
              type === 'land' ? `${feet} feet` : `${type} ${feet} feet`,
            )
            .join(', '),
          entry.speedNote,
        ])}<//
      >`
    }
    ${(entry.strikes ?? []).map(
      (strike) =>
        html`<p class="line" key=${strike.name} data-strike=${strike.name}>
          ${strikeParts(strike, links)}
        </p>`,
    )}
    ${(entry.spellcasting ?? []).map(
      (group) =>
        html`<${Spellcasting}
          key=${group.name}
          group=${group}
          links=${links}
        />`,
    )}
    ${abilities('offensive')}
    ${has(entry.feats) && html`<${Line} label="Feats" data-stat="Feats">${entry.feats.join(', ')}<//>`}
    ${
      entry.body &&
      html`<hr />
        <${EntryText}
          text=${entry.body}
          rolls=${rolls}
          vars=${vars}
          links=${links}
        />`
    }
  </article>`
}

/** Stats a spell or effect shows, in order, with their labels. */
const STAT_LABELS = [
  ['traditions', 'Traditions'],
  ['cast', 'Cast'],
  ['trigger', 'Trigger'],
  ['requirements', 'Requirements'],
  ['range', 'Range'],
  ['area', 'Area'],
  ['targets', 'Targets'],
  ['defense', 'Defense'],
  ['duration', 'Duration'],
  ['frequency', 'Frequency'],
]

/** What a header says after the name: `Spell 3`, `Cantrip 1`, `Condition 2`. */
export function entryType(entry, { rank, value } = {}) {
  if (entry.kind === 'spell') {
    const label =
      entry.subkind === 'cantrip'
        ? 'Cantrip'
        : entry.subkind === 'focus'
          ? 'Focus'
          : entry.subkind === 'ritual'
            ? 'Ritual'
            : 'Spell'
    return `${label} ${rank ?? entry.rank ?? ''}`.trim()
  }
  if (entry.kind === 'condition' && entry.valued) {
    return Number.isFinite(value) ? `Condition ${value}` : 'Condition'
  }
  const label = KIND_LABELS[entry.kind] ?? entry.kind
  return Number.isFinite(entry.level) ? `${label} ${entry.level}` : label
}

/**
 * Any rules entry as a stat block, at `rank` for a spell that heightens.
 * With `onRank`, such a spell's type in the heading ("Spell 3") picks the
 * rank.
 *
 * @param {{ entry: object, rank?: number, value?: number,
 *   onRank?: (rank: number) => void, links?: object,
 *   imageSrc?: (path: string) => string|null,
 *   renderName?: (text: string) => any }} props - `renderName` draws a
 *   creature's name (the Elite and Weak picker)
 */
export function EntryBlock({
  entry,
  rank,
  value,
  onRank,
  links = linkActions,
  imageSrc,
  renderName,
}) {
  const theme = currentTheme.value
  if (entry.kind === 'creature') {
    return html`<${CreatureBlock}
      entry=${entry}
      links=${links}
      imageSrc=${imageSrc}
      renderName=${renderName}
    />`
  }
  const ranks = heightenRanks(entry)
  const shownRank = ranks.includes(Number(rank)) ? Number(rank) : entry.rank
  const scaled = atRank(entry, shownRank)
  const vars = { ...scaled.vars, value: Number.isFinite(value) ? value : 1 }
  const stats = { ...scaled.stats }
  if (entry.traditions?.length) stats.traditions = entry.traditions.join(', ')
  const lines = STAT_LABELS.filter(([key]) => stats[key])
  const known = new Set(STAT_LABELS.map(([key]) => key))
  const extra = Object.entries(stats).filter(
    ([key, text]) => !known.has(key) && typeof text === 'string' && text,
  )
  return html`<article
    class=${statBlockClass(theme)}
    data-stat-block
    data-entry=${entry.id}
    aria-label=${entry.name}
  >
    <div class="heading">
      <span
        >${entry.name}${entry.actions && html` <${ActionGlyph} actions=${entry.actions} />`}</span
      >
      <span
        >${
          onRank && ranks.length > 1
            ? html`<${PickText}
                value=${String(shownRank)}
                options=${ranks.map((r) => ({
                  value: String(r),
                  label: `Rank ${r}`,
                }))}
                tooltip="Click to pick another rank"
                data-rank-pick=${shownRank}
                onSelect=${(next) => onRank(Number(next))}
                >${entryType(entry, { rank: shownRank, value })}<//
              >`
            : entryType(entry, { rank: shownRank, value })
        }</span
      >
    </div>
    ${
      (entry.traits?.length > 0 ||
        (entry.rarity && entry.rarity !== 'common')) &&
      html`<div class="traits" data-traits>
        <${TraitLinks}
          traits=${[...(entry.rarity && entry.rarity !== 'common' ? [entry.rarity] : []), ...(entry.traits ?? [])]}
          links=${links}
        />
      </div>`
    }
    ${lines.map(
      ([key, label]) =>
        html`<${Line} key=${key} label=${label} data-stat=${key}
          >${stats[key]}<//
        >`,
    )}
    ${extra.map(
      ([key, text]) =>
        html`<${Line}
          key=${key}
          label=${key[0].toUpperCase() + key.slice(1)}
          data-stat=${key}
          >${text}<//
        >`,
    )}
    ${(lines.length > 0 || extra.length > 0) && html`<hr />`}
    <${EntryText}
      text=${entry.body}
      rolls=${scaled.rolls}
      vars=${vars}
      links=${links}
    />
  </article>`
}
