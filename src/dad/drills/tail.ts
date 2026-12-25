/**
 * Average vs p99 (and p95): "Averages hide the users who are having a bad time."
 * Directly models the two-bucket distribution from the sheet:
 *   100 requests: 98 take 50 ms and 2 take 3 seconds -> Avg 109 ms, p99 3 s.
 */
import type { Rng } from '../../engine/rng'
import { formatLatencyMs, makeNumericChoices } from '../format'
import type { NapkinDrill, NapkinPuzzle } from '../types'

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

const FAST_MS = [20, 40, 50, 80, 100]
const SLOW_MS = [1000, 2000, 3000, 4000, 5000]

function genSpotP99(rng: Rng): NapkinPuzzle {
  const fastMs = pick(rng, FAST_MS)
  const slowMs = pick(rng, SLOW_MS)
  const slowCount = pick(rng, [1, 2, 3, 4, 5])
  const fastCount = 100 - slowCount
  const avgMs = (fastCount * fastMs + slowCount * slowMs) / 100
  // Standard nearest-rank p99 on 100 requests: the 99th fastest request.
  // If slowCount >= 2, at least 2 requests are slow -> 99th is slowMs.
  // If slowCount === 1, 99 requests are fast -> 99th is fastMs!
  const p99Ms = slowCount >= 2 ? slowMs : fastMs
  const exactStr = formatLatencyMs(p99Ms)
  const midMs = Math.round((fastMs + slowMs) / 2)
  const candidates = [p99Ms === slowMs ? fastMs : slowMs, avgMs, midMs, slowMs * 2, fastMs * 3]

  return {
    key: `tail-p99-${fastMs}-${slowMs}-${slowCount}`,
    fact: slowCount === 1 ? 'p99 boundary (1/100)' : 'p99 vs avg',
    question: `Out of 100 requests, ${fastCount} take ${formatLatencyMs(fastMs)} and ${slowCount} take ${formatLatencyMs(slowMs)}. What is p99?`,
    visual: {
      kind: 'bars',
      caption: `100 requests: ${fastCount} × ${formatLatencyMs(fastMs)}, ${slowCount} × ${formatLatencyMs(slowMs)}`,
      rows: [
        { label: 'Average', valueLabel: `${formatLatencyMs(avgMs)} (looks fine)`, ratio: Math.max(0.05, avgMs / slowMs), tone: 'ink' },
        { label: 'p99', valueLabel: '?', ratio: 0.96, tone: 'unknown' },
      ],
    },
    choices: makeNumericChoices(rng, p99Ms, 'ms', candidates),
    estimate: {
      exact: p99Ms,
      unit: 'ms',
      tolerance: 0.15,
      placeholder: 'e.g. 3s or 50ms',
      displayExact: exactStr,
    },
    breakdown:
      slowCount >= 2
        ? `p99 is the 99th fastest of 100. Only ${fastCount} are fast, so #99 is in the slow bucket: ${exactStr} (even though avg is ${formatLatencyMs(avgMs)}).`
        : `99 of 100 requests finish in ${formatLatencyMs(fastMs)}, so the 99th fastest is still ${exactStr} — the 1 slow outlier sits at p100.`,
  }
}

function genComputeAverage(rng: Rng): NapkinPuzzle {
  const fastMs = pick(rng, [20, 50, 100])
  const slowMs = pick(rng, [1000, 2000, 3000, 5000])
  const slowCount = pick(rng, [1, 2, 3, 5])
  const fastCount = 100 - slowCount
  const avgMs = Math.round((fastCount * fastMs + slowCount * slowMs) / 100)
  const exactStr = formatLatencyMs(avgMs)
  const candidates = [fastMs, slowMs, (fastMs + slowMs) / 2, avgMs * 2, Math.max(10, avgMs / 2)]

  return {
    key: `tail-avg-${fastMs}-${slowMs}-${slowCount}`,
    fact: 'weighted average',
    question: `100 requests: ${fastCount} take ${formatLatencyMs(fastMs)} and ${slowCount} take ${formatLatencyMs(slowMs)}. What is the average latency?`,
    visual: {
      kind: 'bars',
      caption: `100 requests: ${fastCount} fast, ${slowCount} slow`,
      rows: [
        { label: 'Average', valueLabel: '?', ratio: Math.max(0.08, avgMs / slowMs), tone: 'unknown' },
        { label: 'p99', valueLabel: formatLatencyMs(slowCount >= 2 ? slowMs : fastMs), ratio: 1, tone: 'warn' },
      ],
    },
    choices: makeNumericChoices(rng, avgMs, 'ms', candidates),
    estimate: {
      exact: avgMs,
      unit: 'ms',
      placeholder: 'e.g. 110ms',
      displayExact: exactStr,
    },
    breakdown: `(${fastCount} × ${fastMs} + ${slowCount} × ${slowMs}) ÷ 100 ≈ ${exactStr}. Shortcut: ${fastMs} ms + (${slowCount}% × ${formatLatencyMs(slowMs)}) ≈ ${fastMs + (slowCount * slowMs) / 100} ms.`,
  }
}

function genThresholdFlip(rng: Rng): NapkinPuzzle {
  const total = pick(rng, [100, 500, 1000, 10000])
  const pct = pick(rng, [95, 99, 99.9])
  const exactBudget = (total * (100 - pct)) / 100
  const tailBudget = Math.round(exactBudget)
  // Require a clean integer budget >= 1 (e.g. skip 500 * 0.1% = 0.5).
  if (tailBudget < 1 || Math.abs(exactBudget - tailBudget) > 1e-6) return genThresholdFlip(rng)
  // To push pXX into the slow bucket, you need tailBudget + 1 slow requests
  // Wait: simpler & cleaner to ask "At most how many requests out of N can be slow and still keep pXX fast?"
  // Answer = tailBudget (for 100 requests at p99: at most 1 slow request; 2 breaks p99).
  const exactStr = `${tailBudget} ${tailBudget === 1 ? 'request' : 'requests'}`
  const candidates = [tailBudget * 10, Math.max(1, Math.round(tailBudget / 10)), tailBudget * 2, tailBudget * 5, tailBudget + 10]
  return {
    key: `tail-thresh-${total}-${pct}`,
    fact: `p${pct} error budget`,
    question: `Out of ${total.toLocaleString('en-US')} requests, at most how many can exceed your SLO and still keep p${pct} inside target?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Requests', value: total.toLocaleString('en-US') },
        { label: 'Tail slice', value: `${Number((100 - pct).toFixed(1))}%`, op: '×' },
        { label: 'Allowed slow', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, tailBudget, 'count', candidates, {
      formatter: (v) => {
        const n = Math.max(1, Math.round(v))
        return `${n.toLocaleString('en-US')} ${n === 1 ? 'req' : 'reqs'}`
      },
    }),
    estimate: {
      exact: tailBudget,
      unit: 'count',
      tolerance: 0.1,
      placeholder: 'e.g. 10',
      displayExact: exactStr,
    },
    breakdown: `p${pct} leaves ${Number((100 - pct).toFixed(1))}% in the tail: ${total.toLocaleString('en-US')} × ${Number((100 - pct).toFixed(1))}% = ${exactStr}.`,
  }
}

export const tailDrill: NapkinDrill = {
  id: 'tail',
  title: 'Average vs p99',
  tagline: 'Averages hide users having a bad time. Read tail buckets and SLO budgets.',
  levels: [
    { id: 'tail-p99', name: 'Spot the p99', summary: 'Read a 100-request split and see where p99 lands.' },
    { id: 'tail-avg', name: 'Compute the Average', summary: 'Calculate why the average stays calm while p99 explodes.' },
    { id: 'tail-budget', name: 'Tail Budgets', summary: 'Count how many slow requests break p95, p99, or p99.9.' },
    { id: 'tail-mix', name: 'Tail Mix', summary: 'All three: p99 spikes, averages, and error budgets.' },
  ],
  generate(rng, levelId) {
    switch (levelId) {
      case 'tail-p99':
        return genSpotP99(rng)
      case 'tail-avg':
        return genComputeAverage(rng)
      case 'tail-budget':
        return genThresholdFlip(rng)
      default: {
        const r = rng()
        if (r < 0.34) return genSpotP99(rng)
        if (r < 0.67) return genComputeAverage(rng)
        return genThresholdFlip(rng)
      }
    }
  },
}
