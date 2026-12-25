/**
 * Daily traffic -> average QPS -> peak QPS.
 * Core napkin rules:
 *   Per second = per day / 86,400   (1M/day ≈ 12/s; shortcut: / 100k, +15%)
 *   Peak = average * peakFactor     (typically 2x to 10x)
 */
import type { Rng } from '../../engine/rng'
import { formatCompact, formatQps, makeNumericChoices } from '../format'
import type { NapkinDrill, NapkinPuzzle } from '../types'

const SECS_PER_DAY = 86_400

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

const DAILY_VOLUMES: Array<{ label: string; value: number; noun: string }> = [
  { label: '100K', value: 1e5, noun: 'checkouts' },
  { label: '500K', value: 5e5, noun: 'uploads' },
  { label: '1M', value: 1e6, noun: 'requests' },
  { label: '2M', value: 2e6, noun: 'searches' },
  { label: '5M', value: 5e6, noun: 'writes' },
  { label: '10M', value: 1e7, noun: 'requests' },
  { label: '25M', value: 2.5e7, noun: 'API calls' },
  { label: '50M', value: 5e7, noun: 'feed loads' },
  { label: '86.4M', value: 8.64e7, noun: 'events' },
  { label: '100M', value: 1e8, noun: 'requests' },
  { label: '500M', value: 5e8, noun: 'clicks' },
  { label: '1B', value: 1e9, noun: 'requests' },
]

function genDailyToQps(rng: Rng): NapkinPuzzle {
  const vol = pick(rng, DAILY_VOLUMES)
  const qps = vol.value / SECS_PER_DAY
  const exactStr = formatQps(qps)
  // Distractors: off by 10x, /10, hourly (/3600) trap, /2 or *2
  const candidates = [qps * 10, qps / 10, vol.value / 3600, qps * 3, qps * 0.4]
  return {
    key: `qps-daily-${vol.value}`,
    fact: 'daily→QPS',
    question: `${vol.label} ${vol.noun} per day is roughly how many requests per second?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Per day', value: vol.label },
        { label: 'Seconds / day', value: '86,400', op: '÷' },
        { label: 'Average QPS', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, qps, 'qps', candidates, { approx: true }),
    estimate: {
      exact: qps,
      unit: 'qps',
      placeholder: 'e.g. 120 or 1.2k',
      displayExact: exactStr,
    },
    breakdown: `${vol.label} ÷ 86,400 = ${exactStr}. Shortcut: 1M/day ≈ 12/s (or ÷100k, then +15%).`,
  }
}

function genUsersActions(rng: Rng): NapkinPuzzle {
  const dau = pick(rng, [
    { label: '1M', value: 1e6 },
    { label: '2M', value: 2e6 },
    { label: '5M', value: 5e6 },
    { label: '10M', value: 1e7 },
    { label: '20M', value: 2e7 },
    { label: '50M', value: 5e7 },
    { label: '100M', value: 1e8 },
  ])
  const actions = pick(rng, [2, 4, 5, 8, 10, 20])
  const actionWord = pick(rng, ['feed opens', 'API calls', 'timeline loads', 'reads', 'messages'])
  const daily = dau.value * actions
  const qps = daily / SECS_PER_DAY
  const exactStr = formatQps(qps)
  const candidates = [dau.value / SECS_PER_DAY, qps * 10, qps / 10, qps * 2.5, qps * 0.4]
  return {
    key: `qps-users-${dau.value}-${actions}`,
    fact: 'DAU×actions→QPS',
    question: `${dau.label} daily users, each making ${actions} ${actionWord} per day. What is the average QPS?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'DAU', value: dau.label },
        { label: 'Per user / day', value: String(actions), op: '×' },
        { label: 'Secs / day', value: '86,400', op: '÷' },
        { label: 'Avg QPS', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, qps, 'qps', candidates, { approx: true }),
    estimate: {
      exact: qps,
      unit: 'qps',
      placeholder: 'e.g. 580 or 1.2k',
      displayExact: exactStr,
    },
    breakdown: `${dau.label} × ${actions} = ${formatCompact(daily)}/day → ÷ 86,400 = ${exactStr}.`,
  }
}

function genPeak(rng: Rng): NapkinPuzzle {
  const fromDaily = rng() < 0.55
  const peakFactor = pick(rng, [2, 3, 4, 5, 8, 10])
  if (!fromDaily) {
    const avg = pick(rng, [50, 120, 250, 400, 600, 1200, 2500, 5000])
    const peak = avg * peakFactor
    const exactStr = formatQps(peak, false)
    const candidates = [avg, peak * 10, peak / 10, peak * 2, Math.max(10, avg * (peakFactor - 1)), avg * (peakFactor + 2)]
    return {
      key: `qps-peak-avg-${avg}-${peakFactor}`,
      fact: 'peak×factor',
      question: `Average traffic is ${formatCompact(avg)} req/s with a ${peakFactor}× daily peak. What is peak QPS?`,
      visual: {
        kind: 'equation',
        parts: [
          { label: 'Average QPS', value: `${formatCompact(avg)}/s` },
          { label: 'Peak guess', value: `${peakFactor}×`, op: '×' },
          { label: 'Peak QPS', value: '?', op: '=', unknown: true },
        ],
      },
      choices: makeNumericChoices(rng, peak, 'qps', candidates, { approx: false }),
      estimate: {
        exact: peak,
        unit: 'qps',
        placeholder: 'e.g. 2k or 1500',
        displayExact: exactStr,
      },
      breakdown: `${formatCompact(avg)} req/s × ${peakFactor}× peak = ${exactStr}.`,
    }
  }

  const vol = pick(rng, DAILY_VOLUMES.slice(2, 10))
  const avg = vol.value / SECS_PER_DAY
  const peak = avg * peakFactor
  const exactStr = formatQps(peak)
  const candidates = [avg, peak * 10, peak / 10, avg * (peakFactor + 3), peak / 2]
  return {
    key: `qps-peak-day-${vol.value}-${peakFactor}`,
    fact: 'daily→peak QPS',
    question: `${vol.label} ${vol.noun}/day with a ${peakFactor}× peak factor. Roughly what is peak QPS?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Per day', value: vol.label },
        { label: 'Secs / day', value: '86,400', op: '÷' },
        { label: 'Peak', value: `${peakFactor}×`, op: '×' },
        { label: 'Peak QPS', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, peak, 'qps', candidates, { approx: true }),
    estimate: {
      exact: peak,
      unit: 'qps',
      placeholder: 'e.g. 350 or 3.5k',
      displayExact: exactStr,
    },
    breakdown: `${vol.label} ÷ 86,400 ≈ ${formatCompact(avg)}/s avg → × ${peakFactor} = ${exactStr} peak.`,
  }
}

function genFullChain(rng: Rng): NapkinPuzzle {
  const dau = pick(rng, [
    { label: '2M', value: 2e6 },
    { label: '5M', value: 5e6 },
    { label: '10M', value: 1e7 },
    { label: '20M', value: 2e7 },
    { label: '50M', value: 5e7 },
  ])
  const calls = pick(rng, [5, 10, 12, 20])
  const peakFactor = pick(rng, [3, 4, 5])
  const readWrite = rng() < 0.4
  const avgTotal = (dau.value * calls) / SECS_PER_DAY
  const peakTotal = avgTotal * peakFactor

  if (readWrite) {
    const rwRatio = pick(rng, [5, 10, 20])
    const writePeak = peakTotal / rwRatio
    const exactStr = formatQps(writePeak)
    const candidates = [peakTotal, writePeak * 10, writePeak / 10, avgTotal / rwRatio, writePeak * 2.5]
    return {
      key: `qps-chain-rw-${dau.value}-${calls}-${peakFactor}-${rwRatio}`,
      fact: 'read/write peak',
      question: `${dau.label} DAU · ${calls} reads/user/day · ${peakFactor}× peak · ${rwRatio}:1 read-to-write ratio. Roughly what is peak write QPS?`,
      visual: {
        kind: 'equation',
        parts: [
          { label: 'Reads / day', value: formatCompact(dau.value * calls) },
          { label: 'Peak avg', value: `÷86.4k ×${peakFactor}` },
          { label: 'Writes', value: `÷${rwRatio}` },
          { label: 'Peak writes', value: '?', op: '=', unknown: true },
        ],
      },
      choices: makeNumericChoices(rng, writePeak, 'qps', candidates, { approx: true }),
      estimate: {
        exact: writePeak,
        unit: 'qps',
        placeholder: 'e.g. 350',
        displayExact: exactStr,
      },
      breakdown: `${dau.label} × ${calls} ÷ 86,400 ≈ ${formatCompact(avgTotal)}/s reads → ×${peakFactor} ≈ ${formatCompact(peakTotal)}/s peak → ÷${rwRatio} = ${exactStr} writes.`,
    }
  }

  const exactStr = formatQps(peakTotal)
  const candidates = [avgTotal, peakTotal * 10, peakTotal / 10, peakTotal * 2, peakTotal / 2]
  return {
    key: `qps-chain-${dau.value}-${calls}-${peakFactor}`,
    fact: 'full QPS chain',
    question: `${dau.label} DAU, ${calls} calls/user/day, and a ${peakFactor}× peak burst. Roughly what is peak QPS?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'DAU', value: dau.label },
        { label: 'Calls', value: String(calls), op: '×' },
        { label: 'Peak / day', value: `×${peakFactor} ÷ 86.4k` },
        { label: 'Peak QPS', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, peakTotal, 'qps', candidates, { approx: true }),
    estimate: {
      exact: peakTotal,
      unit: 'qps',
      placeholder: 'e.g. 3.5k',
      displayExact: exactStr,
    },
    breakdown: `${dau.label} × ${calls} = ${formatCompact(dau.value * calls)}/day → ÷ 86,400 ≈ ${formatCompact(avgTotal)}/s → × ${peakFactor} = ${exactStr}.`,
  }
}

export const qpsDrill: NapkinDrill = {
  id: 'qps',
  title: 'Daily → QPS & Peak',
  tagline: 'Turn daily users and actions into average and peak requests per second.',
  levels: [
    { id: 'qps-daily', name: 'Per day → QPS', summary: 'Divide daily counts by 86,400 (1M/day ≈ 12/s).' },
    { id: 'qps-users', name: 'Users × Actions', summary: 'Multiply DAU by per-user actions, then convert to QPS.' },
    { id: 'qps-peak', name: 'Average → Peak', summary: 'Apply 2×–10× peak multipliers to average load.' },
    { id: 'qps-chain', name: 'Full Napkin Chain', summary: 'DAU → daily → avg → peak (plus read/write splits).' },
  ],
  generate(rng, levelId) {
    switch (levelId) {
      case 'qps-daily':
        return genDailyToQps(rng)
      case 'qps-users':
        return genUsersActions(rng)
      case 'qps-peak':
        return genPeak(rng)
      default:
        return genFullChain(rng)
    }
  },
}
