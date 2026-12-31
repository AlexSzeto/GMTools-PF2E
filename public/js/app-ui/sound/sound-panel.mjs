// The Audio panel (the Sound column): the campaign's audio library, laid out like the Images
// panel. One filter line, Upload and Generate in the panel menu, and a grid
// of music previews with a favorite heart on each (favorites first).
// Clicking a track opens its properties; uploading opens them at once. With
// `onPick` it picks a track instead, as the Mixer does. Live playback is the
// Mixer's job.
import { html } from 'htm/preact'
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { css } from '../../custom-ui/goober-setup.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { Caption } from '../../custom-ui/themed-base.mjs'
import { ErrorPanel } from '../error-panel.mjs'
import { showContextMenu } from '../workspace/context-menu.mjs'
import { FavoriteButton } from '../workspace/favorite-button.mjs'
import { linkActions } from '../workspace/link-actions.mjs'
import { HeaderActions, PanelMenuButton } from '../workspace/panel-actions.mjs'
import { useStore } from '../workspace/store.mjs'
import { workspace } from '../workspace/workspace-state.mjs'
import {
  inferMusicType,
  trackLabelFromName,
} from '../../shared/music-types.mjs'
import { MUSIC_PREVIEW_SIZE, MusicPreview } from './music-preview.mjs'
import {
  announceSoundLibraryChange,
  deleteTrack,
  fetchSoundLibrary,
  filterTracks,
  musicTarget,
  soundLibraryChanges,
  trackFavoriteKey,
  trackTypeAndCategory,
  uploadTrack,
} from './sound-library.mjs'
import { endAudioDrag, startAudioDrag } from './audio-drag.mjs'
import { audioUrl } from './sound-player.mjs'
import {
  TrackDetailsModal,
  confirmTrackDelete,
} from './track-details-modal.mjs'
import {
  TooltipContext,
  tooltipHandlers,
} from '../../custom-ui/overlays/tooltip.mjs'
import { SearchInput } from '../search-input.mjs'

/** A track's type and category as one line: "Music · Combat". */
export function trackDetail(track) {
  const { type, category } = trackTypeAndCategory(track)
  return [type, category].filter(Boolean).join(' · ')
}

function panelClass(theme) {
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.medium.gap};
    width: 100%;
    /* The panel fills its column; only the results scroll, under a still
       filter, as Search Documents' and Search Rules' results do. */
    height: 100%;
    min-height: 0;
    & > :not(.grid) {
      flex: none;
    }
    & > .grid {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      align-content: start;
    }
    & .grid {
      list-style: none;
      margin: 0;
      /* A gap between the rightmost items and the scroll bar. */
      padding: 0 ${theme.spacing.small.padding} 0 0;
      display: grid;
      grid-template-columns: repeat(
        auto-fill,
        minmax(
          calc(${MUSIC_PREVIEW_SIZE} + 2 * ${theme.spacing.small.padding}),
          1fr
        )
      );
      gap: ${theme.spacing.small.gap};
    }
    & .grid li {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: ${theme.spacing.tiny.gap};
      padding: ${theme.spacing.small.padding};
      border: 2px solid transparent;
      border-radius: ${theme.border.radius.small};
      background: ${theme.colors.background.secondary};
      cursor: pointer;
    }
    & .grid li:hover,
    & .grid li:focus-within {
      border-color: ${theme.colors.border.focus};
    }
    & .grid li[aria-current='true'] {
      border-color: ${theme.colors.primary.background};
    }
    & .grid .pick {
      width: 100%;
      padding: 0;
      border: none;
      background: none;
      cursor: pointer;
      font-family: inherit;
      font-size: ${theme.typography.fontSize.small};
      color: ${theme.colors.text.primary};
      text-align: left;
      /* One line; a long name ends in an ellipsis (the full name is its
         tooltip). */
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    & .grid .pick:focus {
      outline: none;
    }
  `
}

/** Clicks on these parts of a tile play or favorite, not open the track. */
const TILE_CONTROLS = '.playback, [data-favorite-button]'

// A press on a tile's controls (the scrubber, play, the heart) must not start
// dragging the tile, so the tile stops being draggable until the next press.
function holdControls(event) {
  event.currentTarget.draggable = !event.target.closest?.(TILE_CONTROLS)
}

/**
 * @param {{ links?: object, state?: object, path?: string|null,
 *   onSelect?: (path: string|null) => void, onPick?: (track: object) => void,
 *   onGenerate?: () => void, autoFocus?: boolean, initialFilter?: string }} props
 *   `path` is the track whose properties are open; `onSelect` hears each
 *   change of it. With `onPick`, clicking a track picks it instead of opening
 *   its properties. `onGenerate` is the menu's Generate.
 */
export function SoundPanel({
  links = linkActions,
  state = workspace,
  path = null,
  onSelect = () => {},
  onPick = null,
  onGenerate = () => {},
  autoFocus = false,
  initialFilter = '',
}) {
  const tip = useContext(TooltipContext)
  const theme = currentTheme.value
  const [tracks, setTracks] = useState(null)
  const [error, setError] = useState(null)
  // A helper started on selected text filters by it.
  const [text, setText] = useState(initialFilter)
  const favorites = useStore(state.favorites)

  // Load at first, and again when a track arrives from elsewhere, such as a
  // kept generation.
  const reload = () =>
    fetchSoundLibrary()
      .then((list) => {
        setTracks(list)
        setError(null)
        return list
      })
      .catch((err) => {
        setError(err.message)
        return null
      })

  const changes = useStore(soundLibraryChanges)
  useEffect(() => {
    reload()
  }, [changes])

  const [selected, setSelectedState] = useState(path)
  const setSelected = (next) => {
    setSelectedState(next)
    onSelect(next)
  }
  useEffect(() => {
    if (path) setSelectedState(path)
  }, [path])
  const current = tracks?.find((track) => track.path === selected) ?? null

  const saved = (entry) => {
    const before = tracks?.find((track) => track.path === entry.path)
    setTracks((list) =>
      list.map((track) => (track.path === entry.path ? entry : track)),
    )
    // A track that became ambience (or music) plays elsewhere from its links.
    if (before && before.kind !== entry.kind) announceSoundLibraryChange()
  }

  const deleted = (path) => {
    setSelected(null)
    setTracks((list) => list.filter((track) => track.path !== path))
    announceSoundLibraryChange()
  }

  // The list's right-click Delete: asked first, as in the details modal.
  const removeTrack = async (track) => {
    if (!(await confirmTrackDelete(track))) return
    setError(null)
    try {
      await deleteTrack(track.path)
      deleted(track.path)
    } catch (err) {
      setError(err.message)
    }
  }

  // Upload opens the file browser at once. The chosen file is uploaded
  // straight away with a name and category guessed from its file name, then
  // its properties open.
  const fileInput = useRef(null)
  const [uploading, setUploading] = useState(false)
  const upload = async (file) => {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const entry = await uploadTrack(file, {
        label: trackLabelFromName(file.name.replace(/\.[^.]+$/, '')),
        type: inferMusicType(file.name, []),
      })
      setText('')
      await reload()
      setSelected(entry.path)
      announceSoundLibraryChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const shown = useMemo(
    () => filterTracks(tracks ?? [], { text, favorites }),
    [tracks, text, favorites],
  )

  const choose = (track) => (onPick ? onPick(track) : setSelected(track.path))

  const menu = (event, track) => {
    event.preventDefault()
    event.stopPropagation()
    showContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: [
        ...links.getLinkActions(musicTarget(track.path)),
        // Not while picking: a pick list is for choosing.
        ...(onPick
          ? []
          : [
              {
                id: 'delete',
                label: 'Delete',
                icon: 'trash',
                dividerBefore: true,
                run: () => removeTrack(track),
              },
            ]),
      ],
    })
  }

  const menuItems = [
    {
      id: 'upload',
      label: 'Upload',
      icon: 'arrow-out-up-square-half',
      run: () => fileInput.current?.click(),
    },
    { id: 'generate', label: 'Generate', icon: 'sparkles', run: onGenerate },
  ]

  return html`<div class=${panelClass(theme)} data-sound-panel>
    <input
      ref=${fileInput}
      type="file"
      accept="audio/*"
      hidden
      data-upload-file
      onChange=${(e) => upload(e.target.files?.[0])}
    />
    ${
      !onPick &&
      html`<${HeaderActions} label="Audio library actions">
        <${PanelMenuButton}
          label="audio library actions"
          items=${menuItems}
          loading=${uploading}
          data-sound-menu
        />
      <//>`
    }
    <${SearchInput}
      label="Filter"
      id=${onPick ? 'sound-pick-filter' : 'sound-panel-filter'}
      widthScale="full"
      size="small"
      placeholder="name, type, category, path or tag"
      value=${text}
      autoFocus=${autoFocus}
      data-panel-focus
      onInput=${(e) => setText(e.target.value)}
      onClear=${() => setText('')}
    />
    <${ErrorPanel} error=${error} />
    ${tracks === null && !error && html`<${Caption}>Loading audio…<//>`}
    ${
      tracks?.length === 0 &&
      html`<${Caption}>This campaign has no audio yet. Upload some.<//>`
    }
    ${
      tracks?.length > 0 &&
      shown.length === 0 &&
      html`<${Caption}>No track matches.<//>`
    }
    ${
      shown.length > 0 &&
      html`<ul class="grid" data-results-scroll aria-label="Audio">
        ${shown.map((track) => {
          const { type, category } = trackTypeAndCategory(track)
          return html`<li
            key=${track.path}
            data-track=${track.path}
            aria-current=${!onPick && track.path === selected ? 'true' : undefined}
            onClick=${(event) => {
              if (event.target.closest?.(TILE_CONTROLS)) return
              choose(track)
            }}
            onContextMenu=${(event) => menu(event, track)}
            draggable=${onPick ? 'false' : 'true'}
            onPointerDown=${onPick ? undefined : holdControls}
            onMouseDown=${onPick ? undefined : holdControls}
            ondragstart=${(event) => {
              if (onPick || event.target.closest?.(TILE_CONTROLS)) {
                event.preventDefault()
                return
              }
              startAudioDrag(event, track)
            }}
            ondragend=${onPick ? undefined : endAudioDrag}
          >
            <button
              type="button"
              class="pick"
              ...${tooltipHandlers(tip, track.label)}
              onClick=${(event) => {
                event.stopPropagation()
                choose(track)
              }}
            >
              ${track.label}
            </button>
            <${MusicPreview}
              url=${audioUrl(track.path)}
              type=${type}
              category=${category}
              kind=${track.kind}
              musicType=${track.type}
              name=${track.label}
            >
              <${FavoriteButton}
                state=${state}
                path=${trackFavoriteKey(track.path)}
                name=${track.label}
              />
            <//>
          </li>`
        })}
      </ul>`
    }
    ${
      current &&
      html`<${TrackDetailsModal}
        key=${current.path}
        track=${current}
        onSaved=${saved}
        onDeleted=${deleted}
        onClose=${() => setSelected(null)}
      />`
    }
  </div>`
}
