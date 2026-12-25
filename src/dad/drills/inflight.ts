/**
 * Little's Law: In-progress (L) = Rate (λ) * Latency (W).
 * Example from the sheet: 100 req/s * 0.05 s = 5 in flight at once.
 */
import type { Rng } from '../../engine/rng'
import { formatCompact, formatCount, formatLatencyMs, formatQps, makeNumericChoices } from '../format'
import type { NapkinDrill, NapkinPuzzle } from '../types'

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

const RATES = [20, 50, 100, 200, 400, 500, 1000, 2000, 5000]
const LATENCIES_MS = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000]

function genFindInFlight(rng: Rng): NapkinPuzzle {
  let rate = pick(rng, RATES)
  let ms = pick(rng, LATENCIES_MS)
  // Keep in-flight >= 1 so answers feel concrete.
  while ((rate * ms) / 1000 < 1) {
    rate = pick(rng, RATES)
    ms = pick(rng, LATENCIES_MS)
  }
  const inflight = (rate * ms) / 1000
  const latLabel = formatLatencyMs(ms)
  const exactStr = `${formatCount(inflight)} in flight`
  // Classic traps: forgot ms->s (1000x too big), off by 10x, divided instead of multiplied
  const candidates = [inflight * 10, inflight / 10, inflight * 100, inflight * 2, inflight / 2]
  return {
    key: `little-L-${rate}-${ms}`,
    fact: 'Little: L=λW',
    question: `A service handles ${formatCompact(rate)} req/s and each request takes ${latLabel}. How many requests are in progress at once?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Rate (λ)', value: `${formatCompact(rate)}/s` },
        { label: 'Latency (W)', value: latLabel, op: '×' },
        { label: 'In flight (L)', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, inflight, 'count', candidates, { suffix: ' in flight' }),
    estimate: {
      exact: inflight,
      unit: 'count',
      placeholder: 'e.g. 5 or 200',
      displayExact: exactStr,
    },
    breakdown: `L = λ × W = ${formatCompact(rate)}/s × ${ms / 1000} s = ${exactStr}.`,
  }
}

function genFindMaxRate(rng: Rng): NapkinPuzzle {
  const workers = pick(rng, [8, 10, 20, 25, 40, 50, 100, 200, 500])
  const ms = pick(rng, [10, 20, 25, 50, 100, 200, 250, 500])
  const rate = workers / (ms / 1000)
  const latLabel = formatLatencyMs(ms)
  const exactStr = formatQps(rate, false)
  const candidates = [rate * 10, rate / 10, workers * ms, rate * 2, rate / 2]
  return {
    key: `little-rate-${workers}-${ms}`,
    fact: 'Little: λ=L/W',
    question: `You have a pool of ${workers} DB connections and each query takes ${latLabel}. What is the max throughput?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Rate (λ)', value: '?', unknown: true },
        { label: 'Latency (W)', value: latLabel, op: '×' },
        { label: 'Pool (L)', value: String(workers), op: '=' },
      ],
    },
    choices: makeNumericChoices(rng, rate, 'qps', candidates, { approx: false }),
    estimate: {
      exact: rate,
      unit: 'qps',
      placeholder: 'e.g. 400 or 2k',
      displayExact: exactStr,
    },
    breakdown: `λ = L ÷ W = ${workers} ÷ ${ms / 1000} s = ${exactStr}.`,
  }
}

function genFindLatencyBudget(rng: Rng): NapkinPuzzle {
  const rate = pick(rng, [50, 100, 200, 400, 500, 1000, 2000])
  const ms = pick(rng, [10, 20, 25, 50, 100, 200, 500])
  const pool = Math.round((rate * ms) / 1000)
  if (pool < 1) return genFindLatencyBudget(rng)
  const exactStr = formatLatencyMs(ms)
  const candidates = [ms * 10, ms / 10, ms * 2, ms / 2, ms * 4]
  return {
    key: `little-W-${rate}-${pool}`,
    fact: 'Little: W=L/λ',
    question: `To sustain ${formatCompact(rate)} req/s with at most ${pool} concurrent workers, what is the max average latency?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Rate (λ)', value: `${formatCompact(rate)}/s` },
        { label: 'Latency (W)', value: '?', op: '×', unknown: true },
        { label: 'Workers (L)', value: String(pool), op: '=' },
      ],
    },
    choices: makeNumericChoices(rng, ms, 'ms', candidates),
    estimate: {
      exact: ms,
      unit: 'ms',
      placeholder: 'e.g. 50ms or 0.05s',
      displayExact: exactStr,
    },
    breakdown: `W = L ÷ λ = ${pool} ÷ ${formatCompact(rate)}/s = ${ms / 1000} s = ${exactStr}.`,
  }
}

function genBurstSpike(rng: Rng): NapkinPuzzle {
  // What happens to in-flight requests when a downstream slows down during traffic!
  const rate = pick(rng, [100, 200, 500, 1000])
  const normalMs = pick(rng, [20, 50, 100])
  const slowFactor = pick(rng, [5, 10, 20])
  const slowMs = normalMs * slowFactor
  const inflight = (rate * slowMs) / 1000
  const normalInflight = (rate * normalMs) / 1000
  const exactStr = `${formatCount(inflight)} in flight`
  const candidates = [normalInflight, inflight * 10, inflight / 10, inflight * 2, inflight / 2]
  return {
    key: `little-spike-${rate}-${normalMs}-${slowFactor}`,
    fact: 'Little: latency spike',
    question: `At ${formatCompact(rate)} req/s, downstream latency jumps from ${formatLatencyMs(normalMs)} to ${formatLatencyMs(slowMs)}. How many requests pile up in flight?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Rate (λ)', value: `${formatCompact(rate)}/s` },
        { label: 'Spiked W', value: formatLatencyMs(slowMs), op: '×' },
        { label: 'Pile-up (L)', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, inflight, 'count', candidates, { suffix: ' in flight' }),
    estimate: {
      exact: inflight,
      unit: 'count',
      placeholder: 'e.g. 500',
      displayExact: exactStr,
    },
    breakdown: `Normally ${formatCount(normalInflight)} in flight. A ${slowFactor}× latency spike multiplies concurrency by ${slowFactor}× → ${formatCompact(rate)} × ${slowMs / 1000} s = ${exactStr}.`,
  }
}

export const inflightDrill: NapkinDrill = {
  id: 'inflight',
  title: "Little's Law",
  tagline: 'In progress = rate × latency. Size worker pools, queues, and connection limits.',
  levels: [
    { id: 'little-L', name: 'Find In-Flight', summary: 'Multiply rate (req/s) by latency (seconds) to get concurrency.' },
    { id: 'little-rate', name: 'Find Max Rate', summary: 'Given a worker or DB pool and latency, find max QPS.' },
    { id: 'little-W', name: 'Latency Budget', summary: 'Given target QPS and pool cap, find max allowed latency.' },
    { id: 'little-mixed', name: 'Spikes & Mixed', summary: 'All three variables plus sudden downstream slowdown pile-ups.' },
  ],
  generate(rng, levelId) {
    switch (levelId) {
      case 'little-L':
        return genFindInFlight(rng)
      case 'little-rate':
        return genFindMaxRate(rng)
      case 'little-W':
        return genFindLatencyBudget(rng)
      default: {
        const r = rng()
        if (r < 0.4) return genBurstSpike(rng)
        if (r < 0.6) return genFindInFlight(rng)
        if (r < 0.8) return genFindMaxRate(rng)
        return genFindLatencyBudget(rng)
      }
    }
  },
}
