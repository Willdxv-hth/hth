import { postcard } from './game/postcard'
import { dayBenefit } from './state/dayGuide'
import { useEffect, useRef, useState } from 'react'
import { Icon, Landscape } from './art'
import { regions } from './data/regions'
import { useI18n } from './i18n'
import { calendarDay, doorState, type GameSave } from './state/gameState'
import './advent-calendar.css'

type DoorState = ReturnType<typeof doorState>

const labels = {
  locked: 'Locked', available: 'Available', 'in-progress': 'In progress',
  completed: 'Completed', mastered: 'Mastered',
} as const satisfies Record<DoorState, string>

type AdventCalendarProps = {
  save: GameSave
  travel: (day: number) => void
  clock?: Date
  reducedMotion?: boolean
  onDoorOpen?: () => void
}

export function AdventCalendar({ save, travel, clock, reducedMotion, onDoorOpen }: AdventCalendarProps) {
  const [preview, setPreview] = useState<{day:number; image:string} | null>(null)
  const previous = useRef<number | null>(null)
  const board = useRef<HTMLDivElement | null>(null)
  const confirm = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (preview) confirm.current?.focus()
    else if (previous.current) board.current?.querySelector<HTMLButtonElement>('[data-day="' + previous.current + '"]')?.focus()
  }, [preview])
  const [opening, setOpening] = useState<number | null>(null)
  const pending = useRef<{ day: number; timeout: number } | null>(null)
  const { t, regionText, format, locale } = useI18n()
  const dates = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const available = calendarDay(save, clock)

  useEffect(() => () => {
    if (pending.current) window.clearTimeout(pending.current.timeout)
    pending.current = null
  }, [])

  function finishOpening(day: number) {
    if (pending.current?.day !== day) return
    window.clearTimeout(pending.current.timeout)
    pending.current = null
    setOpening(null)
    setPreview({day, image:postcard(regions[day - 1])})
  }

  function activate(day: number, state: DoorState) {
    if (state === 'locked' || pending.current) return
    const motionOff = reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    onDoorOpen?.()
    if (state !== 'available' || motionOff) {
      setPreview({day, image:postcard(regions[day - 1])})
      return
    }
    setOpening(day)
    pending.current = { day, timeout: window.setTimeout(() => finishOpening(day), 760) }
  }

  if (preview && preview.day <= available) {
    const { day, image } = preview
    const { name, objective } = regionText(regions[day - 1])
    return <section className="day-postcard" data-reduced-motion={Boolean(reducedMotion)}>
      <img src={image} alt={t('Region map') + ' · ' + name}/>
      <div>
        <span className="eyebrow">★ {t('Day {day}', {day})} · {dates.format(Date.UTC(2026,11,day))}</span>
        <h3>{name}</h3>
        <p>{objective}</p>
        <p><strong>{t('On completion')}</strong> · {dayBenefit(day, t)}</p>
        <button className="btn btn-primary" ref={confirm} onClick={() => travel(day)}>{t('Travel to {name}', {name})} →</button>
        <button className="btn" onClick={() => setPreview(null)}>← {t('Advent calendar')}</button>
      </div>
    </section>
  }
  return <div ref={board} className="advent-book" data-reduced-motion={Boolean(reducedMotion)}>
    <div className="advent-summary">
      <span className="advent-edition"><Icon name={save.mode === 'demo' ? 'sleigh' : 'snow'} size={17}/>{t(save.mode === 'demo' ? 'Demonstration save' : 'Authentic Advent · Europe/London')}</span>
      <span className="advent-available">{t('{count} of 25 doors available', { count: format(available) })}</span>
    </div>

    <p className="calendar-note">{t(save.mode === 'demo' ? 'Demo dates are set in Hackathon Demo.' : 'A new door opens at midnight UK time each December day.')} {t('Finish a region for the reward shown. Buy unlocked transport in Workshop.')}</p>
    <div className="advent-board">
      <div className="calendar-grid advent-grid">
        {regions.map(region => {
          const { day } = region
          const state = doorState(save, day, clock)
          const locked = state === 'locked'
          const shuttered = locked || state === 'available'
          const active = opening === day
          const finished = state === 'completed' || state === 'mastered'
          const { name } = regionText(region)
          const date = dates.format(new Date(Date.UTC(2024, 11, day)))
          const status = t(labels[state])
          const dayLabel = format(day)
          const label = locked
            ? t('Day {day} · {status}', { day: dayLabel, status })
            : t('Day {day} · {name} · {status}', { day: dayLabel, name, status })

          return <button key={day} type="button" disabled={locked}
            className={`door advent-door ${state}${active ? ' is-opening' : ''}`}
            data-day={day} data-hinge={day % 2 === 0 ? 'right' : 'left'}
            aria-label={locked ? label : label+' · '+dayBenefit(day,t)} aria-busy={active || undefined}
            title={locked ? t('Opens {date}', { date }) : t(shuttered ? 'Open {name}' : 'Travel to {name}', { name })}
            onClick={() => { previous.current = day; activate(day, state) }}>
            <span className="advent-window" aria-hidden="true">
              <span className="advent-reveal">
                {!locked && <Landscape region={region}/>}
                {active && <span className="advent-sparks"><i/><i/><i/></span>}
              </span>
              {shuttered ? <span className="advent-lid" onAnimationEnd={event => {
                if (event.target === event.currentTarget && event.animationName === 'advent-flap-open') finishOpening(day)
              }}>
                <span className="advent-lid-front">
                  <span className="advent-ink"><Landscape region={region} locked={locked}/></span>
                  <span className="advent-date-number">{dayLabel}</span>
                  <span className="advent-door-pull">{locked && <Icon name="lock" size={12}/>}</span>
                </span>
                <span className="advent-lid-back"><Icon name="snow" size={26}/></span>
              </span> : <span className="advent-date-tab">{dayLabel}</span>}
              {finished && <span className="advent-stamp"><Icon name={state === 'mastered' ? 'star' : 'check'} size={15}/></span>}
            </span>
            {!locked && <span className="advent-caption">
              <span className="advent-region">{name}</span>
              <span className="advent-status">{status} · {dayBenefit(day,t)}</span>
            </span>}
          </button>
        })}
      </div>
    </div>
  </div>
}
