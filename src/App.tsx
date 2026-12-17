import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { FinishSky, useFinish } from './site/FinishSky'
import { Bernard } from './Bernard'
import { CottageRoute, CrookedTree } from './FirstRoute'
import { dayBenefit } from './state/dayGuide'
import { maxLevel } from './simulation/config'
import { objective, tutorial } from './state/guide'
import { generation, resetKey, resetGameplay, needsTutorial, finishTutorial } from './state/saveManager'
import { Badge, CounterIcon, Icon, type IconName } from './art'
import { AccessibilityPanel } from './AccessibilityPanel'
import { AdventCalendar } from './AdventCalendar'
import { regions, type Entity } from './data/regions'
import { Minimap, World, type Direction } from './game/World'
import { useGameAudio } from './gameAudio'
import { useI18n } from './i18n'
import { useFullscreen } from './useFullscreen'
import { useLiveStats } from './analytics/useLiveStats'
import {
  Collection, Demo, Finale, Modal, Network, Report, Workshop,
} from './Panels'
import {
  calendarDay, finaleStatus, gameReducer, getProgress, newSave, regionStats, stats, upgradeOptions,
  type Action, type DemoProfile, type GameSave, type Mode,
} from './state/gameState'
import { exportSave, importSave, loadSave, loadSettings, storeSave, storeSettings, type Settings } from './state/saveManager'

type Panel = 'calendar' | 'workshop' | 'network' | 'mission' | 'journal' | 'pause' | 'settings' | 'help' | 'demo' | 'finale' | 'report' | 'reset'
const menuTabs: { id: Panel; label: string; icon: IconName }[] = [
  { id:'calendar', label:'Advent calendar', icon:'calendar' },
  { id:'workshop', label:'Upgrades', icon:'hammer' },
  { id:'network', label:'Delivery network', icon:'route' },
]

const panelNames: Record<Panel, string> = {
  calendar: 'Advent Calendar', workshop: 'Upgrade Workshop', network: 'Global Delivery Network',
  mission: 'Mission', journal: 'Collection Book', pause: 'Adventure Paused', settings: 'Settings',
  help: 'How to Play', demo: 'Hackathon Demo', finale: 'Christmas Dispatch', report: 'Christmas Delivered!', reset: 'Reset Game?',
}

function initialSession() {
  const fallback = newSave('authentic')
  try {
    const mode = localStorage.getItem('santa-active-mode') === 'demo' ? 'demo' : 'authentic'
    const loaded = loadSave(mode)
    return {
      save: loaded.save ?? (mode === 'authentic' ? fallback : newSave('demo')),
      note: loaded.recovered ? loaded.save ? 'Recovered the last valid backup save.' : 'The save could not be recovered. Import a backup from Settings.' :
        loaded.offlineDelivered > 0 ? `Your delivery network delivered ${loaded.offlineDelivered} presents while you were away.` : '',
    }
  } catch {
    return { save: fallback, note: 'Browser storage is unavailable. Export a save to keep your progress.' }
  }
}

export function App() {
  const [session, setSession] = useState(() => ({ practice: needsTutorial(), epoch: generation(), warning: '' }))
  const resume = useRef<GameSave | null>(null)
  useEffect(() => {
    const sync = () => {
      if (session.epoch !== generation()) {
        resume.current = null
        setSession({ practice: true, epoch: generation(), warning: '' })
      }
    }
    const changed = (event: StorageEvent) => { if (event.key === resetKey) sync() }
    window.addEventListener('storage', changed)
    window.addEventListener('pageshow', sync)
    return () => {
      window.removeEventListener('storage', changed)
      window.removeEventListener('pageshow', sync)
    }
  }, [session.epoch])

  return <Adventure key={String(session.epoch) + session.practice} {...session} resume={resume.current}
    replay={save => {
      resume.current = save
      setSession({ ...session, practice: true })
    }}
    finish={complete => {
      if (generation() !== session.epoch) return
      const ok = finishTutorial(session.epoch, complete)
      setSession({ ...session, practice: false, warning: ok ? '' : 'Could not save tutorial progress.' })
    }}
    reset={() => {
      if (!resetGameplay()) return false
      resume.current = null
      setSession({ practice: true, epoch: generation(), warning: '' })
      return true
    }}/>
}

function Adventure({ practice, epoch, warning, resume, replay, finish, reset }: {
  practice: boolean; epoch: string | null; warning: string; resume: GameSave | null
  replay: (save: GameSave) => void; finish: (complete: boolean) => void; reset: () => boolean
}) {
  const [lesson, setLesson] = useState({ moved: false, greeted: false })
  const [resetFailed, setResetFailed] = useState(false)
  const { t, format, locale, language, regionText, entityText, noticeText } = useI18n()
  const frame = useRef<HTMLDivElement>(null)
  const display = useFullscreen(frame)
  const [initial] = useState(() => {
    if (!practice) return resume ? { save: resume, note: '' } : initialSession()
    // A short practice unload uses the regular timer without changing either saved adventure.
    const save = newSave('demo')
    save.upgrades.handling = 1
    return { save, note: '' }
  })
  const [save, setSave] = useState(initial.save)
  const [settings, setSettings] = useState(loadSettings)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [menu, setMenu] = useState(false)
  const [entity, setEntity] = useState<Entity | null>(null)
  const [nearby, setNearby] = useState<Entity | null>(null)
  const [direction, setDirection] = useState<Direction | null>(null)
  const [interactToken, setInteractToken] = useState(0)
  const [banner, setBanner] = useState(warning || initial.note)
  const [calendarClock, setCalendarClock] = useState(() => new Date())
  const [worldEpoch, setWorldEpoch] = useState(0)
  const [seenReport, setSeenReport] = useState(initial.save.finale.complete)
  const latest = useRef(save)
  latest.current = save
  const region = regions[save.day - 1] ?? regions[0]
  const regionCopy = regionText(region)
  const adventDate = new Intl.DateTimeFormat(locale, { day:'numeric', month:'short', timeZone:'UTC' }).format(Date.UTC(2026, 11, region.day))
  const timeLocked = calendarDay(save, calendarClock) === 0
  const paused = menu || panel === 'pause' || panel === 'settings' || panel === 'reset'
  const progress = getProgress(save, save.day)
  const global = stats(save)
  const finishShow = useFinish()
  const ready = practice ? 0 : upgradeOptions(save).filter(option =>
    !option.locked && option.cost > 0 && option.cost <= save.candy).length
  const regional = regionStats(save, save.day)
  const liveStats = useLiveStats({
    day: save.day, mode: save.mode, delivered: save.delivered, rate: save.rate,
    completed_regions: global.completed, hubs: global.hubCount, language,
    activity: menu ? 'menu' : paused || panel !== null || entity !== null ? 'paused' : 'playing',
  }, save, worldEpoch, practice)
  const goal = practice ? tutorial(save, lesson, count => t('Deliver {count} at Snowdrop Cottage', {count})) : objective(save, item => entityText(item).name, calendarClock)
  const target = goal.target
  const [arrival, setArrival] = useState(practice)
  const [receipt, setReceipt] = useState(false)
  const previousOrder = useRef(save.pending)
  const requiredTask = save.day >= 3 && save.day < 25
  const titleRegion = regions[0]
  const cue = useGameAudio(settings.music, settings.sfx, menu ? 0 : region.note, paused,
    entity?.kind === 'mentor' ? entity.name : undefined)

  // Only announce a fulfilled order. Leaving a doorstep also clears pending.
  useEffect(() => {
    const order = previousOrder.current
    previousOrder.current = save.pending
    if (!order || save.pending || order.day !== save.day) return
    const stop = region.entities.find(item => item.id === order.id)
    if (!stop || progress.delivered[order.id] !== stop.demand) return
    setReceipt(true)
    cue('quest')
  }, [save.pending, save.day, region, progress.delivered, cue])
  useEffect(() => {
    if (!receipt) return
    const timer = window.setTimeout(() => setReceipt(false), 1550)
    return () => window.clearTimeout(timer)
  }, [receipt])
  useEffect(() => {
    if (!practice || target || panel || entity || menu) return
    function complete(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.repeat || (event.target as HTMLElement).closest('button,a')) return
      event.preventDefault()
      finish(true)
    }
    window.addEventListener('keydown', complete)
    return () => window.removeEventListener('keydown', complete)
  }, [practice, target, panel, entity, menu, finish])

  const dispatch = useCallback((action: Action) => {
    setSave(current => gameReducer(current, action))
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setCalendarClock(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!timeLocked && !progress.visited) dispatch({ type:'travel', day:save.day })
  }, [dispatch, timeLocked, progress.visited, save.day])

  useEffect(() => {
    if (paused || timeLocked) return
    let last = performance.now()
    const tick = () => {
      const now = performance.now()
      dispatch({ type:'tick', seconds:(now - last) / 1000 })
      last = now
    }
    const handle = window.setInterval(tick, 1000)
    return () => window.clearInterval(handle)
  }, [dispatch, paused, timeLocked])

  useEffect(() => {
    if (practice) return
    const persist = () => { if (generation() === epoch) storeSave(latest.current) }
    const timer = window.setInterval(persist, 6000)
    const onHidden = () => { if (document.hidden) persist() }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('pagehide', persist)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', persist)
    }
  }, [practice, epoch])

  useEffect(() => {
      if (!practice && generation() === epoch && !storeSave(latest.current)) setBanner('Browser storage is unavailable. Export your save from Settings.')
  }, [save.mode, save.day, save.candy, save.delivered, save.upgrades, save.finale.complete, save.simulatedDay])

  useEffect(() => {
    if (!save.finale.complete || seenReport) return
    setSeenReport(true)
    setEntity(null)
    setPanel('report')
    cue('finale')
  }, [save.finale.complete, seenReport, cue])

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === 'Escape' && !entity && !panel && !menu && !display.fullscreen) setPanel('pause')
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [entity, panel, menu, display.fullscreen])

  const onMove = useCallback((x: number, y: number) => {
    dispatch({ type:'move', x, y })
    if (practice) setLesson(prev => prev.moved ? prev : { ...prev, moved: true })
  }, [dispatch, practice])
  // A final tap can land just after the timer finishes the order. Keep the receipt visible.
  const recentStop = useRef({ id: '', until: 0 })
  useEffect(() => {
    const order = save.pending
    if (order) return () => { recentStop.current = { id: order.id, until: performance.now() + 500 } }
  }, [save.pending?.id])
  const interact = useCallback((target: Entity) => {
    if (save.pending) {
      dispatch({ type:'assist' })
      return
    }
    if (target.id === recentStop.current.id && performance.now() < recentStop.current.until &&
      progress.delivered[target.id] === target.demand) return
    if (practice && (!lesson.moved || (target.kind !== 'mentor' && target.id !== goal.target?.id))) return
    setReceipt(false)
    if (practice && target.kind === 'delivery') {
      dispatch({ type:'deliver', id:target.id })
      cue('deliver')
      return
    }
    if (practice && target.kind === 'workshop') {
      dispatch({ type:'refill' })
      cue('purchase')
      return
    }
    if (practice && !lesson.greeted && target.kind === 'mentor') setLesson(prev => ({ ...prev, greeted: true }))
    if (target.kind === 'delivery') dispatch({ type:'interact', id:target.id })
    setDirection(null)
    lastControl.current = map.current
    setEntity(target)
    if (target.kind !== 'mentor') cue('select')
  }, [dispatch, cue, practice, goal.target, lesson.greeted, lesson.moved, save.pending, progress.delivered])

  function play() {
    setMenu(false)
    setPanel(null)
    setEntity(null)
  }

  function showMenu() {
    setDirection(null)
    setMenu(true)
    setPanel(null)
    setEntity(null)
  }

  function open(id: Panel) {
    setDirection(null)
    setEntity(null)
    setPanel(id)
    cue(id === 'calendar' ? 'open' : 'select')
  }

  function travel(day: number) {
    if (day > calendarDay(save)) return
    setArrival(false)
    dispatch({type:'travel', day})
    setNearby(null)
    setBanner('')
    play()
    cue('open')
  }

  function activate(next: GameSave, note = '') {
    if (practice || generation() !== epoch) return
    storeSave(latest.current)
    storeSave(next)
    try { localStorage.setItem('santa-active-mode', next.mode) } catch { /* The current session can still be played. */ }
    setArrival(next.mode === 'demo' && next.day === 1 && !next.delivered)
    setSave(next)
    setSeenReport(next.finale.complete)
    setNearby(null)
    setWorldEpoch(value => value + 1)
    setBanner(note)
    play()
    if (next.day === 25 && !next.finale.complete) setPanel('finale')
  }

  function switchMode(mode: Mode) {
    if (mode === save.mode) {
      play()
      return
    }
    const loaded = loadSave(mode)
    activate(loaded.save ?? newSave(mode), loaded.offlineDelivered ? `Delivered ${loaded.offlineDelivered} presents while you were away.` : '')
  }

  function changeSettings(next: Settings) {
    setSettings(next)
    if (!storeSettings(next)) setBanner('This browser could not save your settings.')
  }

  function download() {
    const url = URL.createObjectURL(new Blob([exportSave(save)], {type:'application/json'}))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `santa-${save.mode}-adventure.json`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 2500)
  }

  async function upload(file: File) {
    try {
      activate(importSave(await file.text()), 'Save imported successfully.')
      cue('quest')
    } catch {
      setBanner('This file is not a valid Santa adventure save. Your current progress is safe.')
      setPanel(null)
    }
  }

  function apply(action: Action) {
    dispatch(action)
    if (action.type === 'deliver' || action.type === 'refill') setBanner('')
    if (action.type === 'deliver') cue('deliver')
    else if (['buy', 'upgradeHub', 'buildHub', 'resolve'].includes(action.type)) cue('purchase')
    else if (action.type === 'interact' || action.type === 'launch') cue('quest')
    if (action.type === 'setDay') {
      setNearby(null)
      setWorldEpoch(value => value + 1)
    }
  }

  function dpadStart(event: PointerEvent<HTMLButtonElement>, next: Direction) {
    event.currentTarget.setPointerCapture(event.pointerId)
    setDirection(next)
  }

  const objectives = region.entities.filter(item => item.kind === 'delivery')
  const completedIds = [
    ...objectives.filter(item => (progress.delivered[item.id] ?? 0) >= (item.demand ?? 0)).map(item => item.id),
    ...progress.quests, ...progress.collectibles, ...(regional.hub ? ['hub'] : []),
  ]
  const map = useRef<HTMLDivElement>(null)
  const flight = save.day === 25 ? finaleStatus(save) : null
  const missionPanel = practice ? 'help' : flight ? flight.complete ? 'report' : 'finale' : 'mission'
  const missionLabel = practice ? 'Tutorial help' : flight ? panelNames[missionPanel] : 'View mission'
  const meter = flight ?? { delivered: regional.delivered, target: regional.required }
  const compact = new Intl.NumberFormat(locale, { notation:'compact', maximumFractionDigits:1 })
  const count = (n: number, precision = 0) => n >= 1000 ? compact.format(n) : format(n, precision)
  const hud = [
    { icon:'gift', label:'Presents', exact:format(save.cargo), value:count(save.cargo), detail:` / ${count(global.capacity)}`, tone:'red' },
    { icon:'cane', label:'Candy Canes', exact:format(save.candy), value:count(save.candy), tone:'red' },
    { icon:'sleigh', label:'Total Delivered', exact:format(save.delivered), value:count(save.delivered), tone:'green' },
    { icon:'bolt', label:'Delivery Rate', exact:format(save.rate, 1), value:count(save.rate, 1), detail:' /s', tone:'gold' },
  ] as const
  const missionTitle = region.day === 1 ? t('The First Delivery') : regionCopy.name
  const firstReward = !practice && save.day === 1 && !regional.hub && !save.pending &&
    objectives.some(item => progress.delivered[item.id] === item.demand && regional.delivered === item.demand) && !save.upgrades.capacity
  const atTarget = target && nearby?.id === target.id
  const action = target?.kind === 'mentor' ? 'Talk to Bernard' : target?.kind === 'delivery' ? 'Deliver presents'
    : target?.kind === 'workshop' ? 'Refill sleigh' : 'Fix the crooked tree'
  const prompt = save.pending ? t('Help unload') + ' · ' + save.pending.remaining
    : receipt ? '✓ ' + t('Delivery complete') : !practice ? ''
    : !target ? 'Enter · ' + t('Finish Tutorial') : !lesson.moved ? t('Move with WASD, arrows or D-pad')
    : atTarget ? 'E · ' + t(action) : t(goal.text, goal.values)
  const feedback = practice ? (!target ? 'Finish orders to build automatic hubs. Upgrade in Workshop and travel via Calendar.'
    : !lesson.moved ? 'Day 1 · Bernard needs help with 25 presents. Earn candy canes for upgrades. This run is practice.'
    : save.pending ? 'Stay nearby. Press E, Space or tap to help unload.' : receipt ? save.notice : 'Follow the gold marker.') : banner || save.notice
  const showingPanel = Boolean(panel || entity)
  // Remember the trigger before React makes the cabinet controls inert.
  const lastControl = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!showingPanel && lastControl.current?.isConnected) {
      lastControl.current.focus({ preventScroll: true })
    }
  }, [showingPanel])
  const accessibility = display.fullscreen ? 'Exit full screen' : 'Full screen'

  const mission = <>
    <section className="quest-card">
      <header><Icon name="star" size={19}/>{t('Regional objective')}</header>
      <div className="quest-body">
        <h3>{missionTitle}</h3>
        {save.day === 1 && regional.complete && <CottageRoute save={save}/>}
        {regional.complete && !regional.hub && <button className="btn btn-primary" onClick={() => apply({type:'buildHub',day:save.day})} disabled={save.candy < regional.hubCost}>
          {t('Build delivery hub')} · {format(regional.hubCost)} <Icon name="cane" size={14}/></button>}
        {regional.hub > 0 && <div className="hub-state"><Icon name="route" size={14}/> {t('Hub Lv. {level}', {level:format(regional.hub)})} · {format(regional.rate, 1)} /s</div>}
        {!regional.complete && <p>{regionCopy.objective}</p>}
        {!regional.complete && <p><b>{t('On completion')}</b> · {dayBenefit(save.day, t)}</p>}
        {regional.hub === 0 && <p>{t('Finish orders to build automatic hubs. Upgrade in Workshop and travel via Calendar.')}</p>}
        <p>{t('Gold ! marks a required task. Violet stars are optional. Refill under the big gift.')}</p>
        <p><b>{t('Next Objective')}</b> · {t(goal.text, goal.values)}</p>
        {region.entities.filter(e => e.kind === 'quest' || e.kind === 'collectible').map(e =>
          <p key={e.id}>{t(e.kind === 'quest' && region.day >= 3 && region.day < 25 ? 'Required task' : 'Optional')} · {entityText(e).name} {completedIds.includes(e.id) && '✓'}</p>)}
        {!regional.hub && !regional.complete && <p>{t('Hub locked · finish the regional objective.')}</p>}
        <div className="objective-progress"><span>{t(region.day === 25 ? 'Regional orders' : 'Presents delivered')}</span><strong>{format(regional.delivered)} / {format(regional.required)}</strong></div>
        <progress aria-label={t('Regional presents delivered')} max={Math.max(1, regional.required)} value={regional.delivered}/>
        {region.day === 25 && <button className="btn btn-primary" onClick={() => open('finale')}>{t('Christmas Dispatch')} <Icon name="star" size={16}/></button>}
        {save.finale.complete && <button className="btn" onClick={() => open('report')}>{t('Completion report')}</button>}
      </div>
    </section>
    <section className="stops-card">
      <header><Icon name="pin" size={18}/><h3>{t('Delivery Stops')}</h3><span>{format(regional.discovered.length)}/{format(objectives.length)}</span></header>
      <ul>{objectives.map(item => {
        const found = regional.discovered.includes(item.id)
        const delivered = progress.delivered[item.id] ?? 0
        const done = delivered >= (item.demand ?? 0)
        return <li key={item.id} className={found ? 'discovered' : ''}>
          <span className="stop-icon"><Icon name={done ? 'check' : found ? 'home' : 'lock'} size={15}/></span>
          <span>{found ? entityText(item).name : t('Undiscovered stop')}{found && <small>{format(delivered)} / {format(item.demand ?? 0)} {t('presents')}</small>}</span>
        </li>
      })}</ul>
    </section>
  </>

  return <div className={`adventure ${settings.highContrast ? 'high-contrast' : ''} ${settings.reducedMotion ? 'reduced-motion' : ''}`}>
    <main ref={frame} onFocusCapture={event => {
      if (!showingPanel) lastControl.current = event.target
    }} className={`cabinet ${display.expanded ? 'cabinet-expanded' : ''}`} aria-label={t('Game display')}>
      <header className="cabinet-head" inert={showingPanel || undefined}>
        <a className="brand" href="https://santadventure.org/" aria-label={t('Exit to website')}>
          <Badge/><span><strong>Santadventure</strong><small>{t('Santa’s 25 Days of Christmas')}</small></span>
        </a>
        <div className="cabinet-tools">
          <button className="frame-key reset-key" onClick={() => open('reset')}>{t('Reset Game')}</button>
          <button className="frame-key settings-key" aria-label={t('Settings')} title={t('Settings')} onClick={() => open('settings')}><Icon name="settings" size={18}/><span>{t('Settings')}</span></button>
          <button type="button" className="frame-key" aria-label={t(accessibility)} title={t(accessibility)} aria-pressed={display.fullscreen} onClick={() => void display.toggle()}>
            <Icon name={display.fullscreen ? 'shrink' : 'fullscreen'} size={18}/>
          </button>
          <button className="frame-key" aria-label={t('Pause')} title={t('Pause')} onClick={() => open('pause')}><Icon name="pause" size={17}/></button>
        </div>
      </header>

      <div className="play-box">
        <div className="screen-readout">
          <div className="region-readout">
            <span className="day-line"><i/>{t('Day {day}', {day:format(region.day)})} · {adventDate}</span>
            <h1>{regionCopy.name}</h1>
          </div>
          <div className="hud" aria-label={t('Delivery statistics')}>
            {hud.map(item => <div className="hud-stat" key={item.label} title={item.exact + (item.icon === 'gift' ? ' / ' + format(global.capacity) : '')}>
              <CounterIcon name={item.icon}/><div><span className="eyebrow">{t(item.label)}</span><span className="hud-value">{item.value}{'detail' in item && <small>{item.detail}</small>}</span></div>
            </div>)}
          </div>
        </div>

        <div className="map-window">
          <div ref={map} tabIndex={-1} className={menu || timeLocked ? 'world-layer' : 'world-layer playing'} inert={showingPanel || undefined}>
            {menu ? <>
              <World key="title" region={titleRegion} title reducedMotion={settings.reducedMotion}/>
              <div className="title-screen">
                <section className="title-card">
                  <Badge/><h2>{t('Santa’s 25 Days of Christmas')}</h2>
                  <div className="title-options">
                    <button className="btn btn-primary" onClick={play}>{t('Continue Adventure')} <Icon name="arrow"/></button>
                    {!import.meta.env.VITE_OFFLINE_BUILD && <a className="btn" href="../">{t('Exit to website')}</a>}
                    <button className="btn" onClick={() => open('calendar')}>{t('Advent Calendar')}</button>
                    <button className="btn" onClick={() => open('demo')}>{t('Hackathon Demo')}</button>
                    <button className="btn" onClick={() => open('settings')}>{t('Settings')}</button>
                    <button className="btn" onClick={() => open('help')}>{t('How to Play')}</button>
                  </div>
                </section>
              </div>
            </> : <>
              <World key={`${save.mode}-${save.day}-${worldEpoch}`} region={region} position={save.position} intro={arrival} prompt={prompt}
                onMove={onMove} onInteract={interact} onNearby={setNearby} direction={direction} interactToken={interactToken}
                paused={paused || showingPanel || timeLocked} reducedMotion={settings.reducedMotion} gateOpen={regional.questDone} completedEntityIds={completedIds} target={target}/>
              {!timeLocked && <>
                <button className="mission-ticket" onClick={() => open(missionPanel)} aria-label={t(missionLabel)}>
                  <span className="mission-head"><Icon name="star" size={15}/><span>{practice ? t('Day {day}',{day:1})+' · '+t('Tutorial') : t(flight ? 'Christmas Dispatch' : 'Regional objective')}</span><Icon name="arrow" size={13}/></span>
                  {!practice && <span className="goal-summary">{flight ? t('Christmas delivery') : regionCopy.objective}</span>}
                  {!practice && <span className="next-label">{t('Next Objective')}</span>}
                  <strong aria-live="polite">{t(goal.text, goal.values)}</strong>
                  {!practice && <span className="mission-meter"><progress aria-label={t(flight ? 'Christmas delivery' : 'Regional presents delivered')} max={Math.max(1, meter.target)} value={meter.delivered}/><small>{format(meter.delivered)}/{format(meter.target)}</small></span>}
                </button>
                <div className="mini-frame"><Minimap target={target} region={region} position={save.position}/><span>{t('Region map')}</span></div>
              </>}
              {timeLocked && <div className="sealed-overlay"><Icon name="lock" size={30}/><h2>{t('The workshop opens on 1 December')}</h2><button className="btn btn-primary" onClick={() => open('demo')}>{t('Play the demo')}</button></div>}
              {!timeLocked && nearby && (!practice || nearby.kind === 'mentor' || target?.id === nearby.id) && !save.pending && <button className="map-interact" onClick={() => setInteractToken(token => token + 1)}><kbd>E</kbd> {entityText(nearby).name}</button>}
              {!timeLocked && save.pending && <button className="map-interact" onClick={() => dispatch({type:'assist'})}><kbd>E</kbd> {t('Help unload')} · {save.pending.remaining}</button>}
              {!timeLocked && <div className="touch-controls" aria-label={t('Touch controls')}>
                <div className="dpad">
                  {(['up','left','down','right'] as const).map((name, index) => <button type="button" key={name} className={`dpad-${name}`} aria-label={t(`Move ${name}`)}
                    onPointerDown={event => dpadStart(event, name)} onPointerUp={() => setDirection(null)} onPointerCancel={() => setDirection(null)}
                    onLostPointerCapture={() => setDirection(null)}>{['▲','◀','▼','▶'][index]}</button>)}
                </div>
                <button type="button" className="touch-interact" aria-label={t('Interact')} data-nearby={nearby?.id} onClick={() => setInteractToken(token => token + 1)}><kbd>E</kbd> {save.pending ? t('Help unload') + ' · ' + save.pending.remaining : nearby && (!practice || target?.id === nearby.id || nearby.kind === 'mentor') ? entityText(nearby).name : t('Interact')}</button>
              </div>}
            </>}
          </div>

          {finishShow.active && !showingPanel && !menu && !timeLocked && <>
            <FinishSky start={finishShow.start} still={settings.reducedMotion} compact/>
            <div role="status" className="finish-note">{t('Thank you!')} · Hack the Halls 2026</div>
          </>}
          {entity && <Modal compact title={entityText(entity).name} kicker={entity.kind === 'quest' && !practice ? t(requiredTask ? 'Required task' : 'Optional') : entity.kind === 'mentor' ? t('A local guide') : regionCopy.name} onClose={() => setEntity(null)}>
            {entity.kind === 'mentor' && save.day === 1
              ? <Bernard reduced={settings.reducedMotion} close={() => setEntity(null)}/>
              : <EntityDetails entity={entity} save={save} apply={action => {
              apply(action)
              if (action.type === 'refill') setEntity(null)
            }} practice={practice} close={() => setEntity(null)} open={open}/>}
          </Modal>}

          {panel && <Modal key={panel} title={t(panelNames[panel])}
            wide={['calendar','workshop','network','journal','mission','finale','report','settings'].includes(panel)} onClose={() => setPanel(null)}>
            {panel === 'calendar' && <AdventCalendar save={save} travel={travel} reducedMotion={settings.reducedMotion} clock={calendarClock} onDoorOpen={() => cue('open')}/>}
            {panel === 'workshop' && <Workshop save={save} dispatch={apply}/>}
            {panel === 'network' && <Network save={save} dispatch={apply} travel={travel}/>}
            {panel === 'mission' && <div className="mission-layout">{mission}</div>}
            {panel === 'journal' && <Collection save={save}/>}
            {panel === 'finale' && <Finale save={save} dispatch={apply}/>}
            {panel === 'report' && <Report save={save}/>}
            {panel === 'demo' && <>
              <Demo save={save} dispatch={apply} start={(profile?: DemoProfile) => {
                activate(newSave('demo',profile))
                if (profile === 'handover') setPanel('mission')
              }}/>
              <div className="panel-buttons"><button className="btn" onClick={() => switchMode('authentic')}>{t('Authentic Adventure')}</button><button className="btn" onClick={() => switchMode('demo')}>{t('Continue Demo')}</button></div>
            </>}
            {panel === 'settings' && <AccessibilityPanel settings={settings} change={changeSettings} download={practice ? undefined : download} upload={practice ? undefined : upload}
              fullscreen={display.fullscreen} toggleFullscreen={() => void display.toggle()}
              liveStats={liveStats.configured ? { sharing: liveStats.sharing, change: liveStats.changeSharing } : undefined}/>}
            {panel === 'pause' && <div className="menu-options">
              <button className="btn btn-primary" onClick={play}>{t('Resume Adventure')}</button>
              <button className="btn" onClick={() => open('settings')}>{t('Settings')}</button>
              <button className="btn" onClick={() => open('help')}>{t('How to Play')}</button>
              {!import.meta.env.VITE_OFFLINE_BUILD && <a className="btn" href="../">{t('Exit to website')}</a>}
              {!import.meta.env.VITE_OFFLINE_BUILD && <a className="btn" href="../support/">{t('Support')}</a>}
              {!practice && <button className="btn" onClick={showMenu}>{t('Main Menu')}</button>}
            </div>}
            {panel === 'reset' && <>
              <p className="section-copy">{t('Permanently erase Authentic and Demo progress, backups and tutorial on this device? Settings and exported files stay. This cannot be undone.')}</p>
              {resetFailed && <p role="alert">Storage unavailable. Could not confirm erasure. Check browser permissions.</p>}
              <div className="panel-buttons"><button className="btn" onClick={play}>{t('Cancel')}</button>
                <button className="btn btn-primary" onClick={() => setResetFailed(!reset())}>{t('Erase all gameplay')}</button></div>
            </>}
            {panel === 'help' && <>
              {!practice && <button className="btn btn-primary" onClick={() => {
                if (generation() !== epoch) return
                storeSave(save)
                replay(save)
              }}>{t('Replay Tutorial')}</button>}
              <Help/>
            </>}
          </Modal>}
        </div>

        <div className="dispatch-note" inert={showingPanel || undefined}>
          <span className="dispatch-label"><Icon name={save.disruption ? 'bolt' : 'snow'} size={15}/>{t('Dispatch')}</span>
          <p role="status">{feedback ? feedback === save.notice ? noticeText(feedback) : t(feedback) : t('Explore nearby paths to find your next delivery.')}</p>
          {firstReward && <button className="reward-choice" onClick={() => open('workshop')}>{t('Compare upgrades')} →</button>}
          {save.disruption && <button className="dispatch-alert"  onClick={() => open('network')} aria-label={t('Open delivery network')}><Icon name="bolt" size={17}/></button>}
          {!practice && feedback && <button className="text-btn" onClick={() => banner ? setBanner('') : dispatch({type:'dismiss'})} aria-label={t('Dismiss message')}><Icon name="x" size={15}/></button>}
        </div>
      </div>

      <nav className="cabinet-nav" aria-label={t('Adventure navigation')} inert={showingPanel || undefined}>
        {practice ? <>
          <button onClick={() => open('help')}>{t('Controls')}</button>
          <button className="date-badge" onClick={() => finish(!target)}>{t(target ? 'Skip Tutorial' : 'Finish Tutorial')}</button>
        </> : <>
        <button onClick={() => open('help')} title={t('How to Play')}><Icon name="keys"/>{t('Tutorial')}</button>
        {menuTabs.map(tab => <button key={tab.id} className={tab.id === 'workshop' ? 'upgrade-tab' : undefined}
          aria-label={t(tab.label)} aria-pressed={panel === tab.id} onClick={() => open(tab.id)}>
          <Icon name={tab.icon}/><span>{t(tab.label)}</span>
          {tab.id === 'workshop' && ready > 0 && <b title={t('Available')}>{ready}</b>}
        </button>)}
        <button aria-label={t('Collection Book')} aria-pressed={panel === 'journal'} onClick={() => open('journal')}><Icon name="book"/><span>{t('Collection Book')}</span></button>
        <button className="date-badge" onClick={() => open('demo')} aria-label={t('Open demonstration options')}>
          <i className="date-light"/><span>{t(save.mode === 'demo' ? 'Hackathon Demo' : 'Advent Mode')}</span>
        </button>
        </>}
      </nav>
    </main>
  </div>
}

function EntityDetails({ entity, save, apply, close, open, practice }: {
  practice: boolean
  entity: Entity; save: GameSave; apply: (action: Action) => void; close: () => void; open: (panel: Panel) => void;
}) {
  const { t, format: number, entityText } = useI18n()
  const progress = getProgress(save, save.day)
  const info = regionStats(save, save.day)
  const global = stats(save)
  const remaining = (entity.demand ?? 0) - (progress.delivered[entity.id] ?? 0)
  const claimed = progress.quests.includes(entity.id) || progress.collectibles.includes(entity.id)
  let actions: ReactNode
  if (entity.kind === 'delivery') actions = <>
    {save.day === 1 && entity.id === 'delivery-1' && remaining <= 0 && <CottageRoute save={save}/>}
    {remaining > 0 && <p>{t('Stay nearby. Press E, Space or tap to help unload.')}</p>}
    <div className="dialog-stats"><strong>{t('{count} outstanding', {count:Math.max(0, remaining)})}</strong><span>{t('{count} in your sleigh', {count:save.cargo})}</span></div>
    <button className="btn btn-primary" disabled={remaining <= 0 || save.cargo <= 0} onClick={() => { apply({type:'deliver',id:entity.id}); close() }}>
      <Icon name={remaining <= 0 ? 'check' : 'gift'}/>{remaining <= 0 ? t('Delivery complete') : save.cargo <= 0 ? t('Sleigh empty') : t('Deliver {count} presents', {count:Math.min(remaining, save.cargo)})}
    </button>
  </>
  else if (entity.kind === 'workshop') actions = <div className="panel-buttons">
    <button className="btn btn-primary" disabled={save.cargo >= global.capacity || save.stock <= 0} onClick={() => apply({type:'refill'})}><Icon name="gift"/> {t('Refill sleigh')}{save.cargo >= global.capacity ? ' · ' + t('Full') : !save.stock ? ' · ' + t('Wait for stock') : ''}</button>
    {!practice && save.day === 1 && !info.hub && <p>{t('Sleigh compartments save trips. An elf crew saves time at each door.')}</p>}
    {!practice && <button className="btn" onClick={() => open('workshop')}>{t('Open upgrades')}</button>}
  </div>
  else if (entity.kind === 'hub') actions = <div className="panel-buttons">
    {info.hub > 0 ? <>
      <button className="btn btn-primary" disabled={save.cargo >= global.capacity || (save.stock <= 0 && info.stock <= 0)} onClick={() => apply({type:'refill'})}>{t('Refill sleigh')}</button>
      {info.hub >= maxLevel ? <span>{t('Max level')}</span> : <button className="btn" disabled={save.candy < info.upgradeCost} onClick={() => apply({type:'upgradeHub', day:save.day})}>{save.candy < info.upgradeCost ? t('Need {count} more canes', {count: info.upgradeCost - save.candy}) : t('Expand')} · {number(info.upgradeCost)} <Icon name="cane" size={14}/></button>}
    </> : <button className="btn btn-primary" disabled={!info.complete || save.candy < info.hubCost} onClick={() => apply({type:'buildHub',day:save.day})}>{info.complete && save.candy < info.hubCost ? t('Need {count} more canes', {count: info.hubCost - save.candy}) : info.complete ? `${t('Build hub')} · ${number(info.hubCost)}` : t('Complete the regional objective')}</button>}
  </div>
  else if (entity.kind === 'quest' && save.day === 1 && !claimed) actions = <CrookedTree finish={() => { apply({type:'interact',id:entity.id}); close() }}/>
  else if (entity.kind === 'quest' || entity.kind === 'collectible') actions = <button className="btn btn-primary" disabled={claimed} onClick={() => { apply({type:'interact',id:entity.id}); close() }}>
    <Icon name={claimed ? 'check' : 'star'}/>{t(claimed ? 'Already completed' : entity.kind === 'quest' ? 'Complete task' : 'Collect')}
  </button>
  else actions = <button className="btn btn-primary" onClick={close}>{t('Got it')} <Icon name="check"/></button>
  return <div className="entity-details"><p>{entity.kind === 'delivery' && remaining <= 0 ? t('Delivery complete') : entityText(entity).description}</p>{entity.kind === 'workshop' && <div className="dialog-stats"><strong>{t('{count} / {capacity} loaded', {count:save.cargo, capacity:global.capacity})}</strong><span>{t('{count} in workshop storage', {count:save.stock})}</span></div>}{actions}</div>
}

function Help() {
  const { t } = useI18n()
  return <div className="help-content">
    <p>{t('W A S D or ↑ ↓ ← → moves Santa. Press E or Space beside a person or landmark to interact. You can also tap a nearby object or use the touchscreen controls.')}</p>
    <ol>
      {[
        'Discover cottages, choose Deliver presents and wait nearby for the delivery to finish.',
        'Refill at the workshop when your sack is empty. Talk to the local guide to learn the regional task.',
        'Complete regional orders and tasks, then build a hub to serve further orders automatically.',
        'Use the delivery network to spot bottlenecks and the workshop to upgrade the limiting capacity.',
        'Open another door in the Advent Calendar when you are ready to travel.',
      ].map(instruction => <li key={instruction}>{t(instruction)}</li>)}
    </ol>
  </div>
}
