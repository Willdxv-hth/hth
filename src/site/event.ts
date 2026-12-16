// London is on GMT on 17 December 2026. Use absolute times for visitors abroad.
export const starts = Date.parse('2026-12-17T10:30:00Z')
export const ends = Date.parse('2026-12-17T14:00:00Z')

export function hackathon(now:number) {
  const live = now >= starts && now < ends
  const seconds = Math.ceil(((live ? ends : starts) - now)/1000)
  const time = [Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60]
    .map(n=>String(n).padStart(2,'0')).join(':')
  return {live, label: now >= ends ? 'Hackathon ended' : live ? 'Hackathon live · ends in' : 'Hackathon starts in',
    time: now >= ends ? '' : time}
}
