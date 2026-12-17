import { CookieBar } from '../CookieBar'
import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Icon } from '../art'

import '@fontsource/pixelify-sans/latin-700.css'
import './finish.css'
import { hackathon, ends } from './event'
import { village } from './village'
import './site.css'

const SiteSupport = lazy(() => import('./Support').then(module => ({ default: module.SiteSupport })))
const help = /\/support(?:\/index\.html|\/)?$/.test(location.pathname)
const root = help ? location.pathname.replace(/support(?:\/index\.html|\/)?$/, '') : location.pathname.replace(/index\.html$/, '')
const play = root + 'play/'
const support = root + 'support/'

function Logo() {
  return <a href="https://santadventure.org/" className="logo" aria-label="Santadventure home">
    <img src={root + 'santa.svg'} alt="" width="52" height="52"/>
    <span>Sant<span>adventure</span></span>
  </a>
}

const instructions = [
  ['map','Explore the map','Move with WASD, arrow keys or the touch pad. Follow the gold marker to your next stop.'],
  ['gift','Deliver the gifts','Press E or Space, or tap a nearby cottage. Stay close while you unload, then refill at the workshop.'],
  ['hammer','Build your network','Complete orders and tasks to build a hub. Spend candy canes on upgrades and open new regions in the calendar.'],
] as const

function Home() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [now, setNow] = useState(Date.now)
  const cinema = useRef<HTMLDialogElement>(null)
  const film = useRef<HTMLVideoElement>(null)
  const [watching, setWatching] = useState(false)
  function showFilm(automatic = false) {
    const video = film.current!
    cinema.current!.showModal()
    setWatching(true)
    video.muted = automatic
    video.currentTime = 0
    // If autoplay is restricted, the native Play control remains available.
    void video.play().catch(() => {})
  }
  const atFinish = now >= ends && now < ends + 28000
  useEffect(() => {
    if (atFinish && !still) showFilm(true)
  }, [atFinish, still])
  const { live, label, time } = hackathon(now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => village(canvas.current!, still || watching, live), [still,watching,live])
  return <main className={'winter'+(still?' paused':'')}>
    <canvas aria-hidden="true" ref={canvas}/>
    <dialog ref={cinema} className="cinema" aria-label="The Last Present" onClose={() => {
      film.current?.pause()
      setWatching(false)
    }}>
      <video ref={film} src={root + 'last-present.mp4'} preload="none" playsInline controls
        aria-label="The Last Present, a 28-second film" aria-describedby="story"
        onEnded={() => cinema.current?.close()}/>
      <p hidden id="story">Santa slips on the ice, gets back up and delivers the last gift.
        A child waves as the lights come on across the village. Thank you for playing Santadventure.</p>
      <button onClick={() => cinema.current?.close()} aria-label="Close film">Close ✕</button>
    </dialog>
    <div className="title">
      <h1 aria-live="polite">Santadventure</h1>
      <p>Santa’s <b>25</b> Days of Christmas</p>
      <a href={play} className="primary"><span aria-hidden="true">▶</span> Play now</a>
      {now >= ends ? <button className="countdown" onClick={() => showFilm()}>★ Replay the finale</button>
        : <div className="countdown" title="17 December 2026 · 10:30 am to 2:30 pm UK time">
        <span>{label}</span>{time && <time role="timer">{time}</time>}
      </div>}
    </div>
    <div className="controls">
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
    <footer><div className="bound"><a href={root}>Santadventure</a><CookieBar footer/><a href={support}>Support</a><a href={root+'dashboard/'}>Owner dashboard</a></div></footer>
  </>
}

if (location.hash === '#dashboard') location.replace(root + 'dashboard/')
else createRoot(document.getElementById('root')!).render(<Website/>)
