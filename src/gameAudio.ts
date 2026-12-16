import { useCallback, useEffect, useRef } from 'react'

type Cue = 'open' | 'deliver' | 'purchase' | 'quest' | 'select' | 'finale'
const cueNotes: Record<Cue, number[]> = {
  open: [60, 67, 72], deliver: [72, 76, 79], purchase: [62, 66, 69, 74],
  quest: [65, 69, 72, 77], select: [62], finale: [60, 64, 67, 72, 76, 79, 84],
}
// Original four-bar carol phrases. Each bar has eight eighth notes.
const tunes = [
  [7, 7, 12, null, 11, 9, 7, 4, 5, 9, 12, 14, 12, null, 9, 5,
   2, 7, 11, null, 14, 12, 11, 7, 12, 7, 4, 2, 0, null, null, null],
  [4, 7, 4, 7, 12, null, 7, 4, 9, 12, 9, 12, 17, null, 16, 12,
   14, null, 11, 7, 9, 11, 14, 11, 12, null, 7, 4, 7, null, 12, null],
]
const chords = [[0,4,7], [5,9,12], [7,11,14], [0,4,7]]

export function useGameAudio(music: number, sfx: number, rootNote: number, paused: boolean, speaker?: string) {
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
    window.addEventListener('pointerdown', wake)
    window.addEventListener('keydown', wake)
    return () => {
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
      void context.current?.close().catch(() => {})
      context.current = null
    }
  }, [wake])

  useEffect(() => {
    if (!speaker || paused || !sfx || !context.current) return
    const audio = context.current
    const notes = [0, 3, 2, 5, 0].map((offset, index) =>
      tone(audio, 57 + speaker.length % 7 + offset, .078, sfx * .15, index * .105, 'triangle'))
    return () => notes.forEach(stop => stop())
  }, [speaker, paused, sfx])

  useEffect(() => {
    if (paused || !music) return
    const sounding = new Set<() => void>()
    const tune = tunes[rootNote % tunes.length] ?? tunes[0]
    const root = 57 + rootNote % 8
    let beat = 0
    const timer = window.setInterval(() => {
      const audio = context.current
      const volume = volumes.current.music
      if (!audio || audio.state !== 'running' || volume === 0) return
      const pitch = tune[beat % tune.length]
      const chord = chords[Math.floor(beat / 8) % chords.length]
      const play = (note: number, length: number, level: number, wave: OscillatorType) => {
        const stop = tone(audio, root + note, length, volume * level, 0, wave, () => sounding.delete(stop))
        sounding.add(stop)
      }
      if (pitch !== null) {
        play(pitch, .23, .14, 'triangle')
        if (beat % 4 === 0) play(pitch + 12, .48, .055, 'sine')
      }
      play(chord[[0,1,2,1][beat % 4]] - 12, .16, .026, 'square')
      if (beat % 4 === 0) play(chord[0] - 24, .65, .09, 'sine')
      beat++
    }, 195 + (rootNote % 5) * 12)
    return () => {
      window.clearInterval(timer)
      sounding.forEach(stop => stop())
    }
  }, [rootNote, paused, music])

  return useCallback((cue: Cue) => {
    const audio = context.current
    if (!audio || volumes.current.sfx === 0) return
    cueNotes[cue].forEach((pitch, index) => tone(audio, pitch, .14, volumes.current.sfx * .095, index * .075, 'square'))
  }, [])
}

function tone(context: AudioContext, midi: number, duration: number, volume: number, delay: number, shape: OscillatorType, done?: () => void) {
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
    done?.()
  }
  return () => oscillator.stop()
}
