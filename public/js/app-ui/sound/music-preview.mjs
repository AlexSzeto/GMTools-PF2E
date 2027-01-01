// A square music preview, the size of an image thumbnail: the track's type
// and category at the top left, and at the bottom its time, a full-width
// scrubber and play/stop and loop buttons, over a background coloured by its
// type and shaded by its category (config's `audio.previewBackgrounds`). It rearranges custom-ui's AudioPlayer
// (the same build as AnyTale main) to fit a square, and plays on the shared
// globalAudioPlayer, so starting one preview stops any other.
import { html } from 'htm/preact'
import { TooltipTarget } from '../tooltip-target.mjs'
import { Component } from 'preact'
import { css } from '../../custom-ui/goober-setup.mjs'
import { Button } from '../../custom-ui/io/button.mjs'
import { SeekBar } from '../../custom-ui/media/seek-bar.mjs'
import { globalAudioPlayer } from '../../custom-ui/global-audio-player.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { previewAppearance, previewBackground } from './preview-appearance.mjs'

/** The side of a preview, the same as an image thumbnail. */
export const MUSIC_PREVIEW_SIZE = '96px'

// Each preview owns its playback by id, so two previews of one file do not
// both show as playing.
let nextInstanceId = 0

/**
 * Seconds as `mm:ss`, minutes zero-padded: 187 → "03:07".
 * @param {number} seconds
 */
export function formatPreviewTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function previewClass(theme, size, background, fullWidth, padding) {
  return css`
    position: relative;
    isolation: isolate;
    box-sizing: border-box;
    width: ${fullWidth ? '100%' : size};
    height: ${size};
    flex: none;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: ${theme.spacing[padding]?.padding ?? theme.spacing.small.padding};
    border-radius: ${theme.border.radius.tiny};
    background: ${theme.colors.background.tertiary};
    color: ${theme.colors.text.primary};
    font-size: ${theme.typography.fontSize.small};
    line-height: 1.2;
    text-align: left;
    overflow: hidden;
    /* The type's colour, shaded by the category, under the content only. */
    &::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: -1;
      background: ${background.color ?? theme.colors.background.tertiary};
      filter: brightness(${background.brightness}%);
    }
    & .names,
    & .playback {
      display: flex;
      flex-direction: column;
      gap: ${theme.spacing.tiny.gap};
      min-width: 0;
    }
    & .names span {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    & .names .category,
    & .time {
      color: ${theme.colors.text.secondary};
    }
    /* Parchment's previews take the dark background, under its dark text:
       every line is white there instead, and the timeline's fill is the
       buttons' light brown, not the dark brown that vanishes on it. */
    ${
      theme.name === 'parchment'
        ? `&, & .names .category, & .time { color: ${theme.colors.overImageText ?? '#ffffff'}; }
           & .timeline > div > div { background-color: ${theme.colors.secondary.background}; }`
        : ''
    }
    & .time {
      font-family: monospace;
      text-align: right;
    }
    & .timeline {
      display: flex;
      align-items: center;
      width: 100%;
    }
    & .buttons {
      display: flex;
      gap: ${theme.spacing.small.gap};
      /* 4px from the timeline: the row gap plus this. */
      margin-top: calc(${theme.spacing.small.gap} - ${theme.spacing.tiny.gap});
    }
    & .overlay {
      position: absolute;
      top: ${theme.spacing[padding]?.padding ?? theme.spacing.small.padding};
      right: ${theme.spacing[padding]?.padding ?? theme.spacing.small.padding};
    }
  `
}

/**
 * @param {Object} props
 * @param {string} props.url - The audio file's URL
 * @param {string} [props.type] - Row 1 at the top left (Music, Ambience)
 * @param {string} [props.category] - Row 2 at the top left (Combat…)
 * @param {'music'|'ambience'} [props.kind] - Picks the background colour
 * @param {string} [props.musicType] - A music category (`combat`…), which
 *   shades the background
 * @param {string} [props.name] - Names the buttons for assistive technology
 * @param {string} [props.size] - The side of the square (default 96px)
 * @param {'tiny'|'small'|'medium'|'large'} [props.padding='small'] - The
 *   inner padding, a theme spacing step (a document's preview uses medium)
 * @param {boolean} [props.fullWidth] - Fills its container's width, keeping
 *   `size` as the height (a preview in a document)
 * @param {number} [props.channel=0] - The globalAudioPlayer channel
 * @param {any} [props.children] - Shown over the top right (a Favorite button)
 *
 * @example
 * <${MusicPreview} url="/campaign-audio/rain.ogg" type="Ambience" name="Rain">
 *   <${Button} size="tiny" icon="heart" aria-label="Favorite" />
 * <//>
 */
export class MusicPreview extends Component {
  constructor(props) {
    super(props)
    this.instanceId = ++nextInstanceId
    this.state = { playing: false, duration: 0, time: 0, loop: false }
  }

  componentDidMount() {
    this.unsubscribe = globalAudioPlayer.subscribe(this.sync)
    this.unsubscribeLook = previewAppearance.subscribe(() => this.forceUpdate())
    this.loadDuration(this.props.url)
  }

  componentWillUnmount() {
    this.unsubscribe?.()
    this.unsubscribeLook?.()
    this.detach()
    this.cancelDuration()
    if (this.owns()) globalAudioPlayer.stop(this.channel())
  }

  componentDidUpdate(previous) {
    if (previous.url === this.props.url) return
    if (previous.url && this.ownsUrl(previous.url)) {
      globalAudioPlayer.stop(this.channel())
    }
    this.detach()
    this.setState({ playing: false, duration: 0, time: 0 })
    this.cancelDuration()
    this.loadDuration(this.props.url)
  }

  channel() {
    return this.props.channel ?? 0
  }

  ownsUrl(url) {
    return globalAudioPlayer.isPlaying(url, this.instanceId, this.channel())
  }

  owns() {
    return Boolean(this.props.url) && this.ownsUrl(this.props.url)
  }

  /** The shared audio element while this preview plays on it, else null. */
  element() {
    const { audioElement, currentAudioUrl, currentInstanceId } =
      globalAudioPlayer.getChannelState(this.channel())
    return audioElement &&
      currentAudioUrl === this.props.url &&
      currentInstanceId === this.instanceId
      ? audioElement
      : null
  }

  // The length before anything plays: load only the file's metadata.
  loadDuration(url) {
    if (!url || typeof Audio === 'undefined') return
    const audio = new Audio()
    audio.preload = 'metadata'
    this.metadata = audio
    audio.addEventListener('loadedmetadata', () => {
      if (this.metadata === audio && Number.isFinite(audio.duration)) {
        this.setState({ duration: audio.duration })
        this.metadata = null
      }
    })
    audio.src = url
    audio.load?.()
  }

  cancelDuration() {
    if (this.metadata) {
      this.metadata.src = ''
      this.metadata = null
    }
  }

  attach(element) {
    if (this.attached === element) return
    this.detach()
    this.attached = element
    element?.addEventListener('timeupdate', this.tick)
  }

  detach() {
    this.attached?.removeEventListener('timeupdate', this.tick)
    this.attached = null
  }

  tick = () => {
    if (this.attached) this.setState({ time: this.attached.currentTime })
  }

  sync = () => {
    const playing = this.owns()
    const element = playing ? this.element() : null
    this.attach(element)
    const update = { playing }
    if (!playing) update.time = 0
    if (element && Number.isFinite(element.duration)) {
      update.duration = element.duration
    }
    this.setState(update)
  }

  togglePlay = () => {
    const { url } = this.props
    if (!url) return
    globalAudioPlayer.toggle(url, null, this.instanceId, this.channel(), {
      loop: this.state.loop,
    })
  }

  toggleLoop = () => {
    const loop = !this.state.loop
    this.setState({ loop })
    // A preview already playing loops (or stops looping) from here on.
    const element = this.element()
    if (element) element.loop = loop
  }

  seek = (fraction) => {
    const { url } = this.props
    const { duration, loop } = this.state
    if (!url || !duration) return
    const at = fraction * duration
    const element = this.element()
    if (element) {
      element.currentTime = at
      this.setState({ time: at })
    } else {
      globalAudioPlayer.play(
        url,
        { start: at },
        this.instanceId,
        this.channel(),
        {
          loop,
        },
      )
    }
  }

  render() {
    const {
      type = '',
      category = '',
      kind = 'music',
      musicType = '',
      name = '',
      size = MUSIC_PREVIEW_SIZE,
      fullWidth = false,
      padding = 'small',
      children,
      url,
      channel,
      ...rest
    } = this.props
    const { playing, duration, time, loop } = this.state
    const theme = currentTheme.value
    const what = name ? ` ${name}` : ''
    const background = previewBackground(
      previewAppearance.value,
      kind,
      musicType,
      theme.name,
    )
    return html`<div
      class=${previewClass(theme, size, background, fullWidth, padding)}
      data-music-preview
      ...${rest}
    >
      <div class="names">
        ${type && html`<${TooltipTarget} class="type" tooltip=${type}>${type}<//>`}
        ${
          category &&
          html`<${TooltipTarget} class="category" tooltip=${category}
            >${category}<//
          >`
        }
      </div>
      <div class="playback">
        <span class="time" data-preview-time
          >${formatPreviewTime(playing ? time : duration)}</span
        >
        <div class="timeline" data-preview-timeline>
          <${SeekBar}
            progress=${duration > 0 && playing ? Math.min(1, time / duration) : 0}
            onSeek=${this.seek}
            disabled=${!url || !duration}
          />
        </div>
        <div class="buttons">
          <${Button}
            type="button"
            size="tiny"
            color="secondary"
            icon=${playing ? 'stop' : 'play'}
            aria-label=${`${playing ? 'stop' : 'play'}${what}`}
            tooltip=${playing ? 'stop' : 'play'}
            disabled=${!url}
            data-preview-play
            onClick=${(event) => {
              event.stopPropagation()
              this.togglePlay()
            }}
          />
          <${Button}
            type="button"
            size="tiny"
            color=${loop ? 'primary' : 'secondary'}
            icon="repeat"
            aria-label=${`loop${what}`}
            aria-pressed=${loop}
            tooltip=${loop ? 'looping' : 'loop'}
            data-preview-loop
            onClick=${(event) => {
              event.stopPropagation()
              this.toggleLoop()
            }}
          />
        </div>
      </div>
      ${children && html`<div class="overlay">${children}</div>`}
    </div>`
  }
}
