import { canStep, nextStep, turnTowards, blocksBuilding } from './navigation'
import Phaser from 'phaser'
import type { Entity, Region } from '../data/regions'
import { buildingArt, entityArt, featureArt, groundArt, pixelCanvas, santaArt, TILE_SIZE, type Direction } from './art'

export type Position = { x: number; y: number }

export type SceneOptions = {
  label?: { current: HTMLSpanElement | null }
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
  intro?: boolean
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
  private bearing?: number
  private bump?: Position & { at: number }
  private landed = false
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
  private readonly stars: Position[] = []
  private readonly celebrations = new Map<Entity, number>()
  private completed = new Set<string>()
  private readonly footprints: (Position & { at: number; facing: Direction })[] = []
  private readonly worldWidth: number
  private readonly worldHeight: number

  constructor(private readonly region: Region, private readonly options: () => SceneOptions) {
    super()
    this.worldWidth = Math.max(...region.map.map(row => row.length)) * TILE_SIZE
    this.worldHeight = region.map.length * TILE_SIZE
    const first = options().position
    // Older saves can be on the far side of a newly repaired gate.
    this.location = first && this.canWalk(first) && nextStep(first, region.spawn, p => this.canWalk(p), p => this.isTree(p))
      ? first : { ...region.spawn }
    this.lastToken = options().interactToken
  }

  create() {
    // Keep the route and collision tiles unchanged under the twilight palette.
    const landscape = this.region.day === 1 ? { ...this.region, colors: {
      ...this.region.colors, ground: '#bfd5ed', groundAlt: '#b6cde7', path: '#9bafce',
      water: '#507eaa', tree: '#245063',
    } } : this.region
    const { canvas, ctx } = pixelCanvas(40, 40)
    const light = ctx.createRadialGradient(20, 20, 0, 20, 20, 20)
    light.addColorStop(0, 'rgba(255,232,136,.78)')
    light.addColorStop(.42, 'rgba(255,173,59,.31)')
    light.addColorStop(1, 'rgba(255,171,56,0)')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 40, 40)
    this.textures.addCanvas('halo', canvas)
    const illuminate = (x: number, y: number, scale: number, depth: number) =>
      this.add.image(x, y, 'halo').setScale(scale).setDepth(depth)
    this.completed = new Set(this.options().completedEntityIds)
    const saved = this.options().position
    if (saved && (saved.x !== this.location.x || saved.y !== this.location.y)) {
      this.options().onMove?.(this.location.x, this.location.y)
    }
    this.textures.addCanvas('ground', groundArt(landscape))
    this.add.image(0, 0, 'ground').setOrigin(0)
    for (let y = 0; y < this.region.map.length; y++) {
      for (let x = 0; x < this.region.map[y].length; x++) {
        const tile = this.region.map[y][x]
        const X = toPixel(x)
        const Y = toPixel(y)
        if (tile === '~' && (x + y * 7) % 3 === 0) this.ripples.push({ x: X, y: Y })
        if (tile === '+' || tile === 'L') {
          this.lamps.push({ x: X, y: Y - 12 })
          illuminate(X, Y - 12, 1, Y + .5)
        }
        if (tile === '*') {
          this.stars.push({ x: X, y: Y - 22 })
          illuminate(X, Y - 22, .45, Y + .5)
        }
        if (!'Ttp^#G+L*'.includes(tile)) continue
        const key = `feature-${tile}`
        if (!this.textures.exists(key)) this.textures.addCanvas(key, featureArt(tile, landscape))
        const sprite = this.add.image(X, Y + 5, key).setOrigin(0.5, 1).setDepth(Y)
        if (tile === 'G') this.gates.push(sprite)
      }
    }
    for (const [index, entity] of this.region.entities.entries()) {
      const X = toPixel(entity.x)
      const Y = toPixel(entity.y)
      const key = `entity-${entity.id}`
      if (entity.building) {
        this.textures.addCanvas(key, buildingArt(entity.building, landscape, index))
        if (['workshop', 'house', 'station'].includes(entity.building)) {
          const offset = entity.building === 'house' ? 12 : 15
          for (const side of [-1, 1]) illuminate(X + side * offset, Y - 10, .68, Y - .5)
          this.fireplaces.push({ x: X + (entity.building === 'house' ? 11 : 14), y: Y - 45 })
        }
      } else {
        if (this.region.day === 1 && entity.kind === 'quest') {
          this.textures.addCanvas('tree-fixed', featureArt('*', landscape))
          this.textures.addCanvas(key, featureArt('*', landscape, -6))
        } else this.textures.addCanvas(key, entityArt(entity.kind, this.region.day >= 3 && this.region.day < 25))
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
    this.santa.setDepth(this.worldHeight + 2)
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
    if (this.step) this.landed = true
    if (options.intro && !this.landed && !options.reducedMotion && this.clock < 800) {
      const phase = this.clock / 800
      const lift = phase < .75 ? 62 * (1 - (phase / .75) ** 2) : 5 * Math.sin((phase - .75) * Math.PI * 4)
      this.santa.y -= Math.round(lift)
      this.santa.setDepth(this.worldHeight + 2)
    }
    this.showInteractions(delta)
    const label = options.label?.current
    if (label?.textContent) {
      // Anchor to the rendered sprite even when the camera stops at a map edge.
      const camera = this.cameras.main
      const x = (this.santa.x - camera.scrollX - camera.width / 2) * camera.zoom / camera.width + .5
      const y = (this.santa.y - camera.scrollY - camera.height / 2) * camera.zoom / camera.height + .5
      const margin = label.offsetWidth / 2 + 3
      label.style.left = 'clamp(' + margin + 'px,' + (100 * x) + '%,calc(100% - ' + margin + 'px))'
      label.style.top = (100 * y) + '%'
      label.classList.toggle('above', y > .72 || Boolean(options.target && options.target.y > this.location.y && y > .46))
    }
    this.paintAmbience()
  }

  private centerCamera() {
    const camera = this.cameras.main
    const title = this.options().title
    const preferredX = title ? this.worldWidth / 2 : this.step ? this.santa.x : toPixel(this.location.x)
    const preferredY = title ? this.santa.y - 35 : this.step ? this.santa.y - 8 : toPixel(this.location.y) - 3
    camera.centerOn(Math.round(preferredX), Math.round(preferredY))
  }

  private isTree(p: Position) {
    return 'Ttp*'.includes(this.region.map[p.y]?.[p.x]) && !blocksBuilding(this.region.entities, p)
  }

  private canWalk(point: Position) {
    return !isSolid(this.region.map[point.y]?.[point.x], this.options().gateOpen) && !blocksBuilding(this.region.entities, point)
  }

  private move(delta: number) {
    const options = this.options()
    if (!this.step) {
      const direction = options.direction ?? this.nextDirection ?? Array.from(this.held.values()).at(-1)
      this.nextDirection = undefined
      if (direction) {
        this.facing = direction
        const keys = options.direction ? [direction] : [...this.held.values()]
        const dx = Number(keys.includes('right')) - Number(keys.includes('left'))
        const dy = Number(keys.includes('down')) - Number(keys.includes('up'))
        const vector = keys.length ? {x:dx,y:dy} : vectors[direction]
        const to = { x:this.location.x+vector.x, y:this.location.y+vector.y }
        if ((vector.x || vector.y) && canStep(this.location, to, p => this.canWalk(p),
          p => this.isTree(p))) {
          this.step = { to, elapsed: 0 }
          this.bump = undefined
        } else if (!this.bump || this.clock - this.bump.at > 400) {
          this.bump = { ...vector, at: this.clock }
        }
      }
    }
    if (!this.step) {
      const age = this.bump ? this.clock - this.bump.at : Infinity
      const recoil = options.reducedMotion || age >= 180 ? 0 : Math.round(3 * Math.sin(age * Math.PI / 90))
      this.santa.setPosition(toPixel(this.location.x) + recoil * (this.bump?.x ?? 0),
        toPixel(this.location.y) + 5 + recoil * (this.bump?.y ?? 0))
    }
    if (this.step) {
      this.step.elapsed += delta
      const diagonal = this.step.to.x !== this.location.x && this.step.to.y !== this.location.y
      const amount = Math.min(1, this.step.elapsed / (diagonal ? 160 * Math.SQRT2 : 160))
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
    this.santa.setTexture(`santa-${this.facing}-${frame}`).setDepth(this.worldHeight + 2)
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
    return eligible.find(entity => entity.id === this.options().target?.id)
      ?? eligible.find(entity => entity.x === this.location.x + facing.x && entity.y === this.location.y + facing.y)
      ?? eligible.find(entity => this.distance(entity) === 0)
      ?? eligible[0] ?? null
  }

  private interact() {
    if (this.options().paused || this.options().title) return
    const entity = this.closestEntity()
    if (entity) this.options().onInteract?.(entity)
  }

  private showInteractions(delta: number) {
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
    if (this.bump && this.clock - this.bump.at < 170) {
      const x = toPixel(this.location.x) + this.bump.x * 9
      const y = toPixel(this.location.y) + this.bump.y * 9
      this.hint.fillStyle(0xfff2b7).fillRect(x-3,y,7,1).fillRect(x,y-3,1,7)
    }
    if (options.intro && !options.reducedMotion && !this.landed && this.clock > 580 && this.clock < 1120) {
      const phase = (this.clock - 580) / 540
      for (let i = -6; i <= 6; i++) {
        const x = this.santa.x + Math.round(i * (1 + 3 * phase))
        const y = this.santa.y - Math.round((6 + (i*i)%9) * Math.sin(phase * Math.PI))
        this.hint.fillStyle(0xf4fcff, 1 - phase).fillRect(x,y,3,3)
      }
    }
    if (options.completedEntityIds) {
      const done = options.completedEntityIds
      for (const entity of this.region.entities) {
        if (this.region.day === 1 && entity.kind === 'quest' && done.includes(entity.id)) {
          this.icons.get(entity.id)?.setTexture('tree-fixed')
        }
        if (entity.kind !== 'delivery' || !done.includes(entity.id)) continue
        if (!this.completed.has(entity.id)) {
          this.completed.add(entity.id)
          if (!options.reducedMotion) this.celebrations.set(entity, this.clock)
        }
        // A wrapped parcel remains on the doorstep of each fulfilled order.
        const x = toPixel(entity.x) + 7, y = toPixel(entity.y) - 1
        this.hint.fillStyle(0x632742).fillRect(x, y, 8, 7)
        this.hint.fillStyle(0xed424a).fillRect(x + 1, y + 1, 6, 5)
        this.hint.fillStyle(0xffdb72).fillRect(x + 3, y, 2, 6).fillRect(x, y + 2, 8, 1)
        this.hint.fillRect(x + 1, y - 2, 2, 2).fillRect(x + 5, y - 2, 2, 2)
      }
    }
    for (const [entity, at] of this.celebrations) {
      const age = (this.clock - at) / 1100
      if (age >= 1 || options.reducedMotion) {
        this.celebrations.delete(entity)
        continue
      }
      // A resident peeks out of the window and waves as the parcel lands.
      if (entity.building === 'house') {
        const wx = toPixel(entity.x) - 12, wy = toPixel(entity.y) - 13
        this.hint.fillStyle(0xffdf72, .55).fillCircle(wx,wy,8)
        this.hint.fillStyle(0x42263b).fillRect(wx-4,wy-5,9,10)
        this.hint.fillStyle(0xffc49a).fillRect(wx-3,wy-2,7,5)
          .fillRect(wx+5,wy-2-Math.round(Math.sin(age*22)*2),2,3)
        this.hint.fillStyle(0x271c35).fillRect(wx-2,wy,1,1).fillRect(wx+2,wy,1,1)
        this.hint.fillStyle(0xd93647).fillRect(wx-3,wy-4,7,2)
      }
      const x = toPixel(entity.x) + 11, y = toPixel(entity.y) - 36 - Math.round(age * 17)
      this.hint.fillStyle(0xd62f48, 1 - age ** 3).fillRect(x - 4, y - 2, 3, 2).fillRect(x + 1, y - 2, 3, 2)
      for (let j = 0; j < 5; j++) this.hint.fillRect(x - 5 + j, y + j, 10 - j * 2, 1)
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5, r = 5 + age * 24
        this.hint.fillStyle(i % 2 ? 0xffde65 : 0xfff7df, 1 - age)
          .fillRect(x + Math.round(Math.cos(angle) * r), y + Math.round(Math.sin(angle) * r), 2, 2)
      }
    }
    if (options.target) {
      const { x, y } = options.target
      const mentor = options.target.kind === 'mentor'
      const radius = mentor ? 6 : 9
      const tx = toPixel(x), ty = toPixel(y)
      const height = options.target.building ? 50 : mentor ? 24 : 32
      const bob = options.reducedMotion ? 0 : Math.round(Math.sin(this.clock / 230) * 2)
      const topY = Math.max(7, ty - height + bob)
      this.hint.fillStyle(0x182544).fillTriangle(tx-7,topY-5,tx+7,topY-5,tx,topY+4)
      this.hint.fillStyle(0xffda56).fillTriangle(tx-5,topY-4,tx+5,topY-4,tx,topY+2)
      if (this.distance(options.target) > 1) {
        const angle = Math.atan2(ty + 5 - this.santa.y, tx - this.santa.x)
        this.bearing = options.reducedMotion ? angle : turnTowards(this.bearing ?? angle, angle, delta)
        const a = Math.cos(this.bearing), b = Math.sin(this.bearing)
        const px = this.santa.x + a * 17
        const py = this.santa.y - 10 + b * 17
        const shape = [[5,0],[-2,-5],[-2,-2],[-6,-2],[-6,2],[-2,2],[-2,5]]
          .map(([u,v])=>new Phaser.Math.Vector2(Math.round(px+a*u-b*v),Math.round(py+b*u+a*v)))
        this.hint.lineStyle(3,0x19203b).strokePoints(shape,true)
        this.hint.fillStyle(0xffdb53).fillPoints(shape,true)
      }
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        const left = toPixel(x) + radius * dx
        const top = toPixel(y) + (mentor ? -5 : 0) + radius * dy
        for (const [width, color] of [[mentor ? 3 : 4, 0x222742], [mentor ? 1 : 2, 0xffda70]]) {
          this.hint.lineStyle(width, color).beginPath().moveTo(left - dx * 4, top)
            .lineTo(left, top).lineTo(left, top - dy * 4).strokePath()
        }
      }
    }
    if (closest === options.target || !closest || this.step) return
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
    for (const [index, star] of this.stars.entries()) {
      if ((Math.floor(t / 200) + index * 3) % 11 < 2) {
        graphics.fillStyle(0xfffbd1).fillRect(star.x - 3, star.y, 7, 1).fillRect(star.x, star.y - 3, 1, 7)
      }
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
