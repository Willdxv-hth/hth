export interface Transport {
  id: string
  name: string
  capacity: number
  rate: number
  unlockDay: number
  cost: number
}

export const transports: Transport[] = [
  { id: 'sack', name: "Santa’s sack", capacity: 10, rate: 1, unlockDay: 0, cost: 0 },
  { id: 'wooden', name: 'Wooden sleigh', capacity: 50, rate: 3, unlockDay: 2, cost: 30 },
  { id: 'reindeer', name: 'Reindeer sleigh', capacity: 150, rate: 8, unlockDay: 7, cost: 80 },
  { id: 'couriers', name: 'Elf courier team', capacity: 300, rate: 15, unlockDay: 3, cost: 95 },
  { id: 'railway', name: 'Christmas railway', capacity: 1_000, rate: 35, unlockDay: 5, cost: 150 },
  { id: 'depot', name: 'Enchanted delivery depot', capacity: 2_500, rate: 80, unlockDay: 10, cost: 310 },
  { id: 'aurora', name: 'Aurora transport network', capacity: 10_000, rate: 250, unlockDay: 20, cost: 640 },
  { id: 'express', name: 'Global Christmas express', capacity: 50_000, rate: 1_000, unlockDay: 24, cost: 1_100 },
]

export const upgradeDefinitions = [
  { key: 'production', title: 'Production line', description: 'Add elf workbenches and make more presents each second.', baseCost: 20, unit: '/s' },
  { key: 'storage', title: 'Central warehouse', description: 'Store more presents at the North Pole for tours and automated routes.', baseCost: 15, unit: ' presents' },
  { key: 'capacity', title: 'Sleigh compartments', description: 'Carry more presents on manual delivery trips.', baseCost: 15, unit: ' presents' },
  { key: 'fleet', title: 'Route dispatch', description: 'Increase the shared transport capacity across connected delivery hubs.', baseCost: 25, unit: '/s' },
  { key: 'handling', title: 'Elf delivery crew', description: 'Deliver satchel orders more quickly and improve local outpost handling.', baseCost: 24, unit: '/s' },
] as const

export type UpgradeKey = typeof upgradeDefinitions[number]['key']

export const upgradeCost = (base: number, level: number) => Math.ceil(base * 1.35 ** level)
export const maxLevel = 24
export const offlineLimit = 8 * 60 * 60
export const finaleTarget = 8_000
export const requiredFinaleHubs = 6

export const interruptions = [
  { kind: 'storm', title: 'Flurry on the routes', description: 'Snow slows global transport by half. Dispatch a team to clear the routes.', cost: 8, threshold: 30 },
  { kind: 'machinery', title: 'Workshop belt jam', description: 'Present production is halved. Replace the workshop’s drive belt.', cost: 10, threshold: 30 },
  { kind: 'wishlist', title: 'Extra-long wishlists', description: 'A late postbag increases local orders. Put the elves on sorting duty.', cost: 6, threshold: 28 },
  { kind: 'rail', title: 'Frozen switch', description: 'Regional routes are running at half capacity. Send a crew to thaw the points.', cost: 9, threshold: 30 },
  { kind: 'jam', title: 'Loading yard traffic', description: 'Local unloading capacity is halved. Reassign the loading teams.', cost: 7, threshold: 28 },
  { kind: 'mischief', title: 'Grinch in the dispatch shed', description: 'Dispatch and production are slowed. Send Holly to negotiate with the visitor.', cost: 10, threshold: 34 },
] as const
