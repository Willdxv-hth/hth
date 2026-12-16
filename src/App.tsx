import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Badge, Icon, type IconName } from './art'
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
  calendarDay, gameReducer, getProgress, newSave, regionStats, stats,
  type Action, type DemoProfile, type GameSave, type Mode,
} from './state/gameState'
import { exportSave, importSave, loadSave, loadSettings, storeSave, storeSettings, type Settings } from './state/saveManager'

type Panel = 'calendar' | 'workshop' | 'network' | 'mission' | 'journal' | 'pause' | 'settings' | 'help' | 'demo' | 'finale' | 'report' | 'reset'
const menuTabs: { id: Panel; label: string; icon: IconName }[] = [
  { id:'calendar', label:'Advent calendar', icon:'calendar' },
  { id:'workshop', label:'Workshop', icon:'hammer' },
  { id:'network', label:'Delivery network', icon:'route' },
]

const panelNames: Record<Panel, string> = {
  calendar: 'Advent Calendar', workshop: 'Upgrade Workshop', network: 'Global Delivery Network',
  mission: 'Mission', journal: 'Collection Book', pause: 'Adventure Paused', settings: 'Accessibility',
  help: 'How to Play', demo: 'Hackathon Demo', finale: 'Christmas Dispatch', report: 'Christmas Delivered!', reset: 'Start a New Adventure?',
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
  const { t, format, locale, language, regionText, entityText, noticeText } = useI18n()
  const frame = useRef<HTMLDivElement>(null)
  const display = useFullscreen(frame)
  const [initial] = useState(initialSession)
  const [save, setSave] = useState(initial.save)
  const [settings, setSettings] = useState(loadSettings)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [menu, setMenu] = useState(false)
  const [entity, setEntity] = useState<Entity | null>(null)
  const [nearby, setNearby] = useState<Entity | null>(null)
  const [direction, setDirection] = useState<Direction | null>(null)
  const [interactToken, setInteractToken] = useState(0)
  const [banner, setBanner] = useState(initial.note)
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
  const regional = regionStats(save, save.day)
  const liveStats = useLiveStats({
    day: save.day, mode: save.mode, delivered: save.delivered, rate: save.rate,
    completed_regions: global.completed, hubs: global.hubCount, language,
    activity: menu ? 'menu' : paused || panel !== null || entity !== null ? 'paused' : 'playing',
  }, save, worldEpoch)
  const titleRegion = regions[0]
  const cue = useGameAudio(settings.music, settings.sfx, menu ? 0 : region.note, panel === 'pause')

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
    const persist = () => storeSave(latest.current)
    const timer = window.setInterval(persist, 6000)
    const onHidden = () => { if (document.hidden) persist() }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('pagehide', persist)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', persist)
    }
  }, [])

  useEffect(() => {
      if (!storeSave(latest.current)) setBanner('Browser storage is unavailable. Export your save from Settings.')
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

  const onMove = useCallback((x: number, y: number) => dispatch({ type:'move', x, y }), [dispatch])
  const interact = useCallback((target: Entity) => {
    if (target.kind === 'delivery') dispatch({ type:'interact', id:target.id })
    setDirection(null)
    setEntity(target)
    cue('select')
  }, [dispatch, cue])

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
    dispatch({type:'travel', day})
    setNearby(null)
    setBanner('')
    play()
    cue('open')
  }

  function activate(next: GameSave, note = '') {
    storeSave(latest.current)
    storeSave(next)
    try { localStorage.setItem('santa-active-mode', next.mode) } catch { /* The current session can still be played. */ }
    setSave(next)
    setSeenReport(next.finale.complete)
    setNearby(null)
    setWorldEpoch(value => value + 1)
    setBanner(note)
    play()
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
  const hud = [
    { icon:'gift', label:'Presents', value:format(save.cargo), detail:` / ${format(global.capacity)}`, tone:'red' },
    { icon:'cane', label:'Candy Canes', value:format(save.candy), tone:'red' },
    { icon:'sleigh', label:'Total Delivered', value:format(save.delivered), tone:'green' },
    { icon:'bolt', label:'Delivery Rate', value:format(save.rate, 1), detail:' /s', tone:'gold' },
  ] as const
  const missionTitle = region.day === 1 ? t('The First Delivery') : regionCopy.name
  const feedback = banner || save.notice
  const showingPanel = Boolean(panel || entity)
  const accessibility = display.fullscreen ? 'Exit full screen' : 'Full screen'

  const mission = <>
    <section className="quest-card">
      <header><Icon name="star" size={19}/>{t('Regional objective')}</header>
      <div className="quest-body">
        <h3>{missionTitle}</h3>
        <p>{regionCopy.objective}</p>
        <div className="objective-progress"><span>{t(region.day === 25 ? 'Regional orders' : 'Presents delivered')}</span><strong>{format(regional.delivered)} / {format(regional.required)}</strong></div>
        <progress aria-label={t('Regional presents delivered')} max={Math.max(1, regional.required)} value={regional.delivered}/>
        {region.day === 25 && <button className="btn btn-primary" onClick={() => open('finale')}>{t('Christmas Dispatch')} <Icon name="star" size={16}/></button>}
        {save.finale.complete && <button className="btn" onClick={() => open('report')}>{t('Completion report')}</button>}
        {regional.complete && !regional.hub && <button className="btn btn-primary" onClick={() => apply({type:'buildHub',day:save.day})} disabled={save.candy < regional.hubCost}>
          {t('Build delivery hub')} · {format(regional.hubCost)} <Icon name="cane" size={14}/></button>}
        {regional.hub > 0 && <div className="hub-state"><Icon name="route" size={14}/> {t('Hub Lv. {level}', {level:format(regional.hub)})} · {format(regional.rate, 1)} /s</div>}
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
    <main ref={frame} className={`cabinet ${display.expanded ? 'cabinet-expanded' : ''}`} aria-label={t('Game display')}>
      <header className="cabinet-head" inert={showingPanel || undefined}>
        <button type="button" className="brand" onClick={showMenu} aria-label={t('Game menu')}>
          <Badge/><span><strong>{t('Santa’s 25 Days')}</strong><small>{t('The Great Delivery Adventure')}</small></span>
        </button>
        <div className="cabinet-tools">
          <button className="frame-key" aria-label={t('Accessibility')} title={t('Accessibility')} onClick={() => open('settings')}><Icon name="accessibility" size={18}/></button>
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
            {hud.map(item => <div className="hud-stat" key={item.label}>
              <Icon name={item.icon} size={19}/><div><span className="eyebrow">{t(item.label)}</span><span className="hud-value">{item.value}{'detail' in item && <small>{item.detail}</small>}</span></div>
            </div>)}
          </div>
        </div>

        <div className="map-window">
          <div className="world-layer" inert={showingPanel || undefined}>
            {menu ? <>
              <World key="title" region={titleRegion} title reducedMotion={settings.reducedMotion}/>
              <div className="title-screen">
                <section className="title-card">
                  <Badge/><h2>{t('Santa’s 25 Days of Christmas')}</h2>
                  <div className="title-options">
                    <button className="btn btn-primary" onClick={play}>{t('Continue Adventure')} <Icon name="arrow"/></button>
                    <button className="btn" onClick={() => open('reset')}>{t('New Adventure')}</button>
                    <button className="btn" onClick={() => open('calendar')}>{t('Advent Calendar')}</button>
                    <button className="btn" onClick={() => open('demo')}>{t('Hackathon Demo')}</button>
                    <button className="btn" onClick={() => open('settings')}>{t('Accessibility')}</button>
                    <button className="btn" onClick={() => open('help')}>{t('How to Play')}</button>
                  </div>
                </section>
              </div>
            </> : <>
              <World key={`${save.mode}-${save.day}-${worldEpoch}`} region={region} position={save.position}
                onMove={onMove} onInteract={interact} onNearby={setNearby} direction={direction} interactToken={interactToken}
                paused={paused || showingPanel || timeLocked} reducedMotion={settings.reducedMotion} gateOpen={regional.questDone} completedEntityIds={completedIds}/>
              {!timeLocked && <>
                <button className="mission-ticket" onClick={() => open('mission')} aria-label={t('View mission')}>
                  <span className="mission-head"><Icon name="star" size={15}/><span>{t('Mission')}</span><Icon name="arrow" size={13}/></span>
                  <strong>{missionTitle}</strong>
                  <span className="mission-meter"><progress aria-label={t('Regional presents delivered')} max={Math.max(1, regional.required)} value={regional.delivered}/><small>{format(regional.delivered)}/{format(regional.required)}</small></span>
                </button>
                <div className="mini-frame"><Minimap region={region} position={save.position}/><span>{t('Region map')}</span></div>
              </>}
              {timeLocked && <div className="sealed-overlay"><Icon name="lock" size={30}/><h2>{t('The workshop opens on 1 December')}</h2><button className="btn btn-primary" onClick={() => open('demo')}>{t('Play the demo')}</button></div>}
              {!timeLocked && nearby && !save.pending && <button className="map-interact" onClick={() => setInteractToken(token => token + 1)}><kbd>E</kbd> {entityText(nearby).name}</button>}
              {!timeLocked && save.pending && <span className="map-interact pending"><Icon name="gift" size={15}/>{t('Delivery in progress')}</span>}
              {!timeLocked && <div className="touch-controls" aria-label={t('Touch controls')}>
                <div className="dpad">
                  {(['up','left','down','right'] as const).map((name, index) => <button type="button" key={name} className={`dpad-${name}`} aria-label={t(`Move ${name}`)}
                    onPointerDown={event => dpadStart(event, name)} onPointerUp={() => setDirection(null)} onPointerCancel={() => setDirection(null)}
                    onLostPointerCapture={() => setDirection(null)}>{['▲','◀','▼','▶'][index]}</button>)}
                </div>
                <button type="button" className="touch-interact" aria-label={t('Interact')} onClick={() => setInteractToken(token => token + 1)}><kbd>E</kbd> {t('Interact')}</button>
              </div>}
            </>}
          </div>

          {entity && <Modal compact title={entityText(entity).name} kicker={entity.kind === 'mentor' ? t('A local guide') : regionCopy.name} onClose={() => setEntity(null)}>
            <EntityDetails entity={entity} save={save} apply={apply} close={() => setEntity(null)} open={open}/>
          </Modal>}

          {panel && <Modal key={panel} title={t(panelNames[panel])}
            wide={['calendar','workshop','network','journal','mission','finale','report','settings'].includes(panel)} onClose={() => setPanel(null)}>
            {panel === 'calendar' && <AdventCalendar save={save} travel={travel} reducedMotion={settings.reducedMotion} clock={calendarClock}/>}
            {panel === 'workshop' && <Workshop save={save} dispatch={apply}/>}
            {panel === 'network' && <Network save={save} dispatch={apply} travel={travel}/>}
            {panel === 'mission' && <div className="mission-layout">{mission}</div>}
            {panel === 'journal' && <Collection save={save}/>}
            {panel === 'finale' && <Finale save={save} dispatch={apply}/>}
            {panel === 'report' && <Report save={save}/>}
            {panel === 'demo' && <>
              <Demo save={save} dispatch={apply} start={(profile?: DemoProfile) => activate(newSave('demo',profile))}/>
              <div className="panel-buttons"><button className="btn" onClick={() => switchMode('authentic')}>{t('Authentic Adventure')}</button><button className="btn" onClick={() => switchMode('demo')}>{t('Continue Demo')}</button></div>
            </>}
            {panel === 'settings' && <AccessibilityPanel settings={settings} change={changeSettings} download={download} upload={upload}
              fullscreen={display.fullscreen} toggleFullscreen={() => void display.toggle()}
              liveStats={liveStats.configured ? { sharing: liveStats.sharing, change: liveStats.changeSharing } : undefined}/>}
            {panel === 'pause' && <div className="menu-options">
              <button className="btn btn-primary" onClick={play}>{t('Resume Adventure')}</button>
              <button className="btn" onClick={() => open('settings')}>{t('Accessibility')}</button>
              <button className="btn" onClick={() => open('help')}>{t('How to Play')}</button>
              <button className="btn" onClick={showMenu}>{t('Main Menu')}</button>
            </div>}
            {panel === 'reset' && <><p className="section-copy">{t('Starting a new Authentic Adventure replaces your current Authentic save.')}</p><button className="btn btn-primary" onClick={() => activate(newSave('authentic'))}>{t('Start New Adventure')}</button></>}
            {panel === 'help' && <Help/>}
          </Modal>}
        </div>

        <div className="dispatch-note">
          <span className="dispatch-label"><Icon name={save.disruption ? 'bolt' : 'snow'} size={15}/>{t('Dispatch')}</span>
          <p role="status">{feedback ? noticeText(feedback) : t('Explore nearby paths to find your next delivery.')}</p>
          {save.disruption && <button className="dispatch-alert" onClick={() => open('network')} aria-label={t('Open delivery network')}><Icon name="bolt" size={17}/></button>}
          {banner && <button className="text-btn" onClick={() => setBanner('')} aria-label={t('Dismiss message')}><Icon name="x" size={15}/></button>}
        </div>
      </div>

      <nav className="cabinet-nav" aria-label={t('Adventure navigation')} inert={showingPanel || undefined}>
        {menuTabs.map(tab => <button key={tab.id} aria-label={t(tab.label)} aria-pressed={panel === tab.id} onClick={() => open(tab.id)}><Icon name={tab.icon}/><span>{t(tab.label)}</span></button>)}
        <button aria-label={t('Collection Book')} aria-pressed={panel === 'journal'} onClick={() => open('journal')}><Icon name="book"/><span>{t('Collection Book')}</span></button>
        <button aria-label={t('How to Play')} aria-pressed={panel === 'help'} onClick={() => open('help')}><Icon name="keys"/><span>{t('Controls')}</span></button>
        <button className="date-badge" onClick={() => open('demo')} aria-label={t('Open demonstration options')}>
          <i className="date-light"/><span>{t(save.mode === 'demo' ? 'Hackathon Demo' : 'Advent Mode')}</span>
        </button>
      </nav>
    </main>
  </div>
}

function EntityDetails({ entity, save, apply, close, open }: {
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
    <div className="dialog-stats"><strong>{t('{count} outstanding', {count:Math.max(0, remaining)})}</strong><span>{t('{count} in your sleigh', {count:save.cargo})}</span></div>
    <button className="btn btn-primary" disabled={remaining <= 0 || save.cargo <= 0} onClick={() => { apply({type:'deliver',id:entity.id}); close() }}>
      <Icon name={remaining <= 0 ? 'check' : 'gift'}/>{remaining <= 0 ? t('Delivery complete') : save.cargo <= 0 ? t('Sleigh empty') : t('Deliver {count} presents', {count:Math.min(remaining, save.cargo)})}
    </button>
  </>
  else if (entity.kind === 'workshop') actions = <div className="panel-buttons">
    <button className="btn btn-primary" disabled={save.cargo >= global.capacity || save.stock <= 0} onClick={() => apply({type:'refill'})}><Icon name="gift"/> {t('Refill sleigh')}</button>
    <button className="btn" onClick={() => open('workshop')}>{t('Open upgrades')}</button>
  </div>
  else if (entity.kind === 'hub') actions = <div className="panel-buttons">
    {info.hub > 0 ? <>
      <button className="btn btn-primary" disabled={save.cargo >= global.capacity || (save.stock <= 0 && info.stock <= 0)} onClick={() => apply({type:'refill'})}>{t('Refill sleigh')}</button>
      <button className="btn" disabled={save.candy < info.upgradeCost} onClick={() => apply({type:'upgradeHub', day:save.day})}>{t('Expand')} · {number(info.upgradeCost)} <Icon name="cane" size={14}/></button>
    </> : <button className="btn btn-primary" disabled={!info.complete || save.candy < info.hubCost} onClick={() => apply({type:'buildHub',day:save.day})}>{info.complete ? `${t('Build hub')} · ${number(info.hubCost)}` : t('Complete the regional objective')}</button>}
  </div>
  else if (entity.kind === 'quest' || entity.kind === 'collectible') actions = <button className="btn btn-primary" disabled={claimed} onClick={() => { apply({type:'interact',id:entity.id}); close() }}>
    <Icon name={claimed ? 'check' : 'star'}/>{t(claimed ? 'Already completed' : entity.kind === 'quest' ? 'Complete task' : 'Collect')}
  </button>
  else actions = <button className="btn btn-primary" onClick={close}>{t('Got it')} <Icon name="check"/></button>
  return <div className="entity-details"><p>{entityText(entity).description}</p>{entity.kind === 'workshop' && <div className="dialog-stats"><strong>{t('{count} / {capacity} loaded', {count:save.cargo, capacity:global.capacity})}</strong><span>{t('{count} in workshop storage', {count:save.stock})}</span></div>}{actions}</div>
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
