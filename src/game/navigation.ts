export type Point = {x:number; y:number}
type Walk = (point: Point) => boolean
const offsets = [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[-1,1],[1,-1],[1,1]]

// Diagonals need clearance on both sides, even if the end tile is free.
export function canStep(from: Point, to: Point, walk: Walk) {
  return walk(to) && (from.x===to.x || from.y===to.y ||
    (walk({x:from.x,y:to.y}) && walk({x:to.x,y:from.y})))
}

export function nextStep(from: Point, target: Point, walk: Walk) {
  const queue: {point:Point; first?:Point}[] = [{point:from}]
  const seen = new Set([from.y*100+from.x])
  for (const {point,first} of queue) {
    if(point.x===target.x && point.y===target.y) return first ?? from
    for(const [dx,dy] of offsets) {
      const next={x:point.x+dx,y:point.y+dy}
      const key=next.y*100+next.x
      if(seen.has(key) || !canStep(point,next,walk)) continue
      seen.add(key)
      queue.push({point:next,first:first ?? next})
    }
  }
}
