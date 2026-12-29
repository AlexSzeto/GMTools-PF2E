// The card editor's Build from tables modal: GM Core's creature-building
// tables cut down to the choices that roll numbers — a road map, the stat
// tiers, the skills and the strikes. It only sets tiers; Confirm writes them
// to the card and rolls the numbers again (applyBuild in visual-draft.mjs).
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { Select } from '../../custom-ui/io/select.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, H3, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { CORE_STATS } from '../../shared/creature-builder.mjs'
import { ROAD_MAPS, SKILL_NAMES, TIERS } from '../../shared/gm-core-tables.mjs'
import { applyRoadMapToBuild, buildFromVisual } from './visual-draft.mjs'

/** The stat tiers the modal shows, by draft key, with each table's tiers. */
const TIER_STATS = [
  {
    key: 'perception',
    label: 'Perception',
    tiers: CORE_STATS.perception.tiers,
  },
  { key: 'str', label: 'Str', tiers: CORE_STATS.str.tiers },
  { key: 'dex', label: 'Dex', tiers: CORE_STATS.dex.tiers },
  { key: 'con', label: 'Con', tiers: CORE_STATS.con.tiers },
  { key: 'int', label: 'Int', tiers: CORE_STATS.int.tiers },
  { key: 'wis', label: 'Wis', tiers: CORE_STATS.wis.tiers },
  { key: 'cha', label: 'Cha', tiers: CORE_STATS.cha.tiers },
  { key: 'ac', label: 'AC', tiers: CORE_STATS.ac.tiers },
  { key: 'fort', label: 'Fort', tiers: CORE_STATS.fort.tiers },
  { key: 'ref', label: 'Ref', tiers: CORE_STATS.ref.tiers },
  { key: 'will', label: 'Will', tiers: CORE_STATS.will.tiers },
  { key: 'hp', label: 'HP', tiers: CORE_STATS.hp.tiers },
  {
    key: 'spell',
    label: 'Spell DC and attack',
    tiers: CORE_STATS.spellDc.tiers,
  },
]

/** A tier select's options: None, then the table's tiers. */
const tierOptions = (tiers) => [
  { label: 'None', value: '' },
  ...tiers.map((label, value) => ({ label, value: String(value) })),
]

const tierValue = (tier) => (Number.isInteger(tier) ? String(tier) : '')
const tierFrom = (value) => (value === '' ? null : Number(value))

const ATTACK_TIERS = tierOptions(TIERS.slice(0, 4))

const RANGE_OPTIONS = [
  { label: 'Melee', value: 'melee' },
  { label: 'Ranged', value: 'ranged' },
]

function buildClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.small.gap};
    & .tiers {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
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

/**
 * @param {{ draft: object, onConfirm: (build: object) => void,
 *   onClose: () => void }} props
 */
export function BuildFromTables({ draft, onConfirm, onClose }) {
  const theme = currentTheme.value
  const [build, setBuild] = useState(() => buildFromVisual(draft))
  // The road map the card was last built with, when it is still one we know.
  const [roadMap, setRoadMap] = useState(() =>
    ROAD_MAPS.some((map) => map.name === draft.roadMap) ? draft.roadMap : '',
  )
  const setTier = (key, value) =>
    setBuild({ ...build, tiers: { ...build.tiers, [key]: tierFrom(value) } })
  const setRow = (list, index, fields) =>
    setBuild({
      ...build,
      [list]: build[list].map((row, i) =>
        i === index ? { ...row, ...fields } : row,
      ),
    })
  const removeRow = (list, index) =>
    setBuild({ ...build, [list]: build[list].filter((_, i) => i !== index) })
  const skillOptions = (name) =>
    [...new Set([...(name ? [name] : []), ...SKILL_NAMES])].map((value) => ({
      label: value,
      value,
    }))
  const level = Number.isFinite(draft.level) ? draft.level : 0

  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title="Build from GM Core Tables"
    size="large"
    footer=${html`<${HorizontalLayout} gap="small" justifyContent="flex-end">
      <${Button} type="button" size="small" color="secondary" onClick=${onClose}
        >Cancel<//
      >
      <${Button}
        type="button"
        size="small"
        icon="dice-5"
        data-confirm-build
        onClick=${() => onConfirm({ ...build, roadMap })}
        >Confirm and Roll<//
      >
    <//>`}
  >
    <div class=${buildClass(theme)} data-build-from-tables>
      <${Caption}
        >Level ${level}, from the card. Confirm writes these tiers to the card
        and rolls its numbers again.<//
      >
      <div class="row">
        <${Select}
          label="Road map"
          id="visual-build-road-map"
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
              setBuild(applyRoadMapToBuild(build, e.target.value))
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
              id=${`visual-build-tier-${stat.key}`}
              size="small"
              widthScale="full"
              options=${tierOptions(stat.tiers)}
              value=${tierValue(build.tiers[stat.key])}
              onChange=${(e) => setTier(stat.key, e.target.value)}
            />`,
        )}
      </div>
      <${H3} style=${{ margin: 0 }}>Skills<//>
      ${build.skills.map(
        (skill, index) =>
          html`<div
            class="row"
            key=${skill.uid ?? `new-${index}`}
            data-build-skill=${index}
          >
            <${Select}
              label="Skill"
              id=${`visual-build-skill-${index}`}
              size="small"
              widthScale="normal"
              options=${skillOptions(skill.name)}
              value=${skill.name}
              onChange=${(e) => setRow('skills', index, { name: e.target.value })}
            />
            <${Select}
              label="Tier"
              id=${`visual-build-skill-${index}-tier`}
              size="small"
              widthScale="normal"
              options=${tierOptions(CORE_STATS.skill.tiers)}
              value=${tierValue(skill.tier)}
              onChange=${(e) => setRow('skills', index, { tier: tierFrom(e.target.value) })}
            />
            <${Button}
              type="button"
              size="small"
              color="secondary"
              icon="trash"
              aria-label="Remove skill"
              tooltip="remove skill"
              onClick=${() => removeRow('skills', index)}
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
            setBuild({
              ...build,
              skills: [
                ...build.skills,
                { uid: null, name: SKILL_NAMES[0], tier: 2 },
              ],
            })}
          >Add Skill<//
        >
      </div>
      <${H3} style=${{ margin: 0 }}>Strikes<//>
      ${build.strikes.map(
        (strike, index) =>
          html`<div
            class="row"
            key=${strike.uid ?? `new-${index}`}
            data-build-strike=${index}
          >
            <${Select}
              label="Range"
              id=${`visual-build-strike-${index}-range`}
              size="small"
              widthScale="compact"
              options=${RANGE_OPTIONS}
              value=${strike.range}
              onChange=${(e) => setRow('strikes', index, { range: e.target.value })}
            />
            <${Input}
              label="Weapon"
              id=${`visual-build-strike-${index}-name`}
              size="small"
              widthScale="compact"
              value=${strike.name}
              onInput=${(e) => setRow('strikes', index, { name: e.target.value })}
            />
            <${Select}
              label="Attack"
              id=${`visual-build-strike-${index}-bonus`}
              size="small"
              widthScale="compact"
              options=${ATTACK_TIERS}
              value=${tierValue(strike.bonus)}
              onChange=${(e) => setRow('strikes', index, { bonus: tierFrom(e.target.value) })}
            />
            <${Select}
              label="Damage"
              id=${`visual-build-strike-${index}-damage`}
              size="small"
              widthScale="compact"
              options=${ATTACK_TIERS}
              value=${tierValue(strike.damage)}
              onChange=${(e) => setRow('strikes', index, { damage: tierFrom(e.target.value) })}
            />
            <${Input}
              label="Type"
              id=${`visual-build-strike-${index}-type`}
              size="small"
              widthScale="compact"
              placeholder="piercing"
              value=${strike.type}
              onInput=${(e) => setRow('strikes', index, { type: e.target.value })}
            />
            <${Button}
              type="button"
              size="small"
              color="secondary"
              icon="trash"
              aria-label="Remove strike"
              tooltip="remove strike"
              onClick=${() => removeRow('strikes', index)}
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
            setBuild({
              ...build,
              strikes: [
                ...build.strikes,
                {
                  uid: null,
                  range: 'melee',
                  name: 'fist',
                  actions: '1',
                  bonus: 2,
                  damage: 2,
                  type: 'bludgeoning',
                },
              ],
            })}
          >Add Strike<//
        >
      </div>
    </div>
  <//>`
}
