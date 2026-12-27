// Card editor tools: the creature builder (GM Core numbers by level, size,
// road map and tier) and the Pathbuilder import, each a modal that replaces
// the editor's draft when the GM confirms.
import { html } from 'htm/preact'
import { useMemo, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Textarea } from '../../custom-ui/io/textarea.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H3, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { parseList } from '../../shared/card-format.mjs'
import {
  applyRoadMap,
  buildCreature,
  defaultCreature,
  MAX_LEVEL,
  MIN_LEVEL,
} from '../../shared/creature-builder.mjs'
import {
  HP_TIERS,
  ROAD_MAPS,
  SIZES,
  SKILL_NAMES,
  TIERS,
} from '../../shared/gm-core-tables.mjs'
import { pathbuilderToCard } from '../../shared/pathbuilder.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { cardFromDraft, draftFromCard, numberFrom } from './card-draft.mjs'
import { StatBlock } from './stat-block.mjs'

const options = (labels) =>
  labels.map((label, value) => ({ label, value: String(value) }))

const LEVEL_OPTIONS = Array.from(
  { length: MAX_LEVEL - MIN_LEVEL + 1 },
  (_, i) => ({ label: String(MIN_LEVEL + i), value: String(MIN_LEVEL + i) }),
)

/** The stats the builder sets by tier, with the tiers each table has. */
const TIER_STATS = [
  { key: 'per', label: 'Perception', tiers: TIERS },
  { key: 'str', label: 'Str', tiers: TIERS.slice(0, 4) },
  { key: 'dex', label: 'Dex', tiers: TIERS.slice(0, 4) },
  { key: 'con', label: 'Con', tiers: TIERS.slice(0, 4) },
  { key: 'int', label: 'Int', tiers: TIERS.slice(0, 4) },
  { key: 'wis', label: 'Wis', tiers: TIERS.slice(0, 4) },
  { key: 'cha', label: 'Cha', tiers: TIERS.slice(0, 4) },
  { key: 'ac', label: 'AC', tiers: TIERS.slice(0, 4) },
  { key: 'fort', label: 'Fort', tiers: TIERS },
  { key: 'ref', label: 'Ref', tiers: TIERS },
  { key: 'will', label: 'Will', tiers: TIERS },
  { key: 'hp', label: 'HP', tiers: HP_TIERS },
  { key: 'spellDC', label: 'Spell DC', tiers: TIERS.slice(0, 3) },
]

const STRIKE_ACTION_OPTIONS = [
  { label: 'One action', value: '3' },
  { label: 'Two actions', value: '4' },
  { label: 'Reaction', value: '2' },
  { label: 'Free action', value: '1' },
  { label: 'No action', value: '0' },
]

const DAMAGE_TYPE_OPTIONS = ['B', 'P', 'S'].map((t) => ({ label: t, value: t }))

function builderClass(theme) {
  return css`
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: ${theme.spacing.large.gap};
    align-items: start;
    & .fields {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.small.gap};
    }
    & .tiers {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: ${theme.spacing.small.gap};
    }
    & .row {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: ${theme.spacing.small.gap};
    }
  `
}

/** Size codes in the builder's size order (Tiny … Gargantuan). */
const SIZE_CODES = ['tiny', 'sm', 'med', 'lg', 'huge', 'grg']

/** A creature to start the builder from: the draft's name, traits and level. */
function startFrom(draft) {
  const creature = defaultCreature()
  creature.name = draft?.name ?? ''
  const level = numberFrom(draft?.level)
  if (level !== null && level >= MIN_LEVEL && level <= MAX_LEVEL) {
    creature.level = level
  }
  const size = SIZE_CODES.indexOf(draft?.size)
  if (size >= 0) creature.size = size
  creature.traits = parseList(draft?.traits)
  return creature
}

/**
 * The creature builder modal.
 *
 * @param {{ draft: object, onUse: (card: object) => void, onClose: () => void }} props
 */
export function CreatureBuilder({ draft, onUse, onClose }) {
  const theme = currentTheme.value
  const [creature, setCreature] = useState(() => startFrom(draft))
  const [roadMap, setRoadMap] = useState('')
  const card = useMemo(() => buildCreature(creature), [creature])
  const set = (patch) => setCreature({ ...creature, ...patch })
  const setTier = (key, value) =>
    set({ tiers: { ...creature.tiers, [key]: Number(value) } })
  const setItem = (list, index, patch) =>
    set({
      [list]: creature[list].map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    })
  const removeItem = (list, index) =>
    set({ [list]: creature[list].filter((_, i) => i !== index) })

  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title="Build from GM Core tables"
    size="full"
    footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
      <${Button} type="button" size="small" color="secondary" onClick=${onClose}
        >Cancel<//
      >
      <${Button}
        type="button"
        size="small"
        data-use-numbers
        onClick=${() => onUse(card)}
        >Use these numbers<//
      >
    <//>`}
  >
    <div class=${builderClass(theme)} data-creature-builder>
      <section class="fields" aria-label="Creature">
        <div class="row">
          <${Select}
            label="Level"
            id="builder-level"
            size="small"
            widthScale="compact"
            options=${LEVEL_OPTIONS}
            value=${String(creature.level)}
            onChange=${(e) => set({ level: Number(e.target.value) })}
          />
          <${Select}
            label="Size"
            id="builder-size"
            size="small"
            widthScale="normal"
            options=${options(SIZES)}
            value=${String(creature.size)}
            onChange=${(e) => set({ size: Number(e.target.value) })}
          />
          <${Select}
            label="Road map"
            id="builder-road-map"
            size="small"
            widthScale="normal"
            options=${[
              { label: 'None', value: '' },
              ...ROAD_MAPS.map((map) => ({ label: map.name, value: map.name })),
            ]}
            value=${roadMap}
            onChange=${(e) => {
              setRoadMap(e.target.value)
              if (e.target.value) {
                setCreature(applyRoadMap(creature, e.target.value))
              }
            }}
          />
        </div>
        <div class="tiers">
          ${TIER_STATS.map(
            (stat) =>
              html`<${Select}
                key=${stat.key}
                label=${stat.label}
                id=${`builder-tier-${stat.key}`}
                size="small"
                widthScale="full"
                options=${options(stat.tiers)}
                value=${String(creature.tiers[stat.key])}
                onChange=${(e) => setTier(stat.key, e.target.value)}
              />`,
          )}
        </div>
        <div class="row">
          <${Input}
            label="Senses"
            id="builder-senses"
            size="small"
            widthScale="normal"
            value=${creature.senses}
            onInput=${(e) => set({ senses: e.target.value })}
          />
          <${Input}
            label="Languages"
            id="builder-languages"
            size="small"
            widthScale="normal"
            value=${creature.languages}
            onInput=${(e) => set({ languages: e.target.value })}
          />
          <${Input}
            label="Speed"
            id="builder-speed"
            size="small"
            widthScale="compact"
            value=${creature.speed}
            onInput=${(e) => set({ speed: e.target.value })}
          />
        </div>
        <div class="row">
          <${Input}
            label="Items"
            id="builder-items"
            size="small"
            widthScale="full"
            value=${creature.items}
            onInput=${(e) => set({ items: e.target.value })}
          />
        </div>
        <div class="row">
          <${Input}
            label="Immunities"
            id="builder-immunities"
            size="small"
            widthScale="normal"
            value=${creature.immunities}
            onInput=${(e) => set({ immunities: e.target.value })}
          />
          <${Input}
            label="Resistances"
            id="builder-resistances"
            size="small"
            widthScale="normal"
            placeholder="fire, cold"
            value=${creature.resistances}
            onInput=${(e) => set({ resistances: e.target.value })}
          />
          <${Input}
            label="Weaknesses"
            id="builder-weaknesses"
            size="small"
            widthScale="normal"
            value=${creature.weaknesses}
            onInput=${(e) => set({ weaknesses: e.target.value })}
          />
        </div>
        <${H3} style=${{ margin: 0 }}>Skills<//>
        ${creature.skills.map(
          (skill, index) =>
            html`<div
              class="row"
              key=${`skill-${index}`}
              data-builder-skill=${index}
            >
              <${Select}
                label="Skill"
                id=${`builder-skill-${index}`}
                size="small"
                widthScale="normal"
                options=${SKILL_NAMES.map((name) => ({ label: name, value: name }))}
                value=${skill.name}
                onChange=${(e) => setItem('skills', index, { name: e.target.value })}
              />
              <${Select}
                label="Tier"
                id=${`builder-skill-${index}-tier`}
                size="small"
                widthScale="normal"
                options=${options(TIERS.slice(0, 4))}
                value=${String(skill.tier)}
                onChange=${(e) =>
                  setItem('skills', index, { tier: Number(e.target.value) })}
              />
              <${Button}
                type="button"
                size="small"
                color="secondary"
                icon="trash"
                aria-label="Remove skill"
                tooltip="Remove skill"
                onClick=${() => removeItem('skills', index)}
              />
            </div>`,
        )}
        <div>
          <${Button}
            type="button"
            size="small"
            color="secondary"
            icon="plus"
            onClick=${() =>
              set({
                skills: [...creature.skills, { name: SKILL_NAMES[0], tier: 2 }],
              })}
            >Add skill<//
          >
        </div>
        <${H3} style=${{ margin: 0 }}>Strikes<//>
        ${creature.strikes.map(
          (strike, index) =>
            html`<div
              class="row"
              key=${`strike-${index}`}
              data-builder-strike=${index}
            >
              <${Input}
                label="Name"
                id=${`builder-strike-${index}-name`}
                size="small"
                widthScale="compact"
                value=${strike.name}
                onInput=${(e) => setItem('strikes', index, { name: e.target.value })}
              />
              <${Input}
                label="Weapon"
                id=${`builder-strike-${index}-description`}
                size="small"
                widthScale="compact"
                value=${strike.description}
                onInput=${(e) =>
                  setItem('strikes', index, { description: e.target.value })}
              />
              <${Select}
                label="Actions"
                id=${`builder-strike-${index}-actions`}
                size="small"
                widthScale="compact"
                options=${STRIKE_ACTION_OPTIONS}
                value=${String(strike.actions)}
                onChange=${(e) =>
                  setItem('strikes', index, {
                    actions: Number(e.target.value),
                  })}
              />
              <${Select}
                label="Attack"
                id=${`builder-strike-${index}-bonus`}
                size="small"
                widthScale="compact"
                options=${options(TIERS.slice(0, 4))}
                value=${String(strike.bonus)}
                onChange=${(e) =>
                  setItem('strikes', index, { bonus: Number(e.target.value) })}
              />
              <${Select}
                label="Damage"
                id=${`builder-strike-${index}-damage`}
                size="small"
                widthScale="compact"
                options=${options(TIERS.slice(0, 4))}
                value=${String(strike.damage)}
                onChange=${(e) =>
                  setItem('strikes', index, { damage: Number(e.target.value) })}
              />
              <${Select}
                label="Type"
                id=${`builder-strike-${index}-type`}
                size="small"
                widthScale="compact"
                options=${DAMAGE_TYPE_OPTIONS}
                value=${strike.type}
                onChange=${(e) => setItem('strikes', index, { type: e.target.value })}
              />
              <${Button}
                type="button"
                size="small"
                color="secondary"
                icon="trash"
                aria-label="Remove strike"
                tooltip="Remove strike"
                onClick=${() => removeItem('strikes', index)}
              />
            </div>`,
        )}
        <div>
          <${Button}
            type="button"
            size="small"
            color="secondary"
            icon="plus"
            onClick=${() =>
              set({
                strikes: [
                  ...creature.strikes,
                  {
                    ...defaultCreature().strikes[0],
                    name: 'Ranged',
                    type: 'P',
                  },
                ],
              })}
            >Add strike<//
          >
        </div>
        <${Textarea}
          label="Spells, one rank a line (1: bless, heal (x2); 0 is cantrips)"
          id="builder-spells"
          size="small"
          rows=${2}
          value=${creature.spells}
          onInput=${(e) => set({ spells: e.target.value })}
        />
        ${
          creature.abilities.length > 0 &&
          html`<${Caption}
            >The road map adds ${creature.abilities.length} abilities to fill in
            on the card.<//
          >`
        }
      </section>
      <section aria-label="Preview">
        <${StatBlock} card=${{ ...card, name: card.name || 'Unnamed' }} />
      </section>
    </div>
  <//>`
}

/**
 * The Pathbuilder import modal: paste a Pathbuilder 2e JSON export.
 *
 * @param {{ onUse: (card: object) => void, onClose: () => void }} props
 */
export function PathbuilderImport({ onUse, onClose }) {
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const run = () => {
    try {
      onUse(pathbuilderToCard(text))
    } catch (err) {
      setError(
        err instanceof SyntaxError
          ? 'That is not JSON. In Pathbuilder, use Menu, Export JSON, and paste all of it.'
          : err.message,
      )
    }
  }
  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title="Import from Pathbuilder"
    size="medium"
    footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
      <${Button} type="button" size="small" color="secondary" onClick=${onClose}
        >Cancel<//
      >
      <${Button}
        type="button"
        size="small"
        disabled=${!text.trim()}
        data-import
        onClick=${run}
        >Import<//
      >
    <//>`}
  >
    <div data-pathbuilder-import>
      <${Textarea}
        label="Pathbuilder 2e JSON"
        id="pathbuilder-json"
        size="small"
        rows=${10}
        value=${text}
        onInput=${(e) => setText(e.target.value)}
      />
      <${ErrorPanel} error=${error} />
    </div>
  <//>`
}

/**
 * The card editor's Build and Import buttons and their modals. Using either
 * replaces the draft's numbers, lists, strikes, abilities and spells (an
 * import also takes the character's name); the description and pictures
 * stay, and the GM still presses Save.
 */
export function CardBuilderTools({ draft, setDraft }) {
  const [open, setOpen] = useState(null)
  const use = (card, { keepName }) => {
    setOpen(null)
    const current = cardFromDraft(draft)
    const kept = {}
    for (const key of ['body', 'illustration', 'fullFrameImage', 'basedOn']) {
      if (current[key]) kept[key] = current[key]
    }
    setDraft(
      draftFromCard({
        ...card,
        ...kept,
        name: (keepName && current.name) || card.name || current.name,
      }),
    )
  }
  return html`
    <${Button}
      type="button"
      size="small"
      color="secondary"
      icon="dice-5"
      onClick=${() => setOpen('build')}
      >Build from tables<//
    >
    <${Button}
      type="button"
      size="small"
      color="secondary"
      icon="user"
      onClick=${() => setOpen('import')}
      >Import from Pathbuilder<//
    >
    ${
      open === 'build' &&
      html`<${CreatureBuilder}
        draft=${draft}
        onUse=${(card) => use(card, { keepName: true })}
        onClose=${() => setOpen(null)}
      />`
    }
    ${
      open === 'import' &&
      html`<${PathbuilderImport}
        onUse=${(card) => use(card, { keepName: false })}
        onClose=${() => setOpen(null)}
      />`
    }
  `
}
