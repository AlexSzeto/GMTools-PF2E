import { describe, expect, test } from 'vitest'
import {
  MUSIC_TYPES,
  inferMusicType,
  musicTypeFromWord,
  trackLabelFromName,
} from './music-types.mjs'

describe('music types', () => {
  test('words and aliases name a type', () => {
    expect(musicTypeFromWord('Battle')).toBe('combat')
    expect(musicTypeFromWord('tavern')).toBe('town')
    expect(musicTypeFromWord('dragon')).toBe('')
    for (const type of MUSIC_TYPES) expect(musicTypeFromWord(type)).toBe(type)
  })

  test('a tag names the type before the file name does', () => {
    expect(inferMusicType('battle-theme.mp3', ['calm'])).toBe('calm')
    expect(inferMusicType('night/boss-dagon.ogg')).toBe('boss')
    expect(inferMusicType('bgm-seedy-harbor-town.mp3')).toBe('town')
    expect(inferMusicType('bgm-engarde-or-die.mp3')).toBe('')
  })

  test('labels come from file names without bgm', () => {
    expect(trackLabelFromName('bgm-seedy-harbor-nights')).toBe(
      'Seedy Harbor Nights',
    )
    expect(trackLabelFromName('verzog_catacombs-bgm')).toBe('Verzog Catacombs')
    expect(trackLabelFromName('bgm')).toBe('Bgm')
  })
})
