// The visual card editor's small editing panel: one field, shown under the
// slot that opened it with its input focused, like the Initiative panel's
// Apply Damage prompt. Enter or a click outside applies; Escape cancels.
// A number with a GM Core table also shows its tier, the table's roll and
// the hand adjustment, and a Reroll button (CoreNumberField, which the
// editor's modals use too).
import { html } from 'htm/preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { CORE_STATS } from '../../shared/creature-builder.mjs'
import { signed } from '../../shared/rules-format.mjs'
import { clampToViewport } from '../workspace/context-menu.mjs'
import { numberFrom } from './card-draft.mjs'
import {
  core,
  coreAdjustment,
  rerollCore,
  setCoreTier,
  setCoreValue,
} from './visual-draft.mjs'

/** A number as a field shows it: `+7` when signed, `7` otherwise. */
export function numberText(value, isSigned = false) {
  if (!Number.isFinite(value)) return ''
  return isSigned ? signed(value) : String(value)
}

/** `Moderate: table 15, +2`, or how to use the table when there is no tier. */
export function coreSummary(number, statId) {
  const stat = CORE_STATS[statId]
  if (!stat || !Number.isInteger(number?.tier)) {
    return 'No table: the number is typed by hand.'
  }
  const adjustment = coreAdjustment(number)
  const tier = stat.tiers[number.tier] ?? ''
  return `${tier}: table ${number.roll}${
    adjustment ? `, ${signed(adjustment)}` : ''
  }`
}

/**
 * A number with a GM Core tier: the number, the tier (None or the table's
 * tiers), the table's roll and the adjustment, and Reroll.
 *
 * @param {{ id: string, label: string, statId: string, level: number,
 *   number: object, onChange: (number: object) => void, isSigned?: boolean }} props
 */
export function CoreNumberField({
  id,
  label,
  statId,
  level,
  number,
  onChange,
  isSigned = false,
}) {
  const current = number ?? core()
  const [text, setText] = useState(numberText(current.value, isSigned))
  const [invalid, setInvalid] = useState(false)
  const stat = CORE_STATS[statId]
  // A new tier or roll writes a new number into the field; typing does not.
  useEffect(() => {
    setText(numberText(current.value, isSigned))
    setInvalid(false)
  }, [current.tier, current.roll])
  const tierOptions = [
    { label: 'None', value: '' },
    ...(stat?.tiers ?? []).map((tier, index) => ({
      label: tier,
      value: String(index),
    })),
  ]
  return html`<div data-core-number=${statId}>
    <${HorizontalLayout} gap="small" alignItems="end">
      <${Input}
        label=${label}
        id=${id}
        size="small"
        widthScale="compact"
        value=${text}
        aria-invalid=${invalid ? 'true' : 'false'}
        onInput=${(e) => {
          const typed = e.target.value
          setText(typed)
          if (!typed.trim()) {
            setInvalid(false)
            onChange({ ...current, value: null })
            return
          }
          const value = numberFrom(typed)
          setInvalid(value === null)
          if (value !== null) onChange(setCoreValue(current, value))
        }}
      />
      <${Select}
        label="Core table"
        id=${`${id}-tier`}
        size="small"
        widthScale="normal"
        options=${tierOptions}
        value=${Number.isInteger(current.tier) ? String(current.tier) : ''}
        onChange=${(e) =>
          onChange(
            setCoreTier(
              current,
              statId,
              level,
              e.target.value === '' ? null : Number(e.target.value),
            ),
          )}
      />
      <${Button}
        type="button"
        size="small"
        color="secondary"
        icon="dice-5"
        tooltip="Roll the table again"
        aria-label=${`Reroll ${label}`}
        data-reroll=${id}
        disabled=${!Number.isInteger(current.tier)}
        onClick=${() => onChange(rerollCore(current, statId, level))}
      />
    <//>
    <${Caption} data-core-summary>${coreSummary(current, statId)}<//>
  </div>`
}

function panelClass(theme) {
  return css`
    position: fixed;
    /* With the number prompt: above modals, below select popovers. */
    z-index: 15000;
    min-width: 16em;
    max-width: min(32em, calc(100vw - 8px));
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.small.gap};
    padding: ${theme.spacing.small.padding};
    background: ${theme.colors.background.elevated};
    border: 1px solid ${theme.colors.border.secondary};
    border-radius: ${theme.border.radius.medium};
    box-shadow: ${theme.shadow.elevated};
    color: ${theme.colors.text.primary};
  `
}

/** The value a field starts with in the panel. */
function startValue(field) {
  if (field.kind === 'core') return field.value ?? core()
  if (field.kind === 'number') return numberText(field.value, field.isSigned)
  return field.value ?? ''
}

/** The value the panel applies, or `undefined` when what is typed is not one. */
function appliedValue(field, value) {
  if (field.kind === 'number') {
    if (!String(value).trim()) return null
    const number = numberFrom(value)
    return number === null ? undefined : number
  }
  return value
}

/**
 * The panel for one field of the card.
 *
 * @param {{ anchor: { left: number, bottom: number },
 *   field: { kind: 'text'|'textarea'|'number'|'core'|'select', label: string,
 *     hint?: string, value: any, options?: object[], statId?: string,
 *     level?: number, isSigned?: boolean },
 *   onApply: (value: any) => void, onCancel: () => void,
 *   onRemove?: () => void, extra?: any }} props - `extra` draws more
 *   buttons (the illustration's picture picker)
 */
export function FieldPanel({
  anchor,
  field,
  onApply,
  onCancel,
  onRemove,
  extra,
}) {
  const ref = useRef(null)
  const [position, setPosition] = useState(null)
  const [value, setValue] = useState(() => startValue(field))
  const [invalid, setInvalid] = useState(false)
  // The latest value, for a click outside, which the effect below sees.
  const latest = useRef(value)
  latest.current = value

  useLayoutEffect(() => {
    const rect = ref.current?.getBoundingClientRect() ?? { width: 0, height: 0 }
    setPosition(
      clampToViewport({ x: anchor.left, y: anchor.bottom + 2 }, rect, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    )
  }, [anchor])

  // Focus once it is placed: until then it is hidden.
  useLayoutEffect(() => {
    if (position) ref.current?.querySelector('input, textarea')?.focus()
  }, [position])

  const apply = (current = latest.current) => {
    const out = appliedValue(field, current)
    if (out === undefined) {
      setInvalid(true)
      return false
    }
    onApply(out)
    return true
  }

  // The click-outside listener is added once, so it calls the latest
  // handlers through a ref rather than the first render's.
  const handlers = useRef(null)
  handlers.current = { apply, onCancel }
  useEffect(() => {
    const onMouseDown = (event) => {
      if (ref.current?.contains(event.target)) return
      // The tier list and other popovers are outside the panel's box.
      if (event.target.closest?.('[data-select-popover]')) return
      if (!handlers.current.apply()) handlers.current.onCancel()
    }
    document.addEventListener('mousedown', onMouseDown, true)
    return () => document.removeEventListener('mousedown', onMouseDown, true)
  }, [])

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onCancel()
    } else if (
      e.key === 'Enter' &&
      (field.kind !== 'textarea' || e.ctrlKey || e.metaKey) &&
      !e.target.closest?.('[data-select-trigger], button')
    ) {
      e.preventDefault()
      apply()
    }
  }

  const id = 'card-field-panel-input'
  const control = (() => {
    if (field.kind === 'core') {
      return html`<${CoreNumberField}
        id=${id}
        label=${field.label}
        statId=${field.statId}
        level=${field.level}
        number=${value}
        isSigned=${field.isSigned}
        onChange=${setValue}
      />`
    }
    if (field.kind === 'select') {
      return html`<${Select}
        label=${field.label}
        id=${id}
        size="small"
        widthScale="full"
        options=${field.options}
        value=${value}
        onChange=${(e) => {
          setValue(e.target.value)
          onApply(e.target.value)
        }}
      />`
    }
    if (field.kind === 'textarea') {
      return html`<${Textarea}
        label=${field.label}
        id=${id}
        size="small"
        rows=${6}
        placeholder=${field.hint}
        value=${value}
        onInput=${(e) => setValue(e.target.value)}
      />`
    }
    return html`<${Input}
      label=${field.label}
      id=${id}
      size="small"
      widthScale="full"
      placeholder=${field.hint}
      value=${value}
      aria-invalid=${invalid ? 'true' : 'false'}
      onInput=${(e) => {
        setValue(e.target.value)
        setInvalid(false)
      }}
    />`
  })()

  return html`<div
    ref=${ref}
    class=${panelClass(currentTheme.value)}
    role="dialog"
    aria-label=${field.label}
    data-field-panel=${field.label}
    onKeyDown=${onKeyDown}
    style=${
      position
        ? { left: `${position.x}px`, top: `${position.y}px` }
        : {
            left: `${anchor.left}px`,
            top: `${anchor.bottom}px`,
            visibility: 'hidden',
          }
    }
  >
    ${control}
    ${field.kind === 'textarea' && html`<${Caption}>Ctrl+Enter applies.<//>`}
    <${HorizontalLayout} gap="small" justifyContent="flex-end">
      ${extra}
      ${
        onRemove &&
        html`<${Button}
          type="button"
          size="small"
          color="secondary"
          icon="trash"
          data-remove-entry
          onClick=${onRemove}
          >Remove<//
        >`
      }
      ${
        field.kind !== 'select' &&
        html`<${Button}
          type="button"
          size="small"
          data-apply-field
          onClick=${() => apply()}
          >Apply<//
        >`
      }
    <//>
  </div>`
}
