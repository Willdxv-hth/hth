import { useEffect, useRef, useState, type CSSProperties, type Dispatch, type ReactNode } from 'react'
import { maxLevel } from './simulation/config'
import { Icon, Landscape } from './art'
import { regions } from './data/regions'
import { useI18n } from './i18n'
import {
  achievements, calendarDay, finaleStatus, regionStats, stats, transport, upgradeOptions,
  type Action, type DemoProfile, type GameSave,
} from './state/gameState'

type PanelProps = { save: GameSave; dispatch: Dispatch<Action> }

export function Modal({ title, kicker, children, onClose, wide, compact }: {
  title: string; kicker?: string; children: ReactNode; onClose: () => void; wide?: boolean; compact?: boolean;
}) {
  const { t } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.show()
    element.querySelector<HTMLButtonElement>('.modal-close')?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close.current()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = Array.from(element.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]'))
        .filter(item => item.getClientRects().length > 0 && (!item.matches('input[type="radio"]') || (item as HTMLInputElement).checked))
      const target = event.shiftKey ? focusable.at(-1) : focusable[0]
      if (target && document.activeElement === (event.shiftKey ? focusable[0] : focusable.at(-1))) {
        event.preventDefault()
        target.focus()
      }
    }
    element.addEventListener('keydown', onKey)
    return () => {
      element.removeEventListener('keydown', onKey)
      element.close()
    }
  }, [])
  return <div className={`modal-layer ${compact ? 'modal-layer-docked' : ''}`} onClick={event => {
    if (event.target === event.currentTarget) onClose()
  }}><dialog ref={dialog} className={`modal ${wide ? 'modal-wide' : ''}`} aria-label={title} aria-modal="true">
    <div className="modal-inner">
      <header className="modal-heading">
        <div>{kicker && <span className="eyebrow">{kicker}</span>}<h2>{title}</h2></div>
        <button type="button" className="square-btn modal-close" aria-label={t('Close')} onClick={onClose}><Icon name="x" /></button>
      </header>
      <div className="modal-body">{children}</div>
    </div>
  </dialog></div>
}

export function Workshop({ save, dispatch }: PanelProps) {
  const { t, format: number, noticeText } = useI18n()
  const [filter, setFilter] = useState<'all' | 'ready' | 'vehicles'>('all')
  const [purchased, setPurchased] = useState(false)
  const current = transport(save)
  const global = stats(save)
  const route = regionStats(save, save.day)
  const upgrades = upgradeOptions(save)
  const capacity = upgrades.find(o => o.key === 'capacity')!
  const crew = upgrades.find(o => o.key === 'handling')!
  const remaining = route.required - route.delivered
  // Put the two manual upgrades next to the trip and unloading comparisons.
  const choices = global.hubCount ? upgrades : [capacity, crew, ...upgrades.filter(o => o !== capacity && o !== crew)]
  const available = choices.filter(item => !item.locked && item.cost > 0 && item.cost <= save.candy)
  const visible = filter === 'ready' ? available : filter === 'vehicles'
    ? choices.filter(item => item.equipped !== undefined) : choices
  return <>
    <div className="panel-intro"><p><strong>{t(current.name)}</strong> <span className="text-dim">/</span> {t('{count} presents per load', {count:stats(save).capacity})}</p><span className="currency"><Icon name="cane"/>{number(save.candy)} {t('Candy Canes')}</span></div>
    <div className="upgrade-filters">
      <button className="btn" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('All upgrades')}</button>
      <button className="btn" aria-pressed={filter === 'ready'} onClick={() => setFilter('ready')}>{t('Ready now')} · {available.length}</button>
      <button className="btn" aria-pressed={filter === 'vehicles'} onClick={() => setFilter('vehicles')}>{t('Transport')}</button>
    </div>
    {purchased && <p className="upgrade-receipt" role="status">{noticeText(save.notice)}</p>}
    {filter === 'all' && <div className="route-advice">
      {global.hubCount > 0 ? <b>{t('Bottleneck')} · {t(global.bottleneck)}</b> : <>
        {remaining > 0 && !capacity.locked && <p>{t('Sleigh compartments')} · {t('Loads for {count} presents', {count:remaining})} · {Math.ceil(remaining / capacity.current)} → {Math.ceil(remaining / capacity.next)}</p>}
        {!crew.locked && <p>{t('Elf delivery crew')} · {t('Time for 10 presents')} · {Math.ceil(10 / crew.current)}s → {Math.ceil(10 / crew.next)}s</p>}
        <p>{t('Build delivery hub')} · {route.hubCost} {t('Candy Canes')} · {t('Elves run this route while you travel.')}</p>
      </>}
    </div>}
    {!visible.length && <p>{t('No upgrades available yet. Earn candy canes by delivering presents.')}</p>}
    <div className="upgrade-grid">
      {visible.map(option => <article key={option.key} className="upgrade-card" data-ready={available.includes(option)}>
        <header><Icon name={option.equipped !== undefined ? 'sleigh' : option.key === 'capacity' ? 'gift' : option.key === 'handling' ? 'bolt' : option.key === 'fleet' ? 'route' : 'hammer'}/><span className="eyebrow">{option.equipped ? t('Equipped') : option.equipped !== undefined ? t('Transport') : t('Level {level}', {level:option.level})}</span></header>
        <h3>{t(option.title)}</h3><p>{t(option.description)}</p>
        <p className="upgrade-benefit">{number(option.current, 2)} <Icon name="arrow" size={14}/> {number(option.next, 2)} {t(option.unit)}</p>
        <button className="btn" disabled={Boolean(option.locked || option.equipped) || save.candy < option.cost} onClick={() => {
          setPurchased(true)
          dispatch({ type: 'buy', key: option.key })
        }}>
          {option.equipped ? t('Equipped') : option.locked ? t(option.level >= maxLevel ? 'Max level' : 'Locked') :
            option.cost === 0 ? t('Equip') : save.candy < option.cost ? t('Need {count} more canes', {count: option.cost - save.candy}) : <><Icon name="cane" size={15}/>{number(option.cost)} · {t('Upgrade')}</>}
        </button>
      </article>)}
    </div>
  </>
}

const locations = [
  [9,82], [25,83], [40,84], [55,80], [77,87], [89,72],
  [74,67], [56,65], [40,67], [21,67], [10,56], [24,50],
  [42,52], [58,51], [80,49], [91,35], [71,36], [53,35],
  [32,34], [12,34], [9,15], [28,17], [47,19], [67,20], [88,14],
]

export function Network({ save, dispatch, travel }: PanelProps & { travel: (day: number) => void }) {
  const { t, format: number, regionText } = useI18n()
  const [active, setActive] = useState(save.day)
  const unlocked = calendarDay(save)
  const info = regionStats(save, active)
  const global = stats(save)
  return <>
    <div className="network-stats">
      <Metric label="Workshop" value={`${number(global.production, 1)} /s`}/>
      <Metric label="Fleet capacity" value={`${number(global.fleet, 1)} /s`}/>
      <Metric label="Active hubs" value={number(global.hubCount)}/>
      <Metric label="Actual delivery" value={`${number(global.rate, 1)} /s`}/>
    </div>
    {save.disruption && <div className="event-banner"><div><strong>{t(save.disruption.title)}</strong><p>{t(save.disruption.description)}</p></div>
      <button className="btn" disabled={save.candy < save.disruption.cost} onClick={() => dispatch({type:'resolve'})}>{t('Resolve')} · {number(save.disruption.cost)} <Icon name="cane" size={15}/></button></div>}
    <div className="network-layout">
      <div className="network-board">
        <svg viewBox="0 0 100 100" className="network-lines" preserveAspectRatio="none" aria-hidden="true">
          <path className="network-land" d="M4 94V76l9-6V57l-8-3V37l5-9V5h27v4h24v5h14V4h19v26l-7 7v14l8 5v21l-8 7v12H52v-8H26v7Z"/>
          {locations.slice(1, unlocked).map(([x,y], i) => {
            const [fromX,fromY] = locations[i]
            const activeRoute = regionStats(save, i + 2).hub > 0
            return <line className={activeRoute ? 'live-route' : ''} key={i} x1={fromX} y1={fromY} x2={x} y2={y}/>
          })}
        </svg>
        {locations.slice(1, unlocked).map(([x, y], i) => {
          const [fromX, fromY] = locations[i]
          if (!regionStats(save, i + 2).hub) return null
          return <span key={i} className="route-vehicle" aria-hidden="true" style={{
            left: `${fromX}%`, top: `${fromY}%`, '--to-x': `${x}%`, '--to-y': `${y}%`,
            animationDelay: `${-i * .77}s`,
          } as CSSProperties}>{i > 17 ? '✈' : [7,8,16].includes(i) ? '◆' : i > 2 ? '▪' : '▰'}</span>
        })}
        {locations.slice(0, unlocked).map(([x,y], i) => <button className={`network-node ${active === i + 1 ? 'selected' : ''} ${regionStats(save, i + 1).hub ? 'connected' : ''}`}
          type="button" key={i} style={{left:`${x}%`,top:`${y}%`}} title={regionText(regions[i]).name} aria-label={`${t('Day {day}', {day:i+1})}, ${regionText(regions[i]).name}`} aria-pressed={active === i + 1} onClick={() => setActive(i + 1)}>{number(i + 1)}</button>)}
        {unlocked === 0 && <p className="empty-network">{t('The first door opens on 1 December.')}</p>}
      </div>
      <div className="network-detail">
        <Landscape region={regions[active - 1]} locked={active > unlocked}/>
        <span className="eyebrow">{t('Region {day}', {day:active})}</span><h3>{regionText(regions[active - 1]).name}</h3>
        <dl>
          <div><dt>{t('Completion')}</dt><dd>{number(info.percent)}%</dd></div>
          <div><dt>{t('Delivery hub')}</dt><dd>{info.hub ? t('Level {level}', {level:info.hub}) : t('Not built')}</dd></div>
          <div><dt>{t('Route capacity')}</dt><dd>{number(info.route, 1)} /s</dd></div>
          <div><dt>{t('Actual delivery')}</dt><dd>{number(info.rate, 1)} /s</dd></div>
          <div><dt>{t('Regional stock')}</dt><dd>{number(info.stock)}</dd></div>
          <div><dt>{t('Open orders')}</dt><dd>{number(info.orders)}</dd></div>
          <div><dt>{t('Bottleneck')}</dt><dd>{t(info.bottleneck || global.bottleneck || 'None')}</dd></div>
        </dl>
        {!info.hub && active <= unlocked && <p>{!info.complete ? t('Complete the regional objective') :
          save.candy < info.hubCost ? t('Need {count} more canes', {count: info.hubCost - save.candy}) : t('Build delivery hub')}</p>}
        {!info.hub && info.complete && active <= unlocked && <button className="btn" disabled={save.candy < info.hubCost} onClick={() => dispatch({type:'buildHub',day:active})}>{t('Build hub')} · {number(info.hubCost)}</button>}
        {info.hub >= maxLevel && <p>{t('Max level')}</p>}
        {info.hub > 0 && info.hub < maxLevel && <button className="btn" disabled={save.candy < info.upgradeCost} onClick={() => dispatch({type:'upgradeHub',day:active})}>{save.candy < info.upgradeCost ? t('Need {count} more canes', {count: info.upgradeCost - save.candy}) : t('Expand')} · {number(info.upgradeCost)} <Icon name="cane" size={14}/></button>}
        <button className="btn btn-primary" disabled={active > unlocked} onClick={() => travel(active)}>{t('Travel here')} <Icon name="arrow" size={16}/></button>
      </div>
    </div>
  </>
}

export function Metric({ label, value }: { label: string; value: ReactNode }) {
  const { t } = useI18n()
  return <div className="metric"><span className="eyebrow">{t(label)}</span><strong>{value}</strong></div>
}

export function Collection({ save }: { save: GameSave }) {
  const { t, regionText, entityText } = useI18n()
  return <div className="collection-layout">
    <section><h3>{t('Collectibles')}</h3><div className="collections">
      {regions.slice(0, calendarDay(save)).map(region => {
        const reward = region.entities.find(entity => entity.kind === 'collectible')
        const found = reward && save.progress[region.day]?.collectibles.includes(reward.id)
        return <div key={region.day} className="collection-row"><span className={found ? 'gold' : 'text-dim'}><Icon name={found ? 'star' : 'lock'}/></span>
          <div><strong>{found ? entityText(reward).name : regionText(region).name}</strong><p>{found ? entityText(reward).description : regionText(region).collectibleHint}</p></div></div>
      })}
    </div></section>
    <section><h3>{t('Achievements')}</h3><div className="collections">
      {achievements(save).map(item => <div className="collection-row" key={item.id}><span className={item.earned ? 'gold' : 'text-dim'}><Icon name={item.earned ? 'check' : 'star'}/></span><div><strong>{t(item.title)}</strong><p>{t(item.description)}</p></div></div>)}
    </div></section>
  </div>
}

export function Demo({ save, dispatch, start }: PanelProps & { start: (profile?: DemoProfile) => void }) {
  const { t, locale } = useI18n()
  const dateFormat = new Intl.DateTimeFormat(locale, {day:'numeric', month:'long', timeZone:'UTC'})
  return <>
    <p className="section-copy">{t('Demonstration adventures use a separate save. Open every door immediately or simulate a December date.')}</p>
    <div className="demo-grid">
      {([
        ['early', 'Early Game', 'Days 1–3 · Manual deliveries and your first hub'],
        ['handover', 'Elf takeover', 'Day 1 · Put Snowdrop Cottage on an automatic route'],
        ['mid', 'Mid Game', 'Days 10–15 · A growing distribution network'],
        ['late', 'Late Game', 'Days 20–25 · Advanced transportation'],
        ['finale', 'Finale', 'Day 25 · A network ready for Christmas'],
      ] as const).map(([id, title, description]) => <button className="demo-choice" key={id} onClick={() => start(id)}><Icon name={id === 'finale' ? 'star' : 'sleigh'}/><strong>{t(title)}</strong><span>{t(description)}</span></button>)}
    </div>
    {save.mode === 'demo' && <div className="demo-controls">
      <label>{t('Simulated date')} <select value={save.simulatedDay ?? ''} onChange={event => dispatch({ type: 'setDay', day: event.target.value ? Number(event.target.value) : null })}>
        <option value="">{t('All doors open')}</option>{regions.map(region => <option value={region.day} key={region.day}>{dateFormat.format(Date.UTC(2026, 11, region.day))}</option>)}
      </select></label>
      <button className="btn" disabled={Boolean(save.disruption)} onClick={() => dispatch({ type: 'triggerDisruption' })}>{t('Trigger disruption')}</button>
    </div>}
  </>
}

export function Finale({ save, dispatch }: PanelProps) {
  const { t, format: number, regionText } = useI18n()
  const final = finaleStatus(save)
  const global = stats(save)
  return <>
    <div className="network-stats">
      <Metric label="Production" value={`${number(global.production, 1)} /s`}/><Metric label="Transport" value={`${number(global.fleet, 1)} /s`}/>
      <Metric label="Active hubs" value={global.hubCount}/><Metric label="Still to deliver" value={number(Math.max(0, final.target - final.delivered))}/>
    </div>
    <div className="finale-progress"><span>{t('Christmas delivery')}</span><strong>{number(final.percent)}%</strong><progress aria-label={t('Christmas delivery')} max={Math.max(1, final.target)} value={final.delivered}/></div>
    <div className="finale-regions" aria-label={t('Regional completion')}>
      {regions.map(region => <span key={region.day} title={regionText(region).name} className={regionStats(save, region.day).complete ? 'done' : ''}>{number(region.day)}</span>)}
    </div>
    {final.complete ? <p>{t('Christmas is complete. The routes stay open for further exploration.')}</p> : final.launched ? <p>{t('The Christmas Express is in flight. Your hubs are delivering the final orders.')}</p> : <>
      {!final.ready && <p>{t('Remaining requirements · {regions} regions and {hubs} delivery hubs', {regions:final.missingRegions, hubs:final.missingHubs})}</p>}
      <button className="btn btn-primary" disabled={!final.ready} onClick={() => dispatch({ type: 'launch' })}>{t('Launch Christmas Express')} <Icon name="star"/></button>
    </>}
  </>
}

export function Report({ save }: { save: GameSave }) {
  const { t, format: number } = useI18n()
  const global = stats(save)
  return <>
    <div className="cutscene" aria-label={t("Santa's sleigh flies over the illuminated villages")}>
      <Landscape region={regions[24]}/><span className="cutscene-moon" /><div className="flying-sleigh"><Icon name="sleigh" size={59}/></div>
    </div>
    <div className="network-stats report-stats">
      <Metric label="Presents delivered" value={number(save.delivered)}/><Metric label="Regions completed" value={global.completed}/>
      <Metric label="Infrastructure built" value={global.hubCount}/><Metric label="Peak delivery /s" value={number(save.bestRate, 1)}/>
      <Metric label="Collectibles" value={global.collectibles}/><Metric label="Achievements" value={achievements(save).filter(item => item.earned).length}/>
      <Metric label="Playtime" value={`${Math.floor(save.playtime / 60)}m ${Math.floor(save.playtime % 60)}s`}/>
    </div>
  </>
}
