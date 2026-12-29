// The Prompt section of the Image and Audio properties: the prompt a file was
// generated from, in an outlined block drawn like a multi-row text field (it
// is not one: nothing here edits the prompt), with a copy button. A file with
// no recorded prompt says so and its copy button is disabled.
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { css } from '../custom-ui/goober-setup.mjs'
import { Button } from '../custom-ui/io/button.mjs'
import { validationBorderColor } from '../custom-ui/io/validation-message.mjs'
import { log } from '../custom-ui/logger.mjs'
import { currentTheme, getControlSize } from '../custom-ui/theme.mjs'
import { HorizontalEdgesLayout, Label } from '../custom-ui/themed-base.mjs'

/** What the block says when a file has no recorded prompt. */
export const NO_PROMPT_TEXT = 'No prompt was recorded for this file.'

function promptClass(theme) {
  const step = getControlSize(theme, 'small')
  return css`
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing.small.gap};
    & .prompt-text {
      box-sizing: border-box;
      width: 100%;
      min-height: 80px;
      padding: ${step.fieldPadding};
      border: 2px ${theme.border.style} ${validationBorderColor('idle', theme)};
      border-radius: ${step.borderRadius};
      background-color: ${theme.colors.background.tertiary};
      color: ${theme.colors.text.primary};
      font-family: ${theme.typography.fontFamily};
      font-size: ${step.fontSize};
      line-height: 1.4;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    & .prompt-text[data-empty] {
      color: ${theme.colors.text.secondary};
      font-style: italic;
    }
  `
}

/**
 * @param {{ prompt?: string, clipboard?: { writeText: (text: string) => Promise<void> } }} props
 *   `clipboard` defaults to the browser's; tests pass a fake
 */
export function PromptSection({ prompt = '', clipboard }) {
  const theme = currentTheme.value
  const text = typeof prompt === 'string' ? prompt.trim() : ''
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const target =
      clipboard ??
      (typeof navigator === 'undefined' ? null : navigator.clipboard)
    try {
      await target.writeText(text)
      setCopied(true)
    } catch (error) {
      log('media', 'warn', `Could not copy the prompt: ${error?.message}`)
    }
  }
  return html`<section
    class=${promptClass(theme)}
    aria-label="Prompt"
    data-media-prompt
  >
    <${HorizontalEdgesLayout}>
      <${Label} as="span">Prompt<//>
      <${Button}
        type="button"
        size="small"
        icon="copy"
        color="secondary"
        aria-label="Copy prompt"
        tooltip=${copied ? 'copied' : 'copy prompt'}
        disabled=${!text}
        onClick=${copy}
      />
    <//>
    <div
      class="prompt-text"
      data-prompt-text
      data-empty=${text ? undefined : ''}
    >
      ${text || NO_PROMPT_TEXT}
    </div>
  </section>`
}
