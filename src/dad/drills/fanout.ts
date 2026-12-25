/**
 * Fan-out tail amplification:
 *   "One page makes 10 calls, each slow 1% of the time. About 10% of page loads are now slow."
 * Exact formula: P(at least one slow) = 1 - (1 - p)^N.
 * Rule of thumb: for small N*p, ≈ N*p. When N*p = 1 (e.g. 100 calls at 1%), ≈ 63% (1 - 1/e).
 */
import type { Rng } from '../../engine/rng'
import { formatLatencyMs, formatPercent, makeNumericChoices } from '../format'
import type { NapkinDrill, NapkinPuzzle } from '../types'

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

function genSmallFanout(rng: Rng): NapkinPuzzle {
  const calls = pick(rng, [5, 8, 10, 12, 15, 20])
  const pPct = pick(rng, [0.5, 1, 2])
  const p = pPct / 100
  const pageSlowPct = (1 - (1 - p) ** calls) * 100
  // Avoid huge values in small fanout
  if (pageSlowPct > 35) return genSmallFanout(rng)
  const exactStr = `~${formatPercent(pageSlowPct)}`
  const candidates = [pPct, pageSlowPct * 2.5, pageSlowPct / 3, Math.min(95, pageSlowPct * 4), pPct / calls]
  return {
    key: `fanout-small-${calls}-${pPct}`,
    fact: 'fan-out: N×p',
    question: `One page makes ${calls} parallel service calls, each slow ${pPct}% of the time. Roughly what % of page loads are slow?`,
    visual: {
      kind: 'fanout',
      calls,
      slowPct: `${pPct}% slow each`,
      mode: 'parallel',
    },
    choices: makeNumericChoices(rng, pageSlowPct, 'percent', candidates, { approx: true }),
    estimate: {
      exact: pageSlowPct,
      unit: 'percent',
      placeholder: 'e.g. 10%',
      displayExact: exactStr,
    },
    breakdown: `1 − (1 − ${p})^${calls} = ${pageSlowPct.toFixed(1)}%. Napkin shortcut for small tails: ${calls} × ${pPct}% ≈ ${Number((calls * pPct).toFixed(1))}%.`,
  }
}

function genBigFanout(rng: Rng): NapkinPuzzle {
  const scenarios: Array<{ calls: number; pPct: number }> = [
    { calls: 50, pPct: 1 },
    { calls: 100, pPct: 1 },
    { calls: 200, pPct: 1 },
    { calls: 50, pPct: 2 },
    { calls: 100, pPct: 2 },
    { calls: 40, pPct: 5 },
    { calls: 20, pPct: 5 },
    { calls: 50, pPct: 0.5 },
    { calls: 200, pPct: 0.5 },
  ]
  const { calls, pPct } = pick(rng, scenarios)
  const p = pPct / 100
  const pageSlowPct = (1 - (1 - p) ** calls) * 100
  const exactStr = `~${formatPercent(pageSlowPct)}`
  const naive = calls * pPct
  const candidates = [
    pPct,
    naive <= 100 && Math.abs(naive - pageSlowPct) / pageSlowPct > 0.25 ? naive : pageSlowPct * 0.4,
    Math.max(2, pageSlowPct * 0.25),
    Math.min(99, pageSlowPct * 1.6),
    100 - pageSlowPct,
  ]
  return {
    key: `fanout-big-${calls}-${pPct}`,
    fact: 'fan-out: 1−(1−p)^N',
    question: `A page fans out to ${calls} parallel calls, each slow ${pPct}% of the time. Roughly what % of page loads hit at least one slow call?`,
    visual: {
      kind: 'fanout',
      calls,
      slowPct: `${pPct}% slow each`,
      mode: 'parallel',
    },
    choices: makeNumericChoices(rng, pageSlowPct, 'percent', candidates, { approx: true }),
    estimate: {
      exact: pageSlowPct,
      unit: 'percent',
      placeholder: 'e.g. 63%',
      displayExact: exactStr,
    },
    breakdown: `1 − (1 − ${p})^${calls} ≈ ${Math.round(pageSlowPct)}%. Remember: when N×p = 1 (like 100 × 1%), 1 − 1/e ≈ 63% (not 100%).`,
  }
}

function genSerialVsParallel(rng: Rng): NapkinPuzzle {
  const calls = pick(rng, [4, 5, 8, 10, 12, 20])
  const callMs = pick(rng, [10, 15, 20, 25, 40, 50])
  const askSerial = rng() < 0.55
  if (askSerial) {
    const totalMs = calls * callMs
    const exactStr = formatLatencyMs(totalMs)
    const candidates = [callMs, totalMs * 2, totalMs / 2, totalMs * 10, callMs * 2]
    return {
      key: `fanout-serial-${calls}-${callMs}`,
      fact: 'serial chain latency',
      question: `A handler makes ${calls} sequential RPCs in a row, each taking ${formatLatencyMs(callMs)}. What is the total RPC latency?`,
      visual: {
        kind: 'fanout',
        calls,
        slowPct: `${formatLatencyMs(callMs)} each`,
        mode: 'serial',
        perCallLabel: `${formatLatencyMs(callMs)}`,
      },
      choices: makeNumericChoices(rng, totalMs, 'ms', candidates),
      estimate: {
        exact: totalMs,
        unit: 'ms',
        tolerance: 0.1,
        placeholder: 'e.g. 200ms',
        displayExact: exactStr,
      },
      breakdown: `Sequential calls add up: ${calls} × ${formatLatencyMs(callMs)} = ${exactStr}. Parallelizing cuts this toward ${formatLatencyMs(callMs)} (though tail risk grows).`,
    }
  }

  // Parallel with one slow straggler: total time = max(calls)
  const slowMs = callMs * pick(rng, [5, 8, 10, 20])
  const exactStr = formatLatencyMs(slowMs)
  const candidates = [callMs, callMs * calls, (callMs * (calls - 1) + slowMs) / calls, slowMs * 2]
  return {
    key: `fanout-straggler-${calls}-${callMs}-${slowMs}`,
    fact: 'parallel straggler',
    question: `${calls} parallel calls fire at once: ${calls - 1} finish in ${formatLatencyMs(callMs)} and 1 straggler takes ${formatLatencyMs(slowMs)}. How long does the page wait?`,
    visual: {
      kind: 'fanout',
      calls,
      slowPct: `${calls - 1}×${formatLatencyMs(callMs)}, 1×${formatLatencyMs(slowMs)}`,
      mode: 'parallel',
    },
    choices: makeNumericChoices(rng, slowMs, 'ms', candidates),
    estimate: {
      exact: slowMs,
      unit: 'ms',
      tolerance: 0.1,
      placeholder: 'e.g. 500ms',
      displayExact: exactStr,
    },
    breakdown: `Parallel fan-out waits for the slowest call: max(${formatLatencyMs(callMs)}, ${formatLatencyMs(slowMs)}) = ${exactStr}.`,
  }
}

function genReverseBudget(rng: Rng): NapkinPuzzle {
  const calls = pick(rng, [5, 10, 20, 25, 50])
  const targetPct = pick(rng, [1, 2, 5, 10])
  const perCallPct = targetPct / calls
  const exactStr = `~${formatPercent(perCallPct)}`
  const candidates = [targetPct, perCallPct * 10, perCallPct / 5, perCallPct * 3, targetPct * calls <= 100 ? targetPct * calls : perCallPct * 5]
  return {
    key: `fanout-budget-${calls}-${targetPct}`,
    fact: 'per-call tail budget',
    question: `A page makes ${calls} parallel calls. To keep slow page loads under ${targetPct}%, each call can be slow at most what % of the time?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Page budget', value: `${targetPct}%` },
        { label: 'Parallel calls', value: String(calls), op: '÷' },
        { label: 'Per-call max', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, perCallPct, 'percent', candidates, { approx: true }),
    estimate: {
      exact: perCallPct,
      unit: 'percent',
      placeholder: 'e.g. 0.2%',
      displayExact: exactStr,
    },
    breakdown: `To keep N×p ≤ ${targetPct}%, divide the page budget by ${calls}: ${targetPct}% ÷ ${calls} = ${exactStr} per call.`,
  }
}

export const fanoutDrill: NapkinDrill = {
  id: 'fanout',
  title: 'Fan-Out Breakage',
  tagline: 'One page makes N calls, each slow 1% of the time. See how tail latency compounds.',
  levels: [
    { id: 'fanout-small', name: 'Small Fan-Out', summary: '5–20 calls at 0.5%–2% slow, where N × p is your shortcut.' },
    { id: 'fanout-big', name: 'Big Fan-Out', summary: '20–200 calls where 1 − (1 − p)^N bends away from N × p.' },
    { id: 'fanout-serial', name: 'Serial vs Parallel', summary: 'Sum sequential hops vs wait on the single parallel straggler.' },
    { id: 'fanout-budget', name: 'Per-Call Budget', summary: 'Work backward from a page SLO to the per-call tail limit.' },
  ],
  generate(rng, levelId) {
    switch (levelId) {
      case 'fanout-small':
        return genSmallFanout(rng)
      case 'fanout-big':
        return genBigFanout(rng)
      case 'fanout-serial':
        return genSerialVsParallel(rng)
      default:
        return genReverseBudget(rng)
    }
  },
}
