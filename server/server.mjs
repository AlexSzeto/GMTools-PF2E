import express from 'express'
import fs from 'fs'
import os from 'os'
import path from 'path'

import {
  DATABASE_DIR,
  LOGS_DIR,
  PUBLIC_DIR,
  SERVER_DIR,
} from './core/paths.mjs'
import {
  loadConfig,
  resolveCampaignsRoot,
  resolveRulesRoot,
} from './core/config.mjs'
import { log } from './core/logger.mjs'
import { migrateAll } from './core/migrator.mjs'
import { createGmDataRepository } from './features/gm-data/repository.mjs'
import { createGmDataService } from './features/gm-data/service.mjs'
import { createGmDataRouter } from './features/gm-data/router.mjs'
import { createPlayerDisplayService } from './features/player-display/service.mjs'
import { createPlayerDisplayRouter } from './features/player-display/router.mjs'
import { createCombatService } from './features/combat/service.mjs'
import { createCombatRouter } from './features/combat/router.mjs'
import { createCampaignService } from './features/campaign/service.mjs'
import { createCampaignRouter } from './features/campaign/router.mjs'
import { createCampaignList } from './features/campaign/campaigns.mjs'
import { createCampaignsRouter } from './features/campaign/campaigns-router.mjs'
import { createImageLibraryService } from './features/images/service.mjs'
import { createImagesRouter } from './features/images/router.mjs'
import { createTileLibraryService } from './features/tiles/service.mjs'
import { createTilesRouter } from './features/tiles/router.mjs'
import { createPropLibraryService } from './features/props/service.mjs'
import { createPropsRouter } from './features/props/router.mjs'
import { createBattleMapService } from './features/battle-maps/service.mjs'
import {
  battleMapBodies,
  createBattleMapsRouter,
} from './features/battle-maps/router.mjs'
import { createSoundLibraryService } from './features/sound/service.mjs'
import { createSoundRouter } from './features/sound/router.mjs'
import { createCardLibraryService } from './features/cards/service.mjs'
import { createCardRouter } from './features/cards/router.mjs'
import { openRulesLibrary } from './features/rules/library.mjs'
import { createRulesRouter } from './features/rules/router.mjs'
import { createPartyService } from './features/party/service.mjs'
import { createPartyRouter } from './features/party/router.mjs'
import { createSessionService } from './features/sessions/service.mjs'
import { createSessionsRouter } from './features/sessions/router.mjs'
import { createLayoutService } from './features/layouts/service.mjs'
import { createLayoutsRouter } from './features/layouts/router.mjs'
import { createOllamaClient } from './features/llm/ollama.mjs'
import { createFallbackLlm } from './features/llm/fallback.mjs'
import { createNameService } from './features/names/service.mjs'
import { createNamesRouter } from './features/names/router.mjs'
import { createImageGenerationService } from './features/image-generation/service.mjs'
import { createImageGenerationRouter } from './features/image-generation/router.mjs'
import { createAnyTaleHosts } from './features/anytale/hosts.mjs'
import { createAnyTaleHostsRouter } from './features/anytale/router.mjs'
import { createShortcutService } from './features/shortcuts/service.mjs'
import { createShortcutsRouter } from './features/shortcuts/router.mjs'
import { createPaletteRouter } from './features/palette/router.mjs'
import { backupStatus } from './features/backup/service.mjs'
import { createBackupRouter } from './features/backup/router.mjs'

const app = express()

// ---------------------------------------------------------------------------
// Ensure required runtime directories exist on fresh install
// ---------------------------------------------------------------------------
for (const dir of [DATABASE_DIR, LOGS_DIR]) {
  fs.mkdirSync(dir, { recursive: true })
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------
try {
  await migrateAll()
} catch (error) {
  log('server', 'error', `Failed to run migrations: ${error}`)
  process.exit(1)
}

let config
try {
  config = loadConfig()
  log('server', 'info', `Configuration loaded: ${JSON.stringify(config)}`)
} catch (error) {
  log('server', 'error', `Failed to load configuration files: ${error}`)
  process.exit(1)
}

// ---------------------------------------------------------------------------
// Feature services
// ---------------------------------------------------------------------------
const gmDataService = createGmDataService({
  repository: createGmDataRepository(),
})
gmDataService.ensureSaved()

const campaignService = createCampaignService({
  campaignsRoot: resolveCampaignsRoot(config),
  getCampaignId: () => gmDataService.getCampaignId(),
})
try {
  campaignService.ensureFolder()
  log('server', 'info', `Campaign folder: ${campaignService.getFolder()}`)
} catch (error) {
  log('server', 'error', `Failed to prepare the campaign folder: ${error}`)
  process.exit(1)
}

const campaignList = createCampaignList({
  campaignsRoot: resolveCampaignsRoot(config),
  gmData: gmDataService,
  campaign: campaignService,
})

// A deleted session takes its own layouts with it.
const sessionService = createSessionService({
  campaign: campaignService,
  gmData: gmDataService,
  onRemoved: (id) => layoutService.sessionRemoved(id),
})

const layoutService = createLayoutService({
  campaign: campaignService,
  gmData: gmDataService,
  sessions: sessionService,
})

const playerDisplayService = createPlayerDisplayService({
  gmData: gmDataService,
})

const combatService = createCombatService({ gmData: gmDataService })

const imageLibraryService = createImageLibraryService({
  campaign: campaignService,
})

const soundLibraryService = createSoundLibraryService({
  campaign: campaignService,
})

// The party follows its members' homebrews: a renamed card renames a PC,
// and a deleted one takes its members out of the party.
const cardLibraryService = createCardLibraryService({
  campaign: campaignService,
  log: (level, message) => log('cards', level, message),
  onRenamed: (oldName, newName) => partyService.cardRenamed(oldName, newName),
  onRemoved: (name) => partyService.cardRemoved(name),
})

const partyService = createPartyService({
  campaign: campaignService,
  cards: cardLibraryService,
})

// The rules library loads in the background and follows changes on disk; its
// search index is cached in server/temp (rebuilt when missing).
const rulesLibrary = openRulesLibrary({
  rulesRoot: resolveRulesRoot(config),
  cacheFile: path.join(SERVER_DIR, 'temp', 'rules-index.json'),
  watch: true,
  log: (level, message) => log('rules', level, message),
})

// Image generation and AnyTale's language model both go to the AnyTale host
// chosen in `anytale.host` (switchable from the Image Generation column).
const anytaleHosts = createAnyTaleHosts({
  anytale: config.anytale,
  imageGeneration: config.imageGeneration,
  textGeneration: config.textGeneration,
})

const imageGenerationService = createImageGenerationService({
  client: anytaleHosts.image,
  images: imageLibraryService,
  sound: soundLibraryService,
  stagingDir: path.join(DATABASE_DIR, 'generated'),
})

// AnyTale's bigger model first when it is switched on, with the local Ollama
// model as the backup when AnyTale does not answer.
const localLlm = createOllamaClient(config.llm)
const llm = config.textGeneration?.enabled
  ? createFallbackLlm([anytaleHosts.text, localLlm])
  : localLlm
// A new host gets its own chance: forget that the old one did not answer.
anytaleHosts.onChange(() => llm.reset?.())

const nameService = createNameService({
  llm,
  getCampaign: () => campaignService.getInfo(),
})

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

// 301 canonical redirect: /*.html → /* (preserves query string)
app.use((req, res, next) => {
  if (!req.path.endsWith('.html')) return next()
  const cleanPath = req.path === '/index.html' ? '/' : req.path.slice(0, -5)
  if (!fs.existsSync(path.join(PUBLIC_DIR, req.path))) return next()
  const qs = req.url.slice(req.path.length)
  return res.redirect(301, cleanPath + qs)
})

app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }))
// Maps outgrow the default 100KB body limit; parsed here first, the app's
// parser below leaves them alone.
app.use('/api/campaign/battle-maps', battleMapBodies)
app.use(express.json())

// Expose shared dependencies to feature routers via app.locals
app.locals.config = config

// ---------------------------------------------------------------------------
// Mount feature routers
// ---------------------------------------------------------------------------
app.use(createGmDataRouter({ service: gmDataService }))
app.use(createPlayerDisplayRouter({ service: playerDisplayService }))
app.use(createCombatRouter({ service: combatService }))
app.use(createCampaignRouter({ service: campaignService }))
app.use(createCampaignsRouter({ campaigns: campaignList }))
app.use(createImagesRouter({ service: imageLibraryService }))
app.use(
  createTilesRouter({
    service: createTileLibraryService({ campaign: campaignService }),
  }),
)
app.use(
  createPropsRouter({
    service: createPropLibraryService({ campaign: campaignService }),
  }),
)
app.use(
  createBattleMapsRouter({
    service: createBattleMapService({ campaign: campaignService }),
  }),
)
app.use(
  createSoundRouter({ service: soundLibraryService, appearance: config.audio }),
)
app.use(createSessionsRouter({ service: sessionService }))
app.use(createLayoutsRouter({ service: layoutService }))
app.use(createCardRouter({ service: cardLibraryService }))
app.use(
  createRulesRouter({
    library: rulesLibrary,
    keywordLinks: config.rules?.keywordLinks,
  }),
)
app.use(createPartyRouter({ service: partyService }))
app.use(createNamesRouter({ service: nameService }))
app.use(
  createShortcutsRouter({
    service: createShortcutService({ shortcuts: config.shortcuts }),
  }),
)
app.use(createImageGenerationRouter({ service: imageGenerationService }))
app.use(createPaletteRouter({ palette: config.filamentPalette }))
app.use(createBackupRouter({ status: () => backupStatus(config) }))
app.use(
  createAnyTaleHostsRouter({
    hosts: anytaleHosts,
    textEnabled: Boolean(config.textGeneration?.enabled),
    isBusy: () =>
      imageGenerationService
        .list()
        .some((job) => job.status === 'starting' || job.status === 'running'),
  }),
)

// ---------------------------------------------------------------------------
// Routes that remain in server.mjs (not yet migrated to a feature domain)
// ---------------------------------------------------------------------------

// Health/readiness endpoint — used by the restart-server and debug-server skills.
app.get('/status', (req, res) => {
  res.json({ ok: true, uptime: process.uptime() })
})

// ---------------------------------------------------------------------------
// Server startup
// ---------------------------------------------------------------------------
async function startServer() {
  const port = config.serverPort || 3290
  app.listen(port, () => {
    const nets = os.networkInterfaces()
    const localIp =
      Object.values(nets)
        .flat()
        .find((n) => n.family === 'IPv4' && !n.internal)?.address ?? 'localhost'
    log('server', 'info', `🌐 Server running at http://${localIp}:${port}`)
  })
}

startServer().catch((error) => {
  log('server', 'error', `Failed to start server: ${error}`)
  process.exit(1)
})
