/**
 * Text case in the GM Tools editor (docs/list-conventions.md, "Text case").
 *
 * - Titles and button text are in title case: every word is capitalized
 *   except the small words in SMALL_WORDS, which stay lowercase unless they
 *   come first ("New Document", "Start Encounter", "Confirm and Roll", "End
 *   the Encounter?"). Checked: registered panel titles, the top menu's names,
 *   modal and dialog titles, a `Button`'s literal text, dialog buttons and
 *   menu items.
 * - Input hints are all lowercase: a literal `placeholder`, `addHint` or
 *   `hint` ("add a creature…", "new session").
 * - Tooltips that say what a control does are all lowercase ("homebrew
 *   actions"), apart from names kept as written (a product such as AnyTale,
 *   a panel such as Rules and Homebrews).
 * - Key labels are capitalized wherever an instruction names a keystroke,
 *   even in a lowercase hint or tooltip: Alt+Click, R, Shift+R, Ctrl+Z, D,
 *   Delete, Escape (KEY_LABELS).
 *
 * It scans the source of every app-ui module for string literals in those
 * places, so it covers templates no test renders. Text built at run time (a
 * name in a template literal) is not checked.
 */
import { describe, test, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(process.cwd(), 'public', 'js')
const APP_UI = join(ROOT, 'app-ui')

/**
 * Key labels, which a hint or tooltip writes capitalized: a combination
 * (Ctrl+Enter, Alt+Click, Shift+R), a named key, or a single letter key.
 */
const KEY_LABELS = [
  /\b(?:Ctrl|Alt|Shift|Cmd)(?:\+[A-Z][A-Za-z]*)+/g,
  /\b(?:Escape|Enter|Delete|Backspace|Tab|Space)\b/g,
  /(?<![\w'])[A-Z](?![\w'])/g,
]

/** Names a hint or tooltip keeps as written. */
const KEPT_NAMES = [
  ...KEY_LABELS,
  /\bAnyTale\b/g,
  /\bRules and Homebrews\b/g,
  /\bCard Grid\b/g,
]

function sourceFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path))
    else if (name.endsWith('.mjs') && !name.endsWith('.test.mjs'))
      out.push(path)
  }
  return out
}

/** Every literal in `src` matched by one of `patterns` (group 1). */
function literals(src, patterns) {
  const found = []
  for (const pattern of patterns) {
    for (const match of src.matchAll(pattern)) {
      found.push({
        text: match[1],
        line: src.slice(0, match.index).split('\n').length,
      })
    }
  }
  return found
}

const HINTS = [
  /\bplaceholder="([^"]+)"/g,
  /\bplaceholder: '([^']+)'/g,
  /\baddHint="([^"]+)"/g,
  /\baddHint = '([^']+)'/g,
  /\bhint="([^"]+)"/g,
]
const TOOLTIPS = [
  /\btooltip="([^"]+)"/g,
  /\btooltip: '([^']+)'/g,
  /\btooltip=\$\{'([^']+)'\}/g,
  /\buseTooltipHandlers\('([^']+)'\)/g,
  /\btooltipHandlers\(\s*tip,\s*'([^']+)'/g,
  // A PanelMenuButton's label is its tooltip.
  /<\$\{PanelMenuButton\}\s+label="([^"]+)"/g,
]
// Registered panels' titles, inside `registerPanel({ … })`.
const PANEL_TITLE = /registerPanel\(\{[^}]*?\btitle: '([^']+)'/g
const TITLES = [
  PANEL_TITLE,
  // A literal title on a component (a modal, a panel); not a buttonProps
  // `title:`, which is a tooltip.
  /\btitle="([^"]+)"/g,
  /\btitle=\$\{'([^']+)'\}/g,
  // showDialog(text, 'Title', buttons)
  /showDialog\(\s*(?:`[^`]*`|'[^']*'),\s*'([^']+)'/g,
]
// A menu item (`{ id, label, icon, run }`) and a dialog's buttons.
const ACTIONS = [
  /\blabel: '([^']+)',\s*icon: '/g,
  /showDialog\([\s\S]*?,\s*\[('[^\]]+)\]/g,
]

/** Words a title keeps lowercase unless they come first. */
const SMALL_WORDS = new Set(
  'a an the and or nor but to in of on at by for from with as per vs via'.split(
    ' ',
  ),
)

/**
 * `text` in title case: every word capitalized but the small words, which
 * are lowercase unless they come first or follow a colon or dash. A word's
 * other letters are kept (GM, HP).
 */
function titleCase(text) {
  let first = true
  return text.replace(/[A-Za-z][A-Za-z']*/g, (word, index) => {
    const start = first || /[:—–]\s*$/.test(text.slice(0, index))
    first = false
    if (!start && SMALL_WORDS.has(word.toLowerCase())) return word.toLowerCase()
    return word[0].toUpperCase() + word.slice(1)
  })
}

const isTitleCase = (text) => titleCase(text) === text

/** A `Button`'s literal text: `<${Button} …>Start Encounter<//`. */
function buttonTexts(src) {
  const found = []
  for (const match of src.matchAll(/<\$\{Button\}/g)) {
    const end = src.indexOf('<//', match.index)
    if (end < 0) continue
    const tag = src.slice(match.index + 2, end)
    if (tag.includes('<${')) continue // a nested element, not plain text
    const text = tag.slice(tag.lastIndexOf('>') + 1).trim()
    if (!text || text.includes('${') || !/[A-Za-z]/.test(text)) continue
    found.push({ text, line: src.slice(0, match.index).split('\n').length })
  }
  return found
}

function problems(check) {
  const out = []
  for (const path of sourceFiles(APP_UI)) {
    const src = readFileSync(path, 'utf8')
    for (const problem of check(src)) {
      out.push(`${relative(ROOT, path)}:${problem.line}: ${problem.text}`)
    }
  }
  return out
}

describe('text case', () => {
  test('input hints are all lowercase, apart from key labels', () => {
    const plain = (text) =>
      KEY_LABELS.reduce((rest, key) => rest.replace(key, ''), text)
    expect(
      problems((src) =>
        literals(src, HINTS).filter(
          ({ text }) => plain(text) !== plain(text).toLowerCase(),
        ),
      ),
    ).toEqual([])
  })

  test("key labels are capitalized in the map editor's hint lines", () => {
    const src = readFileSync(
      join(APP_UI, 'map-editor', 'map-editing.mjs'),
      'utf8',
    )
    const hints = src.slice(src.indexOf('data-drawing-line'))
    expect(hints).not.toMatch(
      /\b(?:alt|ctrl|shift)\+|\b[a-z]\+[a-z]|, r turns|\br turns|\bd deletes/,
    )
    expect(hints).toContain('Alt+Click')
    expect(hints).toContain('R turns')
  })

  test('key labels are what a hint or tooltip may keep capitalized', () => {
    const plain = (text) =>
      KEY_LABELS.reduce((rest, key) => rest.replace(key, ''), text)
    expect(plain('or Alt+Click one, R turns, D deletes, Shift+R back')).toBe(
      'or  one,  turns,  deletes,  back',
    )
    expect(plain('Escape closes, Ctrl+Enter saves')).toBe(' closes,  saves')
    // Any other capitalized word is not a key label.
    expect(plain('Rules here, Ctrl alone')).toBe('Rules here, Ctrl alone')
  })

  test('tooltips are all lowercase, apart from kept names', () => {
    const plain = (text) =>
      KEPT_NAMES.reduce((rest, name) => rest.replace(name, ''), text)
    expect(
      problems((src) =>
        literals(src, TOOLTIPS).filter(
          ({ text }) => plain(text) !== plain(text).toLowerCase(),
        ),
      ),
    ).toEqual([])
  })

  test('titles, button text and menu items are in title case', () => {
    const actions = (src) =>
      literals(src, ACTIONS).flatMap(({ text, line }) =>
        text.startsWith("'")
          ? [...text.matchAll(/'([^']+)'/g)].map((m) => ({ text: m[1], line }))
          : [{ text, line }],
      )
    const found = problems((src) =>
      [...literals(src, TITLES), ...buttonTexts(src), ...actions(src)].filter(
        ({ text }) => !isTitleCase(text),
      ),
    )
    const menu = readFileSync(
      join(APP_UI, 'workspace', 'menu-layout.mjs'),
      'utf8',
    )
    const labels = literals(menu, [/\blabel: '([^']+)'/g])
      .filter(({ text }) => !isTitleCase(text))
      .map(
        ({ line, text }) => `app-ui/workspace/menu-layout.mjs:${line}: ${text}`,
      )
    expect([...found, ...labels]).toEqual([])
  })

  test('title case keeps small words lowercase unless they come first', () => {
    expect(titleCase('confirm and roll')).toBe('Confirm and Roll')
    expect(titleCase('end the encounter?')).toBe('End the Encounter?')
    expect(titleCase('the end')).toBe('The End')
    expect(titleCase('Edit Details: a name')).toBe('Edit Details: A Name')
    expect(titleCase('Build from GM Core Tables')).toBe(
      'Build from GM Core Tables',
    )
  })

  test('the scan finds what it looks for', () => {
    // Guards the patterns themselves: each finds something in the app.
    const all = sourceFiles(APP_UI).map((path) => readFileSync(path, 'utf8'))
    const count = (patterns) =>
      all.reduce((n, src) => n + literals(src, patterns).length, 0)
    expect(count(HINTS)).toBeGreaterThan(5)
    expect(count(TOOLTIPS)).toBeGreaterThan(10)
    expect(count([PANEL_TITLE])).toBeGreaterThan(10)
    expect(count(TITLES)).toBeGreaterThan(20)
    expect(count(ACTIONS)).toBeGreaterThan(20)
    expect(
      all.reduce((n, src) => n + buttonTexts(src).length, 0),
    ).toBeGreaterThan(15)
  })
})
