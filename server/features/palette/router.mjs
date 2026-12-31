/**
 * The filament palette offered when choosing a tile's or prop's colour,
 * from config (`filamentPalette`). Read only.
 */
import express from 'express'

/** @param {{ palette?: { name?: string, colors?: object[] }|null }} deps */
export function createPaletteRouter({ palette }) {
  const router = express.Router()
  router.get('/api/palette/filament', (req, res) => {
    res.json({
      name: palette?.name ?? '',
      colors: palette?.colors ?? [],
    })
  })
  return router
}
