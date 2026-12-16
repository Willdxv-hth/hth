import { useEffect, useState } from 'react'
import { useI18n } from './i18n'

export function Bernard({ close, reduced }: { close: () => void; reduced: boolean }) {
  const { t, locale } = useI18n()
  const line = t('25 presents, three houses. Let’s start with just one. Follow the gold marker to Snowdrop Cottage.')
  const [length, setLength] = useState(reduced ? line.length : 0)
  const done = length >= line.length
  function advance() {
    if (done) close()
    else setLength(line.length)
  }
  useEffect(() => {
    if (done) return
    const timer = window.setInterval(() => setLength(n => n + 1), 34)
    return () => window.clearInterval(timer)
  }, [done])
  useEffect(() => {
    function enter(event: KeyboardEvent) {
      if (event.key !== 'Enter') return
      event.preventDefault()
      if (!event.repeat) advance()
    }
    window.addEventListener('keydown', enter)
    return () => window.removeEventListener('keydown', enter)
  })
  const split = line.search(/[,，]/)
  const stop = line.search(/[.।]/)
  return <div className="bernard" lang={locale}>
    <p aria-label={line}><span aria-hidden="true">
      <strong>{line.slice(0, Math.min(length, split))}</strong>
      <strong>{line.slice(split, Math.min(length, stop))}</strong>
      {line.slice(stop, length)}
      <span style={{ visibility:'hidden' }}>{line.slice(length)}</span>
    </span></p>
    <button className="btn btn-primary" onClick={advance}><kbd>Enter</kbd> {t(done ? 'Got it' : 'Show full message')}</button>
  </div>
}
