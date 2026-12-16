import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useState } from 'react'
import { Icon } from '../art'

import '@fontsource/lilita-one/latin-400.css'
import '@fontsource-variable/nunito-sans'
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

function Snow() {
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  return <>
    <div className="snowfall" aria-hidden="true" hidden={still}>
      {Array.from({length: 62}, (_, i) => <i key={i} style={{
        left: (i * 37.7 % 100) + '%', width: 2 + i % 4, animationDelay: -(i * 3.17 % 17) + 's',
        animationDuration: 7 + i % 11 + 's', opacity: .32 + (i % 5) / 7,
      }}/>)}
    </div>
    <button className="snow-toggle" onClick={() => setStill(!still)} aria-label={still ? 'Start snowfall' : 'Pause snowfall'}
      title={still ? 'Start snowfall' : 'Pause snowfall'}>{still ? <span>▶</span> : <Icon name="pause" size={17}/>}</button>
  </>
}

const instructions = [
  ['map','Explore the map','Move with WASD, arrow keys or the touch pad. Follow the gold marker to your next stop.'],
  ['gift','Deliver the gifts','Press E or Space, or tap a nearby cottage. Stay close while you unload, then refill at the workshop.'],
  ['hammer','Build your network','Complete orders and tasks to build a hub. Spend candy canes on upgrades and open new regions in the calendar.'],
] as const

function Home() {
  return <main>
    <section className="winter">
      <div className="bound">
        <div className="hero-copy">
          <div className="kicker"><Icon name="snow" size={20}/> The Great Delivery Adventure</div>
          <h1>Santa’s 25 Days<br/><span>of Christmas</span></h1>
          <p>Take the reins, deliver presents and build a network of workshops across 25 magical regions.</p>
          <div className="ctas">
            <a href={play} className="primary"><span aria-hidden="true">▶</span> Play now</a>
            <a href="#guide" className="secondary"><Icon name="book" size={22}/> How to play</a>
          </div>
          <small>Free to play <b>•</b> No account needed</small>
        </div>
      </div>
      <Snow/>
    </section>
    <section id="guide" className="bound guide">
      <h2>How to play</h2>
      <div className="steps">{instructions.map(([icon,title,copy],i) =>
        <article key={icon}><div className="stamp"><Icon name={icon} size={34}/><b>{i+1}</b></div>
          <h3>{title}</h3><p>{copy}</p></article>)}</div>
      <div className="tip"><Icon name="calendar" size={30}/><p><strong>Playing outside December?</strong> Start with the tutorial, then choose Play the demo to explore all 25 regions year-round.</p><a href={play}>Start playing <Icon name="arrow"/></a></div>
    </section>
  </main>
}

function Website() {
  return <>
    <header className="site-head"><div className="bound">
      <Logo/>
      <nav aria-label="Main">
        <a href={root} aria-current={help ? undefined : 'page'}>Home</a>
        <a href={root + '#guide'}>How to play</a>
        <a href={support} aria-current={help ? 'page' : undefined}>Support</a>
      </nav>
      <a href={play} className="primary"><span aria-hidden="true">▶</span> Play now</a>
    </div></header>
    {help ? <Suspense fallback={<main role="status">Loading support…</main>}><SiteSupport/></Suspense> : <Home/>}
    <footer><div className="bound"><Logo/><a href={play}>Play</a><a href={support}>Support</a><a href={root + 'dashboard/'}>Owner dashboard</a></div></footer>
  </>
}

if (location.hash === '#dashboard') location.replace(root + 'dashboard/')
else {
  createRoot(document.getElementById('root')!).render(<Website/>)
  if (location.hash === '#guide') requestAnimationFrame(() => document.getElementById('guide')?.scrollIntoView())
}
