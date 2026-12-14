import { useCallback, useEffect, useRef } from 'react'

type Cue = 'open' | 'deliver' | 'purchase' | 'quest' | 'select' | 'finale'
const cueNotes: Record<Cue, number[]> = {
  open: [60, 67, 72], deliver: [72, 76, 79], purchase: [62, 66, 69, 74],
  quest: [65, 69, 72, 77], select: [62], finale: [60, 64, 67, 72, 76, 79, 84],
}
const tunes = [
  [0, 4, 7, 12, 11, 7, 4, null, 2, 5, 9, 12, 9, 5, 2, null],
  [0, 7, 9, 7, 4, 7, 9, 12, 11, 7, 4, 2, 5, 4, 2, null],
  [0, 3, 7, 10, 12, 10, 7, null, 5, 8, 12, 10, 8, 7, 3, null],
  [7, 12, 7, 4, 2, 5, 9, 7, 0, 4, 7, 12, 14, 12, 7, null],
]

export function useGameAudio(music: number, sfx: number, rootNote: number, paused: boolean) {
  const context = useRef<AudioContext | null>(null)
  const volumes = useRef({ music, sfx })
  volumes.current = { music, sfx }
  const wake = useCallback(() => {
    try {
      context.current ??= new AudioContext()
      if (context.current.state === 'suspended') void context.current.resume().catch(() => {})
    } catch {
      // Gameplay remains available on browsers without Web Audio.
    }
  }, [])

  useEffect(() => {
    window.addEventListener('pointerdown', wake, { once: true })
    window.addEventListener('keydown', wake, { once: true })
    return () => {
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [wake])

  useEffect(() => {
    if (paused) return
    const tune = tunes[rootNote % tunes.length] ?? tunes[0]
    const root = 57 + rootNote % 8
    let beat = 0
    const timer = window.setInterval(() => {
      const audio = context.current
      const volume = volumes.current.music
      if (!audio || audio.state !== 'running' || volume === 0) return
      const pitch = tune[beat % tune.length]
      if (pitch !== null) tone(audio, root + pitch, .2, volume * .13, 0, 'triangle')
      if (beat % 4 === 0) tone(audio, root - 12 + (beat % 16 >= 8 ? 5 : 0), .7, volume * .075, 0, 'sine')
      beat++
    }, 262 + (rootNote % 5) * 15)
    return () => window.clearInterval(timer)
  }, [rootNote, paused])

  return useCallback((cue: Cue) => {
    const audio = context.current
    if (!audio || volumes.current.sfx === 0) return
    cueNotes[cue].forEach((pitch, index) => tone(audio, pitch, .14, volumes.current.sfx * .095, index * .075, 'square'))
  }, [])
}

function tone(context: AudioContext, midi: number, duration: number, volume: number, delay: number, shape: OscillatorType) {
  const start = context.currentTime + delay
  const end = start + duration
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = shape
  oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12)
  gain.gain.setValueAtTime(.0001, start)
  gain.gain.exponentialRampToValueAtTime(Math.max(volume, .0002), start + .012)
  gain.gain.exponentialRampToValueAtTime(.0001, end)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(end + .02)
  oscillator.onended = () => {
    oscillator.disconnect()
    gain.disconnect()
  }
}
