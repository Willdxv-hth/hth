import { useCallback, useEffect, useState, type RefObject } from 'react'

export function useFullscreen(frame: RefObject<HTMLElement | null>) {
  const [native, setNative] = useState(false)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    function sync() {
      const active = document.fullscreenElement === frame.current
      setNative(active)
      if (active) setExpanded(false)
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [frame])

  const toggle = useCallback(async () => {
    const element = frame.current
    if (!element) return
    if (document.fullscreenElement === element) {
      await document.exitFullscreen().catch(() => setNative(document.fullscreenElement === element))
    } else if (expanded) {
      setExpanded(false)
    } else if (element.requestFullscreen && document.fullscreenEnabled) {
      const fallback = window.setTimeout(() => {
        if (document.fullscreenElement !== element) setExpanded(true)
      }, 600)
      try {
        await element.requestFullscreen()
      } catch {
        setExpanded(true)
      } finally {
        window.clearTimeout(fallback)
      }
    } else {
      setExpanded(true)
    }
  }, [expanded, frame])

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || (event.target as HTMLElement)?.closest?.('input, select, textarea, [contenteditable]')) return
      if (event.key === 'Escape' && expanded) {
        event.preventDefault()
        setExpanded(false)
      }
      if ((event.key.toLowerCase() === 'f' || event.code === 'KeyF') && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey) void toggle()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [expanded, toggle])

  return { fullscreen: native || expanded, expanded, toggle }
}
