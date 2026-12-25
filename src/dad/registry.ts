import { capacityDrill } from './drills/capacity'
import { fanoutDrill } from './drills/fanout'
import { inflightDrill } from './drills/inflight'
import { qpsDrill } from './drills/qps'
import { speedsDrill } from './drills/speeds'
import { tailDrill } from './drills/tail'
import type { NapkinDrill } from './types'

export const dadDrills: NapkinDrill[] = [
  qpsDrill,
  inflightDrill,
  tailDrill,
  fanoutDrill,
  speedsDrill,
  capacityDrill,
]

export function findDadDrill(id: string): NapkinDrill | undefined {
  return dadDrills.find((d) => d.id === id)
}
