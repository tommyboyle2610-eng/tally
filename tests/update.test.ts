import { describe, expect, it } from 'vitest'
import { newer, readRelease } from '../src/lib/update'

const release = (tag_name: string, ...names: string[]) => ({ tag_name, body: ' Notes ', assets: names.map((name) => ({ name, browser_download_url: `https://x/${name}` })) })

describe('updates', () => {
  it('compares versions as numbers', () => {
    expect(newer('1.10', '1.9')).toBe(true)
    expect(newer('1.1.1', '1.1')).toBe(true)
    expect(newer('1.1', '1.1.0')).toBe(false)
    expect(newer('1.0', '1.1')).toBe(false)
  })
  it('offers only a newer release that has an APK', () => {
    expect(readRelease(release('v1.2', 'notes.txt', 'tally-1.2.apk'), '1.1')).toEqual({ version: '1.2', notes: 'Notes', url: 'https://x/tally-1.2.apk' })
    expect(readRelease(release('v1.1', 'tally.apk'), '1.1')).toBeNull()
    expect(readRelease(release('v1.2', 'notes.txt'), '1.1')).toBeNull()
    expect(readRelease({}, '1.1')).toBeNull()
  })
})
