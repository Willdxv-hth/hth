import { useEffect, useRef, useState } from 'react'
import { santaArt } from '../game/art'
import { ends } from './event'
import './finish.css'

const duration = 12000

// Schedule against wall time so background tabs and clocks outside the UK agree.
export function useFinish() {
  const [start, setStart] = useState(ends)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const until = now < start ? start : start + duration
    if (now >= until) return
    const update = () => setNow(Date.now())
    const timer = window.setTimeout(update, Math.min(3600000, Math.max(1, until - Date.now())))
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [now, start])
  return {
    start, active: now >= start && now < start + duration,
    replay() {
      const at = Date.now()
      setStart(at)
      setNow(at)
    },
  }
}

const colours = ['#ffce54', '#ff536f', '#66f2ff', '#fff4cb', '#8ef4b1']

function paintShow(canvas: HTMLCanvasElement, start: number, compact: boolean) {
  const ctx = canvas.getContext('2d')!
  const santa = santaArt('right', 0)
  let frame = 0
  const resize = new ResizeObserver(() => {
    const scale = Math.max(1, Math.min(canvas.clientWidth / 180, canvas.clientHeight / 200))
    canvas.width = Math.round(canvas.clientWidth / scale)
    canvas.height = Math.round(canvas.clientHeight / scale)
    ctx.imageSmoothingEnabled = false
  })
  resize.observe(canvas)
  const box = (x:number, y:number, w:number, h:number, colour:string) => {
    ctx.fillStyle = colour
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }

  function flight(t:number, w:number, h:number) {
    const progress = (t - 1.1) / 7.8
    if (progress < 0 || progress > 1) return
    const x = (w + 170) * progress - 112
    const y = h * (compact ? .22 : .14) + Math.sin(progress * 12) * 7
    for (let i = 1; i < 55; i++) {
      ctx.globalAlpha = 1 - i / 55
      box(x-i, y+6+Math.sin(i*3+t*4)*i/5, i%3 ? 1 : 2, 1, i%2 ? '#fff8a7' : '#ffb336')
    }
    ctx.globalAlpha = 1
    ctx.drawImage(santa, Math.round(x+3), Math.round(y-16), 15, 20)
    box(x-3,y-6,8,7,'#36ad85')
    box(x,y-6,2,7,'#ffcf66')
    box(x-4,y-1,23,6,'#831f40')
    box(x-4,y-2,22,5,'#ed3648')
    box(x+17,y-5,4,6,'#ef4352')
    box(x-4,y-3,24,1,'#ffde7a')
    box(x,y+5,2,2,'#ffde7a')
    box(x+14,y+5,2,2,'#ffde7a')
    box(x-3,y+7,24,1,'#ffde7a')
    box(x+21,y+5,2,2,'#ffde7a')
    for (let j=0; j<3; j++) {
      const dx = x + 31 + j*22
      const dy = y - j*2 + Math.sin(t*7+j)*2
      const stride = Math.round(Math.cos(t*9+j)*3)
      box(dx-12,dy,13,1,'#ffcc68')
      box(dx,dy-3,12,6,'#a85a33')
      box(dx+8,dy-7,4,7,'#db894b')
      box(dx+10,dy-9,6,5,'#ecab60')
      box(dx+13,dy-8,1,1,'#29172c')
      box(dx+16,dy-6,2,2,j===2?'#ff3546':'#462536')
      box(dx+10,dy-13,1,5,'#ffe1a3')
      box(dx+7,dy-12,4,1,'#ffe1a3')
      box(dx+7,dy-14,1,3,'#ffe1a3')
      box(dx+8,dy-4,4,2,'#f43346')
      for (const side of [-1,1]) {
        box(dx+5+side*4,dy+3,2,2,'#ce854d')
        box(dx+5+side*(4+stride),dy+5,3,2,'#713942')
      }
    }
  }

  function draw() {
    const t = (Date.now() - start)/1000
    const w = canvas.width, h = canvas.height
    ctx.clearRect(0,0,w,h)
    if (t >= duration/1000) return
    ctx.save()
    ctx.globalAlpha = Math.min(1, Math.max(0, t*2), Math.max(0, 12-t))
    const intensity = ctx.globalAlpha
    // A fan of rockets opens into rings and five-pointed stars. The last volley
    // erupts together across the skyline, then the embers fall under gravity.
    for (let i=0; i<29; i++) {
      const finale = i>=22
      const age = t - (finale ? 9 + (i%3)*.12 : i*.39)
      if (age < 0 || age > 2.45) continue
      const x = w * (finale ? (.08 + (i-22)*.14) : i%2 ? .76+(i%5)*.045 : .07+(i%5)*.046)
      const y = h * (.12 + ((i*7)%11) * (compact ? .024 : .043))
      const colour = colours[i%colours.length]
      if (age < .62) {
        const pos = y + (h*.78-y) * (1-age/.62)**2
        box(x,pos,2,3,'#fff8dd')
        for(let j=1;j<7;j++) box(x+j%2,pos+j*2,1,1,colour)
        continue
      }
      const elapsed = age-.62
      const radius = (1-Math.exp(-elapsed*3.3)) * (finale ? 40 : 23+i%4*5)
      for(let j=0;j<60;j++) {
        const angle = j*Math.PI/30 - Math.PI/2
        const r = radius * (i%3===0 ? 1-Math.abs(Math.sin(2.5*(angle+Math.PI/2)))*.52 : j%2 ? .63 : 1)
        const dx = Math.cos(angle)*r, dy = Math.sin(angle)*r
        const fall = elapsed**2 * 11
        ctx.globalAlpha = intensity*Math.max(0, 1-elapsed/1.83)
        box(x+dx,y+dy+fall,2,2,j%4 ? colour : '#fff8d5')
        box(x+dx*.88,y+dy*.88+fall-1,1,1,colour)
      }
      ctx.globalAlpha = intensity
    }
    flight(t,w,h)
    ctx.restore()
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
  return () => { cancelAnimationFrame(frame); resize.disconnect() }
}

export function FinishSky({ start, still, compact = false }: {start:number; still:boolean; compact?:boolean}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!still && ref.current) return paintShow(ref.current, start, compact)
  }, [start, still, compact])
  return <div className={'finish-sky' + (compact ? ' finish-compact' : '')} aria-hidden="true">
    <canvas ref={ref}/>
  </div>
}
