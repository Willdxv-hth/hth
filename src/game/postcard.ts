import type { Region } from '../data/regions'
import { groundArt, featureArt, buildingArt, santaArt, TILE_SIZE } from './art'

// Render the actual region once per opened door, without starting a second Phaser game.
export function postcard(region: Region) {
  const map = groundArt(region)
  const ctx = map.getContext('2d')!
  const scenery = new Map<string, HTMLCanvasElement>()
  function place(sprite: HTMLCanvasElement, x: number, y: number) {
    ctx.drawImage(sprite, (x + .5) * TILE_SIZE - sprite.width / 2, (y + .5) * TILE_SIZE + 5 - sprite.height)
  }
  region.map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const tile = row[x]
      if (!'Ttp^#G+L*'.includes(tile)) continue
      if (!scenery.has(tile)) scenery.set(tile, featureArt(tile, region))
      place(scenery.get(tile)!, x, y)
    }
    region.entities.forEach((entity, index) => {
      if (entity.y === y && entity.building) place(buildingArt(entity.building, region, index), entity.x, y)
    })
  })
  place(santaArt('down', 0), region.spawn.x, region.spawn.y)
  return map.toDataURL()
}
