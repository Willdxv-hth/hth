import { describe, expect, it } from 'vitest'
import { publicBackendConfig, supportAddress } from '../analytics/settings'
import { deviceCategory, IDLE_MS, isInteracting } from '../analytics/presence'

describe('live statistics boundaries', () => {
  it('excludes a passive visit, hidden tab, idle session and clock reversal', () => {
    expect(isInteracting(true, null, 1000)).toBe(false)
    expect(isInteracting(false, 1000, 1001)).toBe(false)
    expect(isInteracting(true, 1000, 1000 + IDLE_MS)).toBe(false)
    expect(isInteracting(true, 1000, 999)).toBe(false)
    expect(isInteracting(true, 1000, 1000 + IDLE_MS - 1)).toBe(true)
  })

  it('never accepts privileged Supabase credentials in a frontend config', () => {
    const token = (role: string) => `header.${btoa(JSON.stringify({ role }))}.signature`
    expect(publicBackendConfig('https://project.supabase.co', token('service_role'))).toBeNull()
    expect(publicBackendConfig('https://project.supabase.co', 'sb_secret_forbidden')).toBeNull()
    expect(publicBackendConfig('http://project.supabase.co', token('anon'))).toBeNull()
    expect(publicBackendConfig('https://project.supabase.co/path', token('anon'))).toBeNull()
    expect(publicBackendConfig('https://project.supabase.co', token('anon'))?.url).toBe('https://project.supabase.co')
  })

  it('keeps future placeholder addresses and injected mail parameters off the support link', () => {
    expect(supportAddress('support@domain.domain')).toBeNull()
    expect(supportAddress('support@example.com')).toBeNull()
    expect(supportAddress('help@shop.test?bcc=other@shop.test')).toBeNull()
    expect(supportAddress('help@shop.test\r\nBcc:other@shop.test')).toBeNull()
    expect(supportAddress('help%0ABcc@shop.test')).toBeNull()
    expect(supportAddress('help@shop.test')).toBe('help@shop.test')
  })

  it('uses coarse device categories without collecting a browser fingerprint', () => {
    expect(deviceCategory(390, true)).toBe('mobile')
    expect(deviceCategory(820, true)).toBe('tablet')
    expect(deviceCategory(390, false)).toBe('desktop')
  })
})
