import { buildingArt, featureArt, pixelCanvas, santaArt } from '../game/art'
import { regions } from '../data/regions'

export const gifts = [[.17, .85], [.64, .81], [.79, .875]]

export function village(canvas: HTMLCanvasElement, still: boolean, found: number[]) {
  const ctx = canvas.getContext('2d')!
  const region = regions[0]
  const tree = featureArt('T', region)
  const fir = featureArt('*', region)
  const lamp = featureArt('+', region)
  const workshop = buildingArt('workshop', region, 0)
  const cottage = buildingArt('house', region, 1)
  const santa = santaArt('down', 0)
  const { canvas: scenery, ctx: bg } = pixelCanvas(1, 1)
  let w = 0, h = 0, frame = 0, last = -100
  const complete = found.length === gifts.length
  const start = performance.now()
  const chimneys: number[][] = []
  const rand = (i: number) => Math.abs(Math.sin(i * 724.13 + 13) * 29837) % 1
  function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
    const light = c.createRadialGradient(x,y,0,x,y,r)
    light.addColorStop(0,color)
    light.addColorStop(1,'transparent')
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.fillStyle = light
    c.fillRect(x-r,y-r,r*2,r*2)
    c.restore()
  }

  function landscape() {
    const scale = Math.min(canvas.clientHeight/210, canvas.clientWidth/154)
    if (!scale) return
    w = canvas.width = scenery.width = Math.round(canvas.clientWidth/scale)
    h = canvas.height = scenery.height = Math.round(canvas.clientHeight/scale)
    ctx.imageSmoothingEnabled = bg.imageSmoothingEnabled = false
    const sky = bg.createLinearGradient(0,0,0,h*.75)
    ;['#101b40','#1b3165','#355491','#727bb2','#eca2a0'].forEach((c,i)=>sky.addColorStop(i/4,c))
    bg.fillStyle = sky
    bg.fillRect(0,0,w,h)
    const mx = Math.floor(w*(w<250?.83:.915)), my = Math.floor(h*(w<250?.095:.15))
    glow(bg,mx,my,39,'#ffce924c')
    for(let i=-12;i<=12;i++){
      const x = Math.round(Math.sqrt(154-i*i))
      bg.fillStyle = '#ffdf99'
      bg.fillRect(mx-x,my+i,2*x,1)
      bg.fillStyle = '#fff3bd'
      bg.fillRect(mx-x,my+i,Math.max(0,2*x-2),1)
    }
    for(let i=0;i<13;i++){
      bg.fillStyle = '#ffd998'
      bg.fillRect(mx+Math.floor(rand(i)*14)-8,my+Math.floor(rand(i+7)*14)-7,2,1)
    }
    for(let i=0;i<w*.5;i++){
      bg.fillStyle = i%4 ? '#ffeac5' : '#a3d5ff'
      bg.fillRect(Math.floor(rand(i)*w),Math.floor(rand(i+99)*h*.56),1,1)
    }
    // Two mountain ranges, with stepped snow caps on the sunward slopes.
    for (let layer=0; layer<2; layer++) {
      for(let x=0;x<w;x++){
        const n=x+layer*91
        const ridge = Math.abs(Math.sin(n*.028+1))+Math.abs(Math.sin(n*.073))
        const y=Math.floor(h*(.43+layer*.09)+ridge*11+Math.sin(n*.15)*2+rand(x)*2)
        bg.fillStyle=layer?'#354b7d':'#586ea0'
        bg.fillRect(x,y,1,h-y)
        bg.fillStyle=layer?'#788fbd':'#a3b2d6'
        bg.fillRect(x,y,1,Math.max(0,Math.floor(13-ridge*9+Math.sin(n)*2)))
      }
    }
    for(let i=0;i<2;i++){
      bg.fillStyle=i?'#19365b':'#2a4874'
      for(let x=0;x<w+12;x+=4){
        const height=Math.floor(7+rand(x+i)*20)
        const y=Math.round(h*(.69+i*.04)+Math.sin(x*.04)*5)
        for(let j=0;j<height;j++){
          const radius=Math.floor(j*.24)
          bg.fillRect(x-radius,y-height+j,radius*2+1,2)
        }
        bg.fillRect(x,y,5,h-y)
      }
    }
    const snow=bg.createLinearGradient(0,h*.71,0,h)
    snow.addColorStop(0,'#c3dbef')
    snow.addColorStop(1,'#7899c5')
    bg.fillStyle=snow
    for(let x=0;x<w;x++) bg.fillRect(x,Math.floor(h*.71+Math.cos(x*.042)*3),1,h)
    for(let i=0;i<w;i++){
      bg.fillStyle=i%3?'#dae9fc80':'#759ecd80'
      bg.fillRect(Math.floor(rand(i)*w),Math.floor((.74+rand(i+51)*.26)*h),i%5+1,1)
    }
    function stamp(sprite:HTMLCanvasElement, x:number, y:number, s=1) {
      bg.drawImage(sprite,Math.round(x-sprite.width*s/2),Math.round(y-sprite.height*s),Math.round(sprite.width*s),Math.round(sprite.height*s))
    }
    for(let x=0;x<w;x+=13) stamp(tree,x,h*.73+rand(x)*4,.65+rand(x+4)*.48)
    chimneys.length=0
    for(const [x,sprite] of [[.22,workshop],[.79,cottage]] as const){
      const cx=Math.round(x*w),cy=Math.round(h*.79)
      stamp(sprite,cx,cy)
      chimneys.push([cx+(sprite===workshop?14:11),cy-48])
      for (const side of [-1,1]) glow(bg,cx+side*13,cy-16,13,'#ff941c75')
    }
    for(const side of [-1,1]){
      const x=(d:number)=>Math.round(w*(.5+side*d))
      stamp(fir,x(.41),h*.81,1.6)
      stamp(tree,x(.48),h*.88,2.25)
      stamp(tree,x(.50),h*1.04,2.55)
      if(w>245) stamp(fir,x(.16),h*.78,1.45)
      stamp(lamp,x(.109),h*.82)
      glow(bg,x(.109),Math.round(h*.82)-17,17,'#ffba4180')
    }
    draw(performance.now())
  }

  function draw(now:number) {
    const t = still ? 0 : now/1000
    const elapsed = (now-start)/1000
    ctx.drawImage(scenery,0,0)
    // A brief shooting star above the rooftops.
    const streak = t % 9
    if (!still && streak < 1.3) {
      for (let i=0; i<16; i++) {
        ctx.fillStyle = 'rgba(255,242,194,' + ((16-i)/16 * Math.sin(streak*2.4)) + ')'
        ctx.fillRect(Math.floor(w*.08+streak*60-i),Math.floor(h*.03+streak*14-i/4),2,1)
      }
    }
    for(const [x,y] of chimneys){
      for(let j=0;j<6;j++){
        const age=(t*6+j*4)%24
        ctx.fillStyle='rgba(223,235,255,'+(.46-age*.018)+')'
        const size=Math.floor(3+age*.23)
        ctx.fillRect(x+Math.round(age*.52+Math.sin(age*.4)*2)-2,y-Math.floor(age)-size,size,size)
      }
    }
    for(let i=0;i<22;i++){
      const x=Math.floor(rand(i+31)*w), y=Math.floor(rand(i+53)*h*.47)
      ctx.fillStyle=Math.sin(t*2+i)>.55?'#fff2bd':'#ffffff6b'
      ctx.fillRect(x-1,y,3,1)
      ctx.fillRect(x,y-2,1,5)
    }
    const cx=Math.floor(w/2), cy=Math.round(h*.86)
    const jump = found.length && !still && elapsed < .5 ? Math.round(6*Math.sin(elapsed*Math.PI*2)) : 0
    ctx.drawImage(santa,cx-12,cy-34+(Math.sin(t*3)>0?1:0)-jump,24,35)
    if (found.length && elapsed < 1.25 && !still) {
      ctx.fillStyle='#ff5054'
      const y=cy-40-Math.floor(elapsed*10)
      ctx.fillRect(cx-3,y,2,1)
      ctx.fillRect(cx+1,y,2,1)
      for(let j=0;j<4;j++) ctx.fillRect(cx-4+j,y+1+j,8-2*j,1)
    }
    if (complete) {
      for(let i=0;i<80;i++){
        const a=i*Math.PI/10, radius=still?17:((now-start)/65+Math.floor(i/20)*12)%46
        if(radius>30)continue
        ctx.fillStyle=['#ffdb85','#ff7067','#aaffff','#fff'][i%4]
        ctx.fillRect(Math.round(w*(i<40?.14:.86)+Math.cos(a)*radius),Math.round(h*.32+Math.sin(a)*radius),2,2)
      }
    }
    for(let i=0;i<w*.55;i++){
      ctx.fillStyle=i%3?'#ffffff91':'#fcf9ee'
      const size=i%11?1:2
      ctx.fillRect(Math.floor((w*rand(i)+Math.sin(i+t)*4+w)%w),Math.floor((rand(i+18)*h+t*(6+i%12))%h),size,size)
    }
  }
  function tick(now:number){
    if(now-last>65){ draw(now); last=now }
    frame=requestAnimationFrame(tick)
  }
  const observer=new ResizeObserver(landscape)
  observer.observe(canvas)
  if(!still) frame=requestAnimationFrame(tick)
  return ()=>{observer.disconnect();cancelAnimationFrame(frame)}
}
