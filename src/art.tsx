import type { ReactNode } from 'react'
import type { Region } from './data/regions'

export type IconName = 'tree' | 'map' | 'calendar' | 'hammer' | 'route' | 'pause' | 'gift' | 'cane' | 'sleigh' | 'bolt' | 'pin' | 'star' | 'compass' | 'arrow' | 'keys' | 'x' | 'check' | 'lock' | 'book' | 'volume' | 'snow' | 'home' | 'settings' | 'fullscreen' | 'shrink'

const designs: Record<IconName, ReactNode> = {
  tree: <><path d="M12 2 7 8h2l-5 6h3l-4 5h18l-4-5h3l-5-6h2L12 2Z"/><path d="M12 19v3M9 13h.01m5 3h.01m-2-8h.01"/></>,
  map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="1"/><path d="M3 10h18M7 3v4m10-4v4M7 14h2m3 0h2m3 0h1M7 17h2m3 0h2"/></>,
  hammer: <><path d="m14 4 6 6-3 3-2-2L6 21l-3-3 10-9-2-2 3-3Zm1 0 2-2 5 5-2 2"/></>,
  route: <><circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h9a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h9"/></>,
  pause: <><path d="M9 5H6v14h3zm9 0h-3v14h3z"/></>,
  gift: <><path d="M4 11h16v10H4zM2 7h20v4H2zm10 0v14m0-14H8a2 2 0 0 1 0-4c3 0 4 4 4 4Zm0 0h4a2 2 0 0 0 0-4c-3 0-4 4-4 4Z"/></>,
  cane: <><path d="M7 12V8a5 5 0 0 1 10 0v13h-4V8a1 1 0 1 0-2 0v4H7Zm6 1 4-2m-4 6 4-2M8 5l3 2"/></>,
  sleigh: <><path d="M2 18h17l3-3M5 18v-3m12 3v-3M3 8h4l2 5h8l2-5h3m-18 0v7h13l3-7M9 9V5h6v4"/></>,
  bolt: <path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>,
  pin: <><path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 0 1 14 0Z"/><circle cx="12" cy="9" r="2"/></>,
  star: <path d="m12 2 2.8 6.8 7.2.6-5.5 4.7 1.7 7.2-6.2-3.8-6.2 3.8 1.7-7.2L2 9.4l7.2-.6L12 2Z"/>,
  compass: <><circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6 6-2Z"/></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  keys: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h1m4 0h1m4 0h1M6 13h1m4 0h1m4 0h1m-8 3h6"/></>,
  x: <path d="m6 6 12 12M18 6 6 18"/>,
  check: <path d="m4 12 5 5 11-11"/>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="1"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></>,
  book: <><path d="M12 5v15m0-15C8 2 3 3 3 3v16s5-1 9 1c4-2 9-1 9-1V3s-5-1-9 2Z"/></>,
  volume: <><path d="M3 9v6h4l5 4V5L7 9H3Zm13-1c2 2 2 6 0 8m3-11c4 4 4 10 0 14"/></>,
  snow: <path d="M12 2v20M3 7l18 10m0-10L3 17m4-14 5 4 5-4m-10 18 5-4 5 4M3 11l5-1-1-5m14 8-5 1 1 5M3 13l5 1-1 5m14-8-5-1 1-5"/>,
  home: <><path d="m2 11 10-8 10 8M5 10v11h14V10m-9 11v-7h4v7"/></>,
  settings: <><path d="M10 2h4l.6 3 2 .9 2.6-1.5 2 3.4-2.3 2v4.4l2.3 2-2 3.4-2.6-1.5-2 .9-.6 3h-4l-.6-3-2-.9-2.6 1.5-2-3.4 2.3-2V9.8l-2.3-2 2-3.4 2.6 1.5 2-.9Z"/><circle cx="12" cy="12" r="3.3"/></>,
  fullscreen: <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>,
  shrink: <path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>,
}

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">{designs[name]}</svg>
}

export function Badge() {
  return <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48" shapeRendering="crispEdges">
  <path fill="#532e37" d="M3 7h7v4h2v3h2v7H1v-8h2v-2h2V9H3z"/>
  <path fill="#bb693c" d="M4 7h5v3H5zM4 12h6v2h2v6H2v-6h2z"/>
  <path fill="#efab55" d="M4 12h4v2H5v4H2v-4h2z"/>
  <path fill="#ffda85" d="M5 10h5v2H5z"/>
  <path fill="#201f35" d="M11 19h4v4h-4zm6 0h3v2h2v2h-5z"/>
  <path fill="#612c3d" d="M10 5h11v9h1v4h-2v3H10v-3H8v-5h2z"/>
  <path fill="#c43846" d="M10 5h2V3h2V2h6v2h1v3H10zm1 8h8v7h-8z"/>
  <path fill="#ed5a50" d="M12 4h2V2h4v2h-3v1h-3zM9 13h4v3H9z"/>
  <path fill="#292c3d" d="M12 17h8v2h-8zm-3 0h3v2H9z"/>
  <path fill="#ffda85" d="M16 17h2v2h-2z"/>
  <path fill="#edaa83" d="M12 7h9v4h-9z"/>
  <path fill="#42283a" d="M14 8h1v2h-1zm5 0h1v2h-1z"/>
  <path fill="#d47861" d="M16 10h2v2h-2z"/>
  <path fill="#dacabb" d="M10 6h11v2H10zm1 4h2v2h8v2h-2v1h-5v-1h-3zM9 16h4v1H9z"/>
  <path fill="#fff5db" d="M7 4h4v4H7zm4 2h11v2H11zm2 5h3v1h2v-1h4v2h-3v1h-4v-1h-2zm7 5h2v1h-2z"/>
</svg>
}

const landmarks: Record<string, string> = {
  workshop: 'M-8 5h6v-3h6v3h6v9h-18zM-5 1h3v-5h3v5zm3 7v4h3V8zm6 0v4h3V8z',
  cottage: 'M-7 6h3V3h3V0h3v3h3v3h3v8H-7zm6 2v6h3V8z',
  forest: 'M-7 3h3V0h2v3h2v4h3v4h-5v3h-2v-3h-5V7h2zm15 2h2v3h2v3h2v3H4v-3h2V8h2z',
  bridge: 'M-11 7h4V5H7v2h4v3h-3v4H5v-4H-5v4h-3v-4h-3z',
  train: 'M-11 5h8v3h6V4h2v4h4v3h3v3h-23zm4 6v2h4v-2zm10 0v2h4v-2z',
  bakery: 'M-8 4h16v3h2v3H-10V7h2zm1 7h14v3H-7zm6-11h4v3h-4z',
  reindeer: 'M-10 7h11V4h3V1h2v3h1V0h2v5h3v3H7v3H4v3H1v-3h-5v3h-3v-3h-3z',
  fjord: 'M-13 12h4V8h4V4h4V0h5v4h3v4h3v4h4v2h-12v-2h-4v2h-11z',
  ship: 'M-11 9h23l-3 5H-7zm7-5h5v4h-5zm6 2h8v2H2zm-5-5h3v2h-3z',
  mountain: 'M-12 14h2v-3h3V8h3V4h3V0h4v4h3v4h3v3h3v3z',
  lantern: 'M-2 0h4v3h-4zm-3 4h10v8h-10zm2 2v4h6V6zm-4 7h14v2H-7z',
  market: 'M-10 5h5V2H5v3h5v3h-3v6H4v-5h-8v5h-3V8h-3z',
  radar: 'M-9 2h3v3h4v3h5v3h-6V8h-3V5h-3zm9 3h3V2h3v3H3v3H0zm-2 7h5v2h-5z',
  gear: 'M-3 0h6v3h4v3h3v4H7v3H3v3h-6v-3h-4v-3h-3V6h3V3h4zm0 6v4h6V6z',
  sun: 'M-3 0h6v3h4v7H3v3h-6v-3h-4V3h4zm-10 14h8v2h-8zm19 0h8v2H6z',
  island: 'M-10 13h5v-2H8v2h5v2h-23zM1 10V5h-5V3h3V1h6v2h4v2H4v5z',
  city: 'M-12 7h6v7h-6zm8-5h7v12h-7zm9 3h7v9H5z',
  storm: 'M-10 4h4V1h10v3h5v4h-19zm12 5h5l-4 3h2l-7 5 2-4h-2z',
  aurora: 'M-12 3h7v2h4v2h5V5h8v2H5v2H-1V7h-5V5h-6zm2 11h4v-3h4v3h5v-2h5v2h4v2h-22z',
  airship: 'M-12 5h4V3h16v2h4v4H8v2H-8V9h-4zm9 7h7v3h-7z',
  hideout: 'M-11 14V8h4V5h3V2h8v3h3v3h4v6H4v-3H-4v3z',
  crystal: 'M-7 6h2V3h2V0h5v3h2v3h2v5H4v3h-7v-3h-4zm-5 4h3v5h-3zm21-3h3v8H9z',
  command: 'M-11 9h5V5h4V1h4v4h4v4h5v5h-22zm9-2v4h4V7z',
  star: 'M-2 0h4v4h2v2h4v4H4v2H2v4h-4v-4h-2v-2h-4V6h4V4h2z',
}

export function Landscape({ region, locked = false }: { region: Region; locked?: boolean }) {
  const c = region.colors
  const day = region.day
  const heights = [12, 17, 10, 19, 16]
  const watery = [8, 9, 17, 21].includes(day)
  const urban = [6, 12, 15, 18, 23, 24].includes(day)
  const snowy = region.climate === 'snow' || region.terrain === 'ice'
  return <svg className="landscape" viewBox="0 0 80 44" preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges" aria-hidden="true">
    <rect width="80" height="44" fill={locked ? '#20352f' : c.sky}/>
    <rect x={8 + day * 3 % 63} y="7" width="5" height="5" fill={locked ? '#62796a' : '#ffe5ab'}/>
    {[0, 1, 2, 3, 4, 5, 6].map(i => <rect key={i} x={(i * 13 + day * 7) % 79} y={(i * 9 + day) % 23 + 3} width={i % 3 ? 1 : 2} height="1" fill={locked ? '#456156' : '#fdf1cb'} opacity=".65"/>)}
    <path fill={locked ? '#294538' : c.tree} d={`M0 27h8v-5h7v-5h6v-4h7v5h5v5h8v-4h7v-5h5v-4h5v5h5v5h7v5h10v19H0z`}/>
    <path fill={locked ? '#335344' : c.ground} d="M0 32h12v-4h17v3h16v-4h24v4h11v13H0z"/>
    {watery && <path fill={locked ? '#26483f' : c.water} d="M55 31h25v13H27v-4h10v-3h10v-3h8z"/>}
    {urban ? heights.map((h, i) => <g key={i}>
      <rect x={9 + i * 13} y={33 - h} width={i % 2 ? 10 : 8} height={h + 4} fill={locked ? '#254237' : i % 2 ? c.roof : c.wall}/>
      <path d={`M${11 + i * 13} ${37 - h}h2v3h-2zm0 6h2v3h-2z`} fill={locked ? '#416152' : '#ffdb84'}/>
    </g>) : <>
      <path d={`M${22 + day % 9} 29h4v-4h4v-4h9v4h4v4h4v3h-25z`} fill={locked ? '#244338' : c.roof}/>
      <rect x={26 + day % 9} y="32" width="17" height="8" fill={locked ? '#39574a' : c.wall}/>
      <rect x={29 + day % 9} y="34" width="3" height="3" fill={locked ? '#4a6958' : '#ffdc80'}/>
      <rect x={37 + day % 9} y="34" width="3" height="6" fill={locked ? '#304c40' : '#824839'}/>
      {snowy && <path d={`M${26 + day % 9} 28v-3h4v-4h9v4h3v3h-5v-3h-6v3z`} fill={locked ? '#496557' : '#f6f0dc'}/>}
      {[8, 57, 68].map((x, i) => <path key={x} fill={locked ? '#214135' : c.tree} d={`M${x} ${24 + i % 2 * 5}h3v4h2v4h2v4h-6v3h-3v-3h-6v-4h2v-4h2v-4z`}/>)}
    </>}
    <path d={landmarks[region.motif]} transform={`translate(${urban ? 59 : 53} ${urban ? 20 : 24})`} fillRule="evenodd" fill={locked ? '#1e382e' : '#ba815b'}/>
    <path d="M0 43h19v-1h31v1h30v1H0z" fill={locked ? '#1c392e' : c.path}/>
  </svg>
}

export function CounterIcon({ name }: { name: 'gift' | 'cane' | 'sleigh' | 'bolt' }) {
  return <svg viewBox="0 0 16 16" width="26" height="26" shapeRendering="crispEdges" aria-hidden="true">
    {name === 'gift' && <>
      <path fill="#f54449" d="M1 6h14v3H1zm1 4h12v5H2z"/>
      <path fill="#ff9479" d="M1 6h14v1H1zm1 4h2v4H2z"/>
      <path fill="#ffda75" d="M7 4h2v11H7zM4 2h3v2H4zm5 0h3v2H9zM4 4h1v2H4zm7 0h1v2h-1z"/>
    </>}
    {name === 'cane' && <>
      <path fill="#fff4d9" d="M4 1h6v1h2v2h1v4h-3V5H9V4H6v1H5v10H2V4h1V2h1z"/>
      <path fill="#f64c57" d="M2 6h3v2H2zm0 4h3v2H2zm0 4h3v1H2zM5 1h2v3H5zm5 2h2v2h-2z"/>
    </>}
    {name === 'sleigh' && <>
      <path fill="#ffce6c" d="M1 13h12v-1h2v2h-2v1H1zm3-3h2v3H4zm6 0h2v3h-2zM5 2h4v2H5zM4 5h6v4H4z"/>
      <path fill="#f74853" d="M1 5h3v3h8V6h3v3h-2v2H3V9H2V7H1z"/>
      <path fill="#ffb58a" d="M1 5h3v1H1zm3 3h8v1H4z"/>
    </>}
    {name === 'bolt' && <>
      <path fill="#ffbd50" d="M8 1h5v2h-2v2H9v2h4v1h-2v2H9v2H7v2H5v1H3v-2h2v-3h1V9H3V7h2V5h1V3h2z"/>
      <path fill="#fff5ad" d="M8 1h3v1H8zm-2 3h2v2H6zM4 7h5v1H4z"/>
    </>}
  </svg>
}
