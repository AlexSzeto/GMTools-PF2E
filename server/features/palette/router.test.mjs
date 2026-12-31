import { describe, expect, test } from 'vitest'
import express from 'express'
import request from 'supertest'
import { createPaletteRouter } from './router.mjs'

function app(palette) {
  return express().use(createPaletteRouter({ palette }))
}

describe('GET /api/palette/filament', () => {
  test('answers the palette from config', async () => {
    const palette = {
      name: 'Inland PLA+',
      source: 'https://example.test',
      colors: [{ label: 'Basic Black', hex: '#000000' }],
    }
    const res = await request(app(palette)).get('/api/palette/filament')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ name: 'Inland PLA+', colors: palette.colors })
  })

  test('an empty palette when config has none', async () => {
    const res = await request(app(undefined)).get('/api/palette/filament')
    expect(res.body).toEqual({ name: '', colors: [] })
  })
})
