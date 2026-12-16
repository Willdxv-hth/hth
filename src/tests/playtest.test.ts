import { expect, it } from 'vitest'
import { regions } from '../data/regions'
import { canStep, nextStep, type Point } from '../game/navigation'
import { starts, ends, hackathon } from '../site/event'

it('switches at the two UK event boundaries and never repeats', () => {
  expect(hackathon(starts-1)).toMatchObject({live:false,time:'00:00:01'})
  expect(hackathon(starts)).toMatchObject({live:true,time:'03:30:00'})
  expect(hackathon(ends-1)).toMatchObject({live:true,time:'00:00:01'})
  expect(hackathon(ends)).toMatchObject({live:false,time:''})
  expect(hackathon(ends+86400000).live).toBe(false)
})

it('allows diagonals without squeezing past a blocked corner', () => {
  const from={x:0,y:0}, to={x:1,y:1}
  expect(canStep(from,to,()=>true)).toBe(true)
  expect(canStep(from,to,p=>p.y!==0)).toBe(false)
  expect(canStep(from,to,p=>p.x!==0)).toBe(false)
})

for (const {day,spawn,entities,map} of regions) {
  it('keeps Day '+day+' tasks accessible and gates meaningful', () => {
    const buildings = entities.filter(e=>e.building)
    const outside = ({x,y}:Point) => !buildings.some(e=>Math.abs(e.x-x)<=1 && y<e.y && y>=e.y-2)
    const closed = (p:Point) => outside(p) && !!map[p.y]?.[p.x] && !'Ttp*^~#G'.includes(map[p.y][p.x])
    const road = (p:Point) => outside(p) && '=GLHR'.includes(map[p.y]?.[p.x])
    for(const building of buildings) {
      for(let i=-1;i<=1;i++) for(let j=0;j<=1;j++)
        expect('Ttp*^'.includes(map[building.y+j][building.x+i])).toBe(false)
    }
    for(const e of entities) {
      if(e.kind==='collectible') {
        expect(nextStep(spawn,e,p=>closed(p)||map[p.y]?.[p.x]==='G')).toBeDefined()
      } else expect(nextStep(spawn,e,road), e.name).toBeDefined()
      if(e.kind==='quest'||e.kind==='workshop') expect(nextStep(spawn,e,p=>closed(p) && road(p)), e.name).toBeDefined()
    }
    if (map.some(row=>row.includes('G'))) {
      const stops=entities.filter(e=>e.kind==='delivery')
      expect(stops.some(e=>!nextStep(spawn,e,closed) && [[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dy])=>!nextStep(spawn,{x:e.x+dx,y:e.y+dy},closed)))).toBe(true)
    }
  })
}
