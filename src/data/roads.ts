import type { Entity } from './regions'

const steps = [[0,1],[-1,0],[1,0],[0,-1]]

// Finish the authored roads after placing buildings. Never cut through a wall,
// a river or a building to connect a door.
export function finishRoads(grid: string[][], day: number, entities: Entity[], start: number[]) {
  const size = grid.length
  const key = (x:number, y:number) => y * size + x
  const indoor = new Set<number>()
  for (const {x,y,building} of entities) {
    if (!building) continue
    for (let i=x-1; i<=x+1; i++) {
      indoor.add(key(i,y-1))
      for (const j of [y,y+1]) {
        if (j<size-1 && 'Ttp*^'.includes(grid[j][i])) grid[j][i]='.'
      }
    }
  }

  // Close secondary crossings and gaps beside the original gates.
  function barrier(y:number, left:number, right:number, tile:string) {
    for(let x=left;x<=right;x++) {
      if (!indoor.has(key(x,y)) && !'G~^'.includes(grid[y][x])) grid[y][x]=tile
    }
  }
  if(day===4) { grid[1][13]='~'; grid[13][14]='G' }
  if(day===5) barrier(7,1,22,'#')
  // Keep the eastern shoreline from bypassing the Fjord Marker crossing.
  if(day===8) barrier(19,29,30,"~")
  if(day===10) {
    barrier(12,26,30,'^')
    for(let y=1;y<=4;y++) grid[y][18]='^'
  }
  if(day===16) {
    barrier(16,1,38,'#')
    grid[16][10]='G'
    grid[17][10]='='
  }
  if(day===17) {
    for(let y=6;y<=9;y++) grid[y][20]='~'
    barrier(23,23,25,'#')
    for(let y=24;y<=30;y++) grid[y][25]='#'
    grid[29][25]='G'
  }
  if(day===20) barrier(8,1,38,'^')
  if(day===23) barrier(12,1,46,'^')

  const origin=key(start[0],start[1])
  const road = (tile:string) => '=HRG+L'.includes(tile)
  for(const {x,y,kind} of entities) {
    if(kind==='collectible') continue
    const end=key(x,y)
    const queue=[origin]
    const prev=new Map([[origin,origin]])
    const cost=new Map([[origin,0]])
    // Prefer existing paths. Check the quest route with the gate still shut.
    for(let i=0;i<queue.length;i++) {
      const current=queue[i]
      for(const [dx,dy] of steps) {
        const a=current%size+dx,b=Math.floor(current/size)+dy
        const tile=grid[b]?.[a]
        const next=key(a,b)
        if(!tile || indoor.has(next) || 'Ttp*^~#'.includes(tile) || (tile==='G' && (kind==='quest' || kind==='workshop'))) continue
        const score=cost.get(current)!+(road(tile)?1:7)
        if(score >= (cost.get(next) ?? Infinity)) continue
        cost.set(next,score)
        prev.set(next,current)
        queue.push(next)
      }
    }
    if(!prev.has(end)) continue
    for(let n=end;n!==origin;n=prev.get(n)!) {
      const row=grid[Math.floor(n/size)]
      if(row[n%size]==='+') row[n%size]='L'
      else if(!road(row[n%size])) row[n%size]='='
    }
  }
  // Prune stray path ends, preserving authored crossings and points of interest.
  const keep=new Set([origin,...entities.map(e=>key(e.x,e.y))])
  let changed=true
  while(changed) {
    changed=false
    grid.forEach((row,y)=>row.forEach((tile,x)=>{
      if(tile!=='=' || keep.has(key(x,y))) return
      if(steps.filter(([dx,dy])=>'=HRGL'.includes(grid[y+dy]?.[x+dx])).length<2) {
        row[x]='.'
        changed=true
      }
    }))
  }
}
