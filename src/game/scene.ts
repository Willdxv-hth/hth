import Phaser from 'phaser'
import type { Entity, Region } from '../data/regions'
import { buildingArt, entityArt, featureArt, groundArt, santaArt, TILE_SIZE, type Direction } from './art'

export type Position = { x: number; y: number }

export type SceneOptions = {
  target?: Entity
  position?: Position
  onMove?: (x: number, y: number) => void
  onInteract?: (entity: Entity) => void
  onNearby?: (entity: Entity | null) => void
  direction?: Direction | null
  interactToken?: number
  paused?: boolean
  reducedMotion?: boolean
  gateOpen?: boolean
  completedEntityIds?: string[]
  title?: boolean
}

const directions: Record<string, Direction> = {
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
}

const vectors: Record<Direction, Position> = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
}

const toPixel = (tile: number) => tile * TILE_SIZE + TILE_SIZE / 2

function isSolid(tile: string | undefined, gateOpen?: boolean) {
  return !tile || 'Ttp^~#*'.includes(tile) || (tile === 'G' && !gateOpen)
}

export class DeliveryScene extends Phaser.Scene {
  private santa!: Phaser.GameObjects.Image
  private ambience!: Phaser.GameObjects.Graphics
  private hint!: Phaser.GameObjects.Graphics
  private clock = 0
  private facing: Direction = 'down'
  private location: Position
  private step?: { to: Position; elapsed: number }
  private lastToken?: number
  private nearby: Entity | null = null
  private nearInitialized = false
  private nextDirection?: Direction
  private readonly held = new Map<string, Direction>()
  private readonly gates: Phaser.GameObjects.Image[] = []
  private readonly icons = new Map<string, Phaser.GameObjects.Image>()
  private readonly ripples: Position[] = []
  private readonly fireplaces: Position[] = []
  private readonly lamps: Position[] = []
  private readonly footprints: (Position & { at: number; facing: Direction })[] = []
  private readonly interiors = new Set<string>()
  private readonly worldWidth: number
  private readonly worldHeight: number

  constructor(private readonly region: Region, private readonly options: () => SceneOptions) {
    super()
    this.worldWidth = Math.max(...region.map.map(row => row.length)) * TILE_SIZE
    this.worldHeight = region.map.length * TILE_SIZE
    for (const entity of region.entities) {
      if (!entity.building) continue
      for (let y = entity.y - 2; y <= entity.y - 1; y++) {
        for (let x = entity.x - 1; x <= entity.x + 1; x++) this.interiors.add(`${x},${y}`)
      }
    }
    const first = options().position
    this.location = first && this.canWalk(first) ? first : { ...region.spawn }
    this.lastToken = options().interactToken
  }

  create() {
    this.textures.addCanvas('ground', groundArt(this.region))
    this.add.image(0, 0, 'ground').setOrigin(0)
    for (let y = 0; y < this.region.map.length; y++) {
      for (let x = 0; x < this.region.map[y].length; x++) {
        const tile = this.region.map[y][x]
        const X = toPixel(x)
        const Y = toPixel(y)
        if (tile === '~' && (x + y * 7) % 3 === 0) this.ripples.push({ x: X, y: Y })
        if (tile === '+') this.lamps.push({ x: X, y: Y - 12 })
        if (!'Ttp^#G+*'.includes(tile)) continue
        const key = `feature-${tile}`
        if (!this.textures.exists(key)) this.textures.addCanvas(key, featureArt(tile, this.region))
        const sprite = this.add.image(X, Y + 5, key).setOrigin(0.5, 1).setDepth(Y)
        if (tile === 'G') this.gates.push(sprite)
      }
    }
    for (const [index, entity] of this.region.entities.entries()) {
      const X = toPixel(entity.x)
      const Y = toPixel(entity.y)
      const key = `entity-${entity.id}`
      if (entity.building) {
        this.textures.addCanvas(key, buildingArt(entity.building, this.region, index))
        if (['workshop', 'house', 'station'].includes(entity.building)) {
          this.fireplaces.push({ x: X + (entity.building === 'house' ? 11 : 14), y: Y - 45 })
        }
      } else {
        this.textures.addCanvas(key, entityArt(entity.kind))
      }
      const sprite = this.add.image(X, Y + 5, key).setOrigin(0.5, 1).setDepth(Y - 1)
      this.icons.set(entity.id, sprite)
    }
    for (const direction of Object.keys(vectors) as Direction[]) {
      for (const frame of [0, 1, 2]) this.textures.addCanvas(`santa-${direction}-${frame}`, santaArt(direction, frame))
    }
    this.ambience = this.add.graphics().setDepth(this.worldHeight + 10)
    this.hint = this.add.graphics().setDepth(this.worldHeight + 11)
    this.santa = this.add.image(toPixel(this.location.x), toPixel(this.location.y) + 5, 'santa-down-0').setOrigin(0.5, 1)
    const camera = this.cameras.main
    camera.setBounds(0, 0, this.worldWidth, this.worldHeight)
    camera.setRoundPixels(true)
    const resize = () => {
      camera.setZoom(Math.max(1, camera.width / this.worldWidth, camera.height / this.worldHeight))
      this.centerCamera()
    }
    this.scale.on('resize', resize)
    resize()
    this.santa.setDepth(toPixel(this.location.y) + 1)
    const inputKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      return !/^[a-z ]$/.test(key) && /^Key[A-Z]$/.test(event.code) ? event.code.slice(3).toLowerCase() : key
    }
    const keyDown = (event: KeyboardEvent) => {
      const options = this.options()
      if (options.paused || options.title || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement
      if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return
      const key = inputKey(event)
      if (directions[key]) {
        event.preventDefault()
        this.held.set(key, directions[key])
        if (!event.repeat) this.nextDirection = directions[key]
      } else if (!event.repeat && (key === 'e' || (key === ' ' && !target.closest?.('button, a, [role="button"]')))) {
        event.preventDefault()
        this.interact()
      }
    }
    const keyUp = (event: KeyboardEvent) => this.held.delete(inputKey(event))
    const resetKeys = () => {
      this.held.clear()
      this.nextDirection = undefined
    }
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    window.addEventListener('blur', resetKeys)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.options().paused || this.options().title) return
      const point = camera.getWorldPoint(pointer.x, pointer.y)
      const clicked = this.region.entities.find(entity => {
        if (!this.isAvailable(entity)) return false
        const dx = Math.abs(toPixel(entity.x) - point.x)
        const dy = toPixel(entity.y) - point.y
        return dx < (entity.building ? 24 : 10) && dy >= -6 && dy < (entity.building ? 41 : 16)
      })
      if (clicked && this.distance(clicked) <= 1) this.options().onInteract?.(clicked)
      else if (this.nearby && this.distance(this.nearby) <= 1 && !clicked) {
        const dy = Math.abs(toPixel(this.location.y) - point.y)
        const dx = Math.abs(toPixel(this.location.x) - point.x)
        if (dx <= 10 && dy <= 16) this.interact()
      }
    })
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('blur', resetKeys)
      this.scale.off('resize', resize)
    })
  }

  update(_time: number, delta: number) {
    const options = this.options()
    if (options.paused && !options.title) {
      this.held.clear()
      this.nextDirection = undefined
      return
    }
    if (options.interactToken !== this.lastToken) {
      this.lastToken = options.interactToken
      this.interact()
    }
    this.clock += Math.min(delta, 50)
    if (!options.title) this.move(Math.min(delta, 50))
    this.showInteractions()
    this.paintAmbience()
  }

  private centerCamera() {
    const camera = this.cameras.main
    const title = this.options().title
    const preferredX = title ? this.worldWidth / 2 : this.santa.x
    const preferredY = title ? this.santa.y - 35 : this.santa.y - 8
    camera.centerOn(Math.round(preferredX), Math.round(preferredY))
  }

  private canWalk(point: Position) {
    return !isSolid(this.region.map[point.y]?.[point.x], this.options().gateOpen) && !this.interiors.has(`${point.x},${point.y}`)
  }

  private move(delta: number) {
    const options = this.options()
    if (!this.step) {
      const direction = options.direction ?? this.nextDirection ?? Array.from(this.held.values()).at(-1)
      this.nextDirection = undefined
      if (direction) {
        this.facing = direction
        const vector = vectors[direction]
        const to = { x: this.location.x + vector.x, y: this.location.y + vector.y }
        if (this.canWalk(to)) this.step = { to, elapsed: 0 }
      }
    }
    if (this.step) {
      this.step.elapsed += delta
      const amount = Math.min(1, this.step.elapsed / 125)
      this.santa.setPosition(
        Math.round(Phaser.Math.Linear(toPixel(this.location.x), toPixel(this.step.to.x), amount)),
        Math.round(Phaser.Math.Linear(toPixel(this.location.y), toPixel(this.step.to.y), amount)) + 5,
      )
      if (amount === 1) {
        if (this.region.terrain === 'snow' || this.region.terrain === 'ice') {
          this.footprints.push({ x: toPixel(this.location.x), y: toPixel(this.location.y), at: this.clock, facing: this.facing })
        }
        this.location = this.step.to
        this.step = undefined
        options.onMove?.(this.location.x, this.location.y)
      }
    }
    const frame = this.step && !options.reducedMotion ? 1 + (Math.floor(this.clock / 110) % 2) : 0
    this.santa.setTexture(`santa-${this.facing}-${frame}`).setDepth(this.santa.y - 4)
    this.centerCamera()
  }

  private distance(point: Position) {
    return Math.abs(this.location.x - point.x) + Math.abs(this.location.y - point.y)
  }

  private isAvailable(entity: Entity) {
    return entity.kind !== 'collectible' || !this.options().completedEntityIds?.includes(entity.id)
  }

  private closestEntity() {
    const eligible = this.region.entities.filter(entity => this.isAvailable(entity) && this.distance(entity) <= 1)
    const facing = vectors[this.facing]
    return eligible.find(entity => entity.x === this.location.x + facing.x && entity.y === this.location.y + facing.y)
      ?? eligible.find(entity => this.distance(entity) === 0)
      ?? eligible[0] ?? null
  }

  private interact() {
    if (this.options().paused || this.options().title) return
    const entity = this.closestEntity()
    if (entity) this.options().onInteract?.(entity)
  }

  private showInteractions() {
    const options = this.options()
    for (const gate of this.gates) gate.setVisible(!options.gateOpen)
    const closest = options.title ? null : this.closestEntity()
    if (closest !== this.nearby || !this.nearInitialized) {
      this.nearInitialized = true
      this.nearby = closest
      options.onNearby?.(closest)
    }
    for (const entity of this.region.entities) this.icons.get(entity.id)?.setVisible(this.isAvailable(entity))
    this.hint.clear()
    if (options.target) {
      const { x, y } = options.target
      this.hint.lineStyle(4, 0x26364a).strokeRect(toPixel(x) - 8, toPixel(y) - 8, 16, 16)
      this.hint.lineStyle(2, 0xffda70).strokeRect(toPixel(x) - 8, toPixel(y) - 8, 16, 16)
    }
    if (!closest || this.step) return
    const x = toPixel(closest.x)
    const bounce = options.reducedMotion ? 0 : Math.floor((this.clock / 300) % 2)
    const y = toPixel(closest.y) - (closest.building ? 37 : 19) - bounce
    this.hint.fillStyle(0x313b3d, 0.95).fillRect(x - 5, y - 5, 11, 10).fillRect(x - 2, y + 5, 5, 2)
    this.hint.fillStyle(0xf8d67f).fillRect(x - 4, y - 4, 9, 8).fillRect(x - 1, y + 4, 3, 2)
    this.hint.fillStyle(0x7c5844).fillRect(x - 1, y - 2, 2, 3).fillRect(x - 1, y + 2, 2, 1)
  }

  private paintAmbience() {
    const { reducedMotion } = this.options()
    const graphics = this.ambience.clear()
    const t = reducedMotion ? 0 : this.clock
    while (this.footprints.length && this.clock - this.footprints[0].at > 3_500) this.footprints.shift()
    for (const step of this.footprints) {
      if (reducedMotion) continue
      const alpha = 0.24 * (1 - (this.clock - step.at) / 3_500)
      const vertical = step.facing === 'up' || step.facing === 'down'
      graphics.fillStyle(0x667e91, alpha).fillRect(step.x - 3, step.y + 1, vertical ? 2 : 3, vertical ? 3 : 2)
      graphics.fillRect(step.x + 1, step.y - 1, vertical ? 2 : 3, vertical ? 3 : 2)
    }
    for (const [index, ripple] of this.ripples.entries()) {
      const phase = Math.floor(t / 360 + index) % 5
      graphics.fillStyle(0xceeee8, 0.25 + phase * 0.055)
      graphics.fillRect(ripple.x - 3 + phase, ripple.y - 3 + index % 4, 4 + phase % 3, 1)
    }
    for (const [index, lamp] of this.lamps.entries()) {
      const flicker = (Math.floor(t / 125) + index * 3) % 5
      graphics.fillStyle(0xffcd79, 0.07 + flicker * 0.007).fillRect(lamp.x - 8, lamp.y - 7, 17, 14)
      graphics.fillStyle(0xffedb4, 0.13 + flicker * 0.02).fillRect(lamp.x - 4, lamp.y - 4, 9, 8)
    }
    const view = this.cameras.main.worldView
    if (!reducedMotion) {
      for (const [index, chimney] of this.fireplaces.entries()) {
        for (let i = 0; i < 3; i++) {
          const age = Math.floor((t / 125 + i * 7 + index * 2) % 21)
          const x = chimney.x + Math.floor(age / 3)
          graphics.fillStyle(0xe6eee8, 0.42 - age / 65).fillRect(x, chimney.y - age, 3 + Math.floor(age / 7), 2)
        }
      }
      if (this.region.climate !== 'clear') {
        const length = this.region.climate === 'rain' ? 3 : 1
        for (let i = 0; i < 56; i++) {
          const x = Math.floor(view.x + (i * 127 + t * (0.003 + (i % 4) * 0.001)) % Math.max(1, view.width))
          const speed = this.region.climate === 'stars' ? 0 : (length + i % 3) * 0.012
          const y = Math.floor(view.y + (i * 71 + t * speed) % Math.max(1, view.height))
          const shade = this.region.climate === 'rain' ? 0xb7d5db : 0xfffaf0
          graphics.fillStyle(shade, 0.28 + (i % 3) * 0.16).fillRect(x, y, i % 6 === 0 ? 2 : 1, length)
        }
      }
    }
  }
}
