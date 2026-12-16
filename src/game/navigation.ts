export type Point = {x:number; y:number}
type Walk = (point: Point) => boolean
const offsets = [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[-1,1],[1,-1],[1,1]]

// A rounded trunk leaves room on its corner. Never squeeze through two solids.
export function canStep(from: Point, to: Point, walk: Walk, rounded?: Walk) {
  if (!walk(to)) return false
  if (from.x === to.x || from.y === to.y) return true
  const a = {x:from.x, y:to.y}, b = {x:to.x, y:from.y}
  const clearA = walk(a), clearB = walk(b)
  return (clearA && clearB) || (clearA !== clearB && !!rounded?.(clearA ? b : a))
}

export function nextStep(from: Point, target: Point, walk: Walk, rounded?: Walk) {
  const queue: {point:Point; first?:Point}[] = [{point:from}]
  const seen = new Set([from.y*100+from.x])
  for (const {point,first} of queue) {
    if(point.x===target.x && point.y===target.y) return first ?? from
    for(const [dx,dy] of offsets) {
      const next={x:point.x+dx,y:point.y+dy}
      const key=next.y*100+next.x
      if(seen.has(key) || !canStep(point,next,walk,rounded)) continue
      seen.add(key)
      queue.push({point:next,first:first ?? next})
    }
  }
}

// Roof overhangs are decoration. Only the row behind the doorstep blocks walking.
export function blocksBuilding(entities: readonly (Point & {building?: string})[], point: Point) {
  return entities.some(e => e.building && e.y - point.y === 1 && Math.abs(e.x - point.x) <= 1)
}

// Follow the short arc through ±π. Exponential smoothing is independent of frame rate.
export function turnTowards(current: number, goal: number, deltaMs: number) {
  const arc = Math.atan2(Math.sin(goal - current), Math.cos(goal - current))
  return current + arc * (1 - Math.exp(-deltaMs / 72))
}
