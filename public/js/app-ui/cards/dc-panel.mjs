// The DCs panel: a DC by level, by proficiency (simple DCs) or by spell
// rank, adjusted for difficulty and rarity, with the whole table below it.
// The GM's last choices are kept in localStorage.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { dcFor } from '../../shared/creature-builder.mjs'
import {
  DIFFICULTY_ADJUSTMENTS,
  LEVEL_DC,
  PROFICIENCIES,
  RARITY_ADJUSTMENTS,
  SIMPLE_DC,
  SPELL_RANK_DC,
  SPELL_RANK_LABELS,
} from '../../shared/gm-core-tables.mjs'

/** The DCs panel's target: one panel. */
export const DCS_TARGET = Object.freeze({ kind: 'dcs', path: 'dcs' })

/** Where the last choices are kept. */
export const DC_STORAGE_KEY = 'gmtools.dcs'

/** The bases and each one's rows: `[{ value, label, dc }]`. */
export const DC_BASES = {
  level: {
    label: 'Level',
    rows: LEVEL_DC.map(([level, dc]) => ({
      value: String(level),
      label: `Level ${level}`,
      dc,
    })),
  },
  proficiency: {
    label: 'Proficiency',
    rows: PROFICIENCIES.map((label, i) => ({
      value: String(i),
      label,
      dc: SIMPLE_DC[i],
    })),
  },
  rank: {
    label: 'Spell rank',
    rows: SPELL_RANK_DC.map(([rank, dc]) => ({
      value: String(rank),
      label: `${SPELL_RANK_LABELS[rank]} rank`,
      dc,
    })),
  },
}

const DEFAULT_CHOICE = {
  basis: 'level',
  value: '1',
  difficulty: '3',
  rarity: '0',
}

const signedLabel = ({ label, value }) =>
  value ? `${label} (${value > 0 ? '+' : ''}${value})` : label

const adjustmentOptions = (list) =>
  list.map((entry, i) => ({ label: signedLabel(entry), value: String(i) }))

/** The kept choices, or the defaults. */
export function readDcChoice(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage?.getItem(DC_STORAGE_KEY) ?? 'null')
    if (!saved || !DC_BASES[saved.basis]) return { ...DEFAULT_CHOICE }
    const value = DC_BASES[saved.basis].rows.some(
      (r) => r.value === saved.value,
    )
      ? saved.value
      : DC_BASES[saved.basis].rows[0].value
    return {
      basis: saved.basis,
      value,
      difficulty: DIFFICULTY_ADJUSTMENTS[saved.difficulty]
        ? String(saved.difficulty)
        : DEFAULT_CHOICE.difficulty,
      rarity: RARITY_ADJUSTMENTS[saved.rarity]
        ? String(saved.rarity)
        : DEFAULT_CHOICE.rarity,
    }
  } catch {
    return { ...DEFAULT_CHOICE }
  }
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    padding: ${theme.spacing.medium.padding};
    & .choices {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: ${theme.spacing.small.gap};
    }
    & .dc {
      font-size: 2.5rem;
      font-weight: 700;
      line-height: 1;
      color: ${theme.colors.text.primary};
    }
    & table {
      width: 100%;
      border-collapse: collapse;
      color: ${theme.colors.text.secondary};
    }
    & td {
      padding: 2px ${theme.spacing.small.padding};
      border-top: ${theme.border.width} ${theme.border.style}
        ${theme.colors.border.secondary};
    }
    & td:last-child {
      text-align: right;
    }
    & tr[data-current] td {
      font-weight: 700;
      color: ${theme.colors.text.primary};
    }
  `
}

/**
 * The DCs panel.
 *
 * @param {{ storage?: Storage }} props
 */
export function DcPanel({ storage = globalThis.localStorage }) {
  const theme = currentTheme.value
  const [choice, setChoice] = useState(() => readDcChoice(storage))
  const update = (patch) => {
    const next = { ...choice, ...patch }
    setChoice(next)
    try {
      storage?.setItem(DC_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // A full or blocked storage only loses the memory.
    }
  }
  const basis = DC_BASES[choice.basis]
  const adjust = (dc) =>
    dc +
    DIFFICULTY_ADJUSTMENTS[choice.difficulty].value +
    RARITY_ADJUSTMENTS[choice.rarity].value
  const dc = dcFor({
    basis: choice.basis,
    value: Number(choice.value),
    difficulty: Number(choice.difficulty),
    rarity: Number(choice.rarity),
  })

  return html`<div class=${panelClass(theme)} data-dc-panel>
    <div class="choices">
      <${Select}
        label="Basis"
        id="dc-basis"
        size="small"
        widthScale="full"
        options=${Object.entries(DC_BASES).map(([value, b]) => ({
          label: b.label,
          value,
        }))}
        value=${choice.basis}
        onChange=${(e) =>
          update({
            basis: e.target.value,
            value: DC_BASES[e.target.value].rows[0].value,
          })}
      />
      <${Select}
        label=${basis.label}
        id="dc-value"
        size="small"
        widthScale="full"
        options=${basis.rows.map((row) => ({ label: row.label, value: row.value }))}
        value=${choice.value}
        onChange=${(e) => update({ value: e.target.value })}
      />
      <${Select}
        label="Difficulty"
        id="dc-difficulty"
        size="small"
        widthScale="full"
        options=${adjustmentOptions(DIFFICULTY_ADJUSTMENTS)}
        value=${choice.difficulty}
        onChange=${(e) => update({ difficulty: e.target.value })}
      />
      <${Select}
        label="Rarity"
        id="dc-rarity"
        size="small"
        widthScale="full"
        options=${adjustmentOptions(RARITY_ADJUSTMENTS)}
        value=${choice.rarity}
        onChange=${(e) => update({ rarity: e.target.value })}
      />
    </div>
    <div>
      <${Caption}>DC<//>
      <div class="dc" data-dc>${dc}</div>
    </div>
    <table aria-label=${`DCs by ${basis.label.toLowerCase()}`}>
      <tbody>
        ${basis.rows.map(
          (row) =>
            html`<tr
              key=${row.value}
              data-current=${row.value === choice.value ? '' : undefined}
            >
              <td>${row.label}</td>
              <td>${adjust(row.dc)}</td>
            </tr>`,
        )}
      </tbody>
    </table>
  </div>`
}
