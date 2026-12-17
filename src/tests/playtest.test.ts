import { expect, it } from 'vitest'
import { regions } from '../data/regions'
import { canStep, blocksBuilding, turnTowards, nextStep, type Point } from '../game/navigation'
import { starts, ends, hackathon } from '../site/event'

it('switches at the two UK event boundaries and never repeats', () => {
  expect(hackathon(starts-1)).toMatchObject({live:false,time:'00:00:01'})
  expect(hackathon(starts)).toMatchObject({live:true,time:'04:00:00'})
  expect(hackathon(Date.parse('2026-12-17T14:00:00Z'))).toMatchObject({live:true,time:'00:30:00'})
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
    const outside = (point:Point) => !blocksBuilding(entities, point)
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
      const rounded = (p:Point) => outside(p) && 'Ttp*'.includes(map[p.y]?.[p.x])
      expect(stops.some(e=>!nextStep(spawn,e,closed,rounded) && [[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dy])=>!nextStep(spawn,{x:e.x+dx,y:e.y+dy},closed,rounded)))).toBe(true)
    }
  })
}

it('allows roof overhangs and rounded tree corners but blocks walls and tight gaps', () => {
  const house = [{x:4,y:5,building:'house'}]
  expect(blocksBuilding(house,{x:4,y:3})).toBe(false)
  expect(blocksBuilding(house,{x:4,y:4})).toBe(true)
  const a = {x:0,y:0}, b = {x:1,y:1}
  expect(canStep(a,b,p=>p.y!==0,()=>true)).toBe(true)
  expect(canStep(a,b,p=>p.x===p.y,()=>true)).toBe(false)
})

it('rotates across the angle boundary along the short arc at any frame rate', () => {
  const first = turnTowards(3.1, -3.1, 16)
  expect(first).toBeGreaterThan(3.1)
  expect(turnTowards(first, -3.1, 16)).toBeCloseTo(turnTowards(3.1, -3.1, 32))
})
