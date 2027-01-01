import path from 'path'
import { fileURLToPath } from 'url'
import { defineConfig } from 'vitest/config'

const LIB = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'public/lib',
)

// The browser loads these through the pages' import maps (public/lib/), and
// they are not npm packages here, so the client tests resolve them the same way.
const VENDORED = [
  { find: /^three$/, replacement: `${LIB}/three/three.module.js` },
  { find: /^three\/addons\/(.*)$/, replacement: `${LIB}/three/addons/$1` },
  {
    find: /^meshoptimizer$/,
    replacement: `${LIB}/meshoptimizer/meshopt_simplifier.js`,
  },
]

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'server',
          include: ['server/**/*.test.mjs'],
          environment: 'node',
        },
      },
      {
        resolve: { alias: VENDORED },
        test: {
          name: 'client',
          include: ['public/js/**/*.test.mjs', 'public/js/**/*.vitest.mjs'],
          environment: 'happy-dom',
        },
      },
      {
        test: {
          name: 'scripts',
          include: ['scripts/**/*.test.mjs'],
          environment: 'node',
        },
      },
    ],
  },
})
