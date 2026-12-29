/**
 * Text case in the GM Tools editor (docs/list-conventions.md, "Text case").
 *
 * - Titles have every word capitalized: registered panel titles and the top
 *   menu's names ("New Document", "Card Grid").
 * - Input hints are all lowercase: a literal `placeholder`, `addHint` or
 *   `hint` ("add a creature…", "new session").
 * - Tooltips that say what a control does are all lowercase ("homebrew
 *   actions"), apart from names kept as written (a key such as Ctrl+Enter or
 *   Escape, a product such as AnyTale, a panel such as Rules and Homebrews).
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

/** Names a tooltip keeps as written. */
const KEPT_NAMES = [
  /Ctrl\+\w+/g,
  /\bEscape\b/g,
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

const everyWordCapitalized = (text) =>
  (text.match(/[A-Za-z][A-Za-z']*/g) ?? []).every(
    (word) => word[0] === word[0].toUpperCase(),
  )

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
  test('input hints are all lowercase', () => {
    expect(
      problems((src) =>
        literals(src, HINTS).filter(({ text }) => text !== text.toLowerCase()),
      ),
    ).toEqual([])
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

  test('panel titles and the top menu have every word capitalized', () => {
    const titles = problems((src) =>
      literals(src, [PANEL_TITLE]).filter(
        ({ text }) => !everyWordCapitalized(text),
      ),
    )
    const menu = readFileSync(
      join(APP_UI, 'workspace', 'menu-layout.mjs'),
      'utf8',
    )
    const labels = literals(menu, [/\blabel: '([^']+)'/g])
      .filter(({ text }) => !everyWordCapitalized(text))
      .map(
        ({ line, text }) => `app-ui/workspace/menu-layout.mjs:${line}: ${text}`,
      )
    expect([...titles, ...labels]).toEqual([])
  })

  test('the scan finds what it looks for', () => {
    // Guards the patterns themselves: each finds something in the app.
    const all = sourceFiles(APP_UI).map((path) => readFileSync(path, 'utf8'))
    const count = (patterns) =>
      all.reduce((n, src) => n + literals(src, patterns).length, 0)
    expect(count(HINTS)).toBeGreaterThan(5)
    expect(count(TOOLTIPS)).toBeGreaterThan(10)
    expect(count([PANEL_TITLE])).toBeGreaterThan(10)
  })
})
