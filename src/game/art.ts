import type { Building, Entity, Region } from '../data/regions'

export const TILE_SIZE = 16
export type Direction = 'up' | 'down' | 'left' | 'right'

export function pixelCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  return { canvas, ctx }
}

function rect(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}

function tone(color: string, amount: number) {
  const hex = color.slice(1)
  if (hex.length !== 6) return color
  const rgb = [0, 2, 4].map(offset => Math.min(255, Math.max(0, parseInt(hex.slice(offset, offset + 2), 16) + amount)))
  return '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join('')
}

function dither(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, seed: number) {
  const a = ((seed * 31) % 13 + 13) % 13
  const b = ((seed * 17) % 12 + 12) % 12
  rect(ctx, color, x + a, y + b, 2, 1)
  if (seed % 3 === 0) rect(ctx, color, x + (a + 7) % 13, y + (b + 9) % 13, 1, 1)
}

function isPath(tile = '') {
  return '=HRGL'.includes(tile) && !!tile
}

export function groundArt(region: Region) {
  const { map, colors, terrain } = region
  const { canvas, ctx } = pixelCanvas(Math.max(...map.map(row => row.length)) * TILE_SIZE, map.length * TILE_SIZE)
  const snow = terrain === 'snow' || terrain === 'ice'
  const paved = terrain === 'stone' || terrain === 'dark'
  const pathAt = (x: number, y: number) => isPath(map[y]?.[x])
  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[y].length; x++) {
      const tile = map[y][x]
      const X = x * TILE_SIZE
      const Y = y * TILE_SIZE
      const seed = (x * 73 + y * 47 + x * y * 13) % 89
      const tileColor = seed % 7 === 1 ? colors.groundAlt : colors.ground
      rect(ctx, tileColor, X, Y, 16, 16)
      dither(ctx, X, Y, snow ? tone(colors.groundAlt, -10) : tone(colors.groundAlt, -5), seed)
      if (paved && seed % 2 === 0) {
        rect(ctx, tone(colors.ground, -8), X + seed % 4, Y + 9, 9, 1)
        rect(ctx, tone(colors.ground, 8), X + seed % 4, Y + 8, 6, 1)
      }
      if (pathAt(x, y)) {
        rect(ctx, tone(colors.path, 13), X + 1, Y + 1, 14, 14)
        rect(ctx, colors.path, X + 2, Y + 2, 12, 12)
        if (pathAt(x, y - 1)) rect(ctx, colors.path, X + 2, Y, 12, 2)
        if (pathAt(x, y + 1)) rect(ctx, colors.path, X + 2, Y + 14, 12, 2)
        if (pathAt(x - 1, y)) rect(ctx, colors.path, X, Y + 2, 2, 12)
        if (pathAt(x + 1, y)) rect(ctx, colors.path, X + 14, Y + 2, 2, 12)
        dither(ctx, X, Y, tone(colors.path, -12), seed)
        if (paved) {
          rect(ctx, tone(colors.path, -18), X + 2, Y + 7, 12, 1)
          rect(ctx, tone(colors.path, 12), X + 3, Y + 8, 10, 1)
          rect(ctx, tone(colors.path, -14), X + (x % 2 ? 4 : 10), Y + 2, 1, 5)
        }
      }
      if (tile === '~') {
        rect(ctx, colors.water, X, Y, 16, 16)
        const shore = snow ? tone(colors.groundAlt, -5) : tone(colors.water, 42)
        const silt = tone(colors.water, -23)
        if (map[y - 1]?.[x] !== '~') {
          rect(ctx, shore, X, Y, 16, 2)
          rect(ctx, silt, X + 2, Y + 2, 12, 2)
        }
        if (map[y + 1]?.[x] !== '~') rect(ctx, shore, X, Y + 14, 16, 2)
        if (map[y]?.[x - 1] !== '~') rect(ctx, shore, X, Y, 2, 16)
        if (map[y]?.[x + 1] !== '~') rect(ctx, shore, X + 14, Y, 2, 16)
        dither(ctx, X, Y, tone(colors.water, 30), seed)
        rect(ctx, tone(colors.water, -18), X + 4 + seed % 4, Y + 7, 5, 1)
      }
      if (tile === 'H' || tile === 'R') {
        const horizontal = [map[y]?.[x - 1], map[y]?.[x + 1]].some(neighbor => neighbor === tile)
          || ![map[y - 1]?.[x], map[y + 1]?.[x]].some(neighbor => neighbor === tile)
        drawCrossing(ctx, X, Y, tile, horizontal)
      }
      if (tile === ':') {
        const petals = snow ? '#f0899d' : (seed % 2 ? '#f48881' : '#f4bd58')
        for (const [dx, dy] of [[3, 10], [9, 5], [12, 12]]) {
          rect(ctx, colors.tree, X + dx, Y + dy + 1, 1, 3)
          rect(ctx, petals, X + dx - 1, Y + dy, 3, 2)
          rect(ctx, '#ffed9c', X + dx, Y + dy, 1, 1)
        }
      }
    }
  }
  return canvas
}

function drawCrossing(ctx: CanvasRenderingContext2D, x: number, y: number, tile: 'H' | 'R', horizontal: boolean) {
  ctx.save()
  ctx.translate(x + 8, y + 8)
  if (!horizontal) ctx.rotate(Math.PI / 2)
  ctx.translate(-8, -8)
  if (tile === 'H') {
    rect(ctx, '#462e32', 0, 1, 16, 14)
    for (let i = 0; i < 16; i += 4) {
      rect(ctx, '#a76f47', i, 2, 3, 12)
      rect(ctx, '#c99159', i, 2, 1, 10)
    }
    rect(ctx, '#63423f', 0, 2, 16, 2)
    rect(ctx, '#63423f', 0, 12, 16, 2)
    rect(ctx, '#d5a66c', 0, 1, 16, 1)
  } else {
    for (let i = 0; i < 16; i += 4) {
      rect(ctx, '#523b43', i, 2, 2, 12)
      rect(ctx, '#936857', i, 3, 1, 10)
    }
    for (const j of [4, 10]) {
      rect(ctx, '#3d424b', 0, j, 16, 2)
      rect(ctx, '#a1a5ac', 0, j, 16, 1)
    }
  }
  ctx.restore()
}

export function featureArt(tile: string, region: Region, starOffset = 0) {
  const { canvas, ctx } = pixelCanvas(24, 29)
  const { terrain, colors } = region
  const winter = terrain === 'snow' || terrain === 'ice'
  const shadow = tone(colors.groundAlt, -26)
  const evergreen = colors.tree
  if (tile === 'T' || tile === '*' || tile === 't' || tile === 'p') {
    rect(ctx, shadow, 5, 24, 15, 3)
    rect(ctx, shadow, 8, 27, 12, 1)
    rect(ctx, '#4c353b', 10, 16, 4, 11)
    rect(ctx, '#98674b', 10, 19, 2, 7)
  }
  if (tile === 'T' || tile === '*') {
    const dark = tone(evergreen, -26)
    const bright = tone(evergreen, 22)
    for (const [top, radius] of [[2, 5], [8, 7], [14, 9]]) {
      for (let row = 0; row < 7; row++) {
        const width = Math.min(radius, Math.floor(row * 1.5) + 1)
        rect(ctx, dark, 11 - width, top + row, width * 2 + 2, 3)
        rect(ctx, evergreen, 11 - width, top + row, width * 2 + 1, 2)
        rect(ctx, bright, 12 - width, top + row, Math.max(1, width - 1), 1)
      }
      if (winter) {
        const start = radius - 2
        rect(ctx, '#e6f7ee', 11 - start, top + 4, start + 3, 2)
        rect(ctx, '#deede8', 12, top + 6, start - 1, 1)
        rect(ctx, '#a8c7c9', 11 - start, top + 6, 4, 1)
      }
    }
    if (tile === '*') {
      rect(ctx, '#f6c25f', 11 + starOffset, 0, 3, 5)
      rect(ctx, '#ffef9a', 10 + starOffset, 2, 5, 2)
      for (const [x, y, color] of [[7, 13, '#e75a62'], [14, 9, '#ffcf70'], [13, 16, '#fc8290'], [17, 19, '#ffda82'], [5, 20, '#da4354'], [10, 22, '#ffde80']] as const) {
        rect(ctx, '#1a3630', x, y + 1, 3, 2)
        rect(ctx, color, x, y, 2, 2)
      }
    }
  }
  if (tile === 't') {
    rect(ctx, tone(evergreen, -20), 4, 8, 16, 13)
    rect(ctx, tone(evergreen, -20), 7, 5, 11, 18)
    rect(ctx, evergreen, 4, 10, 14, 8)
    rect(ctx, evergreen, 7, 5, 10, 14)
    rect(ctx, tone(evergreen, 20), 6, 9, 7, 6)
    if (winter) {
      rect(ctx, '#f0f8ee', 9, 5, 6, 3)
      rect(ctx, '#d6eae2', 6, 8, 7, 2)
      rect(ctx, '#dceee8', 14, 14, 4, 1)
    } else {
      for (const [x, y] of [[6, 12], [12, 7], [15, 14], [9, 18]]) rect(ctx, '#e89e62', x, y, 2, 2)
    }
  }
  if (tile === 'p') {
    rect(ctx, '#a9794e', 12, 9, 3, 10)
    rect(ctx, '#d2a45d', 11, 14, 2, 10)
    for (let x = 1; x <= 22; x++) {
      const y = 4 + Math.floor(Math.abs(12 - x) / 3)
      rect(ctx, evergreen, x, y, 1, 4)
      if (x % 2) rect(ctx, tone(evergreen, 29), x, y, 1, 2)
    }
    for (const [x, y] of [[6, 9], [10, 4], [16, 7], [18, 10]]) rect(ctx, tone(evergreen, 17), x, y, 4, 2)
    rect(ctx, '#ba7443', 11, 8, 6, 3)
  }
  if (tile === '^') {
    const base = terrain === 'sand' ? '#966846' : terrain === 'dark' ? '#48426e' : '#68778d'
    rect(ctx, shadow, 3, 25, 19, 3)
    for (let y = 6; y <= 25; y++) {
      const scale = Math.floor((y - 6) / 2.1)
      const left = 11 - scale
      const right = 14 + scale
      rect(ctx, tone(base, -25), left, y, right - left, 1)
      rect(ctx, base, left + 1, y, 12 - left, 1)
      if (y < 15 || y % 4 === 0) rect(ctx, winter ? '#edf3de' : tone(base, 28), left + 2, y, Math.max(1, 13 - left - (y > 14 ? 2 : 0)), 1)
    }
  }
  if (tile === '#' || tile === 'G') {
    const bar = tile === 'G' ? '#a1494c' : '#805d51'
    rect(ctx, shadow, 3, 25, 21, 2)
    rect(ctx, tone(bar, -29), 2, 18, 20, 7)
    for (let x = 3; x < 20; x += 6) {
      rect(ctx, tone(bar, -37), x, 15, 4, 12)
      rect(ctx, bar, x, 16, 3, 9)
      rect(ctx, winter ? '#ecefdf' : tone(bar, 20), x, 15, 3, 1)
    }
    rect(ctx, tone(bar, 13), 3, 19, 18, 2)
    if (tile === 'G') {
      rect(ctx, '#50383d', 10, 19, 6, 7)
      rect(ctx, '#fac866', 11, 20, 4, 4)
      rect(ctx, '#7b4b31', 12, 22, 2, 2)
    }
  }
  if (tile === '+' || tile === 'L') {
    rect(ctx, shadow, 9, 25, 8, 2)
    rect(ctx, '#393e4d', 11, 14, 3, 12)
    rect(ctx, '#6a6061', 11, 15, 1, 10)
    rect(ctx, '#353441', 8, 9, 9, 7)
    rect(ctx, '#aa7650', 9, 9, 7, 5)
    rect(ctx, '#f6c46c', 10, 10, 5, 4)
    rect(ctx, '#fff2ae', 11, 10, 2, 3)
    rect(ctx, winter ? '#ecefdf' : '#755956', 9, 8, 7, 1)
    rect(ctx, '#45404a', 11, 6, 3, 2)
  }
  return canvas
}

export function buildingArt(kind: Building, region: Region, variant: number) {
  const { canvas, ctx } = pixelCanvas(56, 49)
  const { colors, terrain } = region
  const snowy = terrain === 'snow' || terrain === 'ice'
  const wall = colors.wall
  const roof = tone(colors.roof, (variant % 3 - 1) * 12)
  const outline = tone(wall, -64)
  const shade = tone(wall, -19)
  const light = tone(wall, 15)
  if (kind === 'workshop') {
    // Parcel depot with a sawtooth roof, candy-stripe canopy and open loading bay.
    const line = '#162942', trim = '#ffda78', cream = '#fff2d7'
    rect(ctx, tone(colors.groundAlt,-28), 4,42,49,5)
    rect(ctx,line,4,15,48,29)
    rect(ctx,'#21667a',6,17,44,25)
    rect(ctx,'#469c9b',7,19,42,6)
    rect(ctx,line,38,1,8,17)
    rect(ctx,'#bb5345',40,3,4,10)
    rect(ctx,cream,37,1,10,2)
    for (let i=0;i<3;i++) {
      const x = 4+i*16
      for (let y=0;y<10;y++) {
        const width = 3+Math.floor(y*1.45)
        rect(ctx,line,x+16-width,6+y,width,1)
        if(y>2) rect(ctx,'#f9ba5d',x+18-width,6+y,width-4,1)
      }
      rect(ctx,snowy?cream:trim,x+10,5,7,2)
      rect(ctx,line,x+11,8,1,8)
    }
    rect(ctx,line,16,20,24,24)
    rect(ctx,'#754148',18,23,20,19)
    for(let j=0;j<5;j++) rect(ctx,'#412e41',18,24+j*4,20,1)
    for (const x of [3,39]) {
      windowArt(ctx,x+3,30)
      rect(ctx,line,x,22,14,5)
    }
    rect(ctx,line,2,18,52,7)
    for (let i=0;i<10;i++) {
      rect(ctx,i%2?cream:'#d44246',3+5*i,19,5,5)
      rect(ctx,i%2?'#cbafa1':'#8b3042',3+5*i,24,5,2)
    }
    // Oversize bow and ribbon identify the refill point from any direction.
    rect(ctx,line,19,9,18,16)
    rect(ctx,'#e24547',20,10,16,14)
    rect(ctx,'#ff8370',20,10,16,2)
    rect(ctx,trim,20,14,16,3)
    rect(ctx,trim,26,9,4,15)
    for(const x of [22,29]) {
      rect(ctx,line,x-1,4,7,6)
      rect(ctx,trim,x,5,5,4)
      rect(ctx,'#bd473d',x+1,6,3,2)
    }
    for(const x of [19,29]) {
      rect(ctx,line,x,35,9,8)
      rect(ctx,x===19?'#3b9e87':'#d7414a',x+1,36,7,6)
      rect(ctx,trim,x+3,36,2,6)
    }
    rect(ctx,'#e7c087',15,43,26,2)
    return canvas
  }
  if (kind === 'portal') {
    rect(ctx, tone(colors.groundAlt, -26), 8, 43, 41, 4)
    rect(ctx, '#34304d', 10, 38, 8, 7)
    rect(ctx, '#34304d', 38, 38, 8, 7)
    for (let y = 5; y < 40; y++) {
      const rise = Math.max(0, 12 - Math.floor(y * 0.48))
      const x = 8 + rise
      const length = 40 - 2 * rise
      rect(ctx, '#342e54', x, y, length, 1)
      rect(ctx, '#8a79a9', x + 1, y, length - 2, 1)
      if (y > 12) rect(ctx, y % 4 === 0 ? '#b6eedd' : '#508d99', x + 7, y, length - 14, 1)
    }
    rect(ctx, '#fbd78a', 26, 9, 4, 5)
    rect(ctx, '#e2d9eb', 11, 42, 35, 2)
    rect(ctx, '#84759d', 18, 43, 21, 3)
    return canvas
  }
  const tower = kind === 'tower'
  const broad = kind !== 'house' && !tower
  const left = tower ? 14 : broad ? 4 : 7
  const right = 56 - left
  rect(ctx, tone(colors.groundAlt, -29), left - 1, 42, right - left + 5, 4)
  rect(ctx, tone(colors.groundAlt, -21), left + 2, 46, right - left + 2, 1)
  rect(ctx, outline, left, 19, right - left, 25)
  rect(ctx, wall, left + 2, 20, right - left - 4, 21)
  rect(ctx, light, left + 2, 22, 4, 18)
  rect(ctx, shade, right - 7, 22, 5, 19)
  rect(ctx, shade, left + 2, 40, right - left - 4, 2)
  for (let y = 25; y <= 39; y += 4) {
    rect(ctx, shade, left + 3, y, right - left - 7, 1)
    rect(ctx, light, left + 3, y + 1, 5, 1)
  }
  if (!tower && kind !== 'market') {
    const chimneyX = right - 14
    rect(ctx, '#643e49', chimneyX, 3, 8, 16)
    rect(ctx, '#9b6061', chimneyX, 4, 3, 13)
    rect(ctx, '#493542', chimneyX - 1, 1, 10, 4)
    rect(ctx, snowy ? '#eef4e8' : '#c48975', chimneyX - 1, 1, 10, 1)
  }
  const eave = tower ? 19 : 23
  const top = tower ? 1 : broad ? 6 : 9
  for (let y = top; y <= eave; y++) {
    const progress = (y - top) / (eave - top)
    const edge = left + Math.floor((23 - left) * (1 - progress))
    const width = 56 - 2 * edge
    rect(ctx, tone(roof, -43), edge - 1, y, width + 2, 1)
    rect(ctx, y % 4 === 0 ? tone(roof, -23) : y % 4 === 1 ? tone(roof, 13) : roof, edge, y, width, 1)
    if (snowy && y <= top + 4) rect(ctx, y % 2 ? '#edf1e0' : '#bcd5d2', edge, y, Math.floor(width * .65), 1)
    if (snowy && y > top + 4 && y % 5 === 0) rect(ctx, '#e9f2e6', edge + 1, y, 5 + y % 9, 1)
  }
  rect(ctx, tone(roof, -40), left - 2, eave + 1, right - left + 4, 2)
  if (snowy) {
    rect(ctx, '#edf2e5', left, eave + 1, Math.floor((right - left) * .53), 1)
    for (const x of [left + 1, left + 7, right - 5]) rect(ctx, '#d6e9e1', x, eave + 2, 2, 2)
  }
  const door = kind === 'depot' || kind === 'port' ? '#4f6262' : '#65433d'
  rect(ctx, outline, 23, 31, 10, 12)
  rect(ctx, door, 24, 32, 8, 10)
  rect(ctx, tone(door, 29), 24, 32, 2, 10)
  rect(ctx, '#f5ca74', 30, 37, 1, 1)
  rect(ctx, '#b0a395', 23, 43, 10, 2)
  if (tower) {
    windowArt(ctx, 24, 22)
  } else {
    windowArt(ctx, left + 5, 30)
    windowArt(ctx, right - 13, 30)
  }
  if (kind === 'market' || kind === 'station') {
    const sign = kind === 'market' ? '#9b434b' : '#2e624c'
    rect(ctx, outline, 19, 24, 18, 6)
    rect(ctx, sign, 20, 25, 16, 4)
    rect(ctx, '#e6c16d', 23, 26, 10, 1)
    rect(ctx, '#e6c16d', 26, 27, 4, 1)
  } else if (kind === 'house') {
    if (snowy) {
      for (let i = 0; i < 9; i++) {
        const x = 8 + i * 5, y = 26 + i % 2
        rect(ctx, '#214459', x, y, 5, 1)
        rect(ctx, ['#e83c50', '#fff398', '#4adcb5'][i % 3], x + 1, y + 1, 2, 2)
      }
    }
    rect(ctx, '#3a6450', 26, 26, 4, 4)
    rect(ctx, '#de735f', 27, 27, 1, 1)
  }
  if (broad && kind !== 'port') {
    for (let x = left + 2; x < right; x += 4) {
      rect(ctx, '#314c42', x, eave + 3 + x % 3, 3, 1)
      rect(ctx, x % 3 ? '#f7c96c' : '#e8786c', x + 1, eave + 4 + x % 3, 1, 1)
    }
  }
  if (kind === 'market') {
    rect(ctx, '#584052', left + 2, 29, right - left - 4, 5)
    for (let x = left + 3; x < right - 3; x += 4) {
      rect(ctx, x % 8 > 3 ? '#d75e59' : '#f4d9a7', x, 28, 4, 4)
      rect(ctx, x % 8 > 3 ? '#a9454c' : '#cead84', x, 32, 4, 2)
    }
  }
  if (kind === 'port' || kind === 'depot' || kind === 'station') {
    const mark = kind === 'station' ? '#e4d2a9' : '#ad7447'
    for (const [x, y] of [[left - 1, 38], [right - 5, 39]]) {
      rect(ctx, '#443c45', x, y, 7, 6)
      rect(ctx, mark, x + 1, y + 1, 5, 4)
      rect(ctx, '#e6b875', x + 1, y + 1, 5, 1)
      rect(ctx, '#76503c', x + 3, y + 2, 1, 3)
    }
  }
  if (kind === 'tower') {
    rect(ctx, '#533c4c', 23, 8, 10, 10)
    rect(ctx, '#e2b976', 24, 9, 8, 8)
    rect(ctx, '#f5e4b7', 25, 10, 6, 6)
    rect(ctx, '#65505d', 27, 11, 1, 3)
    rect(ctx, '#65505d', 28, 13, 2, 1)
  }
  return canvas
}

function windowArt(ctx: CanvasRenderingContext2D, x: number, y: number) {
  rect(ctx, '#65464a', x, y, 8, 8)
  rect(ctx, '#e9924e', x + 1, y + 1, 6, 6)
  rect(ctx, '#ffe599', x + 1, y + 1, 3, 4)
  rect(ctx, '#fbb86c', x + 5, y + 2, 2, 3)
  rect(ctx, '#805448', x + 4, y, 1, 7)
  rect(ctx, '#805448', x, y + 4, 8, 1)
  rect(ctx, '#9e7057', x - 1, y + 7, 10, 1)
}

export function santaArt(direction: Direction, frame: number) {
  const { canvas, ctx } = pixelCanvas(16, 23)
  const maroon = '#612c3d'
  const red = '#c43846'
  const redLight = '#ed5a50'
  const white = '#f9f2db'
  const cream = '#dacabb'
  const black = '#292c3d'
  const skin = '#edaa83'
  const left = direction === 'left'
  const side = left || direction === 'right'
  const away = direction === 'up'
  const phase = frame === 0 ? 0 : frame === 1 ? -1 : 1
  if (left) {
    ctx.translate(16, 0)
    ctx.scale(-1, 1)
  }
  rect(ctx, '#3b51564c', 2, 21, 12, 2)
  // The sack follows the walk cycle and flips with Santa's facing direction.
  const sackY = 10 + (phase === -1 ? 1 : 0)
  const sackX = away ? 4 : 0
  rect(ctx, '#633540', sackX + 1, sackY, 5, 10)
  rect(ctx, '#633540', sackX, sackY + 4, 7, 5)
  rect(ctx, '#c27538', sackX + 1, sackY + 3, 5, 6)
  rect(ctx, '#f6b454', sackX + 1, sackY + 4, 2, 4)
  rect(ctx, '#ffdb76', sackX + 1, sackY + 2, 5, 1)
  rect(ctx, black, 4, 19 + phase, 3, 3)
  rect(ctx, black, 9, 19 - phase, 3, 3)
  rect(ctx, maroon, 3, 12, 10, 8)
  rect(ctx, red, 4, 12, 8, 7)
  rect(ctx, redLight, 4, 13, 2, 4)
  rect(ctx, black, 4, 17, 8, 2)
  rect(ctx, '#f4c470', side ? 10 : 7, 17, away ? 0 : 2, 1)
  rect(ctx, maroon, 2, 13 - phase, 3, 5)
  rect(ctx, redLight, 2, 13 - phase, 2, 3)
  rect(ctx, cream, 2, 16 - phase, 3, 1)
  rect(ctx, '#4e3440', 2, 17 - phase, 2, 1)
  rect(ctx, maroon, 12, 13 + phase, 2, 4)
  rect(ctx, white, 12, 16 + phase, 2, 1)
  rect(ctx, away ? cream : '#98675f', 4, 7, side ? 10 : 8, 6)
  if (away) {
    rect(ctx, white, 4, 8, 8, 3)
    rect(ctx, '#633540', 5, 12, 7, 7)
    rect(ctx, '#c27538', 6, 13, 5, 5)
    rect(ctx, '#ffdb76', 6, 12, 5, 1)
    rect(ctx, '#f6b454', 6, 14, 2, 3)
  } else {
    rect(ctx, skin, 5, 7, side ? 8 : 6, 4)
    rect(ctx, '#5e3742', side ? 11 : 6, 9, 1, 1)
    if (side) rect(ctx, skin, 13, 10, 2, 1)
    else {
      rect(ctx, '#5e3742', 9, 9, 1, 1)
      rect(ctx, '#c87d6c', 7, 10, 2, 1)
    }
    rect(ctx, cream, 4, 11, side ? 10 : 8, 3)
    rect(ctx, white, 5, 11, side ? 8 : 6, 2)
    rect(ctx, white, 6, 13, 4, 2)
  }
  rect(ctx, maroon, 3, 5, 10, 3)
  rect(ctx, red, 4, 4, 8, 3)
  rect(ctx, redLight, 5, 2, 6, 3)
  rect(ctx, red, 9, 2, 3, 2)
  rect(ctx, white, 3, 6, 10, 2)
  rect(ctx, cream, 3, 7, 3, 1)
  rect(ctx, white, 11, 1, 3, 3)
  return canvas
}

export function entityArt(kind: Entity['kind'], required = false) {
  const { canvas, ctx } = pixelCanvas(16, 19)
  rect(ctx, '#33494b52', 3, 16, 11, 2)
  if (kind === 'collectible') {
    rect(ctx, '#6b513c', 5, 9, 7, 6)
    rect(ctx, '#bf8745', 5, 10, 6, 4)
    rect(ctx, '#fbe174', 5, 9, 6, 1)
    rect(ctx, '#ffed9f', 8, 10, 2, 3)
    rect(ctx, '#ffe98c', 8, 4, 1, 3)
    rect(ctx, '#fff5bd', 7, 5, 3, 1)
  } else if (kind === 'quest') {
    // Task kiosks use gold exclamation signs. Optional errands use violet stars.
    const accent = required ? '#ffcb51' : '#cea3ff'
    const ink = '#262642'
    rect(ctx,ink,2,8,13,10)
    rect(ctx,'#855446',3,9,11,8)
    rect(ctx,'#ffc190',4,10,9,4)
    rect(ctx,ink,1,5,15,5)
    for(let x=2;x<15;x+=3) rect(ctx,accent,x,6,2,3)
    rect(ctx,ink,4,0,9,11)
    rect(ctx,accent,5,1,7,9)
    if(required) {
      rect(ctx,ink,8,2,2,4)
      rect(ctx,ink,8,7,2,2)
    } else {
      rect(ctx,ink,8,2,1,7)
      rect(ctx,ink,6,4,5,3)
    }
    rect(ctx,ink,3,13,11,2)
    rect(ctx,accent,4,15,9,1)
  } else {
    rect(ctx, '#2f3447', 5, 15, 2, 2)
    rect(ctx, '#2f3447', 9, 15, 2, 2)
    rect(ctx, '#21524a', 4, 10, 8, 6)
    rect(ctx, '#47a06d', 5, 10, 6, 4)
    rect(ctx, '#e4b888', 5, 6, 6, 5)
    rect(ctx, '#4c3545', 6, 8, 1, 1)
    rect(ctx, '#4c3545', 9, 8, 1, 1)
    rect(ctx, '#243f43', 4, 4, 8, 3)
    rect(ctx, '#548f66', 5, 3, 6, 3)
    rect(ctx, '#f4b958', 8, 1, 2, 3)
  }
  return canvas
}
