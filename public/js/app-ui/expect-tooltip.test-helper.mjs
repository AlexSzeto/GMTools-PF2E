// Test helper, imported only by tests: checks the shared custom-ui hover
// tooltip (the page never renders a native `title` tooltip). The component
// under test must render inside a TooltipProvider.
import { fireEvent, waitFor } from '@testing-library/preact'
import { expect } from 'vitest'

/** Hovers `el`, waits for the hover tooltip to show `text`, then leaves. */
export async function expectTooltip(el, text) {
  fireEvent.mouseEnter(el)
  await waitFor(
    () =>
      expect(
        document.getElementById('custom-ui-tooltip-box')?.textContent,
      ).toBe(text),
    { timeout: 2000 },
  )
  fireEvent.mouseLeave(el)
}
