import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Icon } from '../art'

import '@fontsource/pixelify-sans/latin-700.css'
import { gifts, village } from './village'
import './site.css'

const SiteSupport = lazy(() => import('./Support').then(module => ({ default: module.SiteSupport })))
const help = /\/support(?:\/index\.html|\/)?$/.test(location.pathname)
const root = help ? location.pathname.replace(/support(?:\/index\.html|\/)?$/, '') : location.pathname.replace(/index\.html$/, '')
const play = root + 'play/'
const support = root + 'support/'

function Logo() {
  return <a href={root} className="logo" aria-label="Santadventure home">
    <img src={root + 'santa.svg'} alt="" width="52" height="52"/>
    <span>Sant<span>adventure</span></span>
  </a>
}

const instructions = [
  ['map','Explore the map','Move with WASD, arrow keys or the touch pad. Follow the gold marker to your next stop.'],
  ['gift','Deliver the gifts','Press E or Space, or tap a nearby cottage. Stay close while you unload, then refill at the workshop.'],
  ['hammer','Build your network','Complete orders and tasks to build a hub. Spend candy canes on upgrades and open new regions in the calendar.'],
] as const

function Present() {
  return <svg viewBox="0 0 16 16" width="32" height="32" shapeRendering="crispEdges" aria-hidden="true">
    <path fill="#511f3e" d="M1 5h14v5h-1v5H2v-5H1z"/>
    <path fill="#f54449" d="M2 6h12v3H2zm1 4h10v4H3z"/>
    <path fill="#ffbe3b" d="M7 4h2v10H7zM4 2h3v2H4zm5 0h3v2H9z"/>
    <path fill="#ffec8c" d="M7 5h1v9H7zM4 3h1v2H4zm7 0h1v2h-1z"/>
  </svg>
}

function Home() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [found, setFound] = useState<number[]>([])
  useEffect(() => village(canvas.current!, still, found), [still,found])
  function collect(i:number, button:HTMLButtonElement) {
    button.disabled=true
    const [x,y]=gifts[i]
    const dx=(.5-x)*canvas.current!.clientWidth
    const dy=(.79-y)*canvas.current!.clientHeight
    const deliver=()=>setFound(list=>[...list,i])
    if(still || !button.animate) return deliver()
    button.animate([
      {translate:'0 0'},
      {translate:dx/2+'px '+(dy/2-60)+'px'},
      {translate:dx+'px '+dy+'px',opacity:0},
    ],{duration:390,easing:'ease-in'}).onfinish=deliver
  }
  return <main className={'winter'+(still?' paused':'')}>
    <canvas aria-hidden="true" ref={canvas}/>
    <div className="title">
      <h1>Santadventure</h1>
      <p>Santa’s 25 Days of Christmas</p>
      <a href={play} className="primary"><span aria-hidden="true">▶</span> Play now</a>
    </div>
    {gifts.map(([x,y],i)=>!found.includes(i) &&
      <button key={i} className="present" style={{left:x*100+'%',top:y*100+'%'}}
        aria-label={'Collect present '+(i+1)} onClick={event=>collect(i,event.currentTarget)}><Present/></button>)}
    <div className="controls">
      <div role="status" className="score"><Present/>{found.length===3?'All gifts found!':'Gifts '+found.length+' / 3'}</div>
      <button onClick={()=>setStill(!still)} aria-label={still?'Resume animation':'Pause animation'} title={still?'Resume animation':'Pause animation'}>
        {still?'▶':<Icon name="pause" size={20}/>}</button>
    </div>
  </main>
}

function Website() {
  const guide=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    if(location.hash==='#guide') guide.current?.showModal()
  },[])
  return <>
    <header><div className="bound">
      <Logo/>
      <nav aria-label="Main">
        {help && <a href={play}>Play now</a>}
        <button onClick={()=>guide.current?.showModal()}><Icon name="book" size={19}/>How to play</button>
        {!help && <a href={support}><Icon name="gift" size={19}/>Support</a>}
      </nav>
    </div></header>
    {help ? <Suspense fallback={<main role="status">Loading support…</main>}><SiteSupport/></Suspense> : <Home/>}
    <dialog ref={guide} aria-labelledby="guide-title">
      <button aria-label="Close" onClick={()=>guide.current?.close()}><Icon name="x"/></button>
      <h2 id="guide-title">How to play</h2>
      {instructions.map(([icon,title,copy])=><section key={icon}>
        <h3><Icon name={icon}/> {title}</h3><p>{copy}</p>
      </section>)}
      <p>Outside December, finish the tutorial and choose Play the demo to visit all 25 regions.</p>
      <a className="primary" href={play}>Play now</a>
    </dialog>
    <footer><div className="bound"><a href={root}>Santadventure</a><a href={support}>Support</a><a href={root+'dashboard/'}>Owner dashboard</a></div></footer>
  </>
}

if (location.hash === '#dashboard') location.replace(root + 'dashboard/')
else createRoot(document.getElementById('root')!).render(<Website/>)
