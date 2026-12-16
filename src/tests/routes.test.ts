import { expect, it } from 'vitest'
import { gameLink, isDashboard } from '../routes'

it.each(['/hth/dashboard', '/hth/dashboard/', '/hth/dashboard/index.html'])('routes %s within the project', path => {
  expect(isDashboard(path, '')).toBe(true)
  expect(gameLink(path)).toBe('/hth/play/')
  expect(isDashboard(gameLink(path), '')).toBe(false)
})

it.each(['/hth/', '/hth/play/', '/play.html'])('keeps legacy hash navigation on %s', path => {
  expect(isDashboard(path, '')).toBe(false)
  expect(isDashboard(path, '#dashboard')).toBe(true)
  expect(gameLink(path)).toBe('#')
})
