import { finishRoads } from './roads'
export type Terrain = 'snow' | 'grass' | 'sand' | 'stone' | 'ice' | 'dark'
export type Feature = 'tree' | 'pine' | 'palm' | 'rock' | 'water' | 'rail' | 'fence' | 'lamp' | 'decor' | 'flower' | 'bridge' | 'gate'
export type Building = 'workshop' | 'house' | 'depot' | 'station' | 'port' | 'tower' | 'portal' | 'market'

export type Entity = {
  id: string
  x: number
  y: number
  kind: 'delivery' | 'mentor' | 'collectible' | 'quest' | 'hub' | 'workshop'
  name: string
  description: string
  demand?: number
  building?: Building
}

export type Region = {
  day: number
  name: string
  objective: string
  unlock: string
  terrain: Terrain
  colors: {
    ground: string
    groundAlt: string
    path: string
    water: string
    roof: string
    wall: string
    tree: string
    sky: string
  }
  climate: 'snow' | 'rain' | 'clear' | 'stars'
  map: string[]
  spawn: { x: number; y: number }
  entities: Entity[]
  collectibleHint: string
  motif: string
  note: number
}

type Point = readonly [x: number, y: number]
type Route = { tile: '=' | 'R' | '#' | '~'; points: readonly Point[] }
type Patch = readonly [tile: 'T' | 't' | 'p' | '^' | '~', x: number, y: number, width: number, height: number]
type Stamp = readonly [tile: string, ...positions: Point[]]
type NamedPlace = readonly [x: number, y: number, name: string, description: string]
type Delivery = readonly [x: number, y: number, name: string, demand: number, building?: Building]

type Blueprint = {
  name: string
  objective: string
  unlock: string
  terrain: Terrain
  climate: Region['climate']
  colors: Region['colors']
  motif: string
  note: number
  size: number
  border: 'T' | 't' | 'p' | '^' | '~' | '#'
  spawn: Point
  patches?: readonly Patch[]
  routes: readonly (readonly Point[] | Route)[]
  stamps: readonly Stamp[]
  deliveries: readonly Delivery[]
  mentor: NamedPlace
  quest: NamedPlace
  collectible: NamedPlace
  hub: readonly [x: number, y: number, name: string, building?: Building]
  workshop: readonly [x: number, y: number, name: string]
}

const palette = (ground: string, groundAlt: string, path: string, water: string, roof: string, wall: string, tree: string, sky: string): Region['colors'] => ({
  ground, groundAlt, path, water, roof, wall, tree, sky,
})

function buildRegion(blueprint: Blueprint, index: number): Region {
  const { name, objective, unlock, terrain, climate, colors, motif, note, size, border } = blueprint
  const grid = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x): string => (
    x === 0 || y === 0 || x === size - 1 || y === size - 1 ? border : '.'
  )))

  for (const [tile, left, top, width, height] of blueprint.patches ?? []) {
    for (let y = top; y < top + height; y += 1) {
      for (let x = left; x < left + width; x += 1) {
        const corner = (x === left || x === left + width - 1) && (y === top || y === top + height - 1)
        if (!corner) grid[y][x] = tile
      }
    }
  }

  const paint = (x: number, y: number, tile: string) => {
    grid[y][x] = tile === '=' && (grid[y][x] === '~' || grid[y][x] === 'H') ? 'H' : tile
  }

  for (const path of blueprint.routes) {
    const route = 'tile' in path ? path : { tile: '=', points: path }
    let [x, y] = route.points[0]
    paint(x, y, route.tile)
    for (const [nextX, nextY] of route.points.slice(1)) {
      while (x !== nextX) {
        x += Math.sign(nextX - x)
        paint(x, y, route.tile)
      }
      while (y !== nextY) {
        y += Math.sign(nextY - y)
        paint(x, y, route.tile)
      }
    }
  }

  for (const [tile, ...positions] of blueprint.stamps) {
    for (const [x, y] of positions) grid[y][x] = tile
  }

  const book = (id: string, kind: Entity['kind'], place: NamedPlace): Entity => {
    const [x, y, name, description] = place
    return { id, kind, x, y, name, description }
  }
  const [hubX, hubY, hubName, hubBuilding = 'depot'] = blueprint.hub
  const [workshopX, workshopY, workshopName] = blueprint.workshop
  const entities: Entity[] = [
    ...blueprint.deliveries.map(([x, y, name, demand, building = 'house'], deliveryIndex): Entity => ({
      id: `delivery-${deliveryIndex + 1}`, kind: 'delivery', x, y, name, demand, building,
      description: `${name} has an open Christmas order for ${demand.toLocaleString('en-GB')} presents.`,
    })),
    book('mentor', 'mentor', blueprint.mentor),
    book('quest', 'quest', blueprint.quest),
    book('collectible', 'collectible', blueprint.collectible),
    {
      id: 'hub', kind: 'hub', x: hubX, y: hubY, name: hubName, building: hubBuilding,
      description: 'Establish a permanent hub here after completing the regional objective.',
    },
    {
      id: 'workshop', kind: 'workshop', x: workshopX, y: workshopY, name: workshopName, building: 'workshop',
      description: 'Load presents from your workshop stock into your current transport.',
    },
  ]

  for (const entity of entities) {
    grid[entity.y][entity.x] = '='
    if (!entity.building) continue
    for (let y = entity.y - 2; y < entity.y; y += 1) {
      for (let x = entity.x - 1; x <= entity.x + 1; x += 1) grid[y][x] = '.'
    }
  }

  const [spawnX, spawnY] = blueprint.spawn
  grid[spawnY][spawnX] = '='
  finishRoads(grid, index + 1, entities, [spawnX, spawnY])

  return {
    day: index + 1, name, objective, unlock, terrain, climate, colors, motif, note,
    spawn: { x: spawnX, y: spawnY }, entities, map: grid.map((row) => row.join('')),
    collectibleHint: blueprint.collectible[3],
  }
}

const blueprints: Blueprint[] = [
  {
    name: 'North Pole Workshop', objective: 'Deliver the first 25 presents.', unlock: 'Santa’s sack',
    terrain: 'snow', climate: 'snow', motif: 'workshop', note: 60, size: 24, border: 'T',
    colors: palette('#d4e7e3', '#b9d6d2', '#b8c6ad', '#599aa0', '#9b393c', '#eec488', '#325b50', '#142d29'),
    spawn: [11, 11],
    patches: [['T', 1, 2, 3, 10], ['T', 20, 3, 3, 9], ['T', 1, 18, 6, 5], ['T', 18, 18, 5, 5], ['~', 2, 13, 6, 4]],
    routes: [
      [[11, 8], [11, 21]], [[5, 9], [5, 11], [18, 11], [18, 9]], [[8, 4], [14, 4], [14, 10]],
      [[5, 16], [8, 16], [8, 14], [15, 14], [15, 16]], [[8, 18], [17, 18], [17, 14], [19, 14]],
      [[11, 20], [15, 20], [15, 21]], { tile: '#', points: [[7, 6], [9, 6]] },
    ],
    stamps: [
      ['+', [8, 10], [13, 10], [6, 11], [17, 11], [10, 16], [14, 18], [19, 13]],
      ['*', [9, 12], [13, 12], [7, 9], [15, 8], [13, 16], [4, 18], [20, 14]],
      ['T', [4, 3], [6, 5], [15, 4], [17, 5], [19, 6], [9, 19], [18, 16]],
      [':', [4, 10], [7, 12], [12, 13], [16, 10], [18, 12], [11, 16]],
    ],
    deliveries: [[5, 9, 'Snowdrop Cottage', 10], [18, 9, 'Tinsel Row', 8], [15, 16, 'Gingerbread House', 7]],
    mentor: [10, 10, 'Chief Elf Bernard', 'Twenty-five presents, three houses. Load your sack at the workshop, follow the lanterns, and come back when it’s empty.'],
    quest: [19, 14, 'The crooked tree', 'Bernard tied the star on sideways. Give it a turn before he notices.'],
    collectible: [15, 21, 'Golden Candy Cane', 'Follow the workshop lane south, then look behind the ribbon-fenced yard.'],
    hub: [8, 18, 'Toy Dispatch'], workshop: [11, 8, 'Santa’s Workshop'],
  },
  {
    name: 'Snowdrop Village', objective: 'Deliver 50 presents along the village lanes.', unlock: 'Wooden sleigh',
    terrain: 'snow', climate: 'snow', motif: 'cottage', note: 62, size: 24, border: 'T',
    colors: palette('#dce8e5', '#bdceda', '#c5b79f', '#538899', '#9f555b', '#edd29e', '#305956', '#242743'),
    spawn: [10, 17],
    patches: [['~', 11, 1, 3, 13], ['~', 12, 10, 4, 7], ['~', 13, 16, 3, 7], ['T', 1, 1, 5, 8], ['T', 18, 16, 5, 7]],
    routes: [
      [[5, 6], [8, 6], [8, 10], [19, 10], [19, 8]], [[8, 10], [8, 16], [17, 16]],
      [[18, 10], [18, 13], [21, 13]], [[8, 16], [8, 21], [5, 21], [5, 18]], [[17, 16], [17, 20]],
      [[8, 13], [3, 13], [3, 11]], [[8, 6], [8, 3]], [[17, 20], [19, 20]],
    ],
    stamps: [['+', [7, 10], [10, 10], [16, 10], [7, 16], [12, 16], [17, 15]], ['*', [9, 15], [16, 9], [20, 11]], ['T', [3, 15], [6, 17], [18, 3], [20, 6], [5, 9]], [':', [6, 11], [7, 12], [20, 8], [17, 12], [10, 19]]],
    deliveries: [[5, 6, 'Peppermint Porch', 16], [19, 8, 'The Candle House', 14], [5, 18, 'Snowbell Bakery', 20]],
    mentor: [9, 17, 'Holly', 'The wooden sleigh holds fifty. On the footbridge, remember that it has no reverse.'],
    quest: [21, 13, 'The carol sheet', 'Someone dropped the last verse by the river. Pin it back up by the lantern.'],
    collectible: [8, 3, 'Glass Snowdrop', 'Look north of Peppermint Porch, where the lane gives up trying to cross the river.'],
    hub: [19, 20, 'Bells Bridge Outpost'], workshop: [10, 16, 'Snowdrop Loading Shed'],
  },
  {
    name: 'Evergreen Forest', objective: 'Find three isolated woodland homes and recover the trail markers.', unlock: 'Elf courier team',
    terrain: 'grass', climate: 'snow', motif: 'forest', note: 55, size: 24, border: 'T',
    colors: palette('#688578', '#5b796d', '#b6a282', '#466b7d', '#a35648', '#cda57b', '#244a3d', '#19332c'),
    spawn: [11, 20],
    patches: [['T', 1, 1, 9, 15], ['T', 11, 2, 6, 8], ['T', 17, 1, 6, 15], ['T', 1, 16, 8, 7], ['T', 15, 16, 8, 7]],
    routes: [[[11, 21], [11, 15], [8, 15], [8, 11], [4, 11], [4, 8]], [[8, 11], [13, 11], [13, 6], [8, 6], [8, 4]], [[13, 11], [20, 11], [20, 9]], [[11, 16], [16, 16], [16, 14], [20, 14]], [[16, 16], [16, 20]]],
    stamps: [['G', [13, 7]], ['+', [11, 19], [12, 15], [8, 10], [17, 11]], ['*', [12, 12], [14, 15], [18, 13]], ['T', [10, 8], [11, 8], [12, 8]], [':', [10, 18], [7, 11], [19, 14], [12, 6]]],
    deliveries: [[4, 8, 'Fir Needle Lodge', 18], [20, 9, 'Squirrel Hollow', 22], [8, 4, 'Pinecone Cottage', 25]],
    mentor: [10, 18, 'Fern the Courier', 'Elves can reach every door by foot. We do need trail markers, unless you want to deliver to the same squirrel six times.'],
    quest: [20, 14, 'Carved Waymark', 'Put the fallen arrow back on the post to open the north trail.'],
    collectible: [16, 20, 'Wooden Robin', 'Follow the eastern branch south through the thick pines.'],
    hub: [6, 11, 'Courier Clearing'], workshop: [12, 18, 'Woodland Packing Hut'],
  },
  {
    name: 'Candy Cane Crossing', objective: 'Connect the supply route and clear the crossing’s orders.', unlock: 'Small delivery depot',
    terrain: 'grass', climate: 'clear', motif: 'bridge', note: 65, size: 24, border: 't',
    colors: palette('#a0a582', '#8f9d76', '#c7af8d', '#649497', '#c45163', '#ebc4a0', '#4c6a53', '#3a3137'),
    spawn: [6, 17],
    patches: [['~', 10, 1, 5, 8], ['~', 10, 6, 6, 9], ['~', 12, 12, 5, 11], ['t', 1, 2, 5, 4], ['t', 17, 14, 6, 9]],
    routes: [[[6, 20], [6, 8], [18, 8], [18, 5]], [[6, 13], [20, 13], [20, 10]], [[6, 8], [3, 8], [3, 5]], [[19, 13], [19, 18]], [[6, 16], [9, 16], [9, 20]]],
    stamps: [['G', [14, 8]], ['+', [8, 8], [16, 8], [8, 13], [17, 13]], ['*', [9, 9], [16, 12], [5, 14], [7, 18]], [':', [7, 10], [17, 6], [4, 17], [21, 12]]],
    deliveries: [[3, 5, 'Striped Gatehouse', 30], [18, 5, 'Cherrybank Lodge', 25], [20, 10, 'Mint Mill', 35, 'depot']],
    mentor: [7, 17, 'Bridgekeeper Pippa', 'The lower bridge is for boots. Repair the signal and the upper bridge can carry a whole supply route.'],
    quest: [9, 20, 'Crossing Signal', 'Reset the red-and-white signal lever to reopen the freight bridge.'],
    collectible: [19, 18, 'Twisted Ribbon', 'Take the south fork of the road on the far bank.'],
    hub: [7, 13, 'Crossing Supply Depot'], workshop: [5, 17, 'Mint Packing House'],
  },
  {
    name: 'Frostpeak Station', objective: 'Restore the railway signal and deliver to the mountain stations.', unlock: 'Christmas railway',
    terrain: 'ice', climate: 'snow', motif: 'train', note: 67, size: 24, border: '^',
    colors: palette('#a7c7d6', '#93b7d0', '#9eaaa5', '#5486aa', '#aa4b4c', '#ead8ae', '#3f5857', '#23324e'),
    spawn: [5, 18],
    patches: [['^', 1, 1, 5, 11], ['^', 16, 1, 7, 5], ['^', 11, 12, 6, 11], ['T', 1, 20, 7, 3], ['^', 20, 12, 3, 9]],
    routes: [
      { tile: 'R', points: [[2, 15], [8, 15], [8, 7], [21, 7]] },
      { tile: 'R', points: [[8, 15], [8, 19], [12, 19]] },
      [[5, 18], [5, 16], [8, 16]], [[8, 15], [10, 15], [10, 10], [8, 10]],
      [[12, 7], [12, 4]], [[19, 7], [19, 10], [21, 10]], [[19, 10], [19, 20]],
    ],
    stamps: [['G', [16, 7]], ['+', [5, 14], [9, 12], [11, 6], [18, 8], [20, 18]], ['*', [3, 17], [14, 6], [18, 13]], ['T', [6, 5], [7, 8], [15, 9], [17, 9]]],
    deliveries: [[8, 10, 'Lower Platform', 40, 'station'], [12, 4, 'Frostpeak Station', 35, 'station'], [21, 10, 'Summit Halt', 45, 'station']],
    mentor: [6, 17, 'Conductor Juniper', 'No steam without a clear signal. No presents without steam. No cocoa until either of those jobs is done.'],
    quest: [10, 15, 'Points Lever', 'Clear the ice from the points lever so trains can enter the upper station.'],
    collectible: [19, 20, 'Brass Railway Token', 'Walk to the end of the maintenance road beneath Summit Halt.'],
    hub: [13, 9, 'Frostpeak Rail Yard', 'station'], workshop: [5, 16, 'Rail Freight Store'],
  },
  {
    name: 'Gingerbread Town', objective: 'Fulfil the town’s orders and repair the mixing line.', unlock: 'Production upgrade',
    terrain: 'grass', climate: 'clear', motif: 'bakery', note: 69, size: 32, border: 't',
    colors: palette('#b3ab89', '#a69d78', '#c6946a', '#7e7a70', '#a4563f', '#eabc83', '#657c4d', '#43342e'),
    spawn: [15, 25],
    patches: [['t', 1, 2, 6, 13], ['t', 25, 3, 6, 10], ['t', 1, 22, 6, 9], ['t', 25, 23, 6, 8], ['~', 20, 20, 6, 4]],
    routes: [[[15, 27], [15, 18], [7, 18], [7, 8], [23, 8], [23, 18], [15, 18]], [[15, 18], [15, 10]], [[7, 18], [5, 18], [5, 15]], [[23, 18], [27, 18], [27, 15]], [[15, 22], [20, 22], [20, 27], [25, 27]]],
    stamps: [['+', [7, 11], [23, 11], [13, 18], [17, 18], [15, 23]], ['*', [11, 13], [19, 13], [11, 15], [19, 15], [23, 21], [12, 25]], [':', [9, 9], [21, 9], [14, 13], [16, 13], [28, 19]]],
    deliveries: [[10, 8, 'Shortbread Lane', 50], [5, 15, 'Icing Terrace', 60], [27, 15, 'Sugarplum Kitchens', 50, 'market']],
    mentor: [14, 25, 'Baker Biscuit', 'The warehouse is bare because we mix one batch at a time. Get the second mixing belt turning and watch production climb.'],
    quest: [15, 10, 'Confectionery Gears', 'Fit the spare gear to the town’s mixing line. It looks solid despite being gingerbread.'],
    collectible: [25, 27, 'Copper Cookie Cutter', 'Follow the factory’s cooling pond to the far end of its footbridge.'],
    hub: [21, 18, 'Gingerbread Freight Office'], workshop: [15, 21, 'Gingerbread Factory'],
  },
  {
    name: 'Reindeer Valley', objective: 'Complete the training route and serve the valley homesteads.', unlock: 'Reindeer sleigh',
    terrain: 'grass', climate: 'snow', motif: 'reindeer', note: 64, size: 32, border: '^',
    colors: palette('#8cad99', '#7f9f8b', '#aebb91', '#619392', '#a43f46', '#ddbd88', '#3c6252', '#2b4b43'),
    spawn: [6, 23],
    patches: [['^', 1, 1, 8, 13], ['^', 9, 1, 12, 5], ['^', 25, 4, 6, 16], ['T', 1, 18, 4, 11], ['T', 24, 24, 7, 7]],
    routes: [[[5, 26], [5, 20], [11, 20], [11, 15], [17, 15], [17, 11], [24, 11], [24, 6]], [[11, 20], [17, 20], [17, 25], [23, 25]], [[11, 15], [8, 15], [8, 12]], [[17, 15], [23, 15], [23, 19], [19, 19]], { tile: '#', points: [[13, 11], [16, 11], [16, 6], [20, 6]] }],
    stamps: [['+', [7, 20], [12, 15], [16, 20], [21, 11]], ['T', [20, 16], [18, 7], [26, 21], [15, 22], [9, 11], [7, 15]], ['*', [14, 8], [15, 7], [20, 7]], [':', [12, 16], [9, 18], [14, 12], [18, 15], [20, 22], [15, 24]]],
    deliveries: [[8, 12, 'Bell Buckle Farm', 50], [24, 6, 'Antler Ridge', 65], [23, 25, 'Horseshoe Hall', 70]],
    mentor: [7, 23, 'Rudy', 'The team can carry three sacks each. First we need to prove we can turn a corner without eating the wreath.'],
    quest: [19, 19, 'Slalom Bells', 'Ring the training bells to finish the reindeer’s slalom course.'],
    collectible: [22, 8, 'Silver Sleigh Bell', 'Check the shoulder of the northeast trail before the ridge.'],
    hub: [15, 20, 'Valley Stable Depot'], workshop: [6, 20, 'Harness and Loading Barn'],
  },
  {
    name: 'Frozen Fjords', objective: 'Mark safe water crossings and deliver along the fjord.', unlock: 'Ice transport routes',
    terrain: 'ice', climate: 'snow', motif: 'fjord', note: 57, size: 32, border: '~',
    colors: palette('#b5d3db', '#98bbc7', '#d1dedc', '#47768c', '#a1414c', '#d9c6a4', '#40615a', '#273450'),
    spawn: [6, 24],
    patches: [['~', 1, 1, 30, 6], ['~', 1, 16, 19, 4], ['~', 14, 6, 5, 16], ['~', 16, 19, 14, 6], ['^', 2, 7, 5, 6], ['^', 23, 6, 7, 5], ['T', 24, 25, 5, 5]],
    routes: [[[6, 27], [6, 13], [23, 13], [23, 10]], [[6, 23], [12, 23], [12, 26], [26, 26]], [[6, 13], [4, 13], [4, 10]], [[23, 13], [26, 13], [26, 17]], [[12, 23], [12, 20], [16, 20]], [[26, 26], [26, 28], [22, 28]]],
    stamps: [['G', [16, 13]], ['+', [7, 17], [9, 13], [20, 13], [11, 23], [22, 26]], ['*', [10, 14], [20, 14], [8, 25]], ['^', [8, 10], [9, 9], [23, 16], [25, 18]]],
    deliveries: [[4, 10, 'Herring Point', 65, 'port'], [23, 10, 'Blue Ice Quay', 75, 'port'], [26, 28, 'Tern Island', 85]],
    mentor: [7, 24, 'Skipper Solveig', 'Use the flagged crossings. A strong current under thin ice makes for a very damp Christmas stocking.'],
    quest: [16, 20, 'Fjord Marker', 'Raise the green marker to reopen the northern crossing.'],
    collectible: [26, 17, 'Carved Whale', 'A narrow dock leads down from the far crossing. Search its end.'],
    hub: [12, 23, 'South Fjord Dispatch', 'port'], workshop: [6, 22, 'Fjord Weather Shed'],
  },
  {
    name: 'Starlight Harbour', objective: 'Pass the harbour inspection and fulfil the overseas orders.', unlock: 'Cargo ships',
    terrain: 'stone', climate: 'rain', motif: 'ship', note: 59, size: 32, border: '~',
    colors: palette('#91a9a6', '#7d9697', '#b5bbab', '#3b617c', '#9b5149', '#dcbb83', '#39625c', '#202e43'),
    spawn: [13, 26],
    patches: [['~', 23, 1, 8, 30], ['~', 14, 3, 17, 5], ['~', 19, 14, 12, 5], ['~', 18, 23, 13, 6], ['t', 2, 3, 7, 7], ['^', 1, 18, 5, 12]],
    routes: [[[13, 28], [13, 10], [25, 10], [25, 12], [28, 12]], [[13, 15], [7, 15], [7, 11]], [[13, 20], [21, 20], [21, 18], [28, 18]], [[13, 25], [19, 25], [19, 23], [24, 23]], [[13, 10], [13, 6], [10, 6]]],
    stamps: [['+', [13, 12], [17, 10], [19, 20], [14, 25], [22, 23], [12, 17]], ['*', [15, 13], [10, 16], [18, 19], [20, 22]], ['#', [10, 22], [10, 23], [11, 23], [17, 9], [18, 9], [19, 9]]],
    deliveries: [[7, 11, 'Harbourmaster’s Home', 80], [28, 12, 'North Cargo Pier', 90, 'port'], [24, 23, 'Parcel Barge', 105, 'port']],
    mentor: [12, 26, 'Captain Evergreen', 'A cargo ship carries enough for the whole harbour. The customs form is almost as heavy.'],
    quest: [21, 20, 'Customs Manifest', 'Check the seal and file the cargo manifest before the evening tide.'],
    collectible: [10, 6, 'Lighthouse Lens', 'Search behind the harbour road, past the inland bend.'],
    hub: [17, 20, 'Overseas Freight Office', 'port'], workshop: [13, 22, 'Harbour Packing House'],
  },
  {
    name: 'Alpine Heights', objective: 'Open the cable route and deliver to three ridge communities.', unlock: 'Mountain transport',
    terrain: 'snow', climate: 'snow', motif: 'mountain', note: 71, size: 32, border: '^',
    colors: palette('#c3d2d1', '#a6bec5', '#a8ae9e', '#557a91', '#866174', '#e4cda8', '#4d655f', '#35374e'),
    spawn: [8, 26],
    patches: [['^', 2, 3, 7, 12], ['^', 12, 3, 11, 8], ['^', 21, 7, 8, 10], ['^', 4, 18, 4, 11], ['^', 16, 21, 9, 8], ['T', 25, 23, 6, 7]],
    routes: [[[8, 28], [8, 20], [13, 20], [13, 16], [19, 16], [19, 12], [25, 12], [25, 8], [28, 8]], [[13, 16], [9, 16], [9, 11], [11, 11], [11, 7]], [[19, 16], [27, 16], [27, 20]], [[13, 20], [13, 25], [19, 25]], [[25, 8], [25, 4], [21, 4]]],
    stamps: [['G', [23, 12]], ['+', [10, 20], [14, 16], [18, 15], [21, 12], [25, 11]], ['T', [10, 14], [9, 22], [12, 23], [28, 13], [28, 23]], ['*', [10, 9], [23, 19], [26, 9]]],
    deliveries: [[11, 7, 'Goatherd’s Rest', 110], [28, 8, 'Avalanche Lookout', 125, 'tower'], [27, 20, 'High Meadow Refuge', 120]],
    mentor: [9, 26, 'Anja of the Peaks', 'The cable car makes one sweep from ridge to ridge. It helps to put the crates inside before you pull the lever.'],
    quest: [19, 25, 'Cable Car Winch', 'Crank the cable into place so the upper ridge can carry freight.'],
    collectible: [21, 4, 'Alpine Snow Globe', 'Climb the switchbacks, then head west above Avalanche Lookout.'],
    hub: [19, 16, 'Cable Fleet Garage', 'station'], workshop: [8, 24, 'Alpine Cargo Shed'],
  },
  {
    name: 'Lantern Village', objective: 'Relight the village grid and deliver the evening parcels.', unlock: 'Energy infrastructure',
    terrain: 'grass', climate: 'stars', motif: 'lantern', note: 72, size: 40, border: 'T',
    colors: palette('#768983', '#617c71', '#c0ad85', '#4b647d', '#7f4d69', '#e6be80', '#3e5f52', '#231e3b'),
    spawn: [19, 32],
    patches: [['T', 1, 2, 9, 16], ['T', 30, 3, 9, 17], ['T', 1, 29, 8, 10], ['T', 29, 27, 10, 12], ['~', 12, 6, 16, 7], ['~', 15, 19, 8, 7]],
    routes: [[[19, 35], [19, 28], [11, 28], [11, 15], [30, 15], [30, 25], [26, 25], [26, 28], [19, 28]], [[11, 21], [7, 21], [7, 18]], [[30, 18], [34, 18], [34, 15]], [[19, 15], [19, 10], [24, 10], [24, 9]], [[26, 25], [26, 21], [24, 21]], [[11, 27], [8, 27], [8, 32]]],
    stamps: [['G', [19, 12]], ['+', [17, 27], [22, 27], [10, 24], [10, 19], [14, 14], [23, 14], [29, 19], [29, 23], [28, 27], [20, 33]], ['*', [14, 17], [24, 17], [24, 23], [12, 26], [15, 31]], [':', [22, 29], [16, 29], [28, 14], [7, 26]]],
    deliveries: [[7, 18, 'Amber Row', 135], [34, 15, 'Wickkeeper’s House', 130], [24, 9, 'Moon Lantern House', 150, 'tower']],
    mentor: [18, 32, 'Lumen the Lamplighter', 'Each street has a lantern. Each lantern has a wire. Only one wire has a very large owl sitting on it.'],
    quest: [24, 21, 'Lantern Switchboard', 'Close the main circuit and the lanterns will relight the lake path.'],
    collectible: [8, 32, 'Paper Star Lantern', 'Follow the west shore south until the last lamp turns amber.'],
    hub: [26, 28, 'Lantern Distribution Office'], workshop: [19, 30, 'Lamplighter’s Packing Room'],
  },
  {
    name: 'Christmas Market City', objective: 'Sort the market’s consignment and meet the rush of orders.', unlock: 'Urban distribution centre',
    terrain: 'stone', climate: 'snow', motif: 'market', note: 74, size: 40, border: '#',
    colors: palette('#9ba9a1', '#8b9d96', '#c3bba4', '#526e78', '#a84156', '#e7bd89', '#426452', '#303044'),
    spawn: [19, 32],
    patches: [['t', 1, 1, 7, 10], ['t', 32, 1, 7, 11], ['t', 1, 28, 7, 11], ['t', 32, 29, 7, 10], ['~', 17, 17, 7, 7]],
    routes: [[[19, 36], [19, 27], [10, 27], [10, 12], [29, 12], [29, 27], [19, 27]], [[10, 20], [5, 20], [5, 15]], [[29, 20], [35, 20], [35, 15]], [[19, 12], [19, 6]], [[10, 24], [14, 24], [14, 16], [24, 16], [24, 24], [29, 24]], [[19, 27], [26, 27], [26, 33], [31, 33]]],
    stamps: [['+', [12, 12], [16, 12], [22, 12], [26, 12], [11, 19], [28, 19], [14, 26], [23, 26], [25, 32]], ['*', [16, 15], [24, 15], [15, 25], [23, 25], [18, 30], [21, 30]], ['#', [7, 15], [8, 15], [31, 15], [32, 15], [16, 8], [17, 8], [21, 8], [22, 8]]],
    deliveries: [[5, 15, 'Cocoa Alley', 160, 'market'], [19, 6, 'Great Market Hall', 180, 'market'], [35, 15, 'Winter Arcade', 210, 'market']],
    mentor: [20, 32, 'Marta of the Market', 'Every stall wants presents by closing time. Stack the orders by district or you’ll do laps around the cocoa fountain.'],
    quest: [14, 16, 'Consignment Board', 'Sort the coloured tags into north, east and west to finish the market dispatch plan.'],
    collectible: [31, 33, 'Clockwork Caroller', 'Check the quiet square southeast of the busy loading gates.'],
    hub: [29, 27, 'Market City Distribution'], workshop: [19, 29, 'Municipal Packing House'],
  },
  {
    name: 'Polar Research Base', objective: 'Recover the forecasting equipment and stock the field teams.', unlock: 'Weather forecasting',
    terrain: 'ice', climate: 'snow', motif: 'radar', note: 53, size: 40, border: '^',
    colors: palette('#b9d6dc', '#9bbfcf', '#a6b7b5', '#447994', '#726597', '#e2dabb', '#4c6870', '#273956'),
    spawn: [10, 32],
    patches: [['^', 1, 2, 6, 21], ['~', 16, 1, 12, 19], ['^', 28, 3, 11, 12], ['^', 25, 21, 10, 8], ['~', 2, 34, 13, 5]],
    routes: [[[10, 34], [10, 26], [17, 26], [17, 21], [30, 21], [30, 17], [35, 17]], [[17, 21], [11, 21], [11, 13], [10, 13], [10, 8]], [[23, 21], [23, 16], [21, 16], [21, 10]], [[17, 26], [17, 31], [28, 31], [28, 35], [34, 35]], { tile: '#', points: [[7, 28], [9, 28]] }],
    stamps: [['G', [23, 17]], ['+', [11, 27], [15, 25], [18, 22], [25, 20], [29, 18], [10, 15], [22, 11], [27, 32]], ['^', [14, 13], [15, 10], [20, 25], [36, 28], [27, 37]]],
    deliveries: [[10, 8, 'Glacier Field Camp', 175, 'depot'], [21, 10, 'Ice Shelf Observatory', 200, 'tower'], [35, 17, 'Polar Base Mess', 225, 'market']],
    mentor: [11, 32, 'Professor Frost', 'I can forecast tomorrow’s snow if you recover our instrument. Today’s forecast is snow. I can see it.'],
    quest: [25, 21, 'Barometer Case', 'Recover the pressure gauge from the field sled and reopen the ice shelf trail.'],
    collectible: [34, 35, 'Aurora Photograph', 'A survey trail branches southeast from the base road. Go as far as it goes.'],
    hub: [17, 26, 'Polar Weather Dispatch'], workshop: [10, 29, 'Polar Equipment Store'],
  },
  {
    name: 'Whispering Woods', objective: 'Relight the old trail and reach the forgotten woodland homes.', unlock: 'Enchanted navigation',
    terrain: 'grass', climate: 'stars', motif: 'forest', note: 56, size: 40, border: 'T',
    colors: palette('#5b796f', '#4a6861', '#9a957a', '#4a6281', '#75577c', '#d1ac87', '#263f3e', '#26213a'),
    spawn: [20, 34],
    patches: [['T', 1, 1, 14, 31], ['T', 16, 3, 9, 17], ['T', 26, 1, 13, 31], ['T', 1, 33, 12, 6], ['T', 26, 34, 13, 5], ['~', 15, 25, 10, 4]],
    routes: [[[20, 36], [20, 31], [14, 31], [14, 23], [11, 23], [11, 14], [8, 14], [8, 10]], [[14, 23], [22, 23], [22, 16], [30, 16], [30, 9], [33, 9]], [[22, 23], [28, 23], [28, 27], [34, 27]], [[22, 16], [19, 16], [19, 10], [16, 10], [16, 6]], [[14, 31], [11, 31], [11, 35], [8, 35]], { tile: '#', points: [[15, 20], [26, 20]] }],
    stamps: [['G', [22, 20]], ['+', [19, 31], [14, 28], [12, 23], [21, 24], [26, 16], [31, 27]], ['*', [13, 24], [15, 23], [23, 22], [29, 17], [18, 30]], [':', [20, 35], [17, 31], [12, 14], [31, 9], [32, 27]]],
    deliveries: [[8, 10, 'Mosslight Cottage', 210], [33, 9, 'The Holly Hermitage', 235], [34, 27, 'Wren’s Lantern', 255, 'tower']],
    mentor: [21, 34, 'Old Merrin', 'When the trees whisper “left,” go right. When they whisper “cocoa,” they’re probably right.'],
    quest: [28, 27, 'Trail Candle', 'Light the old candle to reveal the path through the oldest pines.'],
    collectible: [16, 6, 'Enchanted Compass', 'A blind spur leads west from the middle of the north trail.'],
    hub: [14, 31, 'Hidden Waystation', 'portal'], workshop: [20, 32, 'Merrin’s Supply Cabin'],
  },
  {
    name: 'Clockwork Kingdom', objective: 'Repair the automaton and clear the factory districts’ orders.', unlock: 'Automated workshops',
    terrain: 'stone', climate: 'clear', motif: 'gear', note: 61, size: 40, border: '#',
    colors: palette('#a6a696', '#898f85', '#c0a982', '#63747b', '#8b593f', '#d2b58b', '#526251', '#302d34'),
    spawn: [19, 32],
    patches: [['^', 1, 1, 10, 9], ['^', 29, 1, 10, 9], ['^', 2, 30, 8, 9], ['^', 30, 30, 9, 9], ['~', 16, 14, 8, 12]],
    routes: [{ tile: 'R', points: [[4, 22], [35, 22], [35, 11], [4, 11], [4, 22]] }, [[19, 36], [19, 29], [12, 29], [12, 8], [27, 8], [27, 29], [19, 29]], [[12, 17], [6, 17], [6, 15]], [[27, 17], [33, 17], [33, 15]], [[19, 8], [19, 5]], [[27, 26], [32, 26], [32, 28], [35, 28]], [[12, 27], [7, 27]]],
    stamps: [['+', [12, 13], [27, 13], [15, 8], [23, 8], [14, 28], [25, 28], [20, 33]], ['*', [15, 16], [24, 16], [15, 23], [24, 23], [18, 25], [20, 25]], ['#', [14, 20], [15, 20], [24, 20], [25, 20], [16, 26], [17, 26], [21, 26], [22, 26]]],
    deliveries: [[6, 15, 'Springwright Quarter', 250, 'market'], [19, 5, 'Minute Tower', 300, 'tower'], [33, 15, 'Brassmakers’ Hall', 275, 'market']],
    mentor: [20, 32, 'Tilda Ticktock', 'The automaton packs twelve crates a minute when it remembers which way time goes. Start with the missing gear.'],
    quest: [7, 27, 'Assembly Automaton', 'Replace the worn drive gear to restore the automatic packing line.'],
    collectible: [35, 28, 'Clockmaker’s Key', 'Look southeast of the outer railway, past the testing yard.'],
    hub: [27, 26, 'Clockwork Parcel Works', 'station'], workshop: [19, 30, 'Clockwork Assembly Plant'],
  },
  {
    name: 'Golden Desert', objective: 'Open the caravan route and deliver to distant oases.', unlock: 'Long-distance transportation',
    terrain: 'sand', climate: 'clear', motif: 'sun', note: 64, size: 40, border: '^',
    colors: palette('#dbbc81', '#cbb47b', '#ead299', '#659791', '#bf674b', '#f2d0a1', '#63794d', '#513637'),
    spawn: [9, 31],
    patches: [['^', 1, 4, 8, 13], ['^', 15, 1, 12, 9], ['^', 24, 18, 13, 8], ['^', 3, 34, 10, 5], ['~', 10, 12, 7, 6], ['~', 25, 8, 8, 5], ['~', 28, 29, 7, 6]],
    routes: [[[9, 34], [9, 25], [16, 25], [16, 18], [20, 18], [20, 13], [29, 13], [29, 10], [34, 10]], [[16, 18], [10, 18], [10, 15]], [[16, 25], [22, 25], [22, 29], [28, 29], [28, 27], [33, 27]], [[22, 29], [22, 34], [25, 34]], [[20, 13], [20, 9]]],
    stamps: [['G', [20, 16]], ['+', [10, 25], [16, 21], [21, 13], [30, 13], [25, 29]], ['p', [9, 14], [10, 17], [15, 12], [25, 9], [31, 12], [27, 31], [29, 32], [31, 35], [36, 31], [12, 29]], [':', [15, 23], [20, 20], [24, 12], [35, 13], [24, 32]]],
    deliveries: [[10, 15, 'Copper Palm Oasis', 300], [34, 10, 'Golden Dune Camp', 340, 'depot'], [33, 27, 'Date Grove Fort', 370, 'tower']],
    mentor: [10, 31, 'Farah Dune', 'Carry water before presents. Carry both before trying to outrun a sandstorm.'],
    quest: [25, 34, 'Caravan Water Cache', 'Fill the reserve containers so loaded caravans can attempt the long route.'],
    collectible: [20, 9, 'Sundial Ornament', 'The north caravan branch stops at an old stone marker.'],
    hub: [22, 29, 'Caravan Exchange'], workshop: [9, 28, 'Sandfield Packing Tent'],
  },
  {
    name: 'Tropical Christmas Island', objective: 'Signal the island ferry and serve the outlying settlements.', unlock: 'Advanced shipping',
    terrain: 'sand', climate: 'clear', motif: 'island', note: 67, size: 40, border: '~',
    colors: palette('#d9c88b', '#bfbd7e', '#e5d6a5', '#559b9f', '#a85468', '#e8be88', '#4e8563', '#354456'),
    spawn: [16, 27],
    patches: [['~', 1, 1, 38, 5], ['~', 1, 5, 5, 34], ['~', 31, 5, 8, 34], ['~', 17, 9, 6, 25], ['~', 6, 31, 36 - 6, 8], ['p', 8, 8, 6, 8], ['p', 24, 6, 6, 9], ['p', 10, 22, 4, 7]],
    routes: [[[16, 29], [16, 19], [24, 19], [24, 13], [28, 13], [28, 10]], [[16, 19], [9, 19], [9, 16]], [[24, 19], [27, 19], [27, 25], [34, 25], [34, 22]], [[16, 23], [19, 23], [19, 29], [24, 29]], [[27, 25], [27, 33], [23, 33]]],
    stamps: [['G', [20, 19]], ['+', [15, 24], [14, 19], [23, 20], [26, 23], [31, 25]], ['p', [8, 21], [9, 28], [13, 30], [25, 28], [29, 23], [29, 7], [26, 8]], ['*', [14, 27], [25, 19], [29, 14], [10, 16]], [':', [10, 17], [18, 18], [25, 24], [27, 30]]],
    deliveries: [[9, 16, 'Coconut Cove', 365], [28, 10, 'Green Turtle Lookout', 390, 'tower'], [34, 22, 'Coral Ferry Terminal', 450, 'port']],
    mentor: [17, 27, 'Noel Tidecaller', 'Presents float for a surprisingly short time. Let’s get the ferry signal working before anyone tests it again.'],
    quest: [24, 29, 'Ferry Signal Drum', 'Send the ferry call from the lagoon dock to reopen the island crossing.'],
    collectible: [23, 33, 'Seashell Star', 'Follow the eastern island road down past the end of the sand.'],
    hub: [27, 25, 'Lagoon Shipping Exchange', 'port'], workshop: [16, 26, 'Tropical Packing Hut'],
  },
  {
    name: 'Midnight Metropolis', objective: 'Synchronise the street network and deliver the city’s overnight orders.', unlock: 'Express distribution',
    terrain: 'dark', climate: 'stars', motif: 'city', note: 58, size: 40, border: '#',
    colors: palette('#586879', '#4c5b70', '#86909a', '#405877', '#72475c', '#d3b691', '#466065', '#1e233a'),
    spawn: [19, 34],
    patches: [['~', 2, 4, 5, 32], ['~', 34, 4, 5, 32], ['^', 11, 11, 6, 5], ['^', 23, 11, 6, 5], ['^', 11, 22, 6, 6], ['^', 23, 22, 6, 6]],
    routes: [
      [[19, 36], [19, 6]], [[9, 9], [31, 9]], [[9, 18], [31, 18]], [[9, 29], [31, 29]],
      [[9, 32], [9, 7]], [[31, 32], [31, 7]], [[9, 13], [5, 13]], [[31, 13], [35, 13]],
      { tile: 'R', points: [[8, 32], [32, 32]] }, [[19, 32], [19, 34]], [[31, 29], [33, 29], [33, 31]],
    ],
    stamps: [['+', [10, 9], [15, 9], [23, 9], [29, 9], [10, 18], [17, 18], [21, 18], [30, 18], [10, 29], [17, 29], [21, 29], [30, 29]], ['*', [18, 15], [20, 15], [18, 23], [20, 23], [14, 31], [25, 31]], ['#', [8, 16], [8, 17], [32, 16], [32, 17], [8, 24], [8, 25], [32, 24], [32, 25]]],
    deliveries: [[5, 13, 'Westbank Towers', 435, 'tower'], [19, 6, 'Northline Apartments', 480, 'tower'], [35, 13, 'Moonrise Arcade', 500, 'market']],
    mentor: [20, 34, 'Dispatcher Ash', 'Green lights all the way to Northline means twice the deliveries and half the reindeer complaints.'],
    quest: [19, 18, 'Traffic Clock', 'Synchronise the signal cycle so the express vans can cross the city.'],
    collectible: [33, 31, 'Midnight Tram Ticket', 'Look beside the eastern end of the railway after the last crossing.'],
    hub: [31, 29, 'Midnight Express Hub', 'station'], workshop: [19, 31, 'Central Fulfilment Centre'],
  },
  {
    name: 'Snowstorm Pass', objective: 'Restore the snow gates and deliver to stranded foothill stations.', unlock: 'Weather-resistant transport',
    terrain: 'snow', climate: 'snow', motif: 'storm', note: 52, size: 40, border: '^',
    colors: palette('#bacdd8', '#a6bccb', '#c5d1d3', '#597b98', '#6f6d8d', '#d9d6c2', '#557079', '#30374c'),
    spawn: [12, 33],
    patches: [['^', 1, 1, 17, 17], ['^', 23, 1, 16, 14], ['^', 19, 18, 20, 9], ['^', 1, 24, 8, 15], ['^', 23, 32, 16, 7], ['~', 9, 14, 7, 14]],
    routes: [[[12, 35], [12, 28], [17, 28], [17, 19], [19, 19], [19, 10], [23, 10], [23, 5]], [[17, 19], [8, 19], [8, 22], [5, 22]], [[19, 15], [33, 15], [33, 12]], [[17, 28], [29, 28], [29, 30], [34, 30]], [[17, 22], [16, 22], [16, 24]], { tile: '#', points: [[17, 17], [38, 17]] }],
    stamps: [['G', [19, 17]], ['+', [13, 28], [17, 26], [17, 20], [18, 15], [26, 15], [32, 15], [23, 8], [26, 27]], ['T', [10, 30], [11, 26], [21, 13], [21, 27], [34, 16]], ['#', [13, 23], [14, 23], [14, 24]]],
    deliveries: [[5, 22, 'West Wind Shelter', 510], [23, 5, 'Whitecrest Station', 575, 'station'], [33, 12, 'Avalanche Refuge', 650]],
    mentor: [13, 33, 'Mika Driftwatch', 'Blizzards shut our shortcuts first. Open the gates, then use the spans with the double lanterns.'],
    quest: [16, 24, 'Snow Gate Crank', 'Lift the north snow gate and clear the pass for insulated freight.'],
    collectible: [34, 30, 'Six-Point Snowflake', 'Search the ledge at the end of the eastern evacuation road.'],
    hub: [20, 28, 'Stormproof Dispatch'], workshop: [12, 31, 'Weather Shelter Workshop'],
  },
  {
    name: 'Aurora Mountains', objective: 'Activate the aurora relay and deliver to the night watch.', unlock: 'Aurora transport network',
    terrain: 'ice', climate: 'stars', motif: 'aurora', note: 63, size: 40, border: '^',
    colors: palette('#91b6c2', '#7b9fb5', '#b4cbbc', '#4e6895', '#6e5ba1', '#d2cfc0', '#416874', '#262b50'),
    spawn: [19, 34],
    patches: [['^', 1, 1, 10, 13], ['^', 28, 1, 11, 13], ['^', 1, 26, 8, 13], ['^', 30, 26, 9, 13], ['~', 14, 12, 12, 15]],
    routes: [[[19, 36], [19, 30], [11, 30], [11, 20], [7, 20], [7, 16]], [[19, 30], [28, 30], [28, 20], [33, 20], [33, 16]], [[11, 20], [11, 10], [19, 10], [19, 6]], [[28, 20], [28, 10], [19, 10]], [[11, 20], [28, 20]], [[28, 30], [28, 35], [25, 35]]],
    stamps: [['G', [19, 8]], ['+', [11, 23], [11, 16], [14, 10], [25, 10], [28, 16], [28, 23], [12, 30], [26, 30]], ['*', [15, 19], [17, 19], [19, 19], [21, 19], [23, 19], [13, 12], [25, 12], [19, 27]], ['^', [8, 23], [32, 23], [17, 32], [23, 32]]],
    deliveries: [[7, 16, 'Westnight Watch', 625, 'tower'], [19, 6, 'Aurora Observatory', 780, 'portal'], [33, 16, 'Eastnight Watch', 700, 'tower']],
    mentor: [20, 34, 'Astronomer Yuki', 'The aurora is a current, and the old relay catches it. Set the lens before we post anything larger than a postcard.'],
    quest: [19, 20, 'Ancient Aurora Relay', 'Align the relay lens with the lights to open the observatory passage.'],
    collectible: [25, 35, 'Prismatic Ice Shard', 'Look along the southern rim, above the blue crevasse.'],
    hub: [28, 30, 'Aurora Transit Gate', 'portal'], workshop: [19, 32, 'Lightwatch Workshop'],
  },
  {
    name: 'Northern Skyport', objective: 'Open the flight corridors and load the sky fleet’s presents.', unlock: 'Air delivery fleet',
    terrain: 'stone', climate: 'clear', motif: 'airship', note: 76, size: 48, border: '^',
    colors: palette('#aebdc3', '#9bacb6', '#c6c9b4', '#6884a2', '#546d87', '#dae2d4', '#5c7671', '#344766'),
    spawn: [23, 37],
    patches: [['^', 1, 2, 10, 11], ['^', 37, 2, 10, 11], ['^', 1, 33, 10, 14], ['^', 38, 33, 9, 14], ['~', 18, 2, 12, 8]],
    routes: [[[23, 40], [23, 7]], [[8, 20], [39, 20]], [[10, 22], [37, 22]], [[10, 24], [37, 24]], [[12, 20], [12, 12], [8, 12], [8, 10]], [[35, 20], [35, 12], [39, 12], [39, 10]], [[23, 29], [34, 29], [34, 35], [41, 35]], [[23, 32], [14, 32], [14, 38], [11, 38]], { tile: '#', points: [[1, 17], [46, 17]] }],
    stamps: [['G', [23, 17]], ['+', [11, 19], [15, 19], [19, 19], [27, 19], [31, 19], [35, 19], [11, 25], [15, 25], [19, 25], [27, 25], [31, 25], [35, 25], [22, 31]], ['*', [17, 21], [23, 21], [29, 21], [17, 23], [23, 23], [29, 23]], ['#', [16, 15], [17, 15], [18, 15], [28, 15], [29, 15], [30, 15]]],
    deliveries: [[8, 10, 'West Hangar', 750, 'station'], [23, 7, 'Skyport Control Tower', 900, 'tower'], [39, 10, 'East Hangar', 825, 'station']],
    mentor: [24, 37, 'Pilot Cirrus', 'The fleet can clear every rooftop before bedtime. We do need the tower to tell us which bedtime.'],
    quest: [23, 22, 'Runway Beacon', 'Switch on the beacon to call the first airship into the corridor.'],
    collectible: [41, 35, 'Tiny Pilot’s Wings', 'Check beyond the southeast service gate, off the runway apron.'],
    hub: [34, 29, 'Air Fleet Terminal', 'station'], workshop: [23, 34, 'Skyport Cargo Workshop'],
  },
  {
    name: 'Grinch’s Hideout', objective: 'Recover the missing route fuses and supply the ravine outposts.', unlock: 'Network protection',
    terrain: 'dark', climate: 'snow', motif: 'hideout', note: 51, size: 48, border: '^',
    colors: palette('#748878', '#627564', '#a59e83', '#566d72', '#6f5968', '#c4aa80', '#3c5b42', '#272d36'),
    spawn: [9, 39],
    patches: [['^', 1, 1, 16, 16], ['^', 29, 1, 18, 14], ['T', 1, 21, 8, 16], ['^', 15, 20, 15, 15], ['^', 36, 19, 11, 14], ['T', 31, 34, 16, 13], ['~', 17, 14, 14, 5]],
    routes: [[[9, 42], [9, 28], [13, 28], [13, 18], [18, 18], [18, 11], [23, 11], [23, 7]], [[13, 18], [29, 18], [29, 22], [34, 22], [34, 17], [39, 17]], [[13, 28], [13, 37], [23, 37], [23, 31], [32, 31], [32, 27], [36, 27]], [[23, 37], [28, 37], [28, 40], [34, 40]], [[13, 23], [9, 23], [9, 20]]],
    stamps: [['G', [18, 15], [29, 20]], ['+', [9, 36], [12, 28], [14, 18], [26, 18], [32, 22], [30, 31], [24, 37]], ['*', [11, 39], [19, 11], [24, 20], [30, 36]], ['#', [20, 13], [21, 13], [25, 13], [26, 13], [32, 25], [33, 25]]],
    deliveries: [[23, 7, 'Ravine Watchtower', 900, 'tower'], [39, 17, 'Ropebridge Lodge', 960], [36, 27, 'Hidden Stockroom', 1000, 'depot']],
    mentor: [10, 39, 'Agent Sprig', 'Our route fuses keep vanishing. Someone left a list called Fuse Hiding Places. It has been a slow case.'],
    quest: [9, 20, 'Missing Route Fuses', 'Collect the fuses from the concealed box to reconnect the ravine branches.'],
    collectible: [34, 40, 'Backwards Ornament', 'Take the southern detour into the pines and look beyond the last trail marker.'],
    hub: [23, 37, 'Protected Ravine Outpost'], workshop: [9, 37, 'Sprig’s Field Workshop'],
  },
  {
    name: 'Crystal Kingdom', objective: 'Recalibrate the global switchboard and serve the three courts.', unlock: 'Global logistics control',
    terrain: 'ice', climate: 'stars', motif: 'crystal', note: 77, size: 48, border: '^',
    colors: palette('#b5bbd1', '#a2abca', '#c8d0d5', '#596dac', '#8570a9', '#e3d4cb', '#646e8d', '#2d3156'),
    spawn: [23, 39],
    patches: [['^', 1, 1, 13, 46], ['^', 34, 1, 13, 46], ['~', 18, 18, 12, 13], ['^', 16, 2, 16, 7], ['^', 14, 38, 7, 9], ['^', 27, 38, 7, 9]],
    routes: [[[23, 42], [23, 33], [15, 33], [15, 13], [23, 13], [23, 9]], [[23, 33], [32, 33], [32, 13], [23, 13]], [[15, 24], [11, 24], [11, 19]], [[32, 24], [38, 24], [38, 19]], [[15, 26], [32, 26]], [[15, 16], [19, 16], [19, 12]], [[32, 31], [36, 31], [36, 35]]],
    stamps: [['G', [23, 12]], ['+', [15, 18], [15, 29], [32, 18], [32, 29], [19, 33], [28, 33], [20, 13], [27, 13]], ['*', [17, 18], [30, 18], [17, 30], [30, 30], [20, 23], [23, 23], [26, 23], [23, 27], [24, 35]], ['^', [17, 17], [30, 17], [17, 31], [30, 31]]],
    deliveries: [[11, 19, 'Quartz Court', 1050, 'market'], [23, 9, 'Prism Palace', 1200, 'tower'], [38, 19, 'Sapphire Court', 1100, 'market']],
    mentor: [24, 39, 'Steward Facet', 'Every court talks to the switchboard. Ever tried three simultaneous conversations by crystal? We could use your help.'],
    quest: [23, 26, 'Crystal Switchboard', 'Tune all three prisms to the dispatch frequency and open the palace stairs.'],
    collectible: [36, 35, 'Prism Crown Pin', 'Search the low spur below Sapphire Court, across from the central lake.'],
    hub: [23, 33, 'Global Distribution Control', 'portal'], workshop: [23, 36, 'Prism Packing Chamber'],
  },
  {
    name: 'Christmas Eve Command Centre', objective: 'Complete the launch checklist and queue the last round of orders.', unlock: 'Global Christmas Express',
    terrain: 'dark', climate: 'stars', motif: 'command', note: 79, size: 48, border: '#',
    colors: palette('#66787c', '#596e70', '#9ca88f', '#4a6477', '#385f62', '#d8c4a1', '#416159', '#202d38'),
    spawn: [23, 37],
    patches: [['T', 1, 1, 10, 46], ['T', 37, 1, 10, 46], ['^', 14, 15, 6, 12], ['^', 27, 15, 6, 12], ['~', 12, 5, 24, 4]],
    routes: [[[23, 41], [23, 9], [23, 6]], [[23, 15], [11, 15], [11, 12]], [[23, 15], [35, 15], [35, 12]], [[23, 30], [11, 30], [11, 15]], [[23, 30], [35, 30], [35, 15]], [[11, 30], [11, 34], [7, 34]], [[35, 30], [35, 35], [40, 35]], { tile: 'R', points: [[11, 28], [19, 28], [19, 19], [27, 19], [27, 28], [35, 28]] }, { tile: '#', points: [[11, 11], [37, 11]] }],
    stamps: [['G', [23, 11]], ['+', [21, 33], [25, 33], [21, 22], [25, 22], [17, 14], [29, 14], [12, 22], [34, 22], [12, 32], [34, 32]], ['*', [20, 34], [26, 34], [20, 23], [26, 23], [23, 28], [13, 13], [33, 13]], ['#', [15, 32], [16, 32], [30, 32], [31, 32]]],
    deliveries: [[11, 12, 'Polar Route Operations', 1250, 'tower'], [23, 6, 'Christmas Eve Launchpad', 1450, 'station'], [35, 12, 'Southern Route Operations', 1350, 'tower']],
    mentor: [24, 37, 'Chief Elf Bernard', 'The checklist is shorter than last year. We removed “find Santa” because we can hear your bells from the loading dock.'],
    quest: [23, 25, 'Launch Checklist', 'Confirm fuel, weather, spare runners and presents to open the express launchpad.'],
    collectible: [40, 35, 'First Dispatch Record', 'Take the staff exit near Southern Route Operations and follow the last set of lights.'],
    hub: [23, 30, 'Christmas Express Terminal', 'station'], workshop: [23, 34, 'Command Centre Workshop'],
  },
  {
    name: 'The Christmas Star', objective: 'Light the Christmas Star and complete the final global delivery.', unlock: 'Christmas completion',
    terrain: 'dark', climate: 'stars', motif: 'star', note: 84, size: 48, border: '~',
    colors: palette('#5a687d', '#4c596e', '#b4ad97', '#303452', '#886a9c', '#e1ceab', '#596b7d', '#181d39'),
    spawn: [23, 39],
    patches: [['~', 1, 1, 46, 9], ['~', 1, 7, 12, 40], ['~', 35, 7, 12, 40], ['~', 16, 17, 15, 13], ['~', 13, 40, 22, 7], ['^', 15, 7, 5, 7], ['^', 28, 7, 5, 7]],
    routes: [[[23, 41], [23, 34], [15, 34], [15, 15], [23, 15], [23, 7]], [[23, 34], [32, 34], [32, 15], [23, 15]], [[15, 24], [10, 24], [10, 21]], [[32, 24], [37, 24], [37, 21]], [[15, 24], [32, 24]], [[32, 34], [32, 38], [35, 38], [35, 40]], { tile: '~', points: [[13, 13], [34, 13]] }],
    stamps: [['G', [23, 13]], ['+', [20, 34], [27, 34], [16, 29], [31, 29], [16, 19], [31, 19], [19, 15], [28, 15], [22, 38], [24, 38]], ['*', [18, 23], [21, 23], [23, 22], [25, 23], [28, 23], [18, 25], [21, 25], [23, 26], [25, 25], [28, 25], [22, 10]], ['^', [14, 32], [33, 32], [14, 16], [33, 16]]],
    deliveries: [[10, 21, 'West Star Portal', 1500, 'portal'], [23, 7, 'The Christmas Star', 2000, 'portal'], [37, 21, 'East Star Portal', 1500, 'portal']],
    mentor: [24, 39, 'Holly', 'Every hub you opened led here. Light the Star, keep the network supplied, and let’s give every house its Christmas.'],
    quest: [23, 24, 'The Star’s Hearth', 'Place the aurora lens into the hearth to light the Christmas Star.'],
    collectible: [35, 40, 'Starlight Keepsake', 'Follow the spur east from the launch bridge. Look where the path runs out of sky.'],
    hub: [23, 34, 'Christmas Command Relay', 'portal'], workshop: [23, 37, 'Starlight Supply Workshop'],
  },
]

export const regions: Region[] = blueprints.map(buildRegion)
