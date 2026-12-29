/**
 * tooltip.mjs – Custom tooltip system using context/provider pattern.
 *
 * `show(content, x, y, sourceEl, { width, bare })`: `content` is text or a
 * Preact node; the options fix the width and drop the box's own frame, for a
 * rich preview such as a card.
 *
 * Renders a single shared tooltip portal anchored to the cursor position
 * captured at hover-start. The tooltip appears after a 600ms delay and
 * stays fixed at that position (no cursor follow). Placement prefers
 * below-right of the cursor and flips to the opposite side of either axis when
 * that would overflow the viewport, resolved by `positionOverlay` after a
 * one-frame hidden measure pass so the un-flipped position is never painted.
 *
 * Tooltips are hover-only (mouse and pen) and suppressed after touch input:
 * tapping on a touch screen emits compatibility `mouseenter` events that
 * would open a tooltip 600ms later, while `mouseleave` only fires on the next
 * tap elsewhere, leaving the tooltip stuck over content. Touch `pointerdown`
 * also dismisses any open or pending tooltip, while mouse/pen `pointerover`
 * restores tooltips immediately on hybrid devices.
 *
 * A tooltip closes by itself when its source element is removed or hidden
 * (`display: none`, `hidden`) while it is open or pending, since no
 * `mouseleave` fires then: a panel closed by its own close button, say. The
 * source is `show()`'s 4th argument, or else the element the pointer last
 * entered.
 *
 * Usage:
 *   Wrap your app in <TooltipProvider>. Consume via useTooltip() hook or
 *   read TooltipContext directly (e.g. in class components via contextType).
 *
 * @module custom-ui/overlays/tooltip
 */
import { html } from 'htm/preact'
import { createContext } from 'preact'
import {
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
} from 'preact/hooks'
import { createPortal } from 'preact/compat'
import { styled } from '../goober-setup.mjs'
import { currentTheme } from '../theme.mjs'
import { positionOverlay } from '../util.mjs'

/**
 * DOM id of the single portalled tooltip box.
 *
 * The measure pass needs the real DOM node, and a `ref` on a goober `styled()`
 * component yields the Preact component instance instead (see
 * `.claude/rules/client.md`), so the node is looked up by id — the same
 * approach the sibling `hover-panel.mjs` uses.
 */
const TOOLTIP_BOX_ID = 'custom-ui-tooltip-box'

/** Preferred gap between the cursor and the tooltip box, in px. */
const TOOLTIP_OFFSET_X = 12
const TOOLTIP_OFFSET_Y = 16

// ============================================================================
// Styled Components
// ============================================================================

const TooltipBox = styled('div')`
  position: fixed;
  left: ${(props) => props.x}px;
  top: ${(props) => props.y}px;
  visibility: ${(props) => props.visibility};
  /* Locked to the measured natural width once known, so a clamped position
     can't squeeze the box into a narrower column and re-wrap its text. */
  width: ${(props) => (props.width == null ? 'auto' : `${props.width}px`)};
  z-index: 30000;
  pointer-events: none;
  max-width: ${(props) => (props.fixedWidth ? 'none' : '300px')};
  border-radius: ${(props) => props.theme.border.radius.small};
  box-shadow: ${(props) => props.theme.shadow.elevated};
  ${(props) =>
    props.bare
      ? ''
      : `
  padding: ${props.theme.spacing.medium.padding};
  background-color: ${props.theme.colors.overlay.glass};
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: ${props.theme.border.width} ${props.theme.border.style} ${props.theme.colors.border.secondary};
  font-family: ${props.theme.typography.fontFamily};
  font-size: ${props.theme.typography.fontSize.small};
  color: ${props.theme.colors.text.primary};
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.4;
  `}
`
TooltipBox.className = 'tooltip-box'

/**
 * Whether a tooltip's source element is still on the page and drawn.
 * `checkVisibility()` catches `display: none` on the element or any ancestor
 * (and `hidden`); where a browser lacks it, only removal is detected.
 *
 * @param {Element | null} el
 * @returns {boolean}
 */
function sourceShown(el) {
  if (!el?.isConnected) return false
  return typeof el.checkVisibility === 'function' ? el.checkVisibility() : true
}

// ============================================================================
// Context
// ============================================================================

export const TooltipContext = createContext(null)

/**
 * TooltipProvider – Wraps the app and provides the tooltip show/hide API.
 *
 * @param {Object} props
 * @param {preact.ComponentChildren} props.children
 * @returns {preact.VNode}
 *
 * @example
 * html`
 *   <${TooltipProvider}>
 *     <${App} />
 *   </${TooltipProvider}>
 * `
 */
export function TooltipProvider({ children }) {
  // { text, anchorX, anchorY, left, top, width, measured } | null
  //
  // `left`/`top` start at the preferred below-right placement and are
  // overwritten by the one-frame hidden measure pass below; `measured` gates
  // visibility so the un-flipped first placement is never painted.
  const [tooltip, setTooltip] = useState(null)
  const timerRef = useRef(null)
  const sourceElRef = useRef(null)
  const observerRef = useRef(null)
  const rafRef = useRef(null)
  // Pointer type of the most recent pointer event; 'touch' suppresses show().
  const lastPointerTypeRef = useRef('mouse')
  // Deepest element the pointer last entered: the source for a show() that
  // names none, so its tooltip still closes when that element goes away.
  const lastPointerTargetRef = useRef(null)
  const theme = currentTheme.value

  const cancelMeasure = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const stopWatchingSource = useCallback(() => {
    if (observerRef.current) {
      observerRef.current.disconnect()
      observerRef.current = null
    }
    sourceElRef.current = null
  }, [])

  const hide = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    cancelMeasure()
    stopWatchingSource()
    setTooltip(null)
  }, [stopWatchingSource, cancelMeasure])

  // Capture phase on document, so the pointer type is known before any
  // component's compatibility mouseenter handler calls show().
  useEffect(() => {
    const onPointerOver = (e) => {
      if (e.pointerType) lastPointerTypeRef.current = e.pointerType
      if (e.target instanceof Element) lastPointerTargetRef.current = e.target
    }
    const onPointerDown = (e) => {
      if (e.pointerType) lastPointerTypeRef.current = e.pointerType
      if (e.pointerType === 'touch') hide()
    }
    document.addEventListener('pointerover', onPointerOver, true)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      document.removeEventListener('pointerover', onPointerOver, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [hide])

  const show = useCallback(
    (text, anchorX, anchorY, sourceEl, options = {}) => {
      if (!text || lastPointerTypeRef.current === 'touch') return
      // Clear any pending show
      if (timerRef.current) clearTimeout(timerRef.current)
      cancelMeasure()
      stopWatchingSource()
      const source = sourceEl || lastPointerTargetRef.current
      sourceElRef.current = source?.isConnected ? source : null
      // If the hover source is removed or hidden (a panel closing under its
      // own close button, a content swap) before the cursor leaves it, no
      // mouseleave fires. Watch from now, so a source that goes during the
      // delay cancels the pending tooltip, and self-dismiss instead of
      // leaving the tooltip stuck.
      if (sourceElRef.current) {
        observerRef.current = new MutationObserver(() => {
          if (!sourceShown(sourceElRef.current)) hide()
        })
        observerRef.current.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['style', 'class', 'hidden'],
        })
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        if (sourceElRef.current && !sourceShown(sourceElRef.current)) {
          hide()
          return
        }
        // `measured: false` forces a fresh hidden measure pass even when a
        // tooltip is already on screen, so new content gets its own flip.
        setTooltip({
          text,
          options,
          anchorX,
          anchorY,
          left: anchorX + TOOLTIP_OFFSET_X,
          top: anchorY + TOOLTIP_OFFSET_Y,
          width: null,
          measured: false,
        })
      }, 600)
    },
    [hide, stopWatchingSource, cancelMeasure],
  )

  // One-frame hidden measure pass: the box is in the DOM with
  // `visibility: hidden` (so it still occupies layout and reports a real rect)
  // and pinned at the viewport origin, where nothing constrains its width. A
  // `position: fixed` box with a `max-width` and no `width` shrink-to-fits
  // against the viewport, so measuring it at the preferred near-the-edge
  // position would report a narrow, tall rect and place a tooltip that was
  // never going to be that shape. It is revealed only at the corrected
  // position, with the measured width locked in. Comparing against the exact
  // state object discards a frame that lands after a hide or a re-show.
  useEffect(() => {
    if (!tooltip || tooltip.measured) return
    const pending = tooltip
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null
      const el = document.getElementById(TOOLTIP_BOX_ID)
      const rect = el ? el.getBoundingClientRect() : { width: 0, height: 0 }
      const size = { width: rect.width || 0, height: rect.height || 0 }
      const { left, top } = positionOverlay({
        anchor: { x: pending.anchorX, y: pending.anchorY },
        size,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        margin: parseFloat(theme.spacing.medium.padding) || 0,
        placement: {
          horizontal: 'right',
          vertical: 'below',
          offsetX: TOOLTIP_OFFSET_X,
          offsetY: TOOLTIP_OFFSET_Y,
        },
      })
      setTooltip((prev) =>
        prev === pending
          ? { ...prev, left, top, width: size.width, measured: true }
          : prev,
      )
    })
    return cancelMeasure
  }, [tooltip, theme, cancelMeasure])

  // Unmounting with a frame queued would otherwise set state on a dead provider.
  useEffect(() => cancelMeasure, [cancelMeasure])

  const value = { show, hide }

  return html`
    <${TooltipContext.Provider} value=${value}>
      ${children}
      ${
        tooltip &&
        createPortal(
          html`
        <${TooltipBox}
          id=${TOOLTIP_BOX_ID}
          x=${tooltip.measured ? tooltip.left : 0}
          y=${tooltip.measured ? tooltip.top : 0}
          width=${tooltip.options?.width ?? (tooltip.measured ? tooltip.width : null)}
          fixedWidth=${Boolean(tooltip.options?.width)}
          bare=${Boolean(tooltip.options?.bare)}
          visibility=${tooltip.measured ? 'visible' : 'hidden'}
          theme=${theme}
        >
          ${tooltip.text}
        </${TooltipBox}>
      `,
          document.body,
        )
      }
    </${TooltipContext.Provider}>
  `
}

/**
 * useTooltip – Hook to access the tooltip context.
 *
 * @returns {{ show: Function, hide: Function }}
 *
 * @example
 * const tooltip = useTooltip();
 * // In an element:
 * // onMouseEnter=${(e) => tooltip.show('Hello!', e.clientX, e.clientY, e.currentTarget)}
 * // onMouseLeave=${() => tooltip.hide()}
 * // Pass the hover source element (4th arg) so the tooltip can self-dismiss
 * // if that element is removed or hidden before the cursor leaves it. With
 * // none, the element the pointer last entered stands in for it.
 */
export function useTooltip() {
  const ctx = useContext(TooltipContext)
  if (!ctx) throw new Error('useTooltip must be used within a TooltipProvider')
  return ctx
}

/**
 * tooltipHandlers – Mouse handlers that show `text` as a hover tooltip.
 *
 * Spread onto any element in place of a native `title` attribute. Returns `{}`
 * when there is no provider or no text, so it is safe everywhere. For class
 * components, pass `this.context` read through `TooltipContext`.
 *
 * @param {{ show: Function, hide: Function } | null} ctx - Tooltip context value
 * @param {string | preact.VNode | null | undefined} text - Tooltip text, or
 *   a node drawn in the box
 * @param {{ width?: number, bare?: boolean }} [options] - `width` fixes the
 *   box's width in px; `bare` drops its padding, glass background and border
 *   (the shadow and corner radius stay), for content with its own frame
 * @returns {{ onMouseEnter?: Function, onMouseLeave?: Function }}
 *
 * @example
 * html`<span ...${tooltipHandlers(ctx, label)}>${label}</span>`
 */
export function tooltipHandlers(ctx, text, options) {
  if (!ctx || !text) return {}
  return {
    onMouseEnter: (e) =>
      ctx.show(text, e.clientX, e.clientY, e.currentTarget, options),
    onMouseLeave: () => ctx.hide(),
  }
}

/**
 * useTooltipHandlers – Hook form of `tooltipHandlers`, reading TooltipContext.
 * Unlike `useTooltip`, it does not throw outside a provider.
 *
 * @param {string | preact.VNode | null | undefined} text - Tooltip text or node
 * @param {{ width?: number, bare?: boolean }} [options] - As `tooltipHandlers`
 * @returns {{ onMouseEnter?: Function, onMouseLeave?: Function }}
 *
 * @example
 * const hover = useTooltipHandlers('Drag to move')
 * return html`<div ...${hover}>⠿</div>`
 */
export function useTooltipHandlers(text, options) {
  return tooltipHandlers(useContext(TooltipContext), text, options)
}
