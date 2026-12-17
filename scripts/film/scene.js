// Render offline through Vite so the film shares the game's original sprites.
import {santaArt, featureArt} from '/src/game/art.ts'
import {regions} from '/src/data/regions.ts'
const sprite = [0,1,2].map(i=>santaArt('right',i))
const fir = featureArt('T',regions[0])
const screen = document.createElement('canvas')
screen.width=320
screen.height=180
const c=screen.getContext('2d')
c.imageSmoothingEnabled=false
const {sin,cos,round,PI}=Math
const rand=i=>Math.abs(sin(i*13+1)*9987)%1
const clip=x=>Math.min(1,Math.max(0,x))
const ramp=(t,a,b)=>clip((t-a)/(b-a))
function ease(t,a,b){
  const u=ramp(t,a,b)
  return u*u*(3-2*u)
}
function box(x,y,w,h,color){
  c.fillStyle=color
  c.fillRect(round(x),round(y),round(w),round(h))
}
function glow(x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(1,'transparent')
  c.save()
  c.globalCompositeOperation='lighter'
  box(x-r,y-r,2*r,2*r,g)
  c.restore()
}
function sky(t,pan){
  const g=c.createLinearGradient(0,18,0,135)
  ;['#070e2d','#223875','#79639c','#ffac90'].forEach((s,i)=>g.addColorStop(i/3,s))
  box(0,0,320,180,g)
  for(let i=0;i<150;i++){
    const x=(rand(i)*320+640-pan*.1)%320,y=rand(i+65)*98
    c.globalAlpha=.6+.4*sin(i+t*2)
    box(x,y,1,1,'#fffce6')
    if(i%17===0){
      box(x-1,y,3,1,'#ffe7aa')
      box(x,y-1,1,3,'#ffe7aa')
    }
  }
  c.globalAlpha=1
  glow(236-pan*.09,52,42,'#ffa75388')
  for(let i=-13;i<=13;i++){
    const d=Math.sqrt(180-i*i)
    box(236-pan*.09-d,52+i,2*d,1,'#fff2c4')
  }
  for(let j=0;j<3;j++)for(let i=0;i<320;i++){
    const x=i+pan*(.16+j*.13)
    const y=91+j*11+sin(x/26+j*5)*9+sin(x/13)*5+rand(round(x))*4
    box(i,y,1,80,['#414777','#293962','#15284c'][j])
  }
}
function snow(t,pan){
  for(let i=0;i<210;i++){
    const size=i%13===0?2:1
    const x=(rand(i)*320+1920-t*size*9-pan*size+sin(t+i)*6)%320
    const y=(rand(2*i)*180+t*(11+rand(i)*15)*size)%180
    box(x,y,size,size,size===2?'#ffffffbb':'#d8f4ff88')
  }
}
function gift(x,y,rotation){
  c.save()
  c.translate(round(x),round(y)); c.rotate(rotation)
  box(-6,-10,12,10,'#6e253e')
  box(-5,-9,10,8,'#e73348')
  box(-6,-10,12,3,'#ff6152')
  box(-1,-11,2,11,'#ffdc69')
  box(-4,-13,3,3,'#ffc04a')
  box(1,-13,3,3,'#ffdf74')
  c.restore()
}
function cottage(t){
  box(220,37,100,99,'#3a223e')
  for(let i=0;i<15;i++)box(222,39+7*i,98,6,i%2?'#713448':'#823f4b')
  box(228,65,42,71,'#361f35')
  box(231,68,36,66,'#255052')
  for(let i=0;i<5;i++)box(232+i*7,69,5,62,'#316160')
  box(234,104,4,4,'#ffe286')
  for(let i=0;i<24;i++)box(246+9*cos(i*PI/12),85+9*sin(i*PI/12),5,5,i%3?'#248753':'#92b94c')
  box(243,94,12,4,'#ef3945')
  box(276,70,40,42,'#321e3c')
  const lit=ease(t,14.3,14.8)
  box(279,73,34,36,'#172245')
  c.globalAlpha=lit
  box(279,73,34,36,'#ffd574')
  glow(296,88,66,'#ff962d88')
  c.save()
  c.beginPath();c.rect(279,73,34,36);c.clip()
  const y=121-28*ease(t,14.8,15.5)
  box(286,y-4,11,19,'#853344')
  box(287,y-2,9,9,'#ff996a')
  box(289,y+1,1,2,'#291e35')
  box(293,y+1,1,2,'#291e35')
  box(290,y+4,3,1,'#933a42')
  box(286,y-7,12,6,'#a8353d')
  box(285,y-3,14,2,'#fff4cf')
  box(290,y-9,4,3,'#fff4cf')
  box(298+sin(t*10)*2,y+2,4,6,'#a9324a')
  c.restore()
  c.globalAlpha=1
  box(302,72,2,38,'#582941')
  box(274,109,44,4,'#d4ebff')
  box(208,39,114,14,'#281f3c')
  box(207,33,119,11,'#a5bee7')
  box(207,28,119,12,'#effaff')
  for(let i=0;i<11;i++){
    box(209+i*11,43,3,5+rand(i)*9,'#bbdbf4')
    const x=214+i*11
    box(x,52,3,4,i%2?'#fc5550':'#ffdf83')
    glow(x,54,9,'#ff812668')
  }
  if(t>15.5){
    const y=72-ease(t,15.5,17.7)*15
    glow(294,y,12,'#ff495990')
    ;['0110110','1111111','1111111','0111110','0011100','0001000'].forEach((row,j)=>[...row].forEach((v,i)=>{
      if(v==='1')box(287+i*2,y+j*2,2,2,'#ff5260')
    }))
  }
}
function journey(t){
  // Ground positions stay in world space through the slip and camera follow.
  const run=Math.min(t,5.3)*34
  const slip=35*ease(t,5.3,6.2)
  const walk=90*ramp(t,9,13)
  const x=run+slip+walk
  const pan=run*.8+slip*.6+walk*.52
  sky(t,pan)
  for(let i=0;i<17;i++){
    const h=51+round(rand(i)*38)
    c.drawImage(fir,round(i*41-pan*.85-34),128-h,h,h)
  }
  box(0,119,320,61,'#8cadd9')
  box(0,122,320,22,'#c7e0fc')
  for(let i=0;i<95;i++)box((640+rand(i)*320-pan)%320,124+rand(i+33)*33,rand(i+15)*9,1,'#789bcb80')
  c.save()
  c.translate(round(57-pan),0)
  for(let i=-5;i<x/9-1;i++)box(i*9,137+i%2*3,6,2,'#728cbb')
  box(170,134,63,5,'#e5ffff')
  box(189,134,20,1,'#75d0ed')
  c.save();c.translate(140,0);cottage(t);c.restore()
  const fall=ease(t,5.25,5.91)-ease(t,7.9,8.98)
  const scoop=ease(t,9.13,9.75)-ease(t,9.85,10.45)
  const bend=ease(t,13,13.55)-ease(t,13.7,14.35)
  const step=t<5.3?t*4:t>9&&t<13?(t-9)*3:0
  const bounce=3*Math.abs(sin(step*PI))
  box(x-16,137,35,4,'#395e975e')
  c.save()
  c.translate(round(x),round(138-bounce-6*fall+7*scoop))
  c.rotate(fall*1.52+bend*.52+scoop*.51+.06+sin(t*4)*.026)
  c.drawImage(sprite[step?1+Math.floor(step)%2:0],0,0,16,22,-16,-44,32,44)
  c.restore()
  const toss=ramp(t,5.4,6.55)
  const retrieve=ease(t,9.68,10.45)
  const hand=196+53*toss
  const place=ease(t,13,13.62)
  const gx=t<5.4?x+15:hand*(1-retrieve)+(x+15)*retrieve+19*place
  const gy=t<5.4?123-bounce:123+15*toss-46*sin(toss*PI)-(15+bounce)*retrieve+15*place
  gift(gx,gy,toss*2*PI)
  for(let i=0;i<50;i++){
    const u=ramp(t,5.82,6.2+rand(i)*.6)
    if(u>0&&u<1)box(226+(rand(i+2)-.5)*u*95,136-33*rand(i+7)*sin(u*PI),2,2,'#f7fdff')
  }
  c.restore()
  snow(t,pan)
}
function valley(t){
  sky(t,0)
  for(let j=0;j<4;j++){
    for(let i=0;i<320;i++)box(i,98+j*14+cos(i/50+j)*6,1,90,['#4d6293','#627baa','#839fc8','#abbfde'][j])
    for(let i=0;i<12;i++){
      const x=i*29+round(rand(j+i)*9)-9,y=round(95+j*14+cos(x/50+j)*6)
      if(rand(j*23+i)<.36){
        c.drawImage(fir,x-12,y-20,26,26)
        continue
      }
      box(x-8,y-10,16,13,'#452d49')
      box(x-6,y-9,12,11,'#944555')
      box(x+4,y-17,3,8,'#482749')
      for(let k=0;k<10;k++)box(x-k,y-19+k,k*2+1,3,k<8?'#d7efff':'#9bb1dc')
      const light=ease(t,17.75+Math.abs(x-160)*.011+(3-j)*.26,18.1+Math.abs(x-160)*.011+(3-j)*.26)
      c.globalAlpha=light
      box(x-5,y-6,3,5,'#ffd884')
      box(x+2,y-6,3,5,'#ffdb89')
      glow(x,y-3,19,'#ff91217e')
      c.globalAlpha=1
    }
  }
  for(let i=0;i<9;i++){
    const u=t-18.7-i*.39
    if(u<0||u>2)continue
    const x=26+rand(i)*270,y=33+rand(i+4)*44
    if(u<.4){box(x,100+(y-100)*u/.4,1,4,'#ffcf68');continue}
    for(let k=0;k<48;k++){
      const angle=k*PI/24,r=(1-Math.exp(-3*(u-.4)))*(k%2?18:29)
      c.globalAlpha=clip((2-u)/1.3)
      box(x+r*cos(angle),y+r*sin(angle)+10*(u-.4)**2,1,2,['#ffdf88','#ff747c','#86fff8'][i%3])
    }
    c.globalAlpha=1
  }
  c.drawImage(fir,-31,68,118,118)
  c.drawImage(fir,243,79,110,110)
  snow(t,0)
}
function line(text,y,size,opacity,color='#fff3d9'){
  c.save()
  c.globalAlpha=clip(opacity)
  c.font='700 '+size+'px "Pixelify Sans"'
  c.textAlign='center'
  c.strokeStyle='#0a142c'
  c.lineWidth=2
  c.lineJoin='round'
  c.strokeText(text,160,y)
  c.fillStyle='#060f28'
  c.fillText(text,160,y+1)
  c.fillStyle=color
  c.fillText(text,160,y)
  c.restore()
}
export function frame(t){
  box(0,0,320,180,'#030611')
  c.save()
  c.beginPath();c.rect(0,17,320,146);c.clip()
  if(t<17.6){
    const zoom=1+.28*ease(t,5.95,7.45)-.28*ease(t,8.5,10.2)
    c.translate(116,122);c.scale(zoom,zoom);c.translate(-116,-122)
    journey(t)
  }else if(t<23.4){
    const zoom=1+.35*(1-ease(t,17.6,23.3))
    c.translate(160,99);c.scale(zoom,zoom);c.translate(-160,-99)
    valley(t)
  }
  c.restore()
  if(t<23.4){
    c.globalAlpha=1-Math.min(ease(t,0,1),1-ease(t,17.13,17.58)+ease(t,17.6,18.2),1-ease(t,22.45,23.4))
    box(0,0,320,180,'#030611')
    c.globalAlpha=1
  }
  line('One last house.',48,15,ease(t,.8,1.6)-ease(t,3.9,4.8))
  line('Come on, old boy.',46,14,ease(t,6.6,7.25)-ease(t,9,9.8))
  line('And one last smile.',53,13,ease(t,14.35,15)-ease(t,16.8,17.22))
  const title=ease(t,23.3,24.3)-ease(t,27.1,28)
  if(t>23.3){
    c.globalAlpha=title
    glow(160,86,110,'#244b9044')
    c.globalAlpha=1
  }
  line('SANTADVENTURE',88,23,title,'#ffdb92')
  line('Thank you for playing.',108,11,ease(t,24,25)-ease(t,27.1,28))
  line('H A C K   T H E   H A L L S   ·   2 0 2 6',64,7,title,'#9eb8db')
  return screen.toDataURL().split(',')[1]
}
