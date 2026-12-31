/**
 * Edit Properties of a library prop: how its model stands and its scale,
 * shared by every copy of the prop on every map. The model shows from the
 * Orbit View's starting angle, fixed. **Rotate XY** and **Rotate XZ** each
 * turn it a further +90° (`prop-orientation.mjs`), and the preview follows;
 * the scale shows only on the map. **Orbit View** switches to the prop's
 * Orbit View.
 */
import { html } from 'htm/preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Button } from '../../custom-ui/io/button.mjs'
import { Input } from '../../custom-ui/io/input.mjs'
import { log } from '../../custom-ui/logger.mjs'
import { showDialog } from '../../custom-ui/overlays/dialog.mjs'
import { Modal } from '../../custom-ui/overlays/modal.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption, HorizontalLayout } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { MODAL_ACTIONS_STYLE } from '../modal-actions.mjs'
import { scalePercent, SQUARES_PER_INCH } from './map-model.mjs'
import {
  NO_ROTATION,
  orientedSize,
  turnBaseRotation,
} from './prop-orientation.mjs'
import { savePropInfo } from './props-api.mjs'
import { createOrbitView } from './tile-orbit-modal.mjs'
import { loadPropGeometry } from './tile-thumbs.mjs'

/** Rounded to two decimals, at least 0.01: a footprint in squares. */
function footprint(inches) {
  return Math.max(0.01, Math.round(inches * SQUARES_PER_INCH * 100) / 100)
}

/**
 * @param {{
 *   prop: object,
 *   onClose: () => void,
 *   onSaved?: (info: object) => void,
 *   onOrbit?: () => void,
 *   loadGeometry?: (id: string) => Promise<import('three').BufferGeometry>,
 *   saveInfo?: (id: string, info: object) => Promise<object>,
 *   createView?: typeof createOrbitView,
 * }} props - `prop` is the library prop edited; `onSaved` hears the stored
 *   info. `onOrbit`, when given, adds an **Orbit View** action (after
 *   asking, when there are unsaved changes). `loadGeometry`, `saveInfo` and
 *   `createView` are stand-ins in tests.
 */
export function PropPropertiesModal({
  prop,
  onClose,
  onSaved = () => {},
  onOrbit = null,
  loadGeometry = loadPropGeometry,
  saveInfo = savePropInfo,
  createView = createOrbitView,
}) {
  const canvas = useRef(null)
  const view = useRef(null)
  // The model's own size in inches, unturned, once it has loaded.
  const modelSize = useRef(null)
  const stored = prop.baseRotation ?? NO_ROTATION
  const [rotation, setRotation] = useState(stored)
  const [scale, setScale] = useState(prop.scale ?? 100)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const theme = currentTheme.value

  useEffect(() => {
    let live = true
    setError('')
    loadGeometry(prop.id)
      .then((geometry) => {
        if (!live || !canvas.current) return geometry.dispose()
        geometry.computeBoundingBox()
        const box = geometry.boundingBox
        modelSize.current = {
          x: box.max.x - box.min.x,
          y: box.max.y - box.min.y,
          z: box.max.z - box.min.z,
        }
        try {
          view.current = createView(
            canvas.current,
            geometry,
            prop.colors?.[0] ?? '#8c8c8c',
            rotation,
          )
        } catch (e) {
          geometry.dispose()
          log('map-editor', 'warn', `No properties view: ${e.message}`)
          setError(`The preview needs WebGL: ${e.message}`)
        }
      })
      .catch((e) => live && setError(`Could not load the prop: ${e.message}`))
    return () => {
      live = false
      view.current?.dispose()
      view.current = null
    }
  }, [prop.id])

  function turn(plane) {
    const next = turnBaseRotation(rotation, plane)
    setRotation(next)
    view.current?.orient(next)
  }

  const unsaved =
    rotation.join() !== stored.join() || scale !== (prop.scale ?? 100)

  async function save() {
    setSaving(true)
    setError('')
    try {
      const { id, ...info } = prop
      const next = { ...info, baseRotation: rotation, scale }
      // The footprint is the model's as it stands now.
      if (modelSize.current) {
        const size = orientedSize(rotation, modelSize.current)
        next.width = footprint(size.x)
        next.depth = footprint(size.z)
      }
      const savedInfo = await saveInfo(id, next)
      onSaved(savedInfo)
      onClose()
    } catch (e) {
      setError(`Could not save the properties: ${e.message}`)
    } finally {
      setSaving(false)
    }
  }

  /** Switch to Orbit View, once unsaved changes may be dropped. */
  async function orbit() {
    if (unsaved) {
      const choice = await showDialog(
        'The property changes are not saved. Switch to Orbit View and drop them?',
        'Unsaved Properties',
        ['Discard', 'Cancel'],
      )
      if (choice !== 'Discard') return
    }
    onOrbit()
  }

  return html`<${Modal}
    isOpen=${true}
    onClose=${onClose}
    title=${`Edit Properties: ${prop.name}`}
    size="medium"
  >
    <div data-prop-properties>
      <canvas
        ref=${canvas}
        aria-label=${`${prop.name}, as it stands`}
        style=${{
          display: 'block',
          width: '100%',
          height: '360px',
          borderRadius: theme.border.radius.small,
          background: theme.colors.background.secondary,
        }}
      ></canvas>
      <${Caption}
        >the preview shows the rotation; the scale shows on the map, for every
        copy of the prop<//
      >
      <${HorizontalLayout}
        gap="small"
        alignItems="flex-end"
        style=${{ marginTop: theme.spacing.medium.gap }}
      >
        <${Button}
          size="small"
          icon="refresh"
          disabled=${saving}
          onClick=${() => turn('xy')}
          data-rotate="xy"
          >Rotate XY<//
        >
        <${Button}
          size="small"
          icon="refresh"
          disabled=${saving}
          onClick=${() => turn('xz')}
          data-rotate="xz"
          >Rotate XZ<//
        >
        <${Input}
          size="small"
          widthScale="compact"
          type="number"
          min="1"
          max="1000"
          label="Scale (%)"
          id="prop-properties-scale"
          value=${scale}
          disabled=${saving}
          onChange=${(e) => setScale(scalePercent(e.target.value))}
          data-prop-scale
        />
      <//>
      <${ErrorPanel} error=${error} />
      <${HorizontalLayout}
        gap="small"
        justifyContent="flex-end"
        style=${MODAL_ACTIONS_STYLE}
      >
        ${
          onOrbit &&
          html`<${Button}
            size="small"
            icon="eye"
            onClick=${orbit}
            disabled=${saving}
            data-switch-orbit
            >Orbit View<//
          >`
        }
        <${Button}
          size="small"
          color="primary"
          icon="save"
          disabled=${saving}
          onClick=${save}
          data-save-properties
          >Save<//
        >
        <${Button} size="small" onClick=${onClose} disabled=${saving}>Cancel<//>
      <//>
    </div>
  <//>`
}
