import { useEffect, useRef } from 'react'
import Phaser from 'phaser'
import type { Region } from '../data/regions'
import { useI18n } from '../i18n'
import { DeliveryScene, type Position, type SceneOptions } from './scene'
import './world.css'

export type { Direction } from './art'
export type { Position } from './scene'

type WorldProps = SceneOptions & {
  region: Region
  prompt?: string
  className?: string
}

function renderDimensions(container: HTMLElement) {
  const ratio = Math.max(1, container.clientWidth / 386)
  return {
    width: Math.max(1, Math.round(container.clientWidth / ratio)),
    height: Math.max(1, Math.round(container.clientHeight / ratio)),
  }
}

export function World({ region, prompt, className = '', ...options }: WorldProps) {
  const { t, regionText } = useI18n()
  const wrapper = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const currentOptions = useRef<SceneOptions>(options)
  currentOptions.current = { ...options, label }

  useEffect(() => {
    const container = wrapper.current
    if (!container) return
    const parent = document.createElement('div')
    parent.className = 'game-canvas-host'
    container.append(parent)
    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent,
      ...renderDimensions(container),
      pixelArt: true,
      roundPixels: true,
      disableContextMenu: true,
      banner: false,
      transparent: false,
      backgroundColor: region.colors.sky,
      autoFocus: false,
      input: { keyboard: false, gamepad: false },
      scale: { mode: Phaser.Scale.NONE },
      scene: new DeliveryScene(region, () => currentOptions.current),
      fps: { target: 60 },
    })
    const observer = new ResizeObserver(() => {
      if (!game.isBooted || !container.clientWidth || !container.clientHeight) return
      const dimensions = renderDimensions(container)
      if (game.scale.width !== dimensions.width || game.scale.height !== dimensions.height) {
        game.scale.resize(dimensions.width, dimensions.height)
      }
      game.scale.updateBounds()
    })
    observer.observe(container)
    return () => {
      observer.disconnect()
      game.destroy(true)
      parent.remove()
    }
  }, [region])

  return (
    <div
      className={`game-world ${className}`}
      ref={wrapper}
      role="img"
      aria-label={options.title ? t('Santa outside his workshop in the snow') : t('Playable map of {name}', {name:regionText(region).name})}
    >
      <span ref={label} className="field-hint" aria-hidden="true">{prompt}</span>
    </div>
  )
}

type MinimapProps = { target?: Position; region: Region; position?: Position; className?: string }

export function Minimap({ region, target, position, className = '' }: MinimapProps) {
  const { t, regionText } = useI18n()
  const ref = useRef<HTMLCanvasElement>(null)
  const width = Math.max(...region.map.map(row => row.length))
  const height = region.map.length
  const x = position?.x ?? region.spawn.x
  const y = position?.y ?? region.spawn.y

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < region.map[row].length; column++) {
        const tile = region.map[row][column]
        ctx.fillStyle = tile === '~' ? '#427987' : 'Ttp^*'.includes(tile) ? '#3b655c'
          : '=HRGL'.includes(tile) ? '#a29170' : '#677f76'
        ctx.fillRect(column, row, 1, 1)
      }
    }
    for (const entity of region.entities) {
      if (!entity.building) continue
      ctx.fillStyle = entity.kind === 'delivery' ? '#deb278' : '#9e6358'
      ctx.fillRect(entity.x - 1, entity.y - 2, 3, 2)
    }
    if (target) {
      ctx.fillStyle = "#26364a"
      ctx.fillRect(target.x - 2, target.y - 2, 5, 5)
      ctx.fillStyle = "#ffda70"
      ctx.fillRect(target.x - 1, target.y, 3, 1)
      ctx.fillRect(target.x, target.y - 1, 1, 3)
    }
    ctx.fillStyle = '#34363b'
    ctx.fillRect(x - 1, y - 1, 3, 3)
    ctx.fillStyle = '#f7f3e8'
    ctx.fillRect(x, y, 1, 1)
  }, [region, target, width, height, x, y])

  return (
    <canvas
      width={width}
      height={height}
      ref={ref}
      className={`game-minimap ${className}`}
      role="img"
      aria-label={t('Map overview of {name}, Santa at tile {x}, {y}', {name:regionText(region).name, x:x + 1, y:y + 1})}
    />
  )
}
