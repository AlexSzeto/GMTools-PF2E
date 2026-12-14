import { describe, expect, test } from 'vitest'
import {
  IMAGE_SUBTYPES,
  imageLabelFromName,
  inferImageSubtype,
  subtypeFromWord,
} from './image-subtypes.mjs'

describe('image subtypes', () => {
  test('the four subtypes, in picker order', () => {
    expect(IMAGE_SUBTYPES).toEqual(['location', 'portrait', 'item', 'map'])
  })

  test('aliases name a subtype, anything else none', () => {
    expect(subtypeFromWord('NPC')).toBe('portrait')
    expect(subtypeFromWord(' battlemap ')).toBe('map')
    expect(subtypeFromWord('xyndrash')).toBe('')
  })

  test('a tag that names a subtype wins over the file name', () => {
    expect(inferImageSubtype('location-iga.jpg', ['moody', 'character'])).toBe(
      'portrait',
    )
  })

  test('otherwise the first word of the file name decides', () => {
    expect(inferImageSubtype('maps/item-axe.png')).toBe('item')
    expect(inferImageSubtype('battlemap_caverns.jpg')).toBe('map')
    expect(inferImageSubtype('sunset.webp')).toBe('')
  })

  test('labels come from the file name', () => {
    expect(imageLabelFromName('location-old_mill')).toBe('Location Old Mill')
  })
})
